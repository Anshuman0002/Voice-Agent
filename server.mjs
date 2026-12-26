import {workspace} from './workspace.mjs'
import {createServer} from 'node:http'
import {identity} from './identity.mjs'
import {readFile} from 'node:fs/promises'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes} from 'node:crypto'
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
export function createBolo(file,mailConfig={}){
 const db=new DatabaseSync(file)
 db.exec('CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE,name TEXT,salt TEXT,hash BLOB,tasks TEXT DEFAULT "[]")'.replace('"[]"',"'[]'"))
 const team=workspace(db,mailConfig)
 const auth=identity(db,mailConfig)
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
    if(method!==(action==='options'?'GET':'POST'))fail(405)
    const account=await auth(action,body,req)
    if(action==='options'||account.challenge||account.link)return send(account)
    const key=token()
    sessions.delete(sid)
    sessions.set(key,{user:account,until:Date.now()+86400000})
    cookie(key)
    return send(account)
   }
   if(!user||req.headers['x-bolo-user']!==user.id)fail(401)
   send(team(user,method,url.searchParams.get('team'),body))
  }catch(error){res.statusCode=error.status||500;send({error:'Request failed'})}
 })
 server.on('close',()=>db.close())
 return server
}
