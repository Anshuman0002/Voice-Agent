import {randomBytes,randomUUID} from 'node:crypto'
import {compactName,validName} from './src/names.mjs'

const token=()=>randomBytes(24).toString('hex')
const reject=status=>{throw Object.assign(new Error(),{status})}
const day=86400000
const statuses=['To do','Accepted','In progress','Completed']
const lower=s=>s.trim().replace(/ +/g,' ').toLowerCase()
const empty=()=>({members:[],joined:[],events:[]})

export function workspace(db,config){
 db.exec("CREATE TABLE IF NOT EXISTS teams (id TEXT PRIMARY KEY REFERENCES users(id), content TEXT NOT NULL)")
 const get=id=>{
  const row=db.prepare('SELECT name,tasks FROM users WHERE id=?').get(id)
  if(!row)reject(404)
  const data=db.prepare('SELECT content FROM teams WHERE id=?').get(id)
  return {...(data?JSON.parse(data.content):empty()),id,name:row.name,tasks:JSON.parse(row.tasks)}
 }
 const put=space=>{
  const {members,joined,events,id,tasks}=space
  db.prepare('INSERT OR REPLACE INTO teams(id,content) VALUES (?,?)').run(id,JSON.stringify({members,joined,events}))
  db.prepare('UPDATE users SET tasks=? WHERE id=?').run(JSON.stringify(tasks),id)
 }
 const base=()=>(config.appUrl||'http://localhost:5173').replace(/\/$/,'')
 const live=()=>!!(config.apiKey&&config.from&&config.appUrl)
 const link=(s,m)=>base()+'/#join='+s.id+'.'+m.code
 const note=(s,recipient,message)=>{
  const event={id:randomUUID(),recipient,message,at:Date.now(),read:false}
  s.events.unshift(event)
  s.events.length=Math.min(500,s.events.length)
  return event
 }
 const mail=(s,m,subject,text)=>{
  const event=note(s,s.id,subject+' · '+m.name)
  event.mail={to:m.email,subject,text,state:live()?'queued':'preview'}
  return {owner:s.id,event}
 }
 async function deliver(job){
  if(!job||!live())return
  const {event,owner}=job
  const {to,subject,text}=event.mail
  let state='failed'
  try{
   const result=await (config.transport||fetch)('https://api.resend.com/emails',{
    method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+config.apiKey,'Idempotency-Key':event.id},
    body:JSON.stringify({from:config.from,to:[to],subject,text}),signal:AbortSignal.timeout(8000)
   })
   if(result.ok)state='sent'
  }catch{}
  const fresh=get(owner)
  const saved=fresh.events.find(e=>e.id===event.id)
  if(saved?.mail){saved.mail.state=state;put(fresh)}
 }
 function assignmentMail(s,member,{title,priority,date}){
  const text='Hi '+member.name+',\n\n'+s.name+' assigned you a task.\n\n'+title+'\nPriority: '+priority+'\nDue: '+(date||'No due date')+'\n\n'+(member.code?'Sign in with '+member.email+' and accept your invitation:\n'+link(s,member):'Open your dashboard:\n'+base()+'/#inbox')
  return mail(s,member,'New task from '+s.name,text)
 }
 function dashboard(s,user){
  const invitations=[]
  if(db.prepare('SELECT verified FROM users WHERE id=?').get(user.id)?.verified==='yes'){
   const rows=db.prepare("SELECT t.id, u.name, j.value AS member FROM teams t JOIN users u ON u.id=t.id, json_each(t.content,'$.members') j WHERE json_extract(j.value,'$.email')=? AND json_extract(j.value,'$.code') IS NOT NULL")
   for(const row of rows.iterate(user.email)){
    const m=JSON.parse(row.member)
    if(!m.userId&&m.expires>Date.now())invitations.push({manager:row.name,invite:row.id+'.'+m.code})
   }
  }
  const received=[],alerts=[],joinedTeams=[]
  for(const owner of [s.id,...s.joined]){
   const team=owner===s.id?s:get(owner)
   const member=team.members.find(m=>m.userId===s.id)
   if(owner!==s.id&&!member)continue
   if(member)joinedTeams.push({owner,manager:team.name,name:member.name})
   if(member)for(const task of team.tasks){
    if(task.memberId===member.id)received.push({...task,owner,manager:team.name})
   }
   for(const e of team.events)if(e.recipient===s.id)alerts.push({...e,owner})
  }
  const members=s.members.map(m=>({id:m.id,name:m.name,email:m.email,active:!!m.userId,
   link:m.code?link(s,m):null,expires:m.expires}))
  return {invitations,joinedCount:joinedTeams.length,joinedTeams,members,received,alerts:alerts.sort((a,b)=>b.at-a.at),emailMode:live()?'live':'preview'}
 }
 function run(user,method,action,b){
  const s=get(user.id)
  if(action==='dashboard'&&method==='GET')return {data:dashboard(s,user)}
  if(action){
   if(method!=='POST')reject(405)
   if(action==='sendTask'){
    const task=s.tasks.find(t=>t.id===b.id)
    const member=s.members.find(m=>m.id===task?.memberId)
    if(!member)reject(404)
    if(!live())reject(503)
    if(member.code&&member.expires<=Date.now())reject(410)
    if(s.events.filter(e=>e.mail&&e.at>Date.now()-3600000).length>=50)reject(429)
    const job=assignmentMail(s,member,task)
    put(s)
    return {data:{ok:true},job}
   }
   if(action==='invite'){
    const name=typeof b.name==='string'?b.name.trim().replace(/ +/g,' '):''
    const email=typeof b.email==='string'?lower(b.email):''
    if(!validName(name)||! /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)||email.length>254||email===user.email)reject(422)
    let m=s.members.find(m=>b.replaceId?m.id===b.replaceId:m.email===email)
    if(b.replaceId&&(!m||s.members.some(x=>x!==m&&x.email===email)))reject(409)
    if(m?.userId||s.members.some(x=>x!==m&&lower(x.name)===lower(name)))reject(409)
    if(m&&lower(m.name)!==lower(name))reject(409)
    if(s.events.filter(e=>e.mail&&e.at>Date.now()-3600000).length>=50)reject(429)
    if(!m){m={id:randomUUID(),name,email};s.members.push(m)}
    const ids=b.shareIds??[]
    if(!Array.isArray(ids))reject(422)
    for(const id of ids){
     const task=s.tasks.find(t=>t.id===id)
     if(!task||task.memberId||![compactName(name),lower(name).split(' ')[0]].includes(compactName(task.person)))reject(409)
     task.memberId=m.id
     task.person=m.name
    }
    m.email=email; m.code=token();m.expires=Date.now()+7*day
    const job=mail(s,m,'Team invitation from '+s.name,'Hi '+name+',\n\n'+s.name+' invited you to Bolo. Sign in or sign up with '+email+' and accept this invitation within 7 days.\n\n'+link(s,m))
    put(s)
    return {data:{ok:true},job}
   }
   if(action==='join'){
    const [owner,code,...extra]=String(b.invite||'').split('.')
    if(!/^[a-f0-9]{64}$/.test(owner)||extra.length||!code||owner===s.id)reject(403)
    const team=get(owner)
    const m=team.members.find(x=>x.email===user.email&&x.code===code&&x.expires>Date.now())
    if(!m||m.userId){
     if(team.members.some(x=>x.code===code&&x.expires>Date.now()))reject(403)
     reject(410)
    }
    m.userId=s.id;delete m.code
    s.joined=[...new Set([...s.joined,owner])]
    note(team,owner,m.name+' joined your team.')
    note(team,s.id,'You joined '+team.name+'’s team.')
    put(team);put(s)
    return {data:{ok:true}}
   }
   if(action==='read'){
    for(const owner of [s.id,...s.joined]){
     const team=owner===s.id?s:get(owner)
     for(const event of team.events)if(event.recipient===s.id)event.read=true
     put(team)
    }
    return {data:{ok:true}}
   }
   if(action==='status'){
    if(!s.joined.includes(b.owner))reject(403)
    const team=get(b.owner)
    const m=team.members.find(x=>x.userId===s.id)
    const task=team.tasks.find(t=>t.id===b.id&&t.memberId===m?.id)
    if(!m||!task)reject(403)
    if(!statuses.includes(b.status))reject(422)
    if(task.status!==b.status){
     task.status=b.status
     note(team,team.id,m.name+' updated “'+task.title+'” to '+task.status+'.')
     put(team)
    }
    return {data:{ok:true}}
   }
   reject(404)
  }
  if(method==='GET')return {data:s.tasks}
  const {id,title,person,date,status,priority}=b
  if(typeof id!=='string'||!/^[a-zA-Z0-9-]{1,64}$/.test(id))reject(422)
  const index=s.tasks.findIndex(t=>t.id===id)
  const old=s.tasks[index]
  let job
  if(method==='DELETE'){
   if(!old)reject(404)
   s.tasks.splice(index,1)
  }else if(method==='PUT'||method==='POST'){
   if(!validName(person)||typeof title!=='string'||!title.trim()||title.length>800||
    !statuses.includes(status)||!['High','Medium','Low'].includes(priority)||
    typeof date!=='string'||(date&&(!/^\d{4}-\d\d-\d\d$/.test(date)||isNaN(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)))reject(422)
   if((method==='POST')===!!old)reject(409)
   const task={id,title,person:person.trim(),date,status,priority}
   const similar=s.members.filter(m=>compactName(m.name)===compactName(person))
   const member=similar.find(m=>lower(m.name)===lower(person))||(similar.length===1?similar[0]:null)
   if(b.linkMember===true&&!member)reject(409)
   // Editing an old private task does not share it until the manager explicitly links it.
   if(member&&(!old||old.memberId||b.linkMember===true)){
    task.memberId=member.id
    task.person=member.name
    if(old?.memberId!==member.id){
     if(member.userId)note(s,member.userId,s.name+' assigned you “'+title+'”.')
     job=assignmentMail(s,member,task)
    }else if(member.userId&&JSON.stringify(task)!==JSON.stringify(old))note(s,member.userId,s.name+' updated “'+title+'”.')
   }
   if(old)s.tasks[index]=task
   else s.tasks.unshift(task)
  }else reject(405)
  if(old?.memberId&&(method==='DELETE'||s.tasks[index]?.memberId!==old.memberId)){
   const prior=s.members.find(m=>m.id===old.memberId)
   if(prior?.userId)note(s,prior.userId,'“'+old.title+'” was removed from your assignments.')
  }
  put(s)
  return {data:s.tasks,job}
 }
 return (user,method,action,b)=>{
  db.exec('BEGIN IMMEDIATE')
  let result
  try{result=run(user,method,action,b);db.exec('COMMIT')}
  catch(e){db.exec('ROLLBACK');throw e}
  if(result.job&&live())deliver(result.job).catch(()=>console.error('Email status update failed'))
  return result.data
 }
}
