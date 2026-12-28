import {mkdirSync,readFileSync,watchFile} from 'node:fs'
import {parseEnv} from 'node:util'
import {createBolo} from './server.mjs'
mkdirSync('data',{recursive:true})
const mail={}
function reload(){
 let local={}
 try{local=parseEnv(readFileSync('.env.local','utf8'))}
 catch(error){if(error.code!=='ENOENT')console.error('Unable to read email settings')}
 mail.googleId=process.env.GOOGLE_CLIENT_ID||local.GOOGLE_CLIENT_ID
 mail.googleSecret=process.env.GOOGLE_CLIENT_SECRET||local.GOOGLE_CLIENT_SECRET
 mail.brevoKey=process.env.BREVO_API_KEY||local.BREVO_API_KEY
 mail.apiKey=process.env.RESEND_API_KEY||local.RESEND_API_KEY
 mail.from=process.env.BOLO_MAIL_FROM||local.BOLO_MAIL_FROM
 mail.appUrl=process.env.BOLO_APP_URL||local.BOLO_APP_URL||'http://localhost:5173'
}
reload()
watchFile('.env.local',{interval:1500,persistent:false},reload)
createBolo('data/preview.sqlite',mail).listen(5173,'127.0.0.1',()=>console.log('Bolo http://localhost:5173'))
