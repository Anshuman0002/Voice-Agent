import {randomBytes,randomInt,scryptSync,timingSafeEqual} from 'node:crypto'
import {validName} from './src/names.mjs'
const fail=status=>{throw Object.assign(new Error(),{status})}
const token=()=>randomBytes(32).toString('hex')
const validEmail=email=>typeof email==='string'&&email.length<=254&&/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)
const hash=(password,salt)=>scryptSync(password,salt,64)
export function identity(db,cfg){
 const columns=db.prepare('PRAGMA table_info(users)').all()
 for(const field of ['verified','google_sub','google_only'])if(!columns.some(c=>c.name===field))db.exec('ALTER TABLE users ADD COLUMN '+field+' TEXT')
 db.exec('CREATE UNIQUE INDEX IF NOT EXISTS google_identity ON users(google_sub)')
 const lookup=email=>db.prepare('SELECT * FROM users WHERE email=?').get(email)
 const challenges=new Map(),links=new Map(),limits=new Map()
 function promptPassword(email,sub,existing){
  for(const [id,item] of links)if(item.until<=Date.now())links.delete(id)
  const link=token()
  links.set(link,{email,sub,existing,until:Date.now()+300000,tries:0})
  return {link,email,existing}
 }
 const googleReady=()=>!!(cfg.googleId&&cfg.googleSecret&&cfg.appUrl)
 const account=({id,email,name})=>({id,email,name})
 function limit(key,max,period){
  const now=Date.now()
  for(const [k,v] of limits)if(v.until<=now)limits.delete(k)
  const entry=limits.get(key)||{count:0,until:now+period}
  limits.set(key,entry)
  if(++entry.count>max)fail(429)
 }
 async function send(email,code){
  try{
   if(cfg.sendCode)await cfg.sendCode(email,code)
   else{
    const result=await (cfg.transport||fetch)('https://api.resend.com/emails',{
     method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+cfg.apiKey},
     body:JSON.stringify({from:cfg.from,to:[email],subject:'Verify your Bolo email',text:'Your Bolo verification code is '+code+'. It expires in 10 minutes. Do not share this code.'}),
     signal:AbortSignal.timeout(8000),redirect:'error'
    })
    if(!result.ok)fail(502)
   }
  }catch{fail(502)}
 }
 async function challenge(row,signup){
  const {email}=row
  if(!cfg.sendCode&&!(cfg.apiKey&&cfg.from))fail(503)
  limit('otp:'+email,1,60000)
  limit('hour:'+email,5,3600000)
  const code=String(randomInt(100000,1000000)),key=token()
  await send(email,code)
  for(const [id,v] of challenges)if(v.row.email===email||v.until<=Date.now())challenges.delete(id)
  challenges.set(key,{row,signup,code,until:Date.now()+600000,tries:0})
  return {challenge:key,email}
 }
 function insert(row,sub=null){
  if(!db.prepare('INSERT OR IGNORE INTO users(id,email,name,salt,hash,verified,google_sub) VALUES (?,?,?,?,?,?,?)').run(row.id,row.email,row.name,row.salt,row.hash,'yes',sub).changes)fail(409)
 }
 async function google(code){
  if(!googleReady())fail(503)
  if(typeof code!=='string'||!code||code.length>4096)fail(422)
  const request=cfg.googleFetch||fetch
  const opts={redirect:'error',signal:AbortSignal.timeout(10000)}
  let profile
  try{
   const result=await request('https://oauth2.googleapis.com/token',{...opts,method:'POST',body:new URLSearchParams({
    code,client_id:cfg.googleId,client_secret:cfg.googleSecret,redirect_uri:new URL(cfg.appUrl).origin,grant_type:'authorization_code'
   })})
   if(!result.ok)fail(401)
   const access=(await result.json()).access_token
   if(typeof access!=='string'||!access)fail(401)
   const info=await request('https://openidconnect.googleapis.com/v1/userinfo',{...opts,headers:{Authorization:'Bearer '+access}})
   if(!info.ok)fail(401)
   profile=await info.json()
  }catch{fail(401)}
  if(!validEmail(profile?.email)||profile.email_verified!==true||typeof profile.sub!=='string'||!profile.sub)fail(401)
  const email=profile.email.toLowerCase(),sub=profile.sub
  if(!email.endsWith('@gmail.com')&&!profile.hd)fail(403)
  const row=lookup(email)
  if(row){
   if(row.verified!=='yes')return promptPassword(email,sub,true)
   if(row.google_sub&&row.google_sub!==sub)fail(403)
   if(!row.google_sub)db.prepare('UPDATE users SET google_sub=? WHERE id=?').run(sub,row.id)
   return row.google_only?promptPassword(email,sub,false):account(row)
  }
  const name=validName(profile.name)?profile.name:'Bolo User'
  const fresh={id:token(),email,name,salt:token(),hash:randomBytes(64)}
  insert(fresh,sub)
  db.prepare("UPDATE users SET google_only='yes' WHERE id=?").run(fresh.id)
  return promptPassword(email,sub,false)
 }
 return async (action,b,req)=>{
  if(action==='options')return {googleId:googleReady()?cfg.googleId:null}
  if(action==='google'){
   if(req.headers['x-bolo-oauth']!=='popup'||!cfg.appUrl||req.headers.origin!==new URL(cfg.appUrl).origin)fail(403)
   return google(b.code)
  }
  if(action==='link'){
   const proof=links.get(b.link)
   if(!proof||proof.until<=Date.now())fail(410)
   const {email,sub,existing}=proof
   const row=lookup(email),password=b.password
   if(!row||(row.google_sub&&row.google_sub!==sub))fail(403)
   if(existing){
    limit('login:'+email,15,300000)
    if(typeof password!=='string'||Buffer.byteLength(password)>72||!timingSafeEqual(row.hash,hash(password,row.salt))){
     if(++proof.tries>=5){links.delete(b.link);fail(410)}
     fail(401)
    }
    db.prepare("UPDATE users SET verified='yes', google_sub=? WHERE id=?").run(sub,row.id)
   }else if(b.skip!==true){
    if(!row.google_only||row.google_sub!==sub)fail(409)
    if(typeof password!=='string'||[...password].length<8||Buffer.byteLength(password)>72||password.includes('\0'))fail(422)
    const salt=token()
    db.prepare('UPDATE users SET salt=?,hash=?,google_only=NULL WHERE id=?').run(salt,hash(password,salt),row.id)
   }
   links.delete(b.link)
   return account(row)
  }
  if(action==='verify'||action==='resend'){
   const data=challenges.get(b.challenge)
   if(!data||data.until<=Date.now())fail(410)
   if(action==='resend')return challenge(data.row,data.signup)
   if(typeof b.code!=='string'||!/^\d{6}$/.test(b.code)||!timingSafeEqual(Buffer.from(data.code),Buffer.from(b.code))){
    if(++data.tries>=5){challenges.delete(b.challenge);fail(410)}
    fail(401)
   }
   challenges.delete(b.challenge)
   if(data.signup)insert(data.row)
   else db.prepare("UPDATE users SET verified='yes' WHERE id=?").run(data.row.id)
   return account(data.row)
  }
  if(!['signup','login'].includes(action))fail(405)
  const email=typeof b.email==='string'?b.email.trim().toLowerCase():''
  const name=typeof b.name==='string'?b.name.trim():''
  const password=b.password
  if(!validEmail(email)||typeof password!=='string'||Buffer.byteLength(password)>72||password.includes('\0'))fail(422)
  const row=lookup(email)
  if(action==='signup'){
   if(!validName(name)||[...password].length<8)fail(422)
   if(row)fail(409)
   const salt=token()
   return challenge({id:token(),email,name,salt,hash:hash(password,salt)},true)
  }
  limit('login:'+email,15,300000)
  if(!row||!timingSafeEqual(row.hash,hash(password,row.salt)))fail(401)
  return account(row)
 }
}
