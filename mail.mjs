export const mailReady=cfg=>!!((cfg.brevoKey||cfg.apiKey)&&cfg.from)

export async function sendMail(cfg,{to,subject,text},id){
 const headers={'Content-Type':'application/json'}
 let url,body
 if(cfg.brevoKey){
  url='https://api.brevo.com/v3/smtp/email'
  headers['api-key']=cfg.brevoKey
  body={sender:{name:'Bolo',email:cfg.from},to:[{email:to}],subject,textContent:text}
 }else{
  url='https://api.resend.com/emails'
  headers.Authorization='Bearer '+cfg.apiKey
  if(id)headers['Idempotency-Key']=id
  body={from:cfg.from,to:[to],subject,text}
 }
 const response=await (cfg.transport||fetch)(url,{
  method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(8000),redirect:'error'
 })
 return response.ok
}
