export const nameError='Names must contain only letters and spaces (up to 60 characters).'
export const compactName=name=>name.toLowerCase().replace(/ +/g,'')

export function validName(value){
 if(typeof value!=='string')return false
 const name=value.trim()
 return [...name].length<=60 && /^\p{L}[\p{L}\p{M} ]*$/u.test(name)
}

export function nameInput(warn){
 function check(event,text){
  if(/[^\p{L}\p{M} ]/u.test(text)){
   event.preventDefault()
   warn(nameError)
  }
 }
 return {
  onBeforeInput:event=>check(event,event.data||''),
  onPaste:event=>check(event,event.clipboardData.getData('text')),
  onInput:event=>warn(event.target.value&&!validName(event.target.value)?nameError:'')
 }
}
