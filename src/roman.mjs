// Speech services can return Devanagari even when the speaker mixes English and Hindi.
const words={
 'स्टॉप':'stop','स्टाप':'stop','स्टार्ट':'start','कंटिन्यू':'continue','डेवेलपमेंट':'development','डेवलपमेन्ट':'development','डेवलपमेंट्':'development','डिलिट':'delete','डिलीट्':'delete','करदो':'kar do',
 'श्रुति':'Shruti','श्रुती':'Shruti','शिवेम':'Shivem','टू':'to','ए':'a','एक':'ek',
 'असाइन्टास्क':'assign task','असाइनटास्क':'assign task','एसाइन्':'assign','असाइनड':'assigned','टास्क्स':'tasks',
 'पेज':'page','एचटीएमएल':'HTML','बनाओ':'banao','करना':'karna','भेजो':'bhejo',
 'शिवम':'Shivam','डेवलपमेंट':'development','डेवलप':'develop',
 'अर्णव':'Arnav','अर्नव':'Arnav',
 'असाइन्':'assign','असाईन':'assign','असाइनमेंट':'assignment','टास्क्':'task','टास्क़':'task',
 'हाँ':'haan','हां':'haan','हांजी':'haan','कैंसल':'cancel','कन्फर्म':'confirm',
 'प्रिया':'Priya','राहुल':'Rahul','अर्जुन':'Arjun','नेहा':'Neha','रोहन':'Rohan','शर्मा':'Sharma','पटेल':'Patel','मेहता':'Mehta','दास':'Das',
 'आज':'aaj','कल':'kal','परसों':'parso','को':'ko','तक':'tak','रिपोर्ट':'report','भेजना':'bhejna','बनाना':'banana',
 'असाइन':'assign','एसाइन':'assign','डिलीट':'delete','टास्क':'task','हटाओ':'hatao','हटा':'hata','करो':'karo','कर':'kar','दो':'do',
 'है':'hai','की':'ki','का':'ka','के':'ke','और':'aur','मीटिंग':'meeting','कॉल':'call','मेल':'mail','ईमेल':'email','फाइल':'file',
 'अपडेट':'update','डिजाइन':'design','डिज़ाइन':'design','रिव्यू':'review','वेबसाइट':'website','हाई':'high','लो':'low','मीडियम':'medium','प्रायोरिटी':'priority'
}
const letters=Object.fromEntries(Array.from('कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसह').map((c,i)=>[c,'k kh g gh n ch chh j jh n t th d dh n t th d dh n p f b bh m y r l v sh sh s h'.split(' ')[i]]))
const vowels={'अ':'a','आ':'aa','इ':'i','ई':'ee','उ':'u','ऊ':'oo','ए':'e','ऐ':'ai','ओ':'o','औ':'au','ा':'a','ि':'i','ी':'i','ु':'u','ू':'oo','े':'e','ै':'ai','ो':'o','ौ':'au','ं':'n','ँ':'n','ृ':'ri','ॉ':'o','।':'.'}
export function roman(s){
 return s.replace(/[\u0900-\u097f]+/g,chunk=>chunk.split(/(।)/).map(word=>words[word]??Array.from(word,(c,i)=>{
  if(letters[c])return letters[c]+(letters[word[i+1]]?'a':'')
  if(c>='०'&&c<='९')return String(c.charCodeAt(0)-2406)
  return vowels[c]||''
 }).join('')).join(''))
}
