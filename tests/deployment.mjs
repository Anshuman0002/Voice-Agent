import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import proxy from '../api/bolo.mjs'

const config=JSON.parse(readFileSync('vercel.json','utf8'))
assert.equal(config.outputDirectory,'dist')
assert.deepEqual(config.rewrites,[{source:'/api.php',destination:'/api/bolo'}])
const base='https://frontend.example/api/bolo'
const original=globalThis.fetch
const before=process.env.RENDER_API_ORIGIN
try{
 delete process.env.RENDER_API_ORIGIN
 assert.equal((await proxy.fetch(new Request(base))).status,503)
 process.env.RENDER_API_ORIGIN='https://example.onrender.com'
 for(const method of ['GET','POST','PUT','DELETE']){
  const body=method==='GET'?undefined:'{"id":"task-1"}'
  const query=method==='POST'?'?auth=login':''
  globalThis.fetch=async (url,options)=>{
   assert.equal(String(url),'https://example.onrender.com/api.php'+query)
   assert.equal(options.method,method)
   assert.equal(options.body,body)
   assert.equal(options.headers.get('cookie'),'bolo_php=abc123')
   assert.equal(options.headers.get('x-bolo-user'),'owner')
   return new Response('[]',{headers:{'Set-Cookie':'bolo_php=new123; Path=/; HttpOnly; Secure; SameSite=Strict'}})
  }
  const res=await proxy.fetch(new Request(base+query,{method,body,headers:{
   'Content-Type':'application/json','X-Bolo-User':'owner',Cookie:'other=hidden; bolo_php=abc123'
  }}))
  assert.equal(res.status,200)
  assert.deepEqual(await res.json(),[])
  assert.match(res.headers.get('set-cookie'),/^bolo_php=new123/)
  assert.match(res.headers.get('cache-control'),/no-store/)
 }
 assert.equal((await proxy.fetch(new Request(base,{method:'POST',body:'wrong'}))).status,415)
 console.log('Vercel proxy contract checks passed')
}finally{
 globalThis.fetch=original
 if(before===undefined)delete process.env.RENDER_API_ORIGIN
 else process.env.RENDER_API_ORIGIN=before
}
