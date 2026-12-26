import {execFileSync} from 'node:child_process'
const messages=new Map()
export function sendCode(email,code){messages.set(email,code)}
export function readCode(email){
 if(process.env.BOLO_TEST_API)return execFileSync('docker',['exec','api','cat','/tmp/verification-'+Buffer.from(email).toString('hex')],{encoding:'utf8'})
 return messages.get(email)
}
