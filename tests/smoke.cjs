const {JSDOM}=require('jsdom')
const assert=require('node:assert/strict')
const tick=()=>new Promise(r=>setTimeout(r,75))
async function check(){
 const {createBolo}=await import('../server.mjs')
 const {sendCode,readCode}=await import('./mailbox.mjs')
 const server=createBolo(':memory:',{sendCode})
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 let cookie='',rows=[],rejectSave=false
 const spoken=[]
 let stopped=0,closed=0
 try{
 const dom=await JSDOM.fromURL('http://127.0.0.1:'+server.address().port+'/',{
  runScripts:'dangerously',resources:'usable',beforeParse(w){
   w.HTMLElement.prototype.showModal=function(){this.open=true}
   w.TextEncoder=TextEncoder
   w.requestAnimationFrame=fn=>w.setTimeout(()=>fn(Date.now()),16)
   w.cancelAnimationFrame=id=>w.clearTimeout(id)
   Object.defineProperty(w.navigator,'mediaDevices',{value:{
    getUserMedia:async()=>({getTracks:()=>[{stop(){stopped++}}]})
   }})
   w.AudioContext=class {
    createAnalyser(){return {getFloatTimeDomainData(samples){samples.fill(.08)}}}
    createMediaStreamSource(){return {connect(){}}}
    async close(){closed++}
   }
   w.fetch=async(url,options)=>{
    if(rejectSave&&options.method==='POST'&&!url.includes('?'))return new Response(null,{status:500})
    options.headers.cookie=cookie
    const res=await fetch(new URL(url,w.location.href),options)
    if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0]
    if(!url.includes('?')&&res.ok)rows=await res.clone().json()
    return res
   }
   Object.defineProperty(w,'crypto',{value:require('node:crypto')})
   w.SpeechSynthesisUtterance=class {constructor(text){this.text=text}}
   w.speechSynthesis={speak(message){spoken.push(message.text)},cancel(){}}
   w.SpeechRecognition=class {
    start(){w.activeMic=this}
    stop(){setTimeout(()=>this.onend(),15)}
    abort(){}
   }
  }
 })
 const doc=dom.window.document
 const get=s=>doc.querySelector(s)
 const click=async s=>{get(s).click();await tick()}
 const list=()=>rows
 const until=async selector=>{
  for(let i=0;i<60&&!get(selector);i++)await tick()
  assert(get(selector),selector)
 }
 const credentials=()=>{
  get('[name=email]').value='signup@example.com'
  get('[name=password]').value='example123'
 }
 await new Promise(r=>dom.window.addEventListener('load',r))
 await until('.switch button')
 assert.match(get('.example').textContent,/Priya/)
 await click('.cycle')
 assert.match(get('.example').textContent,/Shivem/)
 await click('.switch button')
 get('[name=name]').value='Shivem123'
 credentials()
 await click('form .primary')
 assert.match(get('[role=alert]').textContent,/letters and spaces/)
 get('[name=name]').value='Shivem'
 credentials()
 await click('form .primary')
 await until('[name=code]')
 get('[name=code]').value=readCode('signup@example.com')
 await click('.otp .primary')
 await until('.orb:enabled')
 assert.equal(list().length,0)
 await click('.intro .secondary')
 assert.equal(get('dialog h2').textContent,'Voice tips')
 await click('.tips .primary')
 assert(get('.soundBars'))
 assert(get('.live time'))
 dom.window.activeMic.onaudiostart()
 await until('.soundBars.measured')
 assert.equal(get('.soundBars').children.length,63)
 assert(Number(get('.soundBars').children[31].style.getPropertyValue('--volume'))>.5)
 await click('.intro .secondary')
 assert.equal(get('.soundBars'),null)
 assert.equal(stopped,1)
 assert.equal(closed,1)
 assert.equal(get('.transcript').textContent,'Recording canceled.')
 await click('.dismiss')
 assert.equal(get('.transcript'),null)
 await click('.orb')
 const say=(...parts)=>dom.window.activeMic.onresult({results:parts.map(transcript=>[{transcript}])})
 assert.equal(dom.window.activeMic.lang,'en-IN')
 dom.window.activeMic.onaudiostart()
 await until('.soundBars.measured')
 say('Assign task to Shivem')
 dom.window.activeMic.onend()
 await new Promise(r=>setTimeout(r,1200))
 assert.equal(get('dialog'),null)
 assert.equal(get('.transcript p').textContent,'Assign task to Shivem')
 const result=[{transcript:'develop html page in a websites'}]
 result.isFinal=true
 const began=Date.now()
 dom.window.activeMic.onresult({results:[result]})
 await until('.replay')
 assert(Date.now()-began>=2950)
 console.log('Simulated auto completion (ms)',Date.now()-began)
 assert.equal(get('.transcript p').textContent,'“Assign task to Shivem develop html page in a websites”')
 assert.equal(list()[0].title,'Develop HTML page in a websites')
 assert.equal(list()[0].person,'Shivem')
 assert.match(get('.transcript span').textContent,/Task assigned to Shivem.*Private/)
 assert.equal(spoken.length,1)
 assert.equal(stopped,2)
 assert.equal(spoken[0],'Assigning task to Shivem.')
 await click('.box')
 assert.equal(list()[0].status,'Completed')
 assert.equal(get('.progress').textContent,'1 of 1 done')
 await click('.progress')
 assert.equal(get('.tabs .selected').textContent,'Completed')
 await click('.orb')
 say('Delete Shivem development task')
 await click('.orb')
 await until('.undo')
 assert.equal(list().length,0)
 await click('.undo')
 assert.equal(list().length,1)
 assert.equal(list()[0].status,'Completed')
 await click('.orb')
 say('Delete Shivem')
 await click('.orb')
 await until('.undo')
 await until('.hero:not(.live) .orb:enabled')
 assert.equal(list().length,0)
 await click('.orb')
 dom.window.activeMic.onerror({error:'network'})
 await until('[role=alert]')
 assert.equal(get('dialog'),null)
 await click('.tabs button:last-child')
 assert.equal(doc.querySelectorAll('.item').length,0)
 await click('.intro .primary')
 dom.window.activeMic.onaudiostart()
 await until('.soundBars.measured')
 say('Assign task to Priya to send')
 const clicked=Date.now()
 get('.intro .primary').click()
 const last=[{transcript:'Assign task to Priya to send the report'}]
 last.isFinal=true
 dom.window.activeMic.onresult({results:[last]})
 await until('.replay')
 console.log('Simulated Done to confirmation (ms)',Date.now()-clicked)
 assert.equal(spoken.length,2)
 assert.equal(stopped,3)
 assert.equal(closed,3)
 assert.equal(spoken[1],'Assigning task to Priya.')
 await click('.replay')
 assert.equal(spoken[2],spoken[1])
 assert.equal(list().length,1)
 rejectSave=true
 await click('.intro .primary')
 say('Assign task to Sam to call the client')
 await click('.intro .primary')
 await until('[role=alert]')
 assert.equal(spoken.length,3)
 assert.equal(get('.replay'),null)
 rejectSave=false
 await click('.intro .primary')
 say('Assign task to arnav')
 // Simulate a browser that never sends the final recognition or end event.
 dom.window.activeMic.stop=()=>{}
 const nameOnly=Date.now()
 get('.intro .primary').click()
 await until('.replay')
 console.log('Name-only Done with missing end event (ms)',Date.now()-nameOnly)
 assert.equal(list().length,2)
 assert.equal(list()[0].person,'Arnav')
 assert.equal(list()[0].title,'Details pending')
 assert.equal(spoken[3],'Assigning task to Arnav.')
 assert.equal(get('[role=alert]'),null)
 await click('.intro .primary')
 say('Assign task to Arnav')
 await new Promise(r=>setTimeout(r,1800))
 assert(get('.live'))
 say('Assign task to Arnav','send the report tomorrow')
 const autoStart=Date.now()
 const pendingMic=dom.window.activeMic
 await new Promise(r=>setTimeout(r,1600))
 assert(get('.live'))
 pendingMic.onspeechstart()
 say('Assign task to Arnav','send the report tomorrow')
 pendingMic.onspeechend()
 await until('.replay')
 assert(Date.now()-autoStart>=2950&&Date.now()-autoStart<4000)
 pendingMic.onend()
 await tick()
 assert.equal(list().length,3)
 assert.equal(list()[0].title,'Send the report')
 assert.equal(spoken[4],'Assigning task to Arnav.')
 for(const issue of ['empty result','aborted','late result']){
  await click('.intro .primary')
  const mic=dom.window.activeMic
  if(issue!=='late result')say('Assign task to Arnav')
  mic.stop=()=>{
   if(issue==='empty result')mic.onresult({results:[]})
   if(issue==='aborted')mic.onerror({error:'aborted'})
   if(issue==='late result'){
    setTimeout(()=>mic.onresult({results:[Object.assign([{transcript:'Assign task to Arnav'}],{isFinal:true})]}),900)
    return
   }
   mic.onend()
  }
  const before=rows.length
  await click('.intro .primary')
  await until('.replay')
  assert.equal(rows.length,before+1,issue)
  assert.equal(rows[0].person,'Arnav')
  assert.equal(spoken.at(-1),'Assigning task to Arnav.')
 }
 await click('.intro .primary')
 say('Assign task to Arnav')
 const automatic=Date.now()
 await until('.replay')
 assert(Date.now()-automatic>=2950&&Date.now()-automatic<4000)
 assert.equal(rows[0].title,'Details pending')
 assert.equal(rows.length,7)
 let fallback=false
 dom.window.speechSynthesis.speak=msg=>{
  if(msg.lang)msg.onerror({error:'voice-unavailable'})
  else fallback=true
 }
 await click('.replay')
 assert(fallback)
 await click('.logout')
 await until('[name=email]')
 credentials()
 await click('form .primary')
 await until('.orb:enabled')
 assert.equal(get('.account').title,'signup@example.com')
 assert.equal(rows.length,7)
 assert.equal(rows[0].person,'Arnav')
 for(const title of ['start development','continue development','stop development']){
  await click('.orb')
  say('Assign task to Shruti to '+title)
  await click('.intro .primary')
  await until('.replay')
 }
 const shrutiTitles=()=>rows.filter(t=>t.person==='Shruti').map(t=>t.title).sort()
 assert.equal(shrutiTitles().length,3)
 await click('.orb')
 say('Shruti ka stop dvelopment task delete karo')
 await until('.undo')
 assert.deepEqual(shrutiTitles(),['Continue development','Start development'])
 await click('.undo')
 assert.deepEqual(shrutiTitles(),['Continue development','Start development','Stop development'])
 await click('.orb')
 say('Delete.')
 await tick()
 assert.match(get('.hearing span').textContent,/Say the name/)
 dom.window.activeMic.onend()
 await new Promise(r=>setTimeout(r,350))
 say('Shruti')
 await tick()
 assert.match(get('.hearing span').textContent,/Stop development/)
 assert.equal(shrutiTitles().length,3)
 dom.window.activeMic.onend()
 await new Promise(r=>setTimeout(r,350))
 say('stop development')
 await until('.undo')
 assert.deepEqual(shrutiTitles(),['Continue development','Start development'])
 await click('.undo')
 await click('.orb')
 say('Delete')
 say('Shruti')
 say('Shruti stop')
 say('Shruti stop development task')
 await until('.undo')
 assert.deepEqual(shrutiTitles(),['Continue development','Start development'])
 await click('.undo')
 assert.equal(shrutiTitles().length,3)
 console.log('Delete, name and task across pauses, automatic deletion and Undo passed')
 console.log('React smoke test passed')
 dom.window.close()
 }finally{server.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1})

