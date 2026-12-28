import test from 'node:test'
import assert from 'node:assert/strict'
import {parse,day} from '../src/commands.mjs'
import {validName} from '../src/names.mjs'
test('Spoken Goal Nation takes precedence over a shorter historical name',()=>{
 const {task}=parse('Assign task to Goal Nation update the website',[{person:'Goal'}],[{name:'GoalNation'}])
 assert.equal(task.person,'Goal Nation')
 assert.equal(task.title,'Update the website')
})
test('Names allow letters and spaces, task titles allow numbers',()=>{
 for(const name of ['Anshuman Singh','Élodie','प्रिया शर्मा'])assert(validName(name))
 for(const name of ['123','Shivem12','A@B','३४५','A'.repeat(61),''])assert(!validName(name))
 for(const text of ['Assign task to 123','Assign task to Raj42 build a page','Assign task Raj9 ko report bhejna','Assign task review to Priya7']){
  assert.throws(()=>parse(text),/letters and spaces/)
 }
 assert.equal(parse('Assign task to Priya to build HTML5 page').task.title,'Build HTML5 page')
})
test('Spoken English with assignee first',()=>{
 const t=parse('assign task to shivem develop html page in a websites').task
 assert.equal(t.person,'Shivem')
 assert.equal(t.title,'Develop HTML page in a websites')
 const full=parse('Assign task to Shivem Kumar to develop an HTML page tomorrow').task
 assert.equal(full.person,'Shivem Kumar')
 assert.equal(full.title,'Develop an HTML page')
 assert.equal(full.date,day(1))
 assert.equal(parse('Assign task to Shivem send report to client').task.title,'Send report to client')
 assert.equal(parse('Assign task to Shivem').task.person,'Shivem')
})
test('Name-only assignments preserve the assignee and allow more speech',()=>{
 for(const command of ['Assign task to arnav','Assign task Arnav ko','असाइन टास्क अर्णव को']){
  const result=parse(command)
  assert.equal(result.needsDetails,true)
  assert.equal(result.task.person,'Arnav')
  assert.equal(result.task.title,'Details pending')
 }
 assert.equal(parse('Assign task to Arnav Singh',[{person:'Arnav Singh'}]).task.person,'Arnav Singh')
 assert.equal(parse('Assign task to Arnav. Send the report').task.title,'Send the report')
 assert.throws(()=>parse('Assign task to'))
})
test('English',()=>assert.deepEqual(parse('Assign task design review to Priya tomorrow high priority').task,{title:'Design review',person:'Priya',date:day(1),priority:'High',status:'To do'}))
test('Hinglish',()=>assert.equal(parse('Assign task Priya ko kal report banana').task.title,'Report banana'))
test('Hindi',()=>assert.deepEqual(parse('असाइन टास्क प्रिया को आज रिपोर्ट बनाना।').task,{title:'Report banana',person:'Priya',date:day(),priority:'Medium',status:'To do'}))
test('Voice deletion requires a name and one matching task',()=>{
 const t={person:'Shive',title:'Develop HTML page'}
 const review={person:'Shive',title:'Design review'}
 const other={person:'Priya',title:t.title}
 assert.equal(parse('Delete Shive',[t,other]).task,t)
 assert.equal(parse('delte shive dvelement task',[t,other,review]).task,t)
 assert.equal(parse('Delete Shive development task',[t,review]).task,t)
 assert.equal(parse('Shive ka design review task delete karo',[t,review]).task,review)
 assert.throws(()=>parse('Delete Shive',[t,review]))
 assert.throws(()=>parse('Delete design review',[review]))
 assert.throws(()=>parse('Delete Shive development task',[t,t]))
 assert.throws(()=>parse('Delete Shive development task',[review,other]))
 const team=[{...t,person:'Shive Singh'},{...t,person:'Shive Verma'}]
 assert.throws(()=>parse('Delete Shive development task',team))
 assert.equal(parse('Delete Shive Singh development task',team).task,team[0])
 assert.throws(()=>parse('Assign'))
})


