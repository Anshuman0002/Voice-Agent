import {roman} from './roman.mjs'
import {compactName,nameError,validName} from './names.mjs'
export function day(offset=0){
 const d=new Date()
 d.setDate(d.getDate()+offset)
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
// Speech recognition often splits "assign" or inserts an article and punctuation.
const opening=/^(?:please\s+)?(?:as+ign(?:ed)?|a\s+sign)\s+(?:(?:a|the|ek)\s+)?tasks?(?:[.:!?-]?\s+|$)/i
export function startsAssignment(text){
 return opening.test(roman(text).trim().replace(/[,]+/g,' '))
}
const action=/^(?:develop|build|create|design|make|fix|write|send|prepare|review|check|test|update|call|schedule|implement|deploy|complete|work|add|remove|share|upload|finish|set|plan|research|contact|draft|organize|meet|submit|change|edit|clean|run|start|deliver|verify|resolve|integrate|handle|manage|discuss|follow|book|delete|email|mail|debug|improve|publish|install|translate|download|connect|analyze|do)$/i
// After "Assign task", keep later "to" phrases in the title.
function assigneeFirst(text,tasks){
 const prefix=text.match(/^(?:to|for|two|too|2) (.+)$/i)
 const rest=prefix?prefix[1]:text
 const words=rest.split(' ')
 const known=tasks.map(t=>t.person).filter(validName).sort((a,b)=>b.length-a.length)
 const exact=known.find(p=>p.toLowerCase()===rest.toLowerCase())
 if(exact)return {person:exact,title:''}
 const name=known.find(p=>rest.toLowerCase().startsWith(p.toLowerCase()+' '))
 const separator=words.findIndex((w,i)=>i>0&&/^(?:to|ko)$/i.test(w))
 const topic=/^(?:website|page|report|html|css|api|login|dashboard|project|meeting|client|file|document|presentation|app|video|logo|task|frontend|backend|data|home|payment|database|bug)$/i
 const verb=words.findIndex((w,i)=>i>0&&(action.test(w)||topic.test(w)))
 // "Send the report to Priya" is title-first. "Priya send the report to Sam" is not.
 if(!prefix&&!name){
  if(!rest||/^(?:to|for|ko|please|and|two|too|2)$/i.test(rest)||action.test(words[0])||topic.test(words[0]))return null
  if(separator>0&&/^to$/i.test(words[separator])&&!(verb>0&&verb<separator)&&!action.test(words[separator+1]))return null
  if(separator<0&&verb<0)return null
 }
 const boundary=separator>0&&(verb<0||separator<verb)?separator:verb
 const count=name&&name.includes(' ')?name.split(' ').length:boundary>0&&boundary<=3&&!name?boundary:1
 const person=words.slice(0,count).join(' ').replace(/[.:]+$/,'')
 const title=words.slice(count).join(' ').replace(/^(?:(?:to|ko|please|and|for|:|-)(?: |$))+/i,'').trim()
 return {person,title}
}
const normalize=s=>s.toLowerCase().replace(/[’']s\b/g,'').replace(/[.,:!?–—-]/g,' ').replace(/\s+/g,' ').trim()
export function deleteRequest(text){
 const spoken=normalize(roman(text))
 const prefix=spoken.match(/^(?:(?:please|pls|plz) )?(?:delete|dlete|delte|dlt|remove|hatao)(?: |$)/)
 if(!prefix)return null
 return spoken.slice(prefix[0].length)
  .replace(/^(?:karo|kar do|kardo|krdo|kr do)(?: |$)/,'')
  .replace(/^(?:the )?task(?: |$)/,'').replace(/^(?:assigned to|for|of|to|name)(?: |$)/,'')
  .replace(/ (?:delete )?(?:karo|kar do|kardo|krdo|kr do)$/,'').trim()
}
function namedDeletion(request,tasks){
 const query=normalize(request).replace(/ (?:ko|k)$/,'')
 const people=[...new Set(tasks.map(t=>normalize(t.person)).filter(Boolean))]
 const starts=name=>query===name||query.startsWith(name+' ')
 const full=people.filter(starts).sort((a,b)=>b.length-a.length)[0]
 const name=full?.includes(' ')?full:query.split(' ')[0]
 const matches=people.filter(p=>p===name||p.startsWith(name+' '))
 if(!matches.length)throw Error('Say the assignee’s name, for example “Delete Shivem development task”.')
 if(matches.length>1)throw Error('Several people share that name. Say the full name and task.')
 // Normalize only known speech variants. Keep distinguishing words like "stop" and "start".
 const words=s=>normalize(s).replace(/\b(?:dvelement|dvelopment|devlopment|developement|development|developing|developed|develop ment)\b/g,'develop')
 const detail=words(query.slice(name.length)).replace(/^(?:ka|ki|ke) /,'')
  .replace(/^task (?:name |called |is )?/,'').replace(/(?:^| )(?:wala |wali |ka )?task$/,'').trim()
 const owned=tasks.filter(t=>normalize(t.person)===matches[0])
 const exact=detail?owned.filter(t=>words(t.title)===detail):[]
 const found=exact.length?exact:detail?owned.filter(t=>(' '+words(t.title)+' ').includes(' '+detail+' ')):owned
 if(!found.length)throw Error('No matching task for '+owned[0].person+'. Check the task name and try again.')
 if(found.length>1)throw Error('More than one task matches. Say the full task title after the name.')
 return {mode:'Delete',task:found[0],nameOnly:!detail}
}
export function deleteHint(text,tasks){
 const request=deleteRequest(text)
 if(request===null)return ''
 if(!request)return 'Say the name and task, for example “Shruti stop development”.'
 try{
  const {task,nameOnly}=namedDeletion(request,tasks)
  return (nameOnly?'Only task':'Ready to delete')+' · '+task.person+' · '+task.title
 }catch{
  const first=request.split(' ')[0]
  const owned=tasks.filter(t=>normalize(t.person).split(' ')[0]===first)
  if(!owned.length)return 'Listening for the assignee’s name and task…'
  if(new Set(owned.map(t=>normalize(t.person))).size>1)return 'Say the full name and task title.'
  return 'Say the task title · '+owned.slice(0,4).map(t=>t.title).join(' / ')
 }
}
export function parse(input,tasks=[],members=[]){
 let s=roman(input).trim().replace(/[.?!]+$/,'').replace(/[,]+/g,' ').replace(/\s+/g,' ').trim()
 const assignment=s.match(opening)
 const deletion=assignment?'':s.replace(/^(?:please|pls|plz) /i,'')
 const del=deleteRequest(deletion)??deletion.match(/^(.+?)\s+(?:delete|delte|dlt|remove|hata|hatao)(?: k(?:ar|r)o?\s*(?:do|de|dena)?| do)?$/i)?.[1]
 if(del!==undefined)return namedDeletion(del,tasks)
 if(!assignment)throw Error('Start with “Assign task” in English or Hinglish, then say the name and task.')
 s=s.slice(assignment[0].length).replace(opening,'').replace(/^(?:karo|kar do|kr do|krdo|kardo)\s+/i,'')
 let date='',priority='Medium'
 s=s.replace(/(?:^| )(?:(?:due |for |by )?)(today|aaj|aj|tomorrow|tmrw|kal|kl|parso|parson)(?: tak| tk)?(?= |$)/i,(_,v)=>{
  date=day(/today|aaj|aj/i.test(v)?0:/parso/i.test(v)?2:1);return ' '
 }).replace(/(?:^| )(?:(?:with )?(high|medium|low) priority|priority (high|medium|low))(?= |$)/i,(_,a,b)=>{
  priority=(a||b).toLowerCase().replace(/^./,x=>x.toUpperCase());return ' '
 }).trim().replace(/\s+/g,' ').replace(/ (?:ka )?(?:task )?assign(?: k(?:ar|r)o?(?: ?(?:do|de|dena))?)?$/i,'')
 const people=[...tasks,...members.flatMap(m=>[{person:m.name},{person:m.name.split(' ')[0]}])]
 // A joined member's name may arrive as several words, even after an older
 // private assignment taught the parser a shorter name like "Goal".
 const spoken=s.replace(/^(?:to|for|two|too|2) /i,'').split(' ')
 for(let n=1;n<=Math.min(6,spoken.length);n++){
  const person=spoken.slice(0,n).join(' ')
  if(members.some(m=>compactName(m.name)===compactName(person)))people.push({person})
 }
 const first=assigneeFirst(s,people)
 const en=s.match(/^(.+) to (.+)$/i)
 const pending=first&&!first.title?first.person:''
 if(pending){
  if(!validName(pending))throw Error(nameError)
  if(/^(to|ko|please|and|for)$/i.test(pending))throw Error('Say the name of the person receiving the task.')
  const person=pending.replace(/^./,c=>c.toUpperCase())
  return {mode:'New',needsDetails:true,task:{title:'Details pending',person,date,priority,status:'To do'}}
 }
 let person=first?.person||en?.[2]||'',title=first?.title||en?.[1]||s
 title=title.replace(/^(?:a )?task(?: called)? /i,'').replace(/\b(html|css|api|sql|pdf)\b/gi,x=>x.toUpperCase()).trim()
 if(!title || !person.trim())throw Error('Include both a name and a task. Try “Assign task to Shivem to develop an HTML page”.')
 if(!validName(person))throw Error(nameError)
 const cap=x=>x.replace(/^./,c=>c.toUpperCase())
 return {mode:'New',task:{title:cap(title),person:cap(person.trim()),date,priority,status:'To do'}}
}
