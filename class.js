'use strict'
const bar=$('bar'),esc=s=>String(s).replace(/[&<>"']/g,x=>'&#'+x.charCodeAt(0)+';'),rand=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b%32]).join(''),byGroup=n=>'Группа '+n
let offline=false,teacher=false,me=null,room='',filter=0,mode='list',only=false,query='',state='',db,archive=[],students=new Map(),connections=new Map(),current='',joining=false,wait,previewUrl
let admin='',links=[],heartbeat
const portal=location.port!=='8730'
const localTeacher=portal||['localhost','127.0.0.1'].includes(location.hostname)
async function api(path,body={}){
 const res=await fetch('/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:teacher?room:me?.code,admin,token:me?.token,...body}),signal:AbortSignal.timeout(20000)})
 const obj=await res.json();if(!res.ok)throw Error(obj.error||'Нет связи');return obj
}
function startView(){if(teacher)dashboard();else if(me&&!joining)home();else login()}
function goLAN(event){
 event.preventDefault()
 let ip=$('address').value.trim().replace(/^http:\/\//,'').split(':')[0].split('/')[0]
 let n=ip.split('.').map(Number)
 if(n.length!==4||!n.every(i=>Number.isInteger(i)&&i>=0&&i<=255)||n.join('.')!==ip||!(n[0]===10||n[0]===192&&n[1]===168||n[0]===172&&n[1]>=16&&n[1]<=31||ip==='127.0.0.1')){
 $('nethelp').textContent='Введи адрес школьного компьютера из строки Students, например 192.168.1.15';return
 }
 location.assign('http://'+ip+':8730/')
}
function login(){
bar.hidden=true;$('roulette').hidden=true
view(`<div class="panel" id="login"><div class="row"><h2>Вход в класс</h2><button ${localTeacher?"":"hidden"} onclick="teacherLogin()">Я преподаватель →</button></div>
<p>Укажи имя или ник без фамилии. Код покажет преподаватель.</p>
<form onsubmit="join(event)"><label>Имя или ник<input required maxlength="24" id="nickname" autocomplete="off" placeholder="Например, Саша"></label>
<label>Твоя группа<select required id="number"><option value="">Выбери группу</option>${[1,2,3,4].map(n=>'<option value="'+n+'">'+byGroup(n)+'</option>').join('')}</select></label>
<label>Код класса<input required id="key" autocomplete="off" maxlength="24" placeholder="XXXX XXXX XXXX" style="text-transform:uppercase"></label><button class="go" id="enter">Войти →</button></form>
<div id="linkstate" role="status" class="warn"></div><p style="font-size:15px">Имя, номер группы и работу получит преподаватель. Работу могут показать классу. Не добавляй личные данные и фотографии людей.</p><details open><summary>Если связь не работает</summary><p>Заполни имя и группу. Без связи преподаватель не увидит тебя в списке. Передай ему файл на флешке.</p><button onclick="offlineStart()">Открыть задания без связи</button></details></div>`,true)
if(portal){
 $('login').insertAdjacentHTML('beforebegin',`<div class="panel" style="margin:0 0 18px"><h2>Подключиться к классу</h2><p id="nethelp">Введи IP-адрес, который покажет преподаватель. На следующей странице укажи имя, группу и код класса.</p>
 <form onsubmit="goLAN(event)"><label>Адрес компьютера преподавателя<input required id="address" placeholder="Например, 192.168.1.15" autocomplete="off"></label><button class="go">Перейти в класс →</button></form>
 <details style="margin-top:16px"><summary>Как запустить класс преподавателю</summary><p>На компьютере с Node.js распакуй архив и открой Start.cmd. Перейди в <a style="color:#75f5ce" href="http://127.0.0.1:8730/">кабинет на этом компьютере</a>. Сообщи детям адрес из строки Students и код из кабинета.</p><a style="color:#75f5ce" href="./KIBERone_Class.zip" download>Скачать сервер для Windows</a></details></div>`)
 $('login').querySelector('h2').textContent='Задания без связи'
 $('login').querySelector('p').textContent='Если нет подключения, сохрани работу на компьютере и передай преподавателю.'
 $('login').querySelector('form').onsubmit=e=>{e.preventDefault();offlineStart()}
 $('key').required=false;$('key').parentElement.hidden=true
 $('enter').textContent='Открыть задания'
 $('login').querySelector('details').remove()
 $('login').querySelector('.row button').textContent='Архив преподавателя'
}
$('key').value=location.hash.slice(1).replace(/[^A-Za-z0-9]/g,'').slice(0,12)
}
function offlineStart(){
if(joining){clearTimeout(wait);joining=false;}
let name=$('nickname').value.trim(),group=+$('number').value
if(!name||!group){$('enter').disabled=false;return showState('Укажи имя и выбери группу.')}
offline=true;me={name,group};toolbar();$('connected').textContent='Без связи';home()
}
function showState(s){state=s;if($('linkstate'))$('linkstate').textContent=s}
function toolbar(){
bar.hidden=false;$('roulette').hidden=false
bar.innerHTML=teacher?'<b>Кабинет преподавателя</b><button onclick="dashboard()">Мой класс</button><button onclick="home()">Задания</button><button onclick="leave()">Завершить</button>':
'<b>'+esc(me.name)+' · '+byGroup(me.group)+' <span id="connected" class="live">● В классе</span></b><button onclick="home()">Задания</button><button class="go" onclick="profile()">Моя работа ↑</button><button onclick="leave()">Выйти</button>'
}
function leave(){if(teacher&&!confirm('Завершить приём работ? Сохранённые проекты останутся в этом браузере.'))return
clearInterval(heartbeat);(portal||offline?Promise.resolve():api(teacher?'close':'leave')).catch(()=>{}).finally(()=>{sessionStorage.removeItem('k27');location.href=location.pathname})}
function join(e){
e.preventDefault();if(joining)return
let name=$('nickname').value.trim(),group=+$('number').value,code=$('key').value.replace(/[\s-]/g,'').toUpperCase()
if(!name||!group||!/^[A-Z2-9]{12}$/.test(code))return showState('Проверь имя, номер группы и 12 символов кода латиницей.')
let old=JSON.parse(sessionStorage.getItem('k27')||'null')
me={name,group,code,token:old&&old.name===name&&old.group===group&&old.code===code?old.token:rand()+rand()};connect()
}
async function connect(){
 if(joining)return
 joining=true;$('enter').disabled=true;showState('Подключаемся…')
 const who=me
 try{
 const data=await api('join',{name:me.name,group:me.group})
 if(me!==who||offline)return
 me.work=data.title;sessionStorage.setItem('k27',JSON.stringify(me));toolbar();home()
 heartbeat=setInterval(async()=>{try{let result=await api('ping');$('connected').textContent='● В классе';if(result.received&&result.received===result.version){me.work=result.title;if($('saved'))$('saved').textContent=result.title}}
 catch{$('connected').textContent='Нет связи с учителем'}},6000)
 }catch(e){if(!offline)showState(e.message)}
 finally{joining=false;if($('enter'))$('enter').disabled=false}
}
function profile(){
if(offline){popup('Передача без сети','<p>Сохрани проект как HTML, SB3, PNG или JPG. Передай файл преподавателю на флешке. Назови ему свой ник и номер группы.</p>');return}
view(`<button class="back" onclick="home()">← К заданиям</button><h2>${esc(me.name)} · ${byGroup(me.group)}</h2>
<div class="panel"><h3>Моя работа</h3><p>У преподавателя: <b id="saved">${esc(me.work||'Пока ничего')}</b></p>
<p>Отправь один файл до 5 МБ. Для сайта собери всё в один HTML. Для Scratch выбери SB3. Можно отправить скриншот PNG или JPG. Новая версия заменит предыдущую.</p>
<form onsubmit="submitProject(event)"><label>Название<input required maxlength="60" id="project" placeholder="Название проекта"></label><label>Файл<input required id="file" type="file" accept=".html,.htm,.sb3,.png,.jpg,.jpeg"></label><button class="go" id="upload">Отправить</button></form><div class="live" id="linkstate" role="status"></div></div>`)
}
function valid(ext,b){if(!(b instanceof Uint8Array)||!b.length||b.length>5242880)return false
return ['html','htm'].includes(ext)||(['jpg','jpeg'].includes(ext)&&b[0]===255&&b[1]===216)||(ext==='png'&&b[0]===137&&b[1]===80)||(ext==='sb3'&&b[0]===80&&b[1]===75)}
async function submitProject(e){
e.preventDefault();let f=$('file').files[0],title=$('project').value.trim(),ext=f.name.split('.').pop().toLowerCase()
if(!title||!f.size||f.size>5242880)return showState('Проверь название и размер файла (до 5 МБ).')
let bytes=new Uint8Array(await f.arrayBuffer())
if(!valid(ext,bytes))return showState('Нужен HTML, PNG, JPG или SB3.')
let btn=$('upload');btn.disabled=true;showState('Передача…')
try{
 let raw='';for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384))
 const {version}=await api('send',{title,ext,data:btoa(raw)})
 for(let i=0;i<30;i++){
 await new Promise(resolve=>setTimeout(resolve,1000))
 let r=await api('ping')
 if(r.received===version){me.work=title;if($('saved'))$('saved').textContent=title;showState('✓ Работа сохранена у преподавателя!');return}
 }
 showState('Пока нет подтверждения. Сохрани файл и уточни у преподавателя.')
}catch(e){showState('Не удалось передать. '+e.message)}finally{btn.disabled=false}
}
const teacherLogin=(()=>{
const verifier='7565cc265b36cba4a57dbbde71cfe9730f1128763ad9a4f10374dee226b3547b'
const salt=Uint8Array.from('c50c07717ec2385cbe20b7b45c45c5c2'.match(/../g),v=>parseInt(v,16))
function ask(){
 if(teacher||joining)return
 popup('Вход преподавателя','<form id="teacherForm" style="display:grid;text-align:left"><label>Пароль<input id="teacherPassword" type="password" autocomplete="off" required maxlength="128" autofocus></label><div role="alert" class="warn" id="authError"></div><button class="go" type="submit">Войти в кабинет</button></form>')
 const form=$('teacherForm'),input=$('teacherPassword'),button=form.querySelector('button'),error=$('authError')
 input.focus()
 form.onsubmit=async e=>{
  e.preventDefault()
  if(button.disabled)return
  button.disabled=true;error.textContent=''
  try{
   const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(input.value),'PBKDF2',false,['deriveBits'])
   input.value=''
   const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,256)
   const result=Array.from(new Uint8Array(bits),b=>b.toString(16).padStart(2,'0')).join('')
   if(!modal.open||form!==$('teacherForm'))return
   if(result!==verifier){error.textContent='Неверный пароль. Попробуй ещё раз.';input.focus();return}
   modal.close()
   Object.assign(window,{dashboard,invite,renderList,rate,saveScore,downloadWork,preview,localWork,importWork})
   openClass()
  }catch{error.textContent='Открой сайт по HTTPS в актуальном браузере.'}
  finally{button.disabled=false}
 }
}
function openDB(){return new Promise((ok,no)=>{const a=indexedDB.open('lesson-k27',1);a.onupgradeneeded=()=>a.result.createObjectStore('records',{keyPath:'id'});a.onerror=()=>no(a.error);a.onsuccess=()=>{db=a.result;ok()}})}
function tx(operation){return new Promise((ok,no)=>{let t=db.transaction('records','readwrite'),a=operation(t.objectStore('records'));t.oncomplete=()=>ok(a.result);t.onabort=()=>no(t.error)})}
async function openClass(){
if(teacher||joining)return
teacher=true;room=rand();current=room;toolbar();showState('Открываю комнату…');dashboard()
try{await openDB();archive=await tx(s=>s.getAll());dashboard()}catch{showState('Хранилище недоступно. Разреши хранение данных и перезагрузи страницу.');return}
try{
 if(portal){
 showState('Архив GitHub. Для приёма новых работ запусти Start.cmd и войди через http://127.0.0.1:8730/')
 dashboard();return
}
 let res=await api('open');admin=res.admin;links=res.links;showState('Приём работ открыт. Адрес для учеников: '+links.join(' или '));dashboard()
}catch{showState('Открой http://127.0.0.1:8730 на компьютере преподавателя.');return}
 let last=''
 async function refresh(){
 try{
 const list=await api('list')
 for(const d of list){
 let a=students.get(d.id)
 if(!a){a={...d,version:0,room};students.set(d.id,a)}
 if(d.online)connections.set(d.id,true);else connections.delete(d.id)
 if(d.version&&a.version!==d.version){
 const f=await api('get',{id:d.id})
 let bytes=Uint8Array.from(atob(f.data),ch=>ch.charCodeAt(0))
 if(!valid(f.ext,bytes))continue
 let updated={...a,title:f.title,ext:f.ext,version:f.version,date:Date.now(),score:0,blob:new Blob([bytes],{type:f.ext==='png'?'image/png':['jpg','jpeg'].includes(f.ext)?'image/jpeg':'application/octet-stream'})}
 await tx(s=>s.put(updated));Object.assign(a,updated);archive=archive.filter(x=>x.id!==a.id);archive.push(a)
 }
 if(a.version&&a.ack!==a.version){await api('ack',{id:a.id,version:a.version});a.ack=a.version}
 }
 let snapshot=JSON.stringify(list);if(snapshot!==last){last=snapshot;renderList()}
 showState('Приём работ открыт. Адрес для учеников: '+(links.join(' или ')||'Подключись к локальной сети'))
 }catch(e){showState('Проверь окно сервера и свободное место. '+e.message)}
 setTimeout(refresh,1200)
 }
 refresh()
}
function dashboard(){
view(`<div class="row"><h2>Мой класс</h2><button onclick="localWork()">Добавить с флешки</button><button ${portal?"hidden":""} onclick="invite()">Ссылка для учеников</button><span ${portal?"hidden":""} class="code">${room.match(/.{4}/g).join(' ')}</span></div>
<div class="live" id="linkstate" role="status">${esc(state)}</div>
<div class="row filter">${[['list','Участники'],['show','Выставка'],['archive','Архив работ']].map(([key,title])=>'<button class="'+(mode===key?'active':'')+'" onclick="mode=\''+key+'\';only=false;dashboard()">'+title+'</button>').join('')}</div>
<div class="row filter">${[0,1,2,3,4].map(n=>'<button class="'+(filter===n?'go':'')+'" onclick="filter='+n+';dashboard()">'+(n?byGroup(n):'Все группы')+'</button>').join('')}
<input aria-label="Поиск по имени" placeholder="Поиск по имени" value="${esc(query)}" oninput="query=this.value;renderList()">
${mode!=='archive'?'<label><input type="checkbox" '+(only?'checked':'')+' onchange="only=this.checked;renderList()"> В сети</label>':''}</div>
<p id="counts"></p><div class="people" style="margin-top:15px" id="people"></div>
<p style="margin-top:20px">Работы хранятся только в этом браузере на этом компьютере. Скачай нужные файлы до очистки данных. Новый вход преподавателя создаёт отдельную комнату.</p>`)
renderList()
}
async function invite(){let url=(links[0]||location.origin)+'/#'+room
popup('Вход для учеников','<p>Покажи код или передай ссылку только своей группе.</p><div class="code">'+room.match(/.{4}/g).join(' ')+'</div><textarea id="promptBox" readonly></textarea><button id="copy" class="go" onclick="copyText()">Скопировать ссылку с кодом</button>');$('promptBox').value=url}
let urls=[]
function renderList(){
if(!$('people'))return
urls.forEach(x=>URL.revokeObjectURL(x));urls=[]
let all=(mode==='archive'?archive:[...students.values()]).filter(a=>(!filter||a.group===filter)&&a.name.toLowerCase().includes(query.toLowerCase().trim()))
let list=all.filter(a=>(!only||connections.has(a.id))&&(mode==='list'||a.blob)).sort((a,b)=>mode==='archive'?b.date-a.date:a.group-b.group||a.name.localeCompare(b.name,'ru'))
$('counts').textContent=mode==='archive'?'Сохранено работ: '+list.length:'Участников: '+all.length+'   ·   В сети: '+all.filter(a=>connections.has(a.id)).length+'   ·   Работ: '+all.filter(a=>a.blob).length
$('people').innerHTML=list.map(a=>{
let picture=''
if(a.blob?.type.startsWith('image/')&&mode!=='list'){let u=URL.createObjectURL(a.blob);urls.push(u);picture='<img alt="Работа" loading="lazy" src="'+u+'">'}
return `<article class="person"><div class="row"><strong>${esc(a.name)}</strong><small class="${connections.has(a.id)?'live':'muted'}">${connections.has(a.id)?'● В сети':'○ Не в сети'}</small></div><p>${byGroup(a.group)} · ${new Date(a.date||a.joined).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</p>${picture}
${a.blob?'<p>'+esc(a.title)+' · '+a.ext.toUpperCase()+'</p><div class="row"><button class="go" onclick="preview(\''+a.id+'\')">Смотреть</button>'+(mode!=='show'?'<button onclick="rate(\''+a.id+'\')">★ '+(a.score?a.score+' из 10':'Оценить')+'</button>':'')+'</div>':'<p>Работа пока не сдана</p>'}</article>`
}).join('')||'<div class="panel">Здесь пока пусто. Проверь фильтры или дождись ребят.</div>'
}
function record(key){return archive.find(a=>a.id===key)}
function rate(key){let a=record(key);popup('Оценка · '+esc(a.name),'<p>Выбери оценку от 1 до 10. Её видит только преподаватель.</p><div class="marks">'+[1,2,3,4,5,6,7,8,9,10].map(n=>'<button class="'+(a.score===n?'go':'')+'" onclick="saveScore(\''+key+'\','+n+')">'+n+'</button>').join('')+'</div>')}
async function saveScore(key,n){
 if(!Number.isInteger(n)||n<1||n>10)return
 let a=record(key),buttons=modal.querySelectorAll('.marks button')
 buttons.forEach(b=>b.disabled=true)
 try{await tx(s=>s.put({...a,score:n}));a.score=n;if(modal.contains(buttons[0]))modal.close();renderList()}
 catch{buttons.forEach(b=>b.disabled=false);if(modal.contains(buttons[0]))modal.querySelector('p').textContent='Не удалось сохранить оценку. Проверь свободное место в браузере.'}
}
function downloadWork(key){let a=record(key),link=document.createElement('a');link.href=URL.createObjectURL(a.blob);link.download='G'+a.group+'-'+a.name.replace(/[^а-яА-ЯёЁa-zA-Z0-9_-]/g,'_')+'-'+a.date+'.'+a.ext;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)}
async function preview(key){
let a=record(key);modal.className='preview'
popup(esc(a.title)+' · '+esc(a.name)+' · '+byGroup(a.group),'<div id="showcase"></div><button style="margin-top:12px" onclick="downloadWork(\''+key+'\')">Скачать файл · '+a.ext.toUpperCase()+'</button>')
let box=$('showcase')
if(a.blob.type.startsWith('image/')){let img=new Image();img.src=URL.createObjectURL(a.blob);img.onload=()=>URL.revokeObjectURL(img.src);box.append(img)}
else if(a.ext==='sb3')box.textContent='Скачай проект и открой в Scratch через «Файл → Загрузить с компьютера».'
else {box.innerHTML='<p>Запускай только знакомые работы. Для показа нужен автономный HTML.</p><br><button class="go">Запустить в изолированном окне</button>'
box.querySelector('button').onclick=async()=>{let frame=document.createElement('iframe');frame.setAttribute('sandbox','allow-scripts');frame.referrerPolicy='no-referrer';frame.title='Проект ученика';frame.srcdoc='<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:; media-src data: blob:; font-src data:; base-uri \'none\'; form-action \'none\'">'+await a.blob.text();box.replaceChildren(frame)}}
}
function localWork(){
popup('Добавить с флешки','<form onsubmit="importWork(event)"><label>Автор<input id="author" required maxlength="24"></label><label>Группа<select required id="localgroup"><option value="">Выбери</option><option>1</option><option>2</option><option>3</option><option>4</option></select></label><label>Файл до 5 МБ<input type="file" id="localfile" required accept=".png,.jpg,.jpeg,.html,.htm,.sb3"></label><button class="go">Добавить</button></form><p id="localerr"></p>')
}
async function importWork(e){
e.preventDefault()
let f=$('localfile').files[0],name=$('author').value.trim(),group=+$('localgroup').value,ext=f.name.split('.').pop().toLowerCase()
if(!name||f.size>5242880||!valid(ext,new Uint8Array(await f.arrayBuffer()))){$('localerr').textContent='Проверь имя и файл (HTML, SB3, PNG, JPG до 5 МБ).';return}
let row={id:room+'-'+rand(),name,group,room,joined:Date.now(),date:Date.now(),title:f.name.slice(0,60),ext,blob:f.slice(0,f.size,ext==='png'?'image/png':['jpg','jpeg'].includes(ext)?'image/jpeg':'application/octet-stream'),score:0}
try{await tx(s=>s.put(row))}catch{$('localerr').textContent='Ошибка сохранения в браузере.';return}
archive.push(row);students.set(row.id,row);modal.close();only=false;query='';filter=0;mode='show';dashboard()
}

return ask
})()
window.addEventListener('pageshow',e=>{if(e.persisted&&teacher)location.reload()})
if(location.pathname.endsWith('index.html')&&location.protocol==='file:'){home()}else{
login()
let saved=JSON.parse(sessionStorage.getItem('k27')||'null')
if(saved&&(!location.hash||location.hash.slice(1)===saved.code)){$('nickname').value=saved.name;$('number').value=saved.group;$('key').value=saved.code}
}


