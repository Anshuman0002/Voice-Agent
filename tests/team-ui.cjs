const {JSDOM}=require('jsdom')
const assert=require('node:assert/strict')
const wait=()=>new Promise(r=>setTimeout(r,40))
async function run(){
 const {createBolo}=await import('../server.mjs')
 const {sendCode,readCode}=await import('./mailbox.mjs')
 const server=createBolo(':memory:',{sendCode})
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 const windows=[]
 async function session(name,email,hash=''){
  let cookie=''
  let sessions=0
  const {window:w}=await JSDOM.fromURL('http://127.0.0.1:'+server.address().port+'/'+hash,{
   runScripts:'dangerously',resources:'usable',pretendToBeVisual:true,beforeParse(w){
    w.HTMLElement.prototype.showModal=function(){this.open=true}
    w.TextEncoder=TextEncoder
    Object.defineProperty(w,'crypto',{value:require('node:crypto')})
    w.SpeechRecognition=class{start(){w.mic=this} stop(){setTimeout(()=>this.onend(),15)} abort(){}}
    w.fetch=async(url,options)=>{
     if(url.endsWith('?auth=session')&&++sessions===1)return new Response('',{status:502})
     options.headers.cookie=cookie
     const r=await fetch(new URL(url,w.location.href),options)
     if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
     return r
    }
   }
  })
  windows.push(w)
  const get=s=>w.document.querySelector(s)
  async function until(s,re=/./s){
   for(let i=0;i<100;i++){
    if(get(s)&&re.test(get(s).textContent))return get(s)
    await wait()
   }
   throw Error(s+' '+w.document.body.textContent.slice(-500))
  }
  async function click(s){(await until(s,/.*/)).click();await wait()}
  await until('[role=status]',/Connecting to Bolo/)
  await click('.switch button')
  assert.equal(sessions,2)
  get('[name=name]').value=name
  get('[name=email]').value=email
  get('[name=password]').value='example123'
  await click('form .primary')
  await until('.otp')
  get('[name=code]').value=readCode(email)
  await click('.otp .primary')
  await until('nav')
  return {w,get,click,until,refresh:()=>w.dispatchEvent(new w.Event('focus'))}
 }
 try{
  const m=await session('Manager','manager@example.com')
  Object.defineProperty(m.w.navigator,'maxTouchPoints',{value:5})
  m.w.webkitSpeechRecognition=m.w.SpeechRecognition
  delete m.w.SpeechRecognition
  const start=await m.until('.orb:enabled',/.*/)
  start.click()
  assert.equal(m.w.mic.continuous,false)
  m.w.mic.onerror({error:'not-allowed'})
  await m.until('[role=alert]',/microphone access/)
  delete m.w.webkitSpeechRecognition
  await m.click('.orb:enabled')
  await m.until('[role=alert]',/Safari/)
  await m.click('.dictation > button')
  assert.equal(m.w.document.activeElement,m.get('.dictation input'))
  m.get('.dictation input').value='Assign task to Neha to check mobile layout'
  await m.click('.dictation .primary')
  await m.until('.replay')
  m.w.SpeechRecognition=m.w.mic.constructor
  for(const title of ['prepare report','update website']){
   await m.click('.orb:enabled')
   m.w.mic.onresult({results:[[{transcript:'Assign task to Shivem '+title}]]})
   m.w.mic.onend()
   await m.click('.intro .primary')
   await m.until('.replay')
  }
  await m.click('nav button:last-child')
  const input=m.get('.invite [name=name]')
  Object.getOwnPropertyDescriptor(m.w.HTMLInputElement.prototype,'value').set.call(input,'Shivem Sharma')
  input.dispatchEvent(new m.w.Event('input',{bubbles:true}))
  m.get('.invite [name=email]').value='shivem@example.com'
  await m.click('.invite [name=shareIds]')
  await m.click('.invite .primary')
  await m.until('.teamRow .shareList',/acceptance.*1/)
  const employee=await session('Shivem Sharma','shivem@example.com')
  await employee.click('.employee .shareRow button')
  await employee.until('.received',/Update website/i)
  assert.equal(employee.w.document.querySelectorAll('.received').length,1)
  m.refresh()
  await m.until('.teamRow .joined')
  await m.click('.shareRow button')
  await m.until('.who',/Shared/)
  employee.refresh()
  await employee.until('.employee .panel',/Prepare report/i)
  assert.equal(employee.w.document.querySelectorAll('.received').length,2)
  console.log('Assignment before invite, in-app acceptance and sharing an older task passed')
  await m.click('.orb:enabled')
  m.w.mic.onresult({results:[[{transcript:'Assign task to Goal Nation prepare a demo'}]]})
  await m.click('.intro .primary')
  await m.until('.who',/Goal Nation/)
  await m.click('nav button:last-child')
  m.get('.invite [name=name]').value='GoalNation'
  m.get('.invite [name=email]').value='goal@example.com'
  await m.click('.invite .primary')
  await m.until('.teamRow:last-child',/GoalNation/)
  const goal=await session('GoalNation','goal@example.com')
  await goal.click('.employee .shareRow button')
  await goal.until('.overview',/No tasks are linked/)
  await goal.until('.overview',/Assigned name: GoalNation/)
  m.refresh()
  await m.until('.teamRow:last-child .joined')
  await m.click('.teamRow:last-child .shareRow button')
  await m.until('.who',/Shared/)
  goal.refresh()
  await goal.until('.received',/Prepare a demo/i)
  await m.click('.orb:enabled')
  m.w.mic.onresult({results:[[{transcript:'Assign task to Goal Nation update the website'}]]})
  await m.click('.intro .primary')
  await m.until('.who',/GoalNationShared/)
  goal.refresh()
  await goal.until('.employee .panel',/Update the website/i)
  assert.equal(goal.w.document.querySelectorAll('.received').length,2)
  console.log('GoalNation: joined with zero tasks, shared old task and received new voice task')
  const other=await session('Another manager','second@example.com')
  await testInviteLink(other)
 }finally{
  windows.forEach(w=>w.close())
  server.close()
 }
 async function testInviteLink(m){
  await m.click('nav button:last-child')
  m.get('.invite [name=name]').value='Shivem Sharma'
  m.get('.invite [name=email]').value='shivem@gmai.com'
  await m.click('.invite .primary')
  await m.until('dialog',/Did you mean gmail/)
  m.get('.invite [name=email]').value='mistyped@example.com'
  await m.click('.invite .primary')
  await m.until('.teamRow',/mistyped/)
  await m.click('.teamRow .textButton:last-child')
  m.get('.invite [name=email]').value='secondshivem@example.com'
  await m.click('.invite .primary')
  await m.until('.teamRow',/shivem@example/)
  const link=(await m.until('[aria-label="Invitation link"]',/.*/)).value
  let draft
  m.w.open=url=>{draft=new URL(url)}
  await m.click('.compose button')
  assert.equal(draft.origin,'https://mail.google.com')
  assert.equal(draft.searchParams.get('to'),'secondshivem@example.com')
  assert(draft.searchParams.get('body').includes(link))
  await m.click('.close')
  const e=await session('Shivem Sharma','secondshivem@example.com',new URL(link).hash)
  await e.click('.join button')
  await e.until('.employee .result',/joined/)
  await m.click('.orb:enabled')
  m.w.mic.onresult({results:[[{transcript:'Assign task to Shivem'}]]})
  m.w.mic.onend()
  await new Promise(r=>setTimeout(r,350))
  m.w.mic.onresult({results:[[{transcript:'Assign a task to Shivem develop HTML page in a websites'}]]})
  await m.until('.who',/Shivem Sharma/)
  assert.equal(m.w.document.querySelectorAll('.item').length,1)
  await m.click('nav button:last-child')
  await m.until('.compose button',/Email tasks/)
  await m.until('.teamRow .joined')
  await m.click('.compose button')
  assert.match(draft.searchParams.get('body'),/develop html page/i)
  assert(!draft.searchParams.get('body').includes('#join='))
  await m.click('.close')
  await m.click('.bell')
  await m.until('.alertItem details',/preview only/i)
  e.refresh()
  await e.until('.received',/develop html page/i)
  for(const status of ['Accepted','In progress','Completed']){
   await e.click('.received button:enabled')
   await e.until('.received .status',new RegExp(status))
  }
  m.refresh()
  await m.until('.alertItem',/completed/i)
  assert.match(e.get('.completion').textContent,/100%/)
  console.log('Two-session UI passed: invitation, voice assignment, preview, employee workflow and manager alert')
 }
}
run().catch(e=>{console.error(e);process.exitCode=1})
