// Keep the PHP session cookie on the frontend origin. Never forward other cookies.
export default {
 async fetch(request) {
  const backend=process.env.RENDER_API_ORIGIN?.trim()
  if(!/^https:\/\/[a-z0-9-]+\.onrender\.com\/?$/i.test(backend||'')){
   return Response.json({error:'Configure RENDER_API_ORIGIN'},{status:503})
  }
  const url=new URL('/api.php',backend)
  url.search=new URL(request.url).search
  const {method}=request
  if(!['GET','POST','PUT','DELETE'].includes(method))return new Response(null,{status:405})
  if(method!=='GET'&&request.headers.get('content-type')!=='application/json')return new Response(null,{status:415})
  const headers=new Headers({'Content-Type':'application/json'})
  const cookie=request.headers.get('cookie')?.match(/(?:^|;\s*)(bolo_php=[a-z0-9,-]+)/i)
  if(cookie)headers.set('cookie',cookie[1])
  if(request.headers.has('x-bolo-user'))headers.set('x-bolo-user',request.headers.get('x-bolo-user'))
  if(request.headers.get('x-bolo-oauth')==='popup'){
   headers.set('X-Bolo-OAuth','popup')
   headers.set('Origin',request.headers.get('origin')||'')
  }
  const body=method==='GET'?undefined:await request.text()
  if(body?.length>8192)return new Response(null,{status:413})
  try{
   const upstream=await fetch(url,{method,headers,body,redirect:'error',cache:'no-store'})
   const out=new Headers({'Content-Type':'application/json','Cache-Control':'private, no-store'})
   for(const entry of upstream.headers.getSetCookie()){
    if(entry.startsWith('bolo_php='))out.append('Set-Cookie',entry)
   }
   return new Response(upstream.body,{status:upstream.status,headers:out})
  }catch{return Response.json({error:'Backend unavailable'},{status:502})}
 }
}
