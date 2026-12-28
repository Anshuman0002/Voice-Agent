import React,{useState} from 'react'
import {FiInbox,FiCheckCircle,FiClock,FiCalendar,FiCopy,FiUserPlus,FiMail,FiBell} from 'react-icons/fi'
import {compactName,nameInput,validName,nameError} from './names.mjs'
import {day} from './commands.mjs'


function CopyLink({link}){
 const [label,set]=useState('Copy link')
 return <button className="textButton" type="button" onClick={async()=>{
  try{await navigator.clipboard.writeText(link);set('Copied!');setTimeout(()=>set('Copy link'),2000)}
  catch{window.prompt('Copy this invitation link',link)}
 }}><FiCopy/>{label}</button>
}

export function ComposeEmail({member,tasks,manager}){
 if(!member)return null
 const assigned=tasks.filter(t=>t.memberId===member.id)
 if(!assigned.length&&member.active)return null
 const expired=!member.active&&(!member.link||member.expires<=Date.now())
 if(expired)return <small>Renew this invitation before emailing.</small>
 const destination=member.active?new URL('/#inbox',window.location.origin):new URL(member.link)
 const local=['localhost','127.0.0.1','[::1]'].includes(destination.hostname)
 const summary=assigned.map((t,i)=>(i+1)+'. '+t.title+'\n'+t.status+' | '+t.priority+' priority | '+(t.date?'Due '+t.date:'No due date')).join('\n\n')
 const subject=(assigned.length?'Bolo tasks from ':'Bolo invitation from ')+manager
 const body=['Hi '+member.name+',',assigned.length?'Here are your assignments from '+manager+':':manager+' invited you to join Bolo.',summary,
  'Sign in with '+member.email+(member.active?' and open Assigned to me.':' and accept your team invitation to see your tasks.'),
  local?'This link only works on the computer running Bolo.':'',destination.href].filter(Boolean).join('\n\n')
 function compose(){
  const params=new URLSearchParams({view:'cm',fs:'1',to:member.email,su:subject,body})
  window.open('https://mail.google.com/mail/?'+params,'_blank','noopener,noreferrer')
 }
 return <div className="compose"><button type="button" className="textButton" onClick={compose}><FiMail/>{assigned.length?'Email tasks in Gmail':'Invite via Gmail'}</button>
 <small>Review and send in Gmail. {local?'Local links work only on this computer.':''}</small></div>
}

