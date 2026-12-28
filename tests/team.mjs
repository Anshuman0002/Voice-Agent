import assert from 'node:assert/strict'
import {createBolo} from '../server.mjs'
import {randomUUID} from 'node:crypto'
import {parse} from '../src/commands.mjs'

import {sendCode,readCode} from './mailbox.mjs'
async function run(live){
 const deliveries=[]
 const config=live?{from:'Bolo <test@example.com>',apiKey:'test',appUrl:'https://example.com',transport:async(url,opts)=>{
   deliveries.push({url,opts,body:JSON.parse(opts.body)})
   return {ok:deliveries.length<3}
 }}:{}
 const server=createBolo(':memory:',{...config,sendCode})
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const base=process.env.BOLO_TEST_API||'http://127.0.0.1:'+server.address().port+'/api.php'
 const suffix=randomUUID()+'@example.invalid'
 async function signup(name){
  const email=name.toLowerCase()+'-'+suffix
  let response=await fetch(base+'?auth=signup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,email,password:randomUUID()})})
  assert.equal(response.status,200)
  const pending=await response.json()
  response=await fetch(base+'?auth=verify',{method:'POST',headers:{cookie:response.headers.getSetCookie().at(-1)?.split(';')[0]||'','Content-Type':'application/json'},body:JSON.stringify({challenge:pending.challenge,code:readCode(email)})})
  assert.equal(response.status,200)
  const cookie=response.headers.getSetCookie().at(-1).split(';')[0]
  const user=await response.json()
  async function call(action='',data,expected=200,method=data?'POST':'GET'){
   const r=await fetch(base+(action?'?team='+action:''),{method,headers:{cookie,'X-Bolo-User':user.id,'Content-Type':'application/json'},body:JSON.stringify(data)})
   assert.equal(r.status,expected,action+' '+method+' '+name)
   return r.json()
  }
  return {...user,call,dash:()=>call('dashboard')}
 }
 try{
  const manager=await signup('Anshuman'),employee=await signup('Shivem'),other=await signup('Arnav')
  const original={...parse('Assign task to Shivem write report').task,id:'private'}
  await manager.call('',original)
  const profile={name:'Shivem Sharma',email:employee.email}
  await manager.call('invite',profile)
  const first=await manager.dash()
  assert.equal(first.emailMode,live?'live':'preview')
  assert.equal(first.alerts[0].mail.to,employee.email)
  const invite=first.members[0].link.split('#join=')[1]
  assert.equal((await employee.dash()).invitations[0].invite,invite)
  assert.deepEqual((await other.dash()).invitations,[])
  await other.call('join',{invite},403)
  await manager.call('invite',{...profile,email:other.email},409)
  await employee.call('join',{invite})
  assert.deepEqual((await employee.dash()).invitations,[])
  assert.equal((await employee.dash()).joinedTeams[0].name,profile.name)
  await employee.call('join',{invite},410)
  assert.equal((await employee.dash()).received.length,0)
  assert((await manager.dash()).members[0].active)
  const task={...parse('Assign task to Shivem Sharma to develop HTML page tomorrow high priority').task,id:'job'}
  await manager.call('',task)
  const view=await employee.dash()
  assert.equal(view.received.length,1)
  assert.equal(view.received[0].manager,'Anshuman')
  assert.equal(view.received[0].title,task.title)
  assert(view.alerts.some(e=>!e.read&&e.message.includes(task.title)))
  assert(!view.alerts.some(e=>e.mail))
  await employee.call('read',{})
  assert((await employee.dash()).alerts.every(e=>e.read))
  assert.equal((await other.dash()).received.length,0)
  const update={id:'job',owner:manager.id,status:'Completed'}
  await other.call('status',update,403)
  await employee.call('status',{...update,id:'private'},403)
  await employee.call('status',{...update,status:'Bogus'},422)
  for(const status of ['Accepted','In progress','Completed']){
   await employee.call('status',{...update,status,title:'changed'})
   const saved=(await manager.call())[0]
   assert.equal(saved.title,task.title)
   assert.equal(saved.status,status)
   assert((await manager.dash()).alerts[0].message.includes(status))
  }
  const notice=(await manager.dash()).alerts.find(e=>e.mail?.subject.startsWith('New task'))
  assert(notice.mail.text.includes(task.title))
  assert(notice.mail.text.includes('High'))
  assert.equal(notice.mail.state,live?'sent':'preview')
  await manager.call('',{...original,person:profile.name,linkMember:true},200,'PUT')
  assert.equal((await employee.dash()).received.length,2)
  if(live){
   assert.equal(deliveries.length,3)
   assert.equal(deliveries[0].url,'https://api.resend.com/emails')
   assert.equal(deliveries[0].opts.headers.Authorization,'Bearer test')
   assert(deliveries[0].body.text.includes(invite))
   assert.deepEqual(deliveries[1].body.to,[employee.email])
   assert.equal((await manager.dash()).alerts[0].mail.state,'failed')
  }
  await manager.call('sendTask',{id:'job'},live?200:503)
  if(live)assert.equal(deliveries[3].body.to[0],employee.email)
  await manager.call('',{...original,id:'earlier',person:'Other'})
  await manager.call('invite',{name:'Other',email:'wrong-'+suffix,shareIds:['earlier']})
  const incorrect=(await manager.dash()).members.find(m=>m.name==='Other')
  await manager.call('invite',{name:'Other',email:other.email,replaceId:incorrect.id})
  await other.call('join',{invite:incorrect.link.split('#join=')[1]},410)
  const corrected=(await manager.dash()).members.find(m=>m.name==='Other')
  await other.call('join',{invite:corrected.link.split('#join=')[1]})
  assert.deepEqual((await other.dash()).received.map(t=>t.id),['earlier'])
  await manager.call('invite',{name:'Other',email:'wrong-'+suffix,replaceId:incorrect.id},409)
  await manager.call('',{id:'job'},200,'DELETE')
  assert.equal((await employee.dash()).received.length,1)
  await employee.call('status',update,403)
  await manager.call('',{...original,id:'spacing',person:'ShivemSharma'})
  assert((await employee.dash()).received.some(t=>t.id==='spacing'))
  assert(!(await other.dash()).received.some(t=>t.id==='spacing'))
  console.log('Team, isolation, status, notifications, deletion and '+(live?'mock email delivery + failure':'email preview')+' passed')
 }finally{server.close()}
}
await run(false)
if(!process.env.BOLO_TEST_API)await run(true)