test('Hinglish deletion distinguishes stop, start and continue for the same employee',()=>{
 const tasks=['That is start development','Continue development','Stop development'].map(title=>({person:'Shruti',title}))
 tasks.push({person:'Priya',title:'Stop development'})
 for(const command of [
  'Shruti ka stop dvelopment task delete karo',
  'Shruti ka stop development task delete kar do',
  'Shruti ka stop devlopment task ko delete karo',
  'Delete. Shruti stop development',
  'Delete task Shruti ka stop development',
  'Delete Shruti task stop development',
  'Delete Shruti stop development wala task',
  'Delete karo Shruti ka stop development task',
  'Dlete Shruti stop development',
  'डिलीट श्रुति स्टॉप डेवलपमेंट',
  'श्रुति का स्टॉप डेवलपमेंट टास्क डिलीट करो।',
  'Delete Shruti stop development task'
 ]){
  const result=parse(command,tasks)
  assert.equal(result.mode,'Delete')
  assert.equal(result.task,tasks[2])
 }
 assert.throws(()=>parse('Shruti ka development task delete karo',tasks),/More than one/)
 assert.throws(()=>parse('Delete Shruti',tasks),/More than one/)
 assert.throws(()=>parse('Delete Shruti development',tasks),/More than one/)
 assert.throws(()=>parse('Delete',tasks),/assignee/)
 assert.throws(()=>parse('Shruti ka stop development task delete karo',tasks.slice(0,2)),/No matching/)
})
test('Chat shortcuts',()=>{
 const t=parse('Assign task Rahul ko kl report bhejna assign krdo').task
 assert.equal(t.date,day(1))
 assert.equal(t.title,'Report bhejna')
 assert.equal(parse('Rahul report bhejna dlt kr do',[t]).mode,'Delete')
 assert.equal(parse('असाइन टास्क राहुल को कल रिपोर्ट भेजना है').task.title,'Report bhejna hai')
})

test('Both languages require the same opening phrase',()=>{
 for(const text of ['Priya ko kal report banana','Send report to Priya','Update the website']){
  assert.throws(()=>parse(text),/Start with “Assign task”/)
 }
 assert.throws(()=>parse('Assign task'),/Include both/)
 assert.equal(parse('ASSIGN TASK, Rahul ko kal report bhejna hai').task.person,'Rahul')
 assert.equal(parse('Assign task to Rahul ko kal report bhejna hai').task.person,'Rahul')
 assert.equal(parse('Assign task to Shivem delete old files').task.title,'Delete old files')
})
test('Speech variants preserve the assignment and the actual work',()=>{
 for(const phrase of ['Assign a task to','Assign task','Assign tasks to','Please assign task to','A sign task to','Assign task 2','Assign task for','Assign task. To','Assign task to']){
  const {task}=parse(phrase+' Shivem develop html page in a websites')
  assert.equal(task.person,'Shivem',phrase)
  assert.equal(task.title,'Develop HTML page in a websites',phrase)
 }
 const team=[{name:'Shruti Sharma'}]
 assert.equal(parse('Assign task Shruti update the website',[],team).task.title,'Update the website')
 assert.equal(parse('Assign task to Shruti send report to client',[],team).task.title,'Send report to client')
 assert.equal(parse('Assign task Shruti ko client ko mail bhejna',[],team).task.title,'Client ko mail bhejna')
 assert.equal(parse('असाइन ए टास्क टू श्रुति वेबसाइट अपडेट करना').task.person,'Shruti')
 assert.equal(parse('Assign task karo Shruti ko kal report bhejna').task.title,'Report bhejna')
 assert.equal(parse('Assign task to Shivem to update login page').task.title,'Update login page')
 assert.equal(parse('Assign task update the website to Shruti').task.person,'Shruti')
})
