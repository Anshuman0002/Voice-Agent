import React,{memo,useEffect,useRef,useState} from 'react'

// Sample a short history of mic levels locally. No audio is saved or played.
export const Listening=memo(function Listening({connected}){
 const bars=useRef(null)
 useEffect(()=>{
  const Audio=window.AudioContext||window.webkitAudioContext
  if(!connected||!Audio||!navigator.mediaDevices?.getUserMedia||
     window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return
  const node=bars.current
  let closed=false,stream,context,frame
  function release(){
   if(frame)cancelAnimationFrame(frame)
   stream?.getTracks().forEach(track=>track.stop())
   stream=null
   context?.close().catch(()=>{})
   context=null
   node.classList.remove('measured')
  }
  async function start(){
   stream=await navigator.mediaDevices.getUserMedia({audio:true})
   if(closed)return release()
   context=new Audio()
   if(context.state==='suspended')await context.resume()
   if(closed)return
   const analyser=context.createAnalyser()
   analyser.fftSize=1024
   context.createMediaStreamSource(stream).connect(analyser)
   const samples=new Float32Array(analyser.fftSize)
   const levels=new Float32Array(32)
   let last=-100
   function draw(now){
    if(closed)return
    frame=requestAnimationFrame(draw)
    if(now-last<40)return
    last=now
    analyser.getFloatTimeDomainData(samples)
    let power=0
    for(const sample of samples)power+=sample*sample
    const rms=Math.sqrt(power/samples.length)
    levels.copyWithin(1,0)
    levels[0]=Math.min(1,Math.sqrt(Math.max(0,rms-.003)*9))
    node.classList.add('measured')
    for(let i=0;i<node.children.length;i++){
     node.children[i].style.setProperty('--volume',.07+.93*levels[Math.abs(i-31)])
    }
   }
   frame=requestAnimationFrame(draw)
  }
  start().catch(release)
  return ()=>{closed=true;release()}
 },[connected])
 return <div ref={bars} className="soundBars" aria-hidden="true">
  {Array.from({length:63},(_,i)=><i key={i} style={{
   height:(24+76*Math.sin(Math.PI*i/62))+'%',
   animationDelay:-(i%11)*.13+'s'
  }}/>)}
 </div>
})

export function Timer(){
 const [seconds,setSeconds]=useState(0)
 useEffect(()=>{
  const start=Date.now()
  const timer=setInterval(()=>setSeconds(Math.floor((Date.now()-start)/1000)),500)
  return ()=>clearInterval(timer)
 },[])
 const pad=n=>String(n).padStart(2,'0')
 return <time>{pad(Math.floor(seconds/60))}:{pad(seconds%60)}</time>
}
