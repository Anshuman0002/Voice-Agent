import {roman} from './roman.mjs'
import {flushSync} from 'react-dom'
import {compactName,nameError,nameInput,validName} from './names.mjs'
import React,{useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {FiMic,FiCheckSquare,FiUsers,FiCalendar,FiSearch,FiSliders,FiTrash2,FiCheck,FiX,FiFlag,FiChevronDown,FiSquare,FiLogOut,FiVolume2} from 'react-icons/fi'
import {capture} from './voice.mjs'
import {Listening,Timer} from './Listening.jsx'
import {Team,Employee,Notifications} from './team.jsx'
import {FiBell,FiInbox} from 'react-icons/fi'
import {parse,day,deleteHint} from './commands.mjs'
import {api,Account,Logo} from './account.jsx'
import './style.css'
import './team.css'

const statuses=['To do','In progress','Completed','Accepted'], priorities=['High','Medium','Low']
function Avatar({name}){
 return <span className={'avatar a'+(name.charCodeAt(0)%5)}>{name.split(' ').filter(Boolean).slice(0,2).map(n=>n[0]).join('').toUpperCase()}</span>
}
const Waves=React.memo(()=> <svg className="waves" viewBox="0 0 640 240" preserveAspectRatio="none" aria-hidden="true">
 <defs><linearGradient id="gradient"><stop stopColor="#a58aff" stopOpacity="0"/><stop offset=".42" stopColor="#8851fc"/><stop offset="1" stopColor="#6743ff"/></linearGradient></defs>
 {Array.from({length:43},(_,i)=><path key={i} d={`M0 ${134+i} C160 ${215-i*4.4} 173 ${-35+i*5} 300 ${117+i*.75} S490 ${268-i*7} 680 ${12+i*4.6}`} fill="none" stroke="url(#gradient)" strokeWidth=".95" opacity=".45"/>)}
</svg>)
function Modal({children,close}){
 const ref=useRef()
 useEffect(()=>{ref.current.showModal()},[])
 return <dialog ref={ref} onCancel={close} onClick={e=>e.target===ref.current&&close()}><section><button className="icon close" aria-label="Close" onClick={close}><FiX/></button>{children}</section></dialog>
}
function displayTasks(data){return data.map(t=>({...t,person:roman(t.person),title:roman(t.title)}))}
function App({user,leave}){
 async function request(method='GET',task){
  try{return await api('',method,task,user.id)}
  catch(e){if(e.status===401)leave();throw e}
 }
 async function logout(){
  stop()
  clearConfirmation()
  try{await api('logout','POST',{});leave()}
  catch{warn('Could not log out. Please try again.')}
 }
 const [tasks,set]=useState([]),[ready,loaded]=useState(false),[busy,wait]=useState(false)
 const [tab,choose]=useState('All tasks'),[query,search]=useState(''),[filter,filterBy]=useState(''),[person,show]=useState('')
 const [mode,open]=useState(''),[task,draft]=useState({}),[error,warn]=useState(''),[heard,showHeard]=useState(''),[notice,notify]=useState('')
 const [language,lang]=useState('en-IN'),[listening,listen]=useState(false),speech=useRef()
 const [partial,preview]=useState(''),[finishing,processing]=useState(false)
 const mobile=/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)||navigator.maxTouchPoints>1
 const [dictation,showDictation]=useState(false)
 const keyboard=useRef(null)
 const [connected,connect]=useState(false)
 const [removed,rememberRemoved]=useState(null)
 const [team,updateTeam]=useState({members:[],received:[],alerts:[],emailMode:'preview'})
 const [invite,inviteSet]=useState(()=>window.location.hash.startsWith('#join=')?window.location.hash.slice(6):'')
 const [inbox,view]=useState(()=>!!invite||window.location.hash==='#inbox')
 const [syncError,syncWarn]=useState(false)
 const version=useRef(0)
 const unread=team.alerts.filter(a=>!a.read).length
 const firstLoad=useRef(true)
 async function sync(){
  const current=++version.current
  try{
   const [data,owned]=await Promise.all([api('team:dashboard','GET',undefined,user.id),request()])
   if(current!==version.current)return
   if(firstLoad.current&&!owned.length&&(data.received.length||data.invitations?.length||data.joinedCount))view(true)
   firstLoad.current=false
   set(displayTasks(owned));loaded(true);updateTeam(data);syncWarn(false)
  }catch(e){if(e.status===401)leave();else syncWarn(true)}
 }
 async function teamAction(action,payload){
  wait(true);warn('')
  try{
   await api('team:'+action,'POST',payload,user.id)
   await sync()
   return true
  }catch(e){
   if(e.status===401)leave()
   warn(({403:action==='join'?'This invitation does not match your login. Check the email spelling with your manager.':'You do not have access.',410:'Invitation expired or already used. Check your dashboard or ask your manager to renew it.',503:'Email is not configured on the server.',404:'The task or invitation was not found.',409:'This name or email is already in your team. Use a unique full name.',422:'Use a valid employee name and a different email from yours.',429:'Too many invitations. Try again later.'})[e.status]||'Could not save this change. Try again.')
  }finally{wait(false)}
 }
 const [confirmation,setConfirmation]=useState(''),playback=useRef(null),mounted=useRef(true)
 function silence(){
  if(!playback.current)return
  playback.current=null
  window.speechSynthesis?.cancel()
 }
 function clearConfirmation(){
  silence()
  setConfirmation('')
 }
 function playConfirmation(text,useDefault=false){
  silence()
  warn('')
  const unavailable='Task saved. Audio is unavailable. Check your sound settings or try another browser.'
  try{
   const message=new window.SpeechSynthesisUtterance(text)
   const synth=window.speechSynthesis
   if(!useDefault){
    const voices=synth.getVoices?.()||[]
    const english=voices.filter(v=>/^en[-_]/i.test(v.lang))
    const voice=english.find(v=>v.localService&&v.lang==='en-IN')||
     english.find(v=>v.localService)||english.find(v=>v.lang==='en-IN')||english[0]
    if(voice)message.voice=voice
    message.lang=voice?.lang||'en-IN'
   }
   message.rate=1.12
   playback.current=message
   message.onend=()=>{if(playback.current===message)playback.current=null}
   message.onerror=event=>{
    if(playback.current!==message)return
    playback.current=null
    if(!useDefault&&event?.error!=='not-allowed')return playConfirmation(text,true)
    warn(unavailable)
   }
   if(synth.paused)synth.resume()
   synth.speak(message)
  }catch{playback.current=null;warn(unavailable)}
 }
 useEffect(()=>{
  sync()
  const refresh=()=>{if(!document.hidden)sync()}
  const hash=()=>{if(window.location.hash.startsWith('#join=')){inviteSet(window.location.hash.slice(6));view(true)}}
  const timer=setInterval(refresh,10000)
  window.addEventListener('focus',refresh)
  window.addEventListener('hashchange',hash)
  return ()=>{clearInterval(timer);window.removeEventListener('focus',refresh);window.removeEventListener('hashchange',hash)}
 },[])
 const people=[...new Map([...tasks.map(t=>t.person),...team.members.map(m=>m.name)].filter(validName).map(n=>[n.toLowerCase(),n])).values()]
 const completed=tasks.filter(t=>t.status==='Completed').length
 const visible=tasks.filter(t=>(tab==='All tasks'||t.status===tab)&&(!filter||t.priority===filter)&&(!person||t.person===person)&&(t.title+' '+t.person).toLowerCase().includes(query.trim().toLowerCase()))
 function reset(){choose('All tasks');search('');filterBy('');show('')}
 function stop(){const r=speech.current;speech.current=null;r?.cancel();listen(false);processing(false);preview('');connect(false)}
 function modal(m='',t={}){stop();warn('');open(m);draft(t)}
 async function save(method,t){
  if(!ready||busy)return
  if(method!=='DELETE'&&!validName(t.person))return warn(nameError)
  wait(true)
  try{
   const list=displayTasks(await request(method,t))
   set(list);modal();sync()
   if(method==='POST')reset()
   else {clearConfirmation();showHeard('');notify(method==='DELETE'?'Task deleted.':'Changes saved.')}
   return list.find(x=>x.id===t.id)||true
  }catch{warn('Could not save changes. Refresh the page and try again.')}
  finally{wait(false)}
 }
 useEffect(()=>{
  mounted.current=true
  return ()=>{mounted.current=false;speech.current?.cancel();silence()}
 },[])
 function record(done){
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition
  if(window.isSecureContext===false)return warn('Open Bolo over HTTPS to use your microphone.')
  if(!Recognition)return warn('Voice recognition is unavailable here. Open Bolo in Safari on iPhone or Chrome on Android, or use keyboard dictation.')
  listen(true)
  speech.current=capture(Recognition,language,{
   mobile,
   connected:()=>connect(true),
   preview:text=>preview(roman(text)),
   complete:text=>{
    try{
     const result=parse(text,tasks,team.members)
     return !result.needsDetails&&!result.nameOnly
    }catch{return false}
   },
   canSave:text=>{
    try{return parse(text,tasks,team.members).mode==='New'}catch{return false}
   },
   done:text=>{stop();done(roman(text))},
   fail:(message,partial)=>{stop();notify('');if(partial)showHeard(partial);warn(message)}
  })
 }
 function speak(){
  if(speech.current){
   processing(true)
   return speech.current.finish()
  }
  window.speechSynthesis?.getVoices?.()
  clearConfirmation()
  warn('');notify('');showHeard('')
  showDictation(false)
  record(runCommand)
 }
 async function runCommand(text){
   showHeard(text)
   try{
    const {mode:action,task:t,needsDetails}=parse(text,tasks,team.members)
    if(action==='Delete'){
     if(await save('DELETE',{id:t.id})){
      showHeard(text)
      notify('')
      rememberRemoved(t)
     }
     return
    }
    const members=team.members.map(m=>m.name)
    const full=members.filter(p=>compactName(p)===compactName(t.person))
    const matches=full.length?full:members.filter(p=>p.toLowerCase().split(' ')[0]===t.person.toLowerCase())
    if(matches.length>1)return warn('Several people share this name. Try again with their full name.')
    if(matches.length===1)t.person=matches[0]
    const result=await save('POST',{...t,id:crypto.randomUUID()})
    if(result&&mounted.current){
     notify('Task assigned to '+t.person+'.'+(needsDetails?' Details pending.':'')+(result.memberId?'':' Private task. Open Team to share it with the employee.'))
     const summary='Assigning task to '+t.person+'.'
     setConfirmation(summary)
     playConfirmation(summary)
    }
   }catch(e){warn(e.message)}
 }
 const field=k=>({value:task[k]||'',onChange:e=>draft({...task,...(k==='person'?{linkMember:false}:{}),[k]:roman(e.target.value)})})
 const mic= listening?<FiSquare/>:<FiMic/>
 const deletionHint=partial&&deleteHint(partial,tasks)
 const errorBox=error&&<p role="alert">{error}</p>
 return <>
 <header><div className="wrap">
 <Logo/>
 <nav><button className={inbox?'':'active'} onClick={()=>{view(false);reset()}}><FiCheckSquare/>Tasks</button>
 <button className={inbox?'active':''} onClick={()=>{stop();clearConfirmation();warn('');view(true);sync()}}><FiInbox/>Assigned to me {team.received.length||""}</button>
 <button onClick={()=>{modal('Team');sync()}}><FiUsers/>Team</button></nav>
 <button className="bell" aria-label={'Notifications, '+unread+' unread'} onClick={()=>{modal('Alerts');sync()}}><FiBell/>{unread>0&&<b>{unread}</b>}</button>
 <div className="today"><FiCalendar/>{new Date().toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'})}</div><div className="account" title={user.email}><Avatar name={user.name}/><span>{user.name}</span></div><button className="logout" aria-label="Log out" title="Log out" onClick={logout}><FiLogOut/><span>Log out</span></button>
 </div></header>
 <main className="wrap">
 {syncError&&<button className="result" onClick={sync}>Could not refresh tasks. Retry</button>}
 {!inbox&&team.invitations?.length>0&&<button className="result" onClick={()=>{stop();view(true);sync()}}>Team invitations ({team.invitations.length}) · View and accept</button>}
 {inbox?<>{!mode&&errorBox}<Employee user={user} data={team} action={teamAction} busy={busy} invite={invite} clearInvite={()=>{inviteSet('');window.location.hash='inbox'}}/></>:<>
 <section className={'hero '+(listening?'live':'')}>
 <Waves/>
 {listening&&!finishing&&<Listening connected={connected&&!mobile}/>}
 <button aria-label={listening?'Finish voice command':'Start microphone'} className="orb" onClick={speak} disabled={!ready||busy||finishing}>{mic}</button>
 <div className="intro"><div className="eyebrow"><span/>{listening?<> LIVE VOICE <Timer/></>:'VOICE ASSISTANT'}</div>
 <h1 aria-live="polite">{finishing?'Finishing…':listening?'Listening…':busy?'Saving…':'What needs to get done?'}</h1>
 <p>{deletionHint?'Say “Delete” followed by the name and task.':listening?'Pause for 3 seconds to save your task, or tap Done now.':language==='en-IN'?'Try “Assign task to Shivem to develop an HTML page”':'Start with “Assign task”, then say the name and task in Hinglish.'}</p>
 <div className="row"><button className="primary" onClick={speak} disabled={!ready||busy||finishing}>{mic}{finishing?'Finishing…':busy?'Saving…':listening?'Done':'Start speaking'}</button>
 {listening?<button className="secondary" onClick={()=>{stop();notify('Recording canceled.')}}>Cancel</button>:<button className="secondary" onClick={()=>modal('Help')}>Voice tips</button>}
 <label className="language"><select aria-label="Speech language" value={language} disabled={listening} onChange={e=>lang(e.target.value)}><option value="en-IN">English</option><option value="hi-IN">Hinglish</option></select><FiChevronDown/></label></div></div>
 </section>
 {!listening&&(mobile||error||dictation)&&<div className="dictation">
 <button className="secondary" disabled={!ready||busy} onClick={()=>{
  flushSync(()=>showDictation(true))
  keyboard.current?.focus()
 }}>Use keyboard dictation</button>
 <form hidden={!dictation} onSubmit={e=>{
  e.preventDefault()
  const text=keyboard.current.value.trim()
  if(!text||busy||!ready)return
  clearConfirmation();warn('');notify('');showDictation(false)
  keyboard.current.value=''
  runCommand(roman(text))
 }}>
 <label>Tap the mic on your keyboard, speak your command, then tap Done.
 <input ref={keyboard} lang={language} maxLength={500} autoComplete="off" placeholder="Your spoken command"/></label>
 <button className="primary" disabled={busy||!ready}>Done</button>
 <button type="button" className="secondary" onClick={()=>{keyboard.current.value='';showDictation(false)}}>Cancel</button>
 </form>
 </div>}
 {partial&&<div className="transcript hearing"><strong><FiMic/> Live transcript</strong><p>{partial}</p>{deletionHint&&<span role="status">{deletionHint}</span>}</div>}
 <div aria-live="polite">
 {removed&&<div className="transcript">
 <button className="icon dismiss" aria-label="Dismiss undo" onClick={()=>rememberRemoved(null)}><FiX/></button>
 <strong>Deleted “{removed.title}” for {removed.person}</strong>
 <button className="undo" disabled={busy||listening} onClick={async()=>{
  if(await save('POST',removed)){rememberRemoved(null);clearConfirmation();showHeard('');notify('Task restored.')}
 }}>Undo</button></div>}
 {(heard||notice)&&<div className="transcript">
 {!listening&&<button className="icon dismiss" aria-label="Dismiss message" onClick={()=>{clearConfirmation();showHeard('');notify('');warn('')}}><FiX/></button>}
 {heard&&<><strong>You said</strong><p>“{heard}”</p></>}{notice&&<span>{notice}</span>}
 {confirmation&&<button className="replay" onClick={()=>playConfirmation(confirmation)}><FiVolume2/>Replay confirmation</button>}</div>}
 {!mode&&errorBox}
 </div>
 <div className="heading"><h2>My tasks</h2><b>{tasks.length}</b>
 {tasks.length>0&&<button className="progress" aria-label="Show completed tasks" onClick={()=>{reset();choose('Completed')}}>{completed} of {tasks.length} done<span><i style={{width:completed/tasks.length*100+'%'}}/></span></button>}</div>
 <section className="panel">
 <div className="tools"><div className="tabs">{['All tasks','To do','Accepted','In progress','Completed'].map(s=><button key={s} className={tab===s?'selected':''} onClick={()=>choose(s)}>{s}</button>)}</div>
 <label className="search"><FiSearch/><input type="search" placeholder="Search tasks..." aria-label="Search tasks" value={query} onChange={e=>search(e.target.value)}/></label>
 <button className={'filter '+(person||filter?'selected':'')} onClick={()=>modal('Filter',{person,priority:filter})}><FiSliders/>Filter{person||filter?' •':''}</button></div>
 <div className="grid labels">{['Task name','Assignee','Due date','Priority','Status',''].map(x=><span key={x}>{x}</span>)}</div>
 {visible.map(t=>{
 const done=t.status==='Completed'
 return <div key={t.id} className={'grid item '+(done?'done':'')}>
 <div className="name"><button className="box" disabled={busy} aria-label={(done?'Reopen ':'Complete ')+t.title} onClick={()=>save('PUT',{...t,status:done?'To do':'Completed'})}>{done&&<FiCheck/>}</button><button onClick={()=>modal('Edit',t)}>{t.title}</button></div>
 <div className="who"><Avatar name={t.person}/><div>{t.person}<small>{!t.memberId?'Private':team.members.some(m=>m.id===t.memberId&&m.active)?'Shared':'Invite pending'}</small></div></div>
 <div className="date"><FiCalendar/>{!t.date?'No date':t.date===day()?'Today':t.date===day(1)?'Tomorrow':new Date(t.date+'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})}</div>
 <span className={'priority '+t.priority}><FiFlag/>{t.priority}</span>
 <button className={'status s'+statuses.indexOf(t.status)} onClick={()=>modal('Edit',t)}>{t.status}</button>
 <button className="icon trash" aria-label={'Delete '+t.title} onClick={()=>modal('Delete',t)}><FiTrash2/></button>
 </div>})}
 {!visible.length&&<div className="empty">{!ready?'Loading…':tasks.length?<button onClick={reset}>No matching tasks · Clear filters</button>:<><FiCheckSquare/><h3>No tasks yet</h3><p>{listening?'Your task will appear here once saved.':'Start with “Assign task” and tell Bolo who should do what.'}</p></>}</div>}
 </section>
 </>}
 </main>
 {mode&&<Modal close={()=>!busy&&modal()}>
 <h2>{{Help:'Voice tips',Team:'Team',Alerts:'Notifications',Filter:'Filter tasks',Delete:'Delete task?',Edit:'Edit task'}[mode]}</h2>
 {errorBox}
 {mode==='Help'?<div className="tips">
 <p>Start with “Assign task” in English or Hinglish. Pause for 3 seconds to save automatically, or tap Done to save immediately. A name alone saves the task as “Details pending”.</p>
 <strong>Assign task</strong><p>“Assign task to Shivem to build an HTML page.”</p>
 <strong>Set a due date and priority</strong><p>“Assign task design review to Priya tomorrow high priority.”</p>
 <strong>Delete by name</strong><p>Say “Shruti ka stop development task delete karo” or “Delete Shruti stop development task”. If several tasks match, say the full title. Select Undo to restore a deleted task.</p>
 <button className="primary" disabled={!ready||busy} onClick={()=>{modal();speak()}}><FiMic/>Start speaking</button></div>
 :mode==='Delete'?<><p>This will permanently delete “{task.title}”.</p><div className="actions"><button onClick={()=>modal()}>Cancel</button><button className="primary danger" disabled={busy} onClick={()=>save('DELETE',{id:task.id})}>Delete task</button></div></>
 :mode==='Team'?<Team data={team} tasks={tasks} manager={user.name} action={teamAction} warn={warn} busy={busy} select={p=>{view(false);reset();show(p);modal()}}
 share={async(t,m)=>{
  const saved=await save('PUT',{...t,person:m.name,linkMember:true})
  if(saved?.memberId===m.id)notify(m.active?'Shared with '+m.name+'.':m.name+' will see this task after accepting the invitation.')
 }}/>
 :mode==='Alerts'?<Notifications data={team} action={teamAction} busy={busy}/>
 :mode==='Filter'?<><label>Assignee<select {...field('person')}><option value="">Everyone</option>{people.map(p=><option key={p}>{p}</option>)}</select></label><label>Priority<select {...field('priority')}><option value="">Any priority</option>{priorities.map(p=><option key={p}>{p}</option>)}</select></label><div className="actions"><button onClick={()=>{reset();modal()}}>Reset</button><button className="primary" onClick={()=>{show(task.person);filterBy(task.priority);modal()}}>Apply filters</button></div></>
 :<form onSubmit={e=>{
 e.preventDefault()
 if(!task.title.trim()||!task.person.trim())return warn('Enter a task and an assignee.')
 save('PUT',{...task,date:task.date||'',person:task.person.trim(),title:task.title.trim()})
 }}>
 <label>Task name<input required maxLength="160" {...field('title')}/></label>
 <label>Assignee<input required list="people" maxLength="60" placeholder="Enter or select a name" {...field('person')} {...nameInput(warn)}/></label><datalist id="people">{people.map(p=><option key={p}>{p}</option>)}</datalist>
 {!task.memberId&&team.members.length>0&&<label>Share with a team member
  <select value={task.linkMember?team.members.find(m=>m.name===task.person)?.id||'':''} onChange={e=>{
   const member=team.members.find(m=>m.id===e.target.value)
   draft({...task,person:member?.name||task.person,linkMember:!!member})
  }}>
   <option value="">Keep private</option>
   {team.members.map(m=><option key={m.id} value={m.id}>{m.name} · {m.email}</option>)}
  </select>
 </label>}
 {task.memberId&&team.emailMode==='live'&&<button type="button" className="textButton" disabled={busy} onClick={async()=>{if(await teamAction('sendTask',{id:task.id}))modal('Alerts')}}>Resend saved task email to {team.members.find(m=>m.id===task.memberId)?.email}</button>}
 <label>Due date<input type="date" {...field('date')}/></label>
 <div className="row"><label>Priority<select {...field('priority')}>{priorities.map(p=><option key={p}>{p}</option>)}</select></label><label>Status<select {...field('status')}>{statuses.map(p=><option key={p}>{p}</option>)}</select></label></div>
 <div className="actions"><button type="button" onClick={()=>modal()}>Cancel</button><button className="primary" disabled={!ready||busy}>Save changes</button></div></form>}
 </Modal>}
 </>
}
createRoot(document.getElementById('root')).render(<Account Dashboard={App} Waves={Waves}/>)
