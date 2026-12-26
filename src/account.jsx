import React,{useState,useEffect} from 'react'
import {nameError,nameInput,validName} from './names.mjs'
import {FiEye,FiEyeOff,FiArrowRight,FiMic,FiCheck,FiUser,FiMail,FiLock} from 'react-icons/fi'

export async function api(action,method='GET',data,id){
 const headers={'Content-Type':'application/json'}
 if(id)headers['X-Bolo-User']=id
 const response=await fetch('./api.php'+(action?'?auth='+action:''),{method,headers,body:JSON.stringify(data),cache:'no-store'})
 if(!response.ok)throw Object.assign(new Error(),{status:response.status})
 return response.json()
}
export function Logo(){
 return <div className="logo"><span>{[9,18,26,16,9].map((h,i)=><i key={i} style={{height:h}}/>)}</span>Bolo</div>
}
const examples=[
 ['Assign task to Priya to send the report tomorrow','Assigned to Priya · Due tomorrow'],
 ['Assign task to Shivem to build a page','Assigned to Shivem · Build a page'],
 ['Assign task design review to Neha today','Assigned to Neha · Due today']
]
function Examples(){
 const [index,next]=useState(0)
 const [command,result]=examples[index]
 return <div className="example">
  <button className="cycle" onClick={()=>next((index+1)%examples.length)}>Next example <FiArrowRight/></button>
  <small>VOICE EXAMPLE {index+1} / {examples.length}</small>
  <div key={command} aria-live="polite"><FiMic/>“{command}”</div><span key={result}><FiCheck/>{result}</span>
 </div>
}
function Access({enter,Waves}){
 const [signup,switchMode]=useState(false),[visible,reveal]=useState(false)
 const [busy,wait]=useState(false),[error,warn]=useState('')
 function toggle(){switchMode(!signup);reveal(false);warn('')}
 async function submit(event){
  event.preventDefault()
  const data=Object.fromEntries(new FormData(event.currentTarget))
  if(signup&&!validName(data.name))return warn(nameError)
  if(new TextEncoder().encode(data.password).length>72)return warn('Use a password of 72 bytes or fewer.')
  wait(true);warn('')
  try{enter(await api(signup?'signup':'login','POST',data))}
  catch(e){
   warn(({401:'Incorrect email or password.',409:'This email is already registered. Please log in.',422:'Check your name, email and password.',429:'Too many attempts. Please try again in five minutes.'})[e.status]||'Could not connect to the server. Please try again.')
  }finally{wait(false)}
 }
 return <main className="access">
  <section className="authCard">
   <aside><Logo/><div className="pitch"><h1>Speak a task.<br/>Assign it in seconds.</h1>
   <p>Say who should do what. Bolo keeps your tasks, deadlines and priorities in one place.</p></div>
   <Waves/>
   <Examples/>
   </aside>
   <div className="authForm">
    <h2>{signup?'Create account':'Welcome back'}</h2>
    <p>{signup?'Sign up to start assigning tasks by voice.':'Log in to manage your tasks.'}</p>
    <form key={String(signup)} onSubmit={submit}>
     {signup&&<label>Full name<span><FiUser/><input name="name" required maxLength={60} autoComplete="name" placeholder="Your name" {...nameInput(warn)}/></span></label>}
     <label>Email address<span><FiMail/><input name="email" type="email" required autoComplete="email" maxLength={254} placeholder="you@example.com"/></span></label>
     <label>Password<span><FiLock/><input name="password" required minLength={signup?8:1} maxLength={72} type={visible?'text':'password'} autoComplete={signup?'new-password':'current-password'} placeholder={signup?'At least 8 characters':'Your password'}/>
     <button type="button" aria-label={visible?'Hide password':'Show password'} onClick={()=>reveal(!visible)}>{visible?<FiEyeOff/>:<FiEye/>}</button></span></label>
     {error&&<p role="alert">{error}</p>}
     <button className="primary" disabled={busy}>{busy?'Please wait…':signup?'Create account':'Log in'}<FiArrowRight/></button>
    </form>
    <div className="switch">{signup?'Already have an account?':'New to Bolo?'} <button disabled={busy} onClick={toggle}>{signup?'Log in':'Sign up'}</button></div>
   </div>
  </section>
 </main>
}
export function Account({Dashboard,Waves}){
 const [user,enter]=useState(),[error,warn]=useState(false)
 useEffect(()=>{
  let current=true
  const check=()=>api('session').then(data=>{if(current){enter(data);warn(false)}}).catch(()=>{if(current)warn(true)})
  check()
  window.addEventListener('focus',check)
  return ()=>{current=false;window.removeEventListener('focus',check)}
 },[])
 if(error)return <div className="access"><button className="primary" onClick={()=>location.reload()}>Server unavailable · Retry</button></div>
 if(user===undefined)return <div className="access"><Logo/></div>
 if(!user)return <Access enter={enter} Waves={Waves}/>
 return <Dashboard key={user.id} user={user} leave={()=>enter(null)}/>
}
