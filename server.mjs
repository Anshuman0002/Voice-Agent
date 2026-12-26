import {createServer} from 'node:http'
import {validName} from './src/names.mjs'
import {readFile} from 'node:fs/promises'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
const derive=promisify(scrypt)
const token=()=>randomBytes(32).toString('hex')
const types={'/':'text/html','/app.js':'text/javascript','/app.css':'text/css'}
function fail(status){throw Object.assign(new Error(),{status})}
async function json(req){
 if(req.headers['content-type']!=='application/json')fail(415)
 let data=''
 req.setEncoding('utf8')
 for await(const chunk of req){data+=chunk;if(data.length>8192)fail(413)}
 try{return JSON.parse(data)||{}}catch{fail(400)}
}
export function createBolo(file){
 const db=new DatabaseSync(file)
 db.exec('CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE,name TEXT,salt TEXT,hash BLOB,tasks TEXT DEFAULT "[]")'.replace('"[]"',"'[]'"))
 const sessions=new Map()
 const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('X-Frame-Options','DENY')
  const send=data=>res.end(JSON.stringify(data))
  try{
   const url=new URL(req.url,'http://localhost')
   if(Object.hasOwn(types,url.pathname)){
    const content=await readFile('public'+(url.pathname==='/'?'/index.html':url.pathname))
    res.setHeader('Content-Type',types[url.pathname]+'; charset=utf-8')
    return res.end(content)
   }
   res.setHeader('Content-Type','application/json')
   if(url.pathname!=='/api.php')fail(404)
   const method=req.method,action=url.searchParams.get('auth')
   const body=method==='GET'?{}:await json(req)
   const sid=req.headers.cookie?.match(/(?:^|;\s*)bolo_node=([0-9a-f]{64})(?:;|$)/)?.[1]
   for(const [key,s] of sessions)if(s.until<Date.now())sessions.delete(key)
   const user=sessions.get(sid)?.user
   const cookie=value=>res.setHeader('Set-Cookie','bolo_node='+value+'; Path=/; HttpOnly; SameSite=Strict'+(value?'':'; Max-Age=0'))
   if(action==='session'&&method==='GET')return send(user||null)
   if(action==='logout'&&method==='POST'){
    sessions.delete(sid);cookie('');return send(null)
   }
   if(action){
    if(method!=='POST'||!['signup','login'].includes(action))fail(405)
    const email=typeof body.email==='string'?body.email.trim().toLowerCase():''
    const name=typeof body.name==='string'?body.name.trim():''
    const password=body.password
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||typeof password!=='string'||Buffer.byteLength(password)>72||password.includes('\0'))fail(422)
    let row=db.prepare('SELECT * FROM users WHERE email=?').get(email)
    const salt=row?.salt||token()
    const hash=await derive(password,salt,64)
    if(action==='signup'){
     if(!validName(name)||[...password].length<8)fail(422)
     row={id:token(),email,name}
     if(!db.prepare('INSERT OR IGNORE INTO users(id,email,name,salt,hash) VALUES (?,?,?,?,?)').run(row.id,email,name,salt,hash).changes)fail(409)
    }else if(!row||!timingSafeEqual(row.hash,hash))fail(401)
    const account={id:row.id,email,name:row.name}
    const key=token()
    sessions.delete(sid)
    sessions.set(key,{user:account,until:Date.now()+86400000})
    cookie(key)
    return send(account)
   }
   if(!user||req.headers['x-bolo-user']!==user.id)fail(401)
   const tasks=JSON.parse(db.prepare('SELECT tasks FROM users WHERE id=?').get(user.id).tasks)
   if(method==='GET')return send(tasks)
   const {id,title,person,date,status,priority}=body
   if(typeof id!=='string'||!/^[a-zA-Z0-9-]{1,64}$/.test(id))fail(422)
   const index=tasks.findIndex(t=>t.id===id)
   if(method==='DELETE'){
    if(index<0)fail(404)
    tasks.splice(index,1)
   }else if(method==='PUT'||method==='POST'){
    if(!validName(person)||typeof title!=='string'||!title.trim()||title.length>800||
     !['To do','In progress','Completed'].includes(status)||!['High','Medium','Low'].includes(priority)||
     typeof date!=='string'||(date&&(!/^\d{4}-\d\d-\d\d$/.test(date)||isNaN(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)))fail(422)
    const task={id,title,person:person.trim(),date,status,priority}
    if(method==='POST'&&index===-1)tasks.unshift(task)
    else if(method==='PUT'&&index>=0)tasks[index]=task
    else fail(409)
   }else fail(405)
   db.prepare('UPDATE users SET tasks=? WHERE id=?').run(JSON.stringify(tasks),user.id)
   send(tasks)
  }catch(error){res.statusCode=error.status||500;send({error:'Request failed'})}
 })
 server.on('close',()=>db.close())
 return server
}
