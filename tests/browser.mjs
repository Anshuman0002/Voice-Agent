import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {createBolo} from "../server.mjs"
import {sendCode,readCode} from "./mailbox.mjs"
const browser=process.env.BOLO_TEST_BROWSER ? await chromium.connectOverCDP(process.env.BOLO_TEST_BROWSER) : await chromium.launch({channel:'msedge',chromiumSandbox:true})
const server=createBolo(':memory:',{sendCode})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
try{
 const page=await browser.newPage({viewport:{width:1360,height:900}})
 page.setDefaultTimeout(4000)
 page.on('pageerror',console.error)
 await page.goto('http://127.0.0.1:'+server.address().port)
 await page.getByText('Sign up',{exact:true}).click()
 await page.fill('[name=name]','Demo')
 const email='demo'+Date.now()+'@example.com'
 await page.fill('[name=email]',email)
 await page.fill('[name=password]',crypto.randomUUID())
 await page.locator('form .primary').click()
 await page.waitForSelector('[name=code]')
 await page.fill('[name=code]',readCode(email))
 await page.locator('.otp .primary').click()
 await page.waitForSelector('.orb:enabled')
 await page.screenshot({path:'desktop.png'})
 await page.evaluate(()=>{
  window.SpeechRecognition=class {
   start(){setTimeout(()=>this.onresult({results:[[{transcript:'Assign task test report to Priya tomorrow'}]]}),30)}
   abort(){}
  }
 })
 await page.locator('.orb').click()
 await page.waitForSelector('.transcript',{timeout:7000})
 await page.waitForSelector('text=Test report')
 await page.reload()
 await page.getByLabel('Complete Test report',{exact:true}).click()
 await page.getByLabel('Reopen Test report').waitFor()
 await page.setViewportSize({width:375,height:800})
 await page.screenshot({path:'mobile.png'})
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await page.getByLabel('Delete Test report').click()
 await page.locator('.danger').click()
 await page.waitForSelector('text=Test report',{state:'detached'})
 await page.reload()
 await page.waitForSelector('.orb:enabled')
 assert.equal(await page.locator('.item').count(),0)
 await page.locator('.logout').click()
 await page.waitForSelector('[name=email]')
 console.log('Browser checks passed')
}finally{server.close();await browser.close()}