function privateTasks(tasks,name){
 const full=name.trim().toLowerCase().replace(/ +/g,' ')
 return tasks.filter(t=>!t.memberId&&[compactName(full),full.split(' ')[0]].includes(compactName(t.person)))
}
export function Team({data,action,select,warn,busy,tasks,manager,share}){
 const [name,setName]=useState('')
 const [message,set]=useState('')
 const [editing,edit]=useState(null)
 const [address,addressSet]=useState('')
 async function invite(e){
  e.preventDefault()
  const form=e.currentTarget
  const payload=Object.fromEntries(new FormData(form))
  payload.shareIds=new FormData(form).getAll('shareIds')
  if(/@gmai\.com$/i.test(payload.email))return warn('Check the domain. Did you mean gmail.com?')
  if(editing)payload.replaceId=editing.id
  if(!validName(payload.name))return warn(nameError)
  if(await action('invite',payload)){
   form.reset()
   setName('')
   edit(null)
   addressSet(payload.email.trim().toLowerCase())
   set(data.emailMode==='preview'?'Invitation ready. Share the link below.':'Invitation created. Check Notifications for email status.')
  }
 }
 return <>
  <p>Invite a teammate by email. Use their name in voice commands to assign work.</p>
  <form key={editing?.id||'new'} className="invite" onSubmit={invite}>
   <label>Employee name<input required name="name" defaultValue={editing?.name} readOnly={!!editing} maxLength="60" placeholder="Shivem Sharma" {...nameInput(warn)} onChange={e=>setName(e.target.value)}/></label>
   <label>Employee email<input required name="email" defaultValue={editing?.email} type="email" placeholder="shivem@example.com"/></label>
   {!editing&&privateTasks(tasks,name).length>0&&<div className="shareList">
    <strong>Share existing tasks with this invitation</strong>
    <small>Only selected tasks will be visible after acceptance.</small>
    {privateTasks(tasks,name).map(t=><label key={t.id} className="share"><input type="checkbox" name="shareIds" value={t.id}/>{t.title}</label>)}
   </div>}
   <button className="primary" disabled={busy}><FiUserPlus/>{editing?'Update email and renew invite':'Invite employee'}</button>
   {editing&&<><small>The new address will receive access to assigned tasks after acceptance. The old link will expire.</small><button type="button" onClick={()=>edit(null)}>Cancel</button></>}
  </form>
  {message&&<p className="result" role="status">{message}</p>}
  {data.emailMode==='preview'&&<p className="previewNote">Automatic email is off. Open a draft below to send it from Gmail.</p>}
  <h3>Team members · {data.members.length}</h3>
  {data.members.map(m=><div className="teamRow" key={m.id}>
   <button className="personLink" onClick={()=>select(m.name)}><strong>{m.name}</strong><small>{m.email}</small></button>
   {m.active?<span className="joined">Joined</span>:<div>{m.expires>Date.now()?<CopyLink link={m.link}/>:<small>Expired</small>}
    <button disabled={busy} className="textButton" onClick={async()=>{
     if(await action('invite',{name:m.name,email:m.email})){addressSet(m.email);set('New link created. The previous link has expired.')}
    }}>Renew invite</button>
    <button className="textButton" onClick={()=>{edit(m);set('');warn('');requestAnimationFrame(()=>document.querySelector('.invite [name=email]')?.focus())}}>Edit email</button></div>}
   {m.email===address&&m.link&&<input aria-label="Invitation link" readOnly value={m.link} onFocus={e=>e.target.select()}/>}
   <div className="shareList">
    <strong>{m.active?'Shared tasks':'Waiting for acceptance'} · {tasks.filter(t=>t.memberId===m.id).length}</strong>
    {tasks.filter(t=>t.memberId===m.id).map(t=><small key={t.id}>{t.title} · {t.status}</small>)}
    {privateTasks(tasks,m.name).map(t=><div key={t.id} className="shareRow">
     <span>{t.title}<small>Private · Only you can see this</small></span>
     <button className="textButton" disabled={busy} onClick={()=>share(t,m)}>Share task</button>
    </div>)}
    {tasks.some(t=>!t.memberId)&&<details>
     <summary className="textButton">Choose any private task</summary>
     <small>Reassign and share with {m.name} ({m.email})</small>
     {tasks.filter(t=>!t.memberId).map(t=><div key={t.id} className="shareRow">
      <span>{t.title}<small>Currently assigned to {t.person}</small></span>
      <button className="textButton" disabled={busy} onClick={()=>share(t,m)}>Share with {m.name}</button>
     </div>)}
    </details>}
   </div>
   <ComposeEmail member={m} tasks={tasks} manager={manager}/>
  </div>)}
 </>
}

export function Notifications({data,action,busy}){
 return <>
  {!!data.alerts.length&&<button className="textButton" disabled={busy} onClick={()=>action('read',{})}>Mark all as read</button>}
  {!data.alerts.length&&<div className="empty"><FiBell/><p>New assignments and status changes will appear here.</p></div>}
  {data.alerts.map(a=><article className={'alertItem '+(a.read?'':'unread')} key={a.id}>
   <strong>{a.message}</strong>
   <small>{new Date(a.at).toLocaleString('en-IN')}</small>
   {a.mail&&<details><summary><FiMail/>Email · {({preview:'Preview only',queued:'Queued',failed:'Delivery failed',sent:'Accepted by provider'})[a.mail.state]}</summary>
    <small>To {a.mail.to}</small><p>{a.mail.text}</p>
   </details>}
  </article>)}
 </>
}

