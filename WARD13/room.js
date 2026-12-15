// Ephemeral room transport. No accounts, database writes or room directory.
// The browser publishable key only selects the existing EasyABC project.
const endpoint='wss://rygtjnzccemtpkjellgs.supabase.co/realtime/v1/websocket?apikey=sb_publishable_WQibr98hDPjOIVqA0twL1g_OVUxgynh&vsn=1.0.0'
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const random=n=>crypto.getRandomValues(new Uint8Array(n))
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('')
const uid=()=>hex(random(10))
const validID=id=>typeof id==='string'&&/^[a-f0-9]{20}$/.test(id)
export const newKey=()=>Array.from(random(8),i=>alphabet[i&31]).join('')
export const cleanKey=s=>String(s).toUpperCase().replace(/[\s-]/g,'')
export const validKey=s=>s.length===8&&Array.from(s).every(c=>alphabet.includes(c))
export const nickname=s=>typeof s==='string'?s.replace(/[^\p{L}\p{N} _-]/gu,'').trim().slice(0,14):''
export const label=p=>p.name||'Patient 0'+p.slot
export const colors=['#ffcc84','#81dfd5','#e7acfa','#a1c5ff']
const encoder=new TextEncoder(),decoder=new TextDecoder()
export async function cipher(code){
 if(!validKey(code))throw Error('Enter the eight characters of the room key.')
 const seed=await crypto.subtle.importKey('raw',encoder.encode(code),'PBKDF2',false,['deriveBits'])
 const bytes=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode('EasyABC/WARD13/rooms/1'),iterations:90000,hash:'SHA-256'},seed,384))
 const topic='realtime:ward13-'+hex(bytes.subarray(0,16))
 const key=await crypto.subtle.importKey('raw',bytes.subarray(16),'AES-GCM',false,['encrypt','decrypt'])
 return {topic,
   async seal(obj){
     const iv=random(12)
     const b=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,encoder.encode(JSON.stringify(obj)))
     return btoa(String.fromCharCode(...iv,...new Uint8Array(b)))
   },
   async open(data){
     if(typeof data!=='string'||data.length>72000)throw Error('Room packet size')
     const b=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
     return JSON.parse(decoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.subarray(0,12)},key,b.subarray(12))))
   }}
}
// Phoenix v1 text frames. Serialize the async crypto operations to keep order.
class Channel{
 constructor(box,change,receive){
   this.box=box;this.change=change;this.receive=receive;this.ref=0;this.retry=0
   this.out=this.incoming=Promise.resolve()
 }
 open(){
   if(this.closed)return
   const socket=this.socket=new WebSocket(endpoint)
   const deadline=setTimeout(()=>socket.close(),10000)
   const join=String(++this.ref)
   const push=(topic,event,payload,ref=String(++this.ref))=>{
     if(socket.readyState===1)socket.send(JSON.stringify({topic,event,payload,ref,join_ref:topic==='phoenix'?null:join}))
   }
   this.push=push
   socket.onopen=()=>push(this.box.topic,'phx_join',{config:{broadcast:{ack:false,self:false},presence:{enabled:false,key:''},postgres_changes:[],private:false}},join)
   socket.onmessage=e=>{
     if(this.closed||this.socket!==socket||typeof e.data!=='string'||e.data.length>74000)return
     let m
     try{m=JSON.parse(e.data)}catch{return}
     if(m?.topic==='phoenix'){if(m.ref===this.beat)this.beat=null;return}
     if(m?.topic!==this.box.topic)return
     if(m.event==='phx_reply'&&String(m.ref)===join){
       if(m.payload?.status!=='ok'){socket.close();return}
       clearTimeout(deadline);this.up=true;this.retry=0;this.beat=null
       clearInterval(this.timer)
       this.timer=setInterval(()=>{
         if(this.beat)return socket.close()
         this.beat=String(++this.ref);push('phoenix','heartbeat',{},this.beat)
       },20000)
       this.change(true)
     }else if(m.event==='broadcast'&&m.payload?.event==='ward'){
       this.incoming=this.incoming.then(async()=>{
         const packet=await this.box.open(m.payload.payload?.data)
         if(!this.closed&&socket===this.socket)this.receive(packet)
       }).catch(()=>{})
     }else if(m.event==='phx_error'||m.event==='phx_close'||m.event==='system'&&m.payload?.status==='error')socket.close()
   }
   socket.onerror=()=>socket.close()
   socket.onclose=()=>{
     clearTimeout(deadline);clearInterval(this.timer)
     if(this.closed||this.socket!==socket)return
     this.up=false;this.change(false)
     this.reconnect=setTimeout(()=>this.open(),Math.min(4500,750*2**this.retry++))
   }
 }
 send(packet){
   const conn=this.socket
   if(!this.up||conn.bufferedAmount>180000)return
   this.out=this.out.then(async()=>{
     const data=await this.box.seal(packet)
     if(conn===this.socket&&this.up)this.push(this.box.topic,'broadcast',{type:'broadcast',event:'ward',payload:{data}})
   }).catch(()=>{})
 }
 close(){
   this.closed=true;clearInterval(this.timer);clearTimeout(this.reconnect)
   const end=()=>{this.up=false;this.socket?.close()}
   this.out.finally(end)
 }
}
// Each guest can use one reliable data channel to the host. The encrypted
// broadcast connection remains usable if WebRTC or UDP is unavailable.
class Direct{
 constructor(offerer,signal,received){
   const pc=this.pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]})
   this.signal=signal;this.received=received
   pc.ondatachannel=e=>this.bind(e.channel)
   if(offerer){this.bind(pc.createDataChannel('ward'));this.describe('offer').catch(()=>this.close())}
 }
 bind(d){
   if(this.data)return d.close()
   this.data=d
   d.onmessage=e=>{
     if(typeof e.data==='string'&&e.data.length<56000)try{this.received(JSON.parse(e.data))}catch{}
   }
 }
 async describe(type){
   const pc=this.pc
   await pc.setLocalDescription(type==='offer'?await pc.createOffer():await pc.createAnswer())
   if(pc.iceGatheringState!=='complete')await new Promise(resolve=>{
     const done=()=>{clearTimeout(timer);pc.onicegatheringstatechange=null;resolve()}
     const timer=setTimeout(done,2450)
     pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete')done()}
   })
   if(!this.closed)this.signal({type,sdp:pc.localDescription.sdp})
 }
 async accept(desc){
   if(!desc||!['answer','offer'].includes(desc.type)||typeof desc.sdp!=='string'||desc.sdp.length>16000||!desc.sdp.includes('m=application')||/m=(audio|video)/.test(desc.sdp))return
   await this.pc.setRemoteDescription(desc)
   if(desc.type==='offer')await this.describe('answer')
 }
 get online(){return this.data?.readyState==='open'&&!this.closed&&this.pc.connectionState!=='disconnected'}
 send(data){if(!this.online||this.data.bufferedAmount>128000)return false
   try{this.data.send(JSON.stringify(data));return true}catch{return false}
 }
 close(){this.closed=true;this.pc.close()}
}
const modes=['Survival','Story','Nightmare']
export class Room{
 constructor({host=false,key='',name='',mode='Survival',event=()=>{},now=()=>Date.now()}={}){
   this.host=host;this.id=uid();this.key=host?newKey():cleanKey(key);this.name=nickname(name)
   this.mode=modes.includes(mode)?mode:modes[0];this.event=event;this.now=now
   this.members=host?[{id:this.id,name:this.name,slot:1}]:[]
   this.leader=host?this.id:null;this.links=new Map();this.seen=new Map()
   this.playing=false;this.closed=false;this.connected=false
   this.lastSync=this.lastRoster=this.lastInput=this.lastSend=0
 }
 get me(){return this.members.find(p=>p.id===this.id)}
 get others(){return this.members.filter(p=>p.id!==this.id)}
 get direct(){return this.host?this.others.length>0&&this.others.every(p=>this.links.get(p.id)?.online):!!this.links.get(this.leader)?.online}
 async open(){
   if(!globalThis.crypto?.subtle||!globalThis.WebSocket)throw Error('Open WARD 13 in a secure browser to play online.')
   const box=await cipher(this.key)
   if(this.closed)return
   this.started=this.now()
   this.channel=new Channel(box,on=>{
     this.connected=on
     if(on){
       this.offlineAt=0
       if(this.host){this.roster();this.event('list')}
       else this.hello()
     }else this.offlineAt||=this.now()
     this.event('network')
   },m=>this.receive(m))
   this.channel.open()
   this.timer=setInterval(()=>this.tick(),40)
 }
 broadcast(t,body={},to=''){
   this.channel?.send({...body,t,from:this.id,to})
 }
 hello(){this.lastSend=this.now();this.broadcast('hello',{name:this.name},this.leader||'')}
 roster(){
   this.lastRoster=this.now();this.broadcast('list',{members:this.members,game:this.playing,mode:this.mode})
 }
 start(){
   if(!this.host||this.playing||this.members.length<2||!this.connected)return false
   this.playing=true;this.roster();this.event('start');return true
 }
 end(reason){
   if(this.closed)return
   this.close();this.event('end',reason)
 }
 close(){
   if(this.closed)return
   this.broadcast(this.host?'closed':'bye',{},this.host?'':this.leader)
   this.closed=true;clearInterval(this.timer)
   for(const link of this.links.values())link.close()
   this.links.clear();this.channel?.close()
 }
 remove(id){
   if(!this.host||id===this.id)return
   this.links.get(id)?.close();this.links.delete(id);this.seen.delete(id)
   this.members=this.members.filter(p=>p.id!==id)
   this.roster();this.event('list')
 }
 link(id,offerer){
   if(!globalThis.RTCPeerConnection)return
   try{
     this.links.get(id)?.close()
     const link=new Direct(offerer,desc=>this.broadcast('signal',{desc},id),
       data=>{if(this.links.get(id)===link&&['input','state'].includes(data?.t))this.receive({...data,from:id,to:this.id})})
     this.links.set(id,link)
     return link
   }catch{}
 }
 receive(m){
   if(this.closed||!m||!validID(m.from)||m.from===this.id||m.to&&m.to!==this.id)return
   const id=m.from,now=this.now()
   if(this.host){
     if(m.t==='hello'){
       if(!this.members.some(p=>p.id===id)){
         if(this.members.length>=4){this.broadcast('full',{},id);return}
         const slot=[2,3,4].find(n=>!this.members.some(p=>p.slot===n))
         this.members=[...this.members,{id,slot,name:nickname(m.name)}].sort((a,b)=>a.slot-b.slot)
         this.seen.set(id,now);this.roster();this.event('list');this.link(id,true)
       }else {this.seen.set(id,now);this.roster()}
       return
     }
     if(!this.seen.has(id))return
     this.seen.set(id,now)
     if(m.t==='bye')this.remove(id)
     if(m.t==='signal'&&m.desc?.type==='answer')this.links.get(id)?.accept(m.desc).catch(()=>{})
     if(this.playing&&m.t==='input')this.event('input',id,m.data)
     return
   }
   if(this.leader&&this.leader!==id)return
   if(m.t==='full'&&m.to===this.id&&!this.leader)return this.end('Room full. All four places are taken.')
   if(m.t==='list'){
     const a=m.members
     if(!Array.isArray(a)||!a.length||a.length>4||a[0]?.id!==id||a[0]?.slot!==1||
       !a.every(p=>validID(p?.id)&&Number.isInteger(p.slot)&&p.slot>=1&&p.slot<=4)||
       new Set(a.map(p=>p.slot)).size!==a.length||new Set(a.map(p=>p.id)).size!==a.length||!modes.includes(m.mode))return
     if(!a.some(p=>p.id===this.id)){if(this.leader)this.hello();return}
     this.leader=id;this.lastSync=now
     const next=a.map(p=>({id:p.id,slot:p.slot,name:nickname(p.name)}))
     const changed=JSON.stringify(next)!==JSON.stringify(this.members)||this.mode!==m.mode
     this.members=next;this.mode=m.mode
     if(changed)this.event('list')
     if(m.game===true&&!this.playing){this.playing=true;this.event('start')}
     return
   }
   if(id!==this.leader)return
   this.lastSync=now
   if(m.t==='closed')this.end('The host closed the room.')
   if(m.t==='signal'&&m.desc?.type==='offer')this.link(id,false)?.accept(m.desc).catch(()=>{})
   if(this.playing&&m.t==='state')this.event('state',m.data)
 }
 tick(){
   if(this.closed)return
   const now=this.now()
   if(!this.connected&&now-(this.offlineAt||this.started)>22000&&!this.direct)return this.end('Connection lost. Check your internet and try again.')
   if(this.host){
     if(now-this.lastRoster>4500)this.roster()
     for(const [id,t] of this.seen)if(now-t>21000)this.remove(id)
     if(!this.playing||!this.others.length||now-this.lastSend<(this.direct?64:175))return
     const data=this.event('snapshot')
     if(!data)return
     this.lastSend=now
     const packet={t:'state',data}
     if(!this.direct||!this.others.every(p=>this.links.get(p.id).send(packet)))this.broadcast('state',{data})
   }else if(!this.leader){
     if(this.connected&&now-this.started>11500)return this.end('Room not found. Check the key and make sure the host is online.')
     if(now-this.lastSend>1700&&this.connected)this.hello()
   }else{
     if(now-this.lastSync>22000)return this.end('The host is no longer connected.')
     if(now-this.lastSend>3500){this.broadcast('ping',{},this.leader);this.lastSend=now}
     if(this.playing&&now-this.lastInput>=(this.direct?60:230)){
       const data=this.event('commands')
       if(!data)return
       this.lastInput=now
       if(!this.links.get(this.leader)?.send({t:'input',data}))this.broadcast('input',{data},this.leader)
     }
   }
 }
}
