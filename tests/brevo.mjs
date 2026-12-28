import assert from 'node:assert/strict'
import {createBolo} from '../server.mjs'
const requests=[]
const cfg={brevoKey:'mock-brevo',apiKey:'mock-resend',from:'sender@example.com',appUrl:'https://example.com',
 transport:async(url,opts)=>{
  requests.push({url,opts,body:JSON.parse(opts.body)})
  return {ok:requests.length!==4}
 }}
const server=createBolo(':memory:',cfg)
await new Promise(r=>server.listen(0,'127.0.0.1',r))
try{
 let cookie='',id=''
 async function post(query,data,status=200){
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/api.php'+query,{
   method:'POST',headers:{cookie,'Content-Type':'application/json','X-Bolo-User':id},body:JSON.stringify(data)
  })
  assert.equal(response.status,status)
  cookie=response.headers.get('set-cookie')?.split(';')[0]||cookie
  return response.json()
 }
 const user={name:'Manager',email:'manager@example.com',password:'example123'}
 const pending=await post('?auth=signup',user)
 const code=requests[0].body.textContent.match(/[0-9]{6}/)[0]
 assert(!pending.id)
 id=(await post('?auth=verify',{challenge:pending.challenge,code})).id
 const employee={name:'Shruti',email:'shruti@example.com'}
 await post('?team=invite',employee)
 await post('',{id:'one',person:employee.name,title:'Prepare report',priority:'High',date:'',status:'To do'})
 await post('?auth=signup',{...user,email:'failure@example.com'},502)
 assert.equal(requests.length,4)
 for(const {url,opts,body} of requests){
  assert.equal(url,'https://api.brevo.com/v3/smtp/email')
  assert.equal(opts.headers['api-key'],cfg.brevoKey)
  assert(!opts.headers.Authorization)
  assert.equal(body.sender.email,cfg.from)
  assert.equal(opts.redirect,'error')
 }
 assert.equal(requests[0].body.to[0].email,user.email)
 assert.equal(requests[1].body.to[0].email,employee.email)
 assert.match(requests[1].body.textContent,/#join=/)
 assert.equal(requests[2].body.to[0].email,employee.email)
 assert.match(requests[2].body.textContent,/Prepare report/)
 console.log('Simulated Brevo signup, verification, invitation, task email and rejection passed')
}finally{server.close()}
