import assert from 'node:assert/strict'
import {createBolo} from '../server.mjs'
import {sendCode,readCode} from './mailbox.mjs'
const server=createBolo(':memory:',{sendCode})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const base=process.env.BOLO_TEST_API||'http://127.0.0.1:'+server.address().port+'/api.php'
function client(){
 let cookie='',id=''
 return async function call(action,method='GET',body,status=200,override=id){
  const result=await fetch(base+(action?'?auth='+action:''),{method,headers:{cookie,'X-Bolo-User':override,'Content-Type':'application/json'},body:JSON.stringify(body)})
  assert.equal(result.status,status,method+' '+action)
  if(result.headers.has('set-cookie')&&action!=='logout')cookie=result.headers.get('set-cookie').split(';')[0]
  const data=await result.json()
  if(data?.id)id=data.id
  return data
 }
}
try{
 const a=client(),b=client()
 const fields={name:'Test',email:'test@example.com',password:'testing123'}
 await a('','GET',undefined,401)
 await a('signup','POST',{...fields,password:'abc'},422)
 for(const name of ['123','Raj42','A@B','३४५','Anna 7','   ']){
  await a('signup','POST',{...fields,name},422)
 }
 const pending=await a('signup','POST',fields)
 assert(pending.challenge&&!pending.id)
 assert.equal(await a('session'),null)
 await a('','GET',undefined,401)
 await a('verify','POST',{challenge:pending.challenge,code:'000000'},401)
 await a('resend','POST',{challenge:pending.challenge},429)
 const proof={challenge:pending.challenge,code:readCode(fields.email)}
 const user=await a('verify','POST',proof)
 await a('verify','POST',proof,410)
 assert.deepEqual(Object.keys(user).sort(),['email','id','name'])
 assert.deepEqual(await a('session'),user)
 await b('signup','POST',{...fields,email:'TEST@example.com'},409)
 await b('login','POST',{...fields,password:'wrong'},401)
 const task={id:'1',person:'Shivem',title:'Develop HTML page',priority:'High',date:'',status:'To do'}
 await a('','POST',{...task,person:'123'},422)
 assert.deepEqual(await a('','POST',task),[task])
 await a('','PUT',{...task,person:'Shivem3'},422)
 assert.deepEqual(await a(''),[task])
 const second=await b('signup','POST',{...fields,email:'two@example.com'})
 await b('verify','POST',{challenge:second.challenge,code:readCode(second.email)})
 assert.deepEqual(await b(''),[])
 await b('','GET',undefined,401,user.id)
 await b('','DELETE',{id:'1'},404)
 await a('logout','POST',{})
 await a('','GET',undefined,401)
 await a('emailLink','POST',{email:fields.email},405)
 await a('redeem','POST',{},405)
 assert.equal(await a('session'),null)
 await a('login','POST',fields)
 assert.deepEqual(await a(''),[task])
 assert.deepEqual(await a('','DELETE',{id:'1'}),[])
 console.log('Signup, login, session, logout and account isolation passed')
}finally{server.close()}
