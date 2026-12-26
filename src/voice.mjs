import {startsAssignment,deleteRequest} from './commands.mjs'

// Some engines repeat the entire command when recognition restarts.
function combine(previous,current){
 if(!previous||!current)return previous||current
 if(startsAssignment(previous)&&startsAssignment(current))return current
 const prior=deleteRequest(previous)
 if(prior!==null){
  if(deleteRequest(current)!==null)return current
  const parts=prior.split(' ')
  const next=current.toLowerCase().split(/\s+/)
  for(let n=Math.min(parts.length,next.length);n>0;n--){
   if(parts.slice(-n).join(' ')===next.slice(0,n).join(' ')){
    return ['Delete',...parts.slice(0,-n),current].join(' ')
   }
  }
 }
 return previous+' '+current
}
export function capture(Recognition,language,{done,fail,preview,connected,complete=()=>true,canSave=complete}){
 let active=true,recognizer,previous='',current='',silence,retry,limit,emptyEnds=0
 let finishing=false,final=false
 let prefix=''
 const transcript=()=>combine(previous,current).trim()
 function cancel(){
  if(!active)return
  active=false
  clearTimeout(silence)
  clearTimeout(retry)
  clearTimeout(limit)
  try{recognizer?.abort()}catch{} // Some engines already closed after stop().
 }
 function finish(){
  if(!active)return
  const text=transcript()
  cancel()
  if(text)done(text)
  else fail('No speech detected. Tap the microphone to try again.')
 }
 function error(code){
  if(!active)return
  cancel()
  const messages={
   'not-allowed':'Allow microphone access in your browser and try again.',
   'service-not-allowed':'Speech recognition is blocked. Check microphone permissions in Chrome.',
   'audio-capture':'No microphone found. Connect one and try again.',
   network:'Speech service unavailable. Check your internet connection and try again.'
  }
  fail(messages[code]||'Speech was unclear. Tap the microphone to try again.',transcript())
 }
 function start(){
  if(!active)return
  try{
   const r=recognizer=new Recognition()
   prefix=''
   r.lang=language
   r.continuous=true
   r.interimResults=true
   r.maxAlternatives=3
   const valid=()=>active&&recognizer===r
   r.onaudiostart=()=>{if(valid()&&!finishing)connected?.()}
   // Noise and repeated speech events must not cancel a pending assignment.
   r.onspeechstart=()=>{if(valid()&&!finishing)final=false}
   r.onspeechend=()=>{if(valid()&&!finishing&&transcript()&&!silence)schedule()}
   r.onresult=e=>{
    if(!valid())return
    const results=Array.from(e.results)
    const parts=results.map(result=>result[0]?.transcript?.trim()||'')
    let words=parts.filter(Boolean).join(' ')
    // A trailing empty result must not erase what was visible when Done was pressed.
    if(!words)return
    // Only recover a missed command prefix. Never swap a recognized name for a guess.
    if(!previous&&deleteRequest(current)!==null&&deleteRequest(words)===null&&!startsAssignment(words)){
     // Revisions replace the latest fragment, not the entire delete command.
     if(!prefix||final)prefix=current
     words=combine(prefix,words)
    }else{
     prefix=''
    }
    if(!previous&&!startsAssignment(words)&&deleteRequest(words)===null&&!/delete|remove|hatao/i.test(words)){
     for(const option of Array.from(results[0]).slice(1)){
      const candidate=[option.transcript?.trim(),...parts.slice(1)].filter(Boolean).join(' ')
      if(startsAssignment(candidate)&&canSave(candidate)){
       words=candidate
       break
      }
     }
    }
    const changed=words!==current
    current=words
    final=!!results.at(-1)?.isFinal
    if(finishing){
     if(final)finish()
     return
    }
    preview?.(transcript())
    if(changed||!silence)schedule()
   }
   r.onerror=e=>{
    if(!valid())return
    if(finishing&&transcript()&&canSave(transcript()))return finish()
    if(e.error==='no-speech')return
    error(e.error)
   }
   r.onend=()=>{
    if(!valid())return
    recognizer=null
    emptyEnds=current?0:emptyEnds+1
    previous=transcript()
    current=''
    if(previous&&!silence)schedule()
    if(emptyEnds>=2&&deleteRequest(previous)===null){
     if(!previous)finish()
     return
    }
    retry=setTimeout(start,160)
   }
   r.start()
  }catch{error('unavailable')}
 }
 function schedule(){
  clearTimeout(silence)
  // Commit the last usable assignment even if the browser never finalizes it.
  if(canSave(transcript())){
   silence=setTimeout(finish,3000)
   return
  }
  if(deleteRequest(transcript())!==null){
   // A standalone "Delete" is a prompt, not the end of the command.
   silence=setTimeout(finish,complete(transcript())?1600:10000)
   return
  }
  const delay=complete(transcript())?(final?700:1200):6000
  silence=setTimeout(finishNow,delay)
 }
 limit=setTimeout(()=>error('timeout'),90000)
 retry=setTimeout(start,0)
 // Done requests the final words from the browser before closing the mic.
 function finishNow(){
  if(!active||finishing)return
  if(final||!recognizer?.stop)return finish()
  finishing=true
  clearTimeout(silence)
  clearTimeout(limit)
  // Fast path for a usable transcript. Wait longer only if the command is still missing.
  limit=setTimeout(finish,transcript()&&(canSave(transcript())||complete(transcript()))?120:3000)
  recognizer.onend=finish
  try{recognizer.stop()}catch{finish()}
 }
 return {cancel,finish:finishNow}
}