export function Employee({user,data,action,busy,invite,clearInvite}){
 const [filter,set]=useState('All')
 const [link,change]=useState(invite||'')
 const [message,show]=useState('')
 const tasks=data.received
 const done=tasks.filter(t=>t.status==='Completed').length
 const active=tasks.filter(t=>['In progress','Accepted'].includes(t.status)).length
 const filtered=tasks.filter(t=>filter==='All'||(filter==='Active'?['Accepted','In progress'].includes(t.status):t.status===filter))
 async function accept(inviteCode){
  if(await action('join',{invite:inviteCode})){
   clearInvite();change('');set('All');show('You joined the team.')
  }
 }
 function join(e){
  e.preventDefault()
  accept((invite||link).trim().split('#join=').pop())
 }
 return <div className="employee">
  <section className="overview">
   <div><div className="eyebrow"><span/> EMPLOYEE DASHBOARD</div>
    <h1>Welcome, {user.name.split(' ')[0]}</h1>
    <p>{tasks.length?done+' of '+tasks.length+' assignments completed':data.joinedCount?'Team joined. No tasks are linked to this account yet.':'Join a team to receive your first assignment.'}</p>
    {data.joinedTeams?.map(t=><p key={t.owner}>Manager: {t.manager} · Assigned name: {t.name}</p>)}
   </div>
   <div className="completion" style={{'--done':(tasks.length?done/tasks.length*100:0)+'%'}}><strong>{tasks.length?Math.round(done/tasks.length*100):0}%</strong></div>
  </section>
  {data.invitations?.filter(i=>i.invite!==invite).map(i=><div className="join shareRow" key={i.invite}>
   <strong>{i.manager} invited you to join their team.</strong>
   <button className="primary" disabled={busy} onClick={()=>accept(i.invite)}>Accept invitation</button>
  </div>)}
  <details className="join" open={!!invite||(!tasks.length&&!data.joinedCount&&!data.invitations?.length)}>
   <summary><FiUserPlus/>Join a team</summary>
   <form onSubmit={join}><label>Invitation link<input type="text" placeholder="Paste the invitation from your manager" value={invite||link} readOnly={!!invite} required onChange={e=>change(e.target.value)}/></label>
   <button className="primary" disabled={busy}>Accept invitation</button></form>
   <small>Use the invited email address. You are signed in as {user.email}.</small>
  </details>
  {message&&<p role="status" className="result">{message}</p>}
  <div className="heading"><h2>Assigned to me</h2><b>{tasks.length}</b></div>
  <section className="panel">
   <div className="tools tabs">{[['All',tasks.length],['To do',tasks.length-active-done],['Active',active],['Completed',done]].map(([key,count])=>
    <button key={key} className={filter===key?'selected':''} onClick={()=>set(key)}>{key} · {count}</button>)}</div>
   {!filtered.length&&<div className="empty"><FiInbox/><h3>No assignments here</h3><p>New tasks will appear automatically.</p></div>}
   {filtered.map(t=><article className="received" key={t.owner+t.id}>
    <div><h3>{t.title}</h3><div className="metadata"><span>From {t.manager}</span>
     <span className={t.date&&t.date<day()&&t.status!=='Completed'?'High':''}><FiCalendar/>{t.date||'No due date'}</span>
     <span className={t.priority}>{t.priority} priority</span></div></div>
    <span className={'status s'+['To do','In progress','Completed','Accepted'].indexOf(t.status)}>{t.status}</span>
    <button className={t.status==='Completed'?'secondary':'primary'} disabled={busy} onClick={async()=>{
     const status=({'To do':'Accepted',Accepted:'In progress','In progress':'Completed',Completed:'In progress'})[t.status]
     if(await action('status',{id:t.id,owner:t.owner,status}))show('Status updated. Your manager has been notified.')
    }}>{t.status==='In progress'?<FiCheckCircle/>:<FiClock/>}{({'To do':'Accept task',Accepted:'Start task','In progress':'Complete',Completed:'Reopen'})[t.status]}</button>
   </article>)}
  </section>
 </div>
}
