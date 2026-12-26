import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {scryptSync} from 'node:crypto'
import {identity} from '../identity.mjs'
import {createRequire} from 'node:module'
import {createBolo} from '../server.mjs'
const {JSDOM}=createRequire(import.meta.url)('jsdom')
const db=new DatabaseSync(':memory:')
db.exec("CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT UNIQUE,name TEXT,salt TEXT,hash BLOB,tasks TEXT DEFAULT '[]')")
const fields={email:'employee@gmail.com',name:'Employee',password:'password123'}
db.prepare("INSERT INTO users VALUES ('old',?,'Employee','salt',?,'[1]')").run(fields.email,scryptSync(fields.password,'salt',64))
const cfg={}
const auth=identity(db,cfg)
await assert.rejects(auth('login',{...fields,password:'wrong'}),{status:401})
assert.equal((await auth('login',fields)).id,'old')
assert.equal(db.prepare("SELECT verified FROM users WHERE id='old'").get().verified,null)
const profile={email:fields.email,sub:'google-one',name:'Employee',email_verified:true}
const origin='http://localhost:5173'
const request={headers:{origin,'x-bolo-oauth':'popup'}}
const google=()=>auth('google',{code:'test-code'},request)
let code
Object.assign(cfg,{appUrl:origin,googleId:'client',googleSecret:'secret',apiKey:'mock',from:'mock@example.com',
 transport:async(url,options)=>{
  assert.equal(url,'https://api.resend.com/emails')
  const message=JSON.parse(options.body)
  code=message.text.match(/[0-9]{6}/)[0]
  return {ok:true}
 },
 googleFetch:async(url,options)=>{
  if(url.endsWith('/token')){
   assert.equal(options.body.get('client_secret'),'secret')
   assert.equal(options.body.get('redirect_uri'),new URL(cfg.appUrl).origin)
   return Response.json({access_token:'mock-access'})
  }
  assert.equal(url,'https://openidconnect.googleapis.com/v1/userinfo')
  assert.equal(options.headers.Authorization,'Bearer mock-access')
  return Response.json(profile)
 }
})
await assert.rejects(auth('google',{code:'test-code'},{headers:{}}),{status:403})
const proof=await google()
assert(proof.existing)
await assert.rejects(auth('link',{link:proof.link,skip:true}),{status:401})
await assert.rejects(auth('link',{link:proof.link,password:'wrong'}),{status:401})
assert.equal((await auth('link',{link:proof.link,password:fields.password})).id,'old')
await assert.rejects(auth('link',{link:proof.link,password:fields.password}),{status:410})
assert.equal((await auth('login',fields)).id,'old')
assert.equal((await google()).id,'old')
const another={...fields,email:'another@example.com'}
const pending=await auth('signup',another)
assert(!JSON.stringify(pending).includes('"code"'))
assert.equal((await auth('verify',{...pending,code})).email,another.email)
assert.equal((await google()).id,'old')
assert.equal(db.prepare("SELECT tasks FROM users WHERE id='old'").get().tasks,'[1]')
profile.sub='google-two'
await assert.rejects(google(),{status:403})
profile.email='new@gmail.com'
profile.email_verified=false
await assert.rejects(google(),{status:401})
profile.email_verified=true
const first=await google()
assert.equal(first.existing,false)
const next=await auth('link',{link:first.link,password:fields.password})
assert.equal((await auth('login',{...fields,email:profile.email})).id,next.id)
assert.equal((await google()).id,next.id)
const clock=Date.now
try{
 let now=clock()
 Date.now=()=>now
 const p=await auth('signup',{...fields,email:'new@example.com'})
 now+=61000
 const replacement=await auth('resend',p)
 await assert.rejects(auth('verify',{...p,code}),{status:410})
 for(let i=1;i<=5;i++)await assert.rejects(auth('verify',{...replacement,code:'000000'}),{status:i===5?410:401})
 await assert.rejects(auth('verify',{...replacement,code}),{status:410})
 const stale=await auth('signup',{...fields,email:'stale@example.com'})
 now+=601000
 await assert.rejects(auth('verify',{...stale,code}),{status:410})
}finally{Date.now=clock;db.close()}
const server=createBolo(':memory:',cfg)
await new Promise(r=>server.listen(0,'127.0.0.1',r))
cfg.appUrl='http://127.0.0.1:'+server.address().port
let dom
try{
 let ready=false
 dom=await JSDOM.fromURL(cfg.appUrl,{runScripts:'dangerously',resources:'usable',pretendToBeVisual:true,beforeParse(w){
  let cookie=''
  w.fetch=async(url,options)=>{
   Object.assign(options.headers,{cookie,origin:cfg.appUrl})
   const r=await fetch(new URL(url,w.location.href),options)
   if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
   return r
  }
  w.google={accounts:{oauth2:{initCodeClient(opts){
   assert.equal(opts.scope,'openid email profile')
   ready=true
   return {requestCode:()=>opts.callback({code:'test-code'})}
  }}}}
 }})
 const get=s=>dom.window.document.querySelector(s)
 const until=async fn=>{for(let i=0;i<120&&!fn();i++)await new Promise(r=>setTimeout(r,40));assert(fn())}
 await until(()=>ready&&get('.googleLogin'))
 get('.googleLogin').click()
 await until(()=>get('[name=confirm]'))
 get('[name=password]').value=fields.password
 get('[name=confirm]').value=fields.password
 get('form .primary').click()
 await until(()=>get('.account'))
 get('.logout').click()
 await until(()=>get('[name=email]'))
 dom.window.TextEncoder=TextEncoder
 get('[name=email]').value=profile.email
 get('[name=password]').value=fields.password
 get('form .primary').click()
 await until(()=>get('.account'))
 assert.equal(get('.account').title,profile.email)
 get('.logout').click()
 await until(()=>get('[name=email]'))
 assert.equal(get('.emailLogin'),null)
 assert(get('.googleLogin'))
 console.log('OTP limits, expiry, resend, migration, simulated Google OAuth and login UI passed')
}finally{dom?.window.close();server.close()}
