// Keep a single command across browser recognition sessions and short pauses.
export function capture(Recognition,language,{done,fail,preview,connected,complete=()=>true,canSave=complete}){
 let active=true,recognizer,previous='',current='',silence,retry,limit,emptyEnds=0
 let finishing=false,final=false
 const transcript=()=>[previous,current].filter(Boolean).join(' ').trim()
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
   r.lang=language
   r.continuous=true
   r.interimResults=true
   const valid=()=>active&&recognizer===r
   r.onaudiostart=()=>{if(valid()&&!finishing)connected?.()}
   r.onspeechstart=()=>{
    if(!valid()||finishing)return
    final=false
    clearTimeout(silence)
    silence=null
   }
   r.onspeechend=()=>{if(valid()&&!finishing&&transcript())schedule()}
   r.onresult=e=>{
    if(!valid())return
    const results=Array.from(e.results)
    const words=results.map(result=>result[0]?.transcript?.trim()).filter(Boolean).join(' ')
    // A trailing empty result must not erase what was visible when Done was pressed.
    if(!words)return
    current=words
    final=!!results.at(-1)?.isFinal
    if(finishing){
     if(final)finish()
     return
    }
    preview?.(transcript())
    schedule()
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
    if(emptyEnds>=2){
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
  // Leave room for a pause between the assignee and the actual task.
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
  limit=setTimeout(finish,transcript()&&canSave(transcript())?120:3000)
  recognizer.onend=finish
  try{recognizer.stop()}catch{finish()}
 }
 return {cancel,finish:finishNow}
}
