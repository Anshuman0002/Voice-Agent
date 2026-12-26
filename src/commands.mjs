import {roman} from './roman.mjs'
import {nameError,validName} from './names.mjs'
export function day(offset=0){
 const d=new Date()
 d.setDate(d.getDate()+offset)
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
// After "Assign task", keep later "to" phrases in the title.
function assigneeFirst(text,tasks){
 const prefix=text.match(/^to (.*)$/i)
 if(!prefix)return null
 const rest=prefix[1]
 const known=tasks.map(t=>t.person).filter(validName).sort((a,b)=>b.length-a.length)
 const exact=known.find(p=>p.toLowerCase()===rest.toLowerCase())
 if(exact)return {person:exact,title:''}
 const name=known.find(p=>rest.toLowerCase().startsWith(p.toLowerCase()+' '))
 const action=/^(?:to|develop|build|create|design|make|fix|write|send|prepare|review|check|test|update|call|schedule|implement|deploy|complete|work|add|remove|share|upload|finish|set|plan|research|contact|draft|organize|meet|submit|change|edit|clean|run|start|deliver|verify|resolve|integrate|handle|manage|discuss|follow|book)$/i
 const words=rest.split(' ')
 const boundary=words.findIndex((w,i)=>i>0&&action.test(w))
 const count=name?name.split(' ').length:boundary>0&&boundary<=3?boundary:1
 const person=words.slice(0,count).join(' ').replace(/[.:]+$/,'')
 const title=words.slice(count).join(' ').replace(/^(?:to|please|and|for|:|-)(?: |$)/i,'').trim()
 return {person,title}
}
function namedDeletion(request,tasks){
 const normalize=s=>s.toLowerCase().replace(/[’']s\b/g,'').replace(/[.,:!?]/g,' ').replace(/\s+/g,' ').trim()
 const query=normalize(request).replace(/^task (?:assigned to |for |of )?/,'').replace(/ (?:ko|k)$/,'')
 const people=[...new Set(tasks.map(t=>normalize(t.person)).filter(Boolean))]
 const starts=name=>query===name||query.startsWith(name+' ')
 const full=people.filter(starts).sort((a,b)=>b.length-a.length)[0]
 const name=full?.includes(' ')?full:query.split(' ')[0]
 const matches=people.filter(p=>p===name||p.startsWith(name+' '))
 if(!matches.length)throw Error('Say the assignee’s name, for example “Delete Shivem development task”.')
 if(matches.length>1)throw Error('Several people share that name. Say the full name and task.')
 const words=s=>normalize(s).replace(/\b(?:dvelement|developement|development|developing|developed)\b/g,'develop')
 const detail=words(query.slice(name.length)).replace(/^(?:ka|ki|ke) /,'').replace(/(?:^| )task$/,'').trim()
 const owned=tasks.filter(t=>normalize(t.person)===matches[0])
 const found=detail?owned.filter(t=>(' '+words(t.title)+' ').includes(' '+detail+' ')):owned
 if(!found.length)throw Error('No matching task for '+owned[0].person+'. Check the task name and try again.')
 if(found.length>1)throw Error('More than one task matches. Say the full task title after the name.')
 return {mode:'Delete',task:found[0],nameOnly:!detail}
}
export function parse(input,tasks=[]){
 let s=roman(input).trim().replace(/[.?!]+$/,'').replace(/[,]+/g,' ').replace(/\s+/g,' ')
 const assignment=s.match(/^assign task(?:[.:]?\s+|$)/i)
 const deletion=assignment?'':s.replace(/^(?:please|pls|plz) /i,'')
 const del=deletion.match(/^(?:delete|delte|remove|hatao)\s+(.+)$/i)?.[1] ||
 deletion.match(/^(.+?)\s+(?:delete|dlt|remove|hata|hatao)(?: k(?:ar|r)o?\s*(?:do|de|dena)?| do)?$/i)?.[1]
 if(del || /^(delete|remove|hatao)$/i.test(s)){
  return namedDeletion(del||'',tasks)
 }
 if(!assignment)throw Error('Start with “Assign task” in English or Hinglish, then say the name and task.')
 s=s.slice(assignment[0].length)
 let date='',priority='Medium'
 s=s.replace(/(?:^| )(?:(?:due |for |by )?)(today|aaj|aj|tomorrow|tmrw|kal|kl|parso|parson)(?: tak| tk)?(?= |$)/i,(_,v)=>{
  date=day(/today|aaj|aj/i.test(v)?0:/parso/i.test(v)?2:1);return ' '
 }).replace(/(?:^| )(?:(?:with )?(high|medium|low) priority|priority (high|medium|low))(?= |$)/i,(_,a,b)=>{
  priority=(a||b).toLowerCase().replace(/^./,x=>x.toUpperCase());return ' '
 }).trim().replace(/\s+/g,' ').replace(/ (?:ka )?(?:task )?assign(?: k(?:ar|r)o?(?: ?(?:do|de|dena))?)?$/i,'')
 const hi=s.match(/^(?:to )?(.+?) ko(?: (.+))?$/i)
 const first=hi?null:assigneeFirst(s,tasks)
 const en=s.match(/^(.+) to (.+)$/i)
 const pending=hi&&!hi[2]?hi[1]:first&&!first.title?first.person:''
 if(pending){
  if(!validName(pending))throw Error(nameError)
  if(/^(to|ko|please|and|for)$/i.test(pending))throw Error('Say the name of the person receiving the task.')
  const person=pending.replace(/^./,c=>c.toUpperCase())
  return {mode:'New',needsDetails:true,task:{title:'Details pending',person,date,priority,status:'To do'}}
 }
 let person=first?.person||hi?.[1]||en?.[2]||'',title=first?.title||hi?.[2]||en?.[1]||s
 title=title.replace(/^(?:a )?task(?: called)? /i,'').replace(/\b(html|css|api|sql|pdf)\b/gi,x=>x.toUpperCase()).trim()
 if(!title || !person.trim())throw Error('Include both a name and a task. Try “Assign task to Shivem to develop an HTML page”.')
 if(!validName(person))throw Error(nameError)
 const cap=x=>x.replace(/^./,c=>c.toUpperCase())
 return {mode:'New',task:{title:cap(title),person:cap(person.trim()),date,priority,status:'To do'}}
}
