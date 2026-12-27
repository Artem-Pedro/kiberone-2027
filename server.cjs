'use strict'
const http=require('node:http'),fs=require('node:fs'),crypto=require('node:crypto'),os=require('node:os')
const port=8730,token=()=>crypto.randomBytes(24).toString('hex')
const addresses=Object.values((()=>{try{return os.networkInterfaces()}catch{return {}}})()).flat().filter(i=>!i.internal&&/^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(i.address)).map(i=>i.address)
const hosts=['localhost','127.0.0.1',...addresses].map(h=>h+':'+port)
const files={'/':'index.html','/index.html':'index.html','/class.js':'class.js'}
const people=new Map()
let code='',admin='',seq=0
function deny(msg){throw Error(msg)}
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('X-Frame-Options','DENY')
 const send=(obj,status=200)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(obj))}
 const host=req.headers.host,path=req.url.split('?')[0],local=req.socket.remoteAddress==='127.0.0.1'&&hosts.slice(0,2).includes(host)
 if(!hosts.includes(host)||(!local&&!/^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(req.socket.remoteAddress)))return send({},403)
 if(req.method==='GET'&&Object.hasOwn(files,path)){
 res.setHeader('Content-Type',path==='/class.js'?'application/javascript; charset=utf-8':'text/html; charset=utf-8')
 return res.end(fs.readFileSync(__dirname+'/'+files[path]))}
 if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')return send({},403)
 try{
 let parts=[],size=0
 for await(const buf of req){size+=buf.length;if(size>7100000)deny('Слишком большой файл');parts.push(buf)}
 let d=JSON.parse(Buffer.concat(parts)),now=Date.now()
 if(path==='/open'&&local){
 if(!/^[A-Z2-9]{12}$/.test(d.code))deny('Неверный код')
 code=d.code;admin=token();people.clear()
 return send({admin,links:addresses.map(ip=>'http://'+ip+':'+port)})}
 if(!code||d.code!==code)deny('Проверь код. Преподаватель должен открыть комнату.')
 if(local&&d.admin===admin){
 if(path==='/close'){code='';people.clear();return send({ok:true})}
 if(path==='/list')return send([...people.values()].map(({id,group,name,joined,version,seen})=>({id,group,name,joined,version,online:now-seen<30000})))
 if(path==='/get'){let a=people.get(d.id);if(!a?.file)deny('Файл недоступен');return send(a.file)}
 if(path==='/ack'){let a=people.get(d.id);if(a&&a.version===d.version){a.received=a.version;a.file=null}return send({ok:true})}}
 if(typeof d.token!=='string'||!/^[A-Z2-9]{24}$/.test(d.token))deny('Неверный вход')
 const id=code+'-'+d.token
 let row=people.get(id)
 if(path==='/join'&&!row){
 if(people.size>=80)deny('В классе слишком много участников')
 if(typeof d.name!=='string'||!d.name.trim()||d.name.length>24||![1,2,3,4].includes(d.group))deny('Проверь имя и группу')
 if([...people.values()].some(a=>a.name.toLowerCase()===d.name.trim().toLowerCase()&&a.group===d.group))deny('Добавь цифру к имени, такой ник уже есть.')
 row={id,name:d.name.trim(),group:d.group,joined:now,version:0,received:0};people.set(id,row)}
 if(!row)deny('Войди заново')
 row.seen=now
 if(path==='/send'){
 let {data,ext,title}=d
 if(typeof title!=='string'||!title.trim()||title.length>60||!['jpg','jpeg','png','sb3','html','htm'].includes(ext)||typeof data!=='string'||!data.length||data.length>6990508||!/^[a-zA-Z0-9+/]+=*$/.test(data)||Buffer.from(data,'base64').length>5242880)deny('Проверь формат и размер файла')
 row.version=++seq;row.file={title,ext,data,version:seq};row.title=title}
 if(path==='/leave')row.seen=0
 send({version:row.version,received:row.received,title:row.title})
 }catch(e){send({error:e.message.slice(0,120)},400)}
}).listen(port,'0.0.0.0',()=>{
 console.log('Teacher: http://127.0.0.1:'+port)
 for(let a of addresses)console.log('Students: http://'+a+':'+port)
 if(!addresses.length)console.log('No private LAN address. Connect to school Wi-Fi.')
 console.log('Keep this window open. Ctrl+C to stop.')
 if(process.platform==='win32')require('child_process').execFile('explorer.exe',['http://127.0.0.1:'+port])
})
