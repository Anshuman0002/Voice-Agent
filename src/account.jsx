import React,{useState,useEffect} from 'react'
import {FcGoogle} from 'react-icons/fc'
import {nameError,nameInput,validName} from './names.mjs'
import {FiEye,FiEyeOff,FiArrowRight,FiMic,FiCheck,FiUser,FiMail,FiLock} from 'react-icons/fi'

export async function api(action,method='GET',data,id,signal){
 const headers={'Content-Type':'application/json'}
 if(action==='google')headers['X-Bolo-OAuth']='popup'
 if(id)headers['X-Bolo-User']=id
 const query=action.startsWith('team:')?'?team='+action.slice(5):action?'?auth='+action:''
 const response=await fetch('./api.php'+query,{method,headers,body:JSON.stringify(data),cache:'no-store',signal})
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
 const [pending,setPending]=useState(null),[seconds,count]=useState(0)
 const [link,setLink]=useState(null)
 const [google,setGoogle]=useState(null),[availability,setAvailability]=useState('Loading Google sign-in...')
 useEffect(()=>{
  if(!seconds)return
  const timer=setTimeout(()=>count(seconds-1),1000)
  return ()=>clearTimeout(timer)
 },[seconds])
 useEffect(()=>{
  let active=true,script
  api('options').then(({googleId})=>{
   if(!active)return
   if(!googleId)return setAvailability('Google sign-in is not configured on this server.')
   const init=()=>{
    if(!active)return
    setGoogle(window.google.accounts.oauth2.initCodeClient({
     client_id:googleId,scope:'openid email profile',ux_mode:'popup',select_account:true,
     callback:result=>result.code?authenticate('google',{code:result.code}):warn('Google sign-in was cancelled.'),
     error_callback:()=>warn('Google sign-in did not finish. Allow popups and try again.')
    }))
   }
   if(window.google?.accounts?.oauth2)return init()
   script=document.createElement('script')
   script.src='https://accounts.google.com/gsi/client'
   script.onload=init
   script.onerror=()=>setAvailability('Could not load Google sign-in. Refresh to retry.')
   document.head.appendChild(script)
  }).catch(()=>setAvailability('Could not load Google sign-in. Refresh to retry.'))
  return ()=>{active=false;script?.remove()}
 },[])
 async function authenticate(action,data){
  wait(true);warn('')
  try{
   const result=await api(action,'POST',data)
   if(result.link){setLink(result);return}
   if(result.challenge){setPending(result);count(60);return}
   enter(result)
  }catch(e){
   if(action==='link'&&e.status===410)return warn('This sign-in has expired. Go back and continue with Google again.')
   if(action==='link'&&e.status===401)return warn('Incorrect Bolo password. Please try again.')
   if(action==='link'&&e.status===422)return warn('Use at least 8 characters and no more than 72 bytes.')
   const unauthorized=action==='verify'?'Incorrect code. Try again.':action==='google'?'Google could not verify this account.':'Incorrect email or password.'
   warn(({401:unauthorized,403:'Use a verified Gmail or Google Workspace account on the registered site.',409:'This email is already registered. Please log in.',410:'This code is no longer valid. Go back and start again.',412:'First log in with your existing password and verify your email to connect Google.',422:'Check your name, email and password.',429:'Too many attempts. Wait before trying again.',502:'Could not deliver your code. Please try again later.',503:'Email verification is not configured on this server.'})[e.status]||'Could not connect. Please try again.')
  }finally{wait(false)}
 }
 function toggle(){switchMode(!signup);reveal(false);warn('')}
 async function submit(event){
  event.preventDefault()
  const data=Object.fromEntries(new FormData(event.currentTarget))
  if(signup&&!validName(data.name))return warn(nameError)
  if(new TextEncoder().encode(data.password).length>72)return warn('Use a password of 72 bytes or fewer.')
  await authenticate(signup?'signup':'login',data)
 }
 return <main className="access">
  <section className="authCard">
   <aside><Logo/><div className="pitch"><h1>Speak a task.<br/>Assign it in seconds.</h1>
   <p>Say who should do what. Bolo keeps your tasks, deadlines and priorities in one place.</p></div>
   <Waves/>
   <Examples/>
   </aside>
   <div className="authForm">
    {link?<div>
     <h2>{link.existing?'Link your account':'Add a Bolo password'}</h2>
     <p>Google verified <strong>{link.email}</strong>. {link.existing?'Enter your existing Bolo password once to keep your tasks and use either login method.':'Create a separate Bolo password to also sign in with email. Do not use your Google password.'}</p>
     <form onSubmit={e=>{
      e.preventDefault()
      const {password,confirm}=Object.fromEntries(new FormData(e.currentTarget))
      if(!link.existing&&password!==confirm)return warn('Passwords do not match.')
      authenticate('link',{link:link.link,password})
     }}>
      <label>{link.existing?'Existing Bolo password':'New Bolo password'}<span><FiLock/><input type="password" name="password" autoComplete={link.existing?'current-password':'new-password'} minLength={link.existing?1:8} maxLength={72} required/></span></label>
      {!link.existing&&<label>Confirm password<span><FiLock/><input type="password" name="confirm" autoComplete="new-password" required/></span></label>}
      {error&&<p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{link.existing?'Link and log in':'Save and log in'}<FiArrowRight/></button>
     </form>
     {link.existing?<button className="textButton" disabled={busy} onClick={()=>{setLink(null);warn('')}}>Go back</button>
     :<button className="textButton" disabled={busy} onClick={()=>authenticate('link',{link:link.link,skip:true})}>Continue with Google only</button>}
    </div>:pending?<div className="otp">
     <h2>Verify your email</h2>
     <p>Enter the six-digit code sent to <strong>{pending.email}</strong>. It expires in 10 minutes.</p>
     <form key={pending.challenge} onSubmit={e=>{e.preventDefault();authenticate('verify',{challenge:pending.challenge,code:e.currentTarget.elements.code.value})}}>
      <label>Verification code<span><FiMail/><input autoFocus name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" placeholder="000000" required/></span></label>
      {error&&<p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy?'Please wait...':'Verify email'}<FiArrowRight/></button>
     </form>
     <button className="textButton" disabled={busy||seconds>0} onClick={()=>authenticate('resend',{challenge:pending.challenge})}>Resend code{seconds?' in '+seconds+'s':''}</button>
     <button className="textButton" disabled={busy} onClick={()=>{setPending(null);warn('')}}>Go back</button>
    </div>:<>
    <h2>{signup?'Create account':'Welcome back'}</h2>
    <p>{window.location.hash.startsWith('#join=')?'Sign in or sign up using the email your manager invited.':signup?'Sign up to start assigning tasks by voice.':'Log in to manage your tasks.'}</p>
    <form key={String(signup)} onSubmit={submit}>
     {signup&&<label>Full name<span><FiUser/><input name="name" required maxLength={60} autoComplete="name" placeholder="Your name" {...nameInput(warn)}/></span></label>}
     <label>Email address<span><FiMail/><input name="email" type="email" required autoComplete="email" maxLength={254} placeholder="you@example.com"/></span></label>
     <label>Password<span><FiLock/><input name="password" required minLength={signup?8:1} maxLength={72} type={visible?'text':'password'} autoComplete={signup?'new-password':'current-password'} placeholder={signup?'At least 8 characters':'Your password'}/>
     <button type="button" aria-label={visible?'Hide password':'Show password'} onClick={()=>reveal(!visible)}>{visible?<FiEyeOff/>:<FiEye/>}</button></span></label>
     {error&&<p role="alert">{error}</p>}
     <button className="primary" disabled={busy}>{busy?'Please wait…':signup?'Create account':'Log in'}<FiArrowRight/></button>
    </form>
    <button className="googleLogin" disabled={busy} onClick={()=>google?google.requestCode():warn(availability)}><FcGoogle/>Continue with Google</button>
    <div className="switch">{signup?'Already have an account?':'New to Bolo?'} <button disabled={busy} onClick={toggle}>{signup?'Log in':'Sign up'}</button></div>
    </>}
   </div>
  </section>
 </main>
}
export function Account({Dashboard,Waves}){
 const [user,enter]=useState(),[error,warn]=useState(false)
 const [attempt,retry]=useState(0)
 useEffect(()=>{
  let current=true,request,timer,failures=0
  const check=async()=>{
   if(request)return
   clearTimeout(timer)
   request=new AbortController()
   const timeout=setTimeout(()=>request?.abort(),15000)
   try{
    const data=await api('session','GET',undefined,undefined,request.signal)
    if(current){enter(data);warn(false);failures=0}
   }catch(e){
    if(!current)return
    const transient=!e.status||e.status>=500||e.status===408
    if(transient&&++failures<=9){
     timer=setTimeout(check,Math.min(8000,1000*2**(failures-1)))
    }else warn(true)
   }finally{clearTimeout(timeout);request=null}
  }
  if(user===undefined||attempt)check()
  window.addEventListener('focus',check)
  window.addEventListener('online',check)
  return ()=>{current=false;clearTimeout(timer);request?.abort();window.removeEventListener('focus',check);window.removeEventListener('online',check)}
 },[user?.id,attempt])
 if(error)return <div className="access"><button className="primary" onClick={()=>{warn(false);retry(n=>n+1)}}>Server unavailable · Retry</button></div>
 if(user===undefined)return <div className="access"><div role="status"><Logo/><p>Connecting to Bolo…</p><small>This can take a minute. We’ll retry automatically.</small></div></div>
 if(!user)return <Access enter={enter} Waves={Waves}/>
 return <Dashboard key={user.id} user={user} leave={()=>enter(null)}/>
}
