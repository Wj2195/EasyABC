import test from 'node:test'
import assert from 'node:assert/strict'
import {Room,cleanKey,validKey,newKey,cipher,nickname} from '../room.js'
import {Run,fresh,goal} from '../hauntings.js'
import {Hospital,Visitor} from '../party.js'
import {path,dist,blocked} from '../plan.js'
const copy=o=>JSON.parse(JSON.stringify(o))
const noop=()=>{}
const makeRun=()=>new Run(fresh('Story'),noop)
function build(){
 const members=[1,2,3,4].map(slot=>({id:String(slot).repeat(20),slot,name:'Player '+slot}))
 const hostRoom={me:members[0],members,mode:'Story'}
 const host=new Hospital(hostRoom,makeRun(),noop)
 const clients=members.slice(1).map(m=>new Visitor({id:m.id,now:Date.now,members},makeRun(),noop))
 function sync(){
   const data=host.state()
   for(const c of clients)c.state(copy(data))
 }
 function tick(n=1,inputs=[]){
   for(let i=0;i<n;i++){
     for(const [j,c] of clients.entries()){
       c.update(1/60,inputs[j+1]||{})
       const cmd=c.commands()
       if(cmd)host.input(c.room.id,copy(cmd))
     }
     host.update(1/60,inputs[0]||{})
     sync()
   }
 }
 sync()
 return {host,clients,sync,tick,members}
}
test('copyable room keys, nickname filtering and authenticated encryption',async()=>{
 for(let j=0;j<32;j++){
   const k=newKey()
   assert.ok(validKey(k));assert.equal(k,cleanKey(k.slice(0,4).toLowerCase()+' - '+k.slice(4)))
 }
 assert.equal(nickname('<a> /&"X'), 'a X')
 const a=await cipher('ABCD2345'),b=await cipher('ABCD2345'),x=await cipher('ABCD2346')
 assert.equal(a.topic,b.topic);assert.notEqual(a.topic,x.topic);assert.ok(!a.topic.includes('ABCD2345'))
 const msg={name:'A guest',id:'394783'}
 const packet=await a.seal(msg)
 assert.deepEqual(await b.open(packet),msg)
 await assert.rejects(x.open(packet));await assert.rejects(a.open(packet.slice(0,-4)))
})
test('four live room clients share one roster, refuse a fifth, replace a guest and close',async t=>{
 const real=globalThis.WebSocket,sockets=new Set(),participants=[]
 class Hub{
   constructor(){this.readyState=1;this.bufferedAmount=0;sockets.add(this);queueMicrotask(()=>this.onopen())}
   send(text){
     const m=JSON.parse(text)
     if(m.event==='phx_join'){
       this.topic=m.topic
       queueMicrotask(()=>this.onmessage({data:JSON.stringify({...m,event:'phx_reply',payload:{status:'ok'}})}))
     }else if(m.event==='broadcast'){
       for(const s of sockets)if(s!==this&&s.topic===m.topic)s.onmessage({data:text})
     }
   }
   close(){this.readyState=3;sockets.delete(this);this.onclose?.()}
 }
 globalThis.WebSocket=Hub
 t.after(async()=>{for(const r of participants)r.close();await Promise.all(participants.map(r=>r.channel?.out));globalThis.WebSocket=real})
 const wait=async f=>{
   for(let j=0;j<250&&!f();j++)await new Promise(resolve=>setTimeout(resolve,8))
   assert.ok(f())
 }
 async function connect(key=''){
   const r=new Room({host:!key,key,event:(type,a)=>{if(type==='end')r.reason=a}})
   participants.push(r)
   await r.open();await wait(()=>r.me||r.closed)
   return r
 }
 const host=await connect()
 assert.equal(host.start(),false)
 const guests=await Promise.all([connect(host.key),connect(host.key),connect(host.key)])
 await wait(()=>participants.every(r=>r.members.length===4))
 for(const r of guests)assert.deepEqual(r.members,host.members)
 const fifth=await connect(host.key);assert.match(fifth.reason,/full/)
 assert.ok(host.start());await wait(()=>guests.every(r=>r.playing))
 const slot=guests[1].me.slot
 guests[1].close();await wait(()=>host.members.length===3)
 const next=await connect(host.key)
 assert.equal(next.me.slot,slot);assert.ok(next.playing)
 host.close();await wait(()=>next.closed&&guests[0].closed&&guests[2].closed)
})
test('wrong key times out and departed players age out of the room',()=>{
 let now=16000
 const guest=new Room({key:newKey(),now:()=>now})
 guest.connected=true;guest.started=0
 guest.tick();assert.ok(guest.closed)
 const host=new Room({host:true,now:()=>now})
 host.connected=true;host.receive({t:'hello',from:guest.id})
 assert.equal(host.members.length,2);now+=22000;host.tick();assert.equal(host.members.length,1);host.close()
})
test('four players have separate positions, bags, stamina and lights, one wristband',()=>{
 const {host,clients,tick}=build()
 assert.ok(clients.every(c=>c.ready&&c.views().length===3))
 host.action('use');clients[0].action('light');clients[1].action('flare')
 tick(25,[{},{z:-1},{},{x:-1}])
 assert.ok([host,...clients].every(c=>c.run.s.memory&&c.run.s.taken.length===1))
 assert.ok(!clients[0].run.s.light&&host.run.s.light)
 assert.ok(clients[0].run.s.z<host.run.s.z-.5)
 assert.ok(clients[2].run.s.x<-.6)
 assert.equal(clients[1].run.s.items.flare,2);assert.equal(clients[0].run.s.items.flare,3)
 assert.equal(clients[1].pending.length,0)
})
test('a remote opening is applied once even with retries, duplicate taps and a stale position',()=>{
 const {host,clients,sync,tick}=build(),a=clients[0],b=clients[1]
 const door=host.run.l.doors.find(o=>o.name==='RECEPTION')
 for(const r of [host.list[1],host.list[2]])Object.assign(r.s,{x:-1.07,z:door.z,yaw:Math.PI/2})
 sync();a.run.s.yaw=b.run.s.yaw=Math.PI/2
 a.action('use');b.action('use')
 const first=copy(a.commands())
 host.input(a.room.id,first);host.input(a.room.id,first);host.input(b.room.id,copy(b.commands()))
 assert.ok(door.open);tick(45)
 for(const c of clients)assert.equal(c.run.l.doors.find(o=>o.id===door.id).amount,1)
 a.action('use');tick(45);assert.ok(!door.open)
 host.input(a.room.id,first);assert.ok(!door.open)
})
test('invalid or old input cannot teleport, open a door, or grant loot',()=>{
 const {host,clients}=build()
 const c=clients[0],r=host.list[1],before=copy(r.s)
 for(const frames of [[[1,2,99,999,0,0,7]],[[1,NaN,0,0,0,0,0]],[[1,.01,0,0,0,0,0,'constructor']]]){
   host.input(c.room.id,{epoch:1,life:1,x:9,card:true,frames})
 }
 assert.equal(r.s.x,before.x);assert.equal(r.s.z,before.z);assert.ok(!r.s.card)
 assert.ok(!host.run.l.doors.some(o=>o.open))
})
test('the hunter catches a guest, shares damage and respawns only the victim',()=>{
 const {host,clients,sync,tick}=build()
 const victim=host.list[1],x=host.run.s.x,z=host.run.s.z
 Object.assign(victim.s,{x:0,z:2});victim.grace=0
 Object.assign(host.run.hunter,{x:0,z:1.6,wait:10});sync()
 tick(1);assert.ok(clients[0].run.caught>0);assert.equal(host.run.caught,0)
 tick(105);assert.equal(host.run.s.x,x);assert.equal(host.run.s.z,z)
 assert.ok(host.run.s.hp<100);assert.equal(host.run.s.captures,1)
 for(const c of clients)assert.equal(c.run.s.hp,host.run.s.hp)
 assert.ok(victim.s.z<0);assert.equal(clients[0].life,2)
})
test('a guest takes all four to B1, restores power and exits for everyone',()=>{
 const {host,clients,sync,tick}=build(),driver=clients[2],r=host.list[3]
 const to=(x,z,yaw=0)=>{Object.assign(r.s,{x,z,yaw});r.dx=r.dz=0;sync();driver.run.s.yaw=yaw}
 const interact=()=>{driver.action('use');tick(1)}
 const step=(sign)=>{to(0,sign*15,sign>0?Math.PI:0);interact();tick(80);tick(37,[{},{},{},{z:-1}])}
 host.action('use')
 to(-5.27,3.7,Math.PI/2);interact()
 to(4.9,-4.6,-Math.PI/2);interact()
 assert.ok(host.run.s.card)
 step(-1);assert.equal(host.epoch,2)
 assert.ok([host,...clients].every(p=>p.run.s.floor===1))
 to(-5.4,-3.5,Math.PI/2);interact();assert.ok(host.run.s.fuse)
 to(5.12,12,-Math.PI/2);driver.action('restart');tick(1)
 assert.ok(clients.every(c=>c.run.s.power))
 step(-1);assert.equal(host.epoch,3);assert.ok(clients.every(c=>c.run.s.floor===0))
 step(1)
 for(const p of [host,...clients])assert.equal(p.result,'won')
})
test('normal movement and interaction can complete an entire four-player campaign',()=>{
 const {host,clients,sync}=build(),r=host.run,s=r.s
 const step=input=>{
   host.update(1/60,input);if(++frames%10===0||host.result)sync()
 }
 let frames=0
 for(let j=0;j<180&&!host.result;j++){
   const kind=goal(s).kind,item=r.l.items.find(o=>o.kind===kind)
   const route=path(r.l.nav,s,item),portal=kind==='exit'||kind==='stairs'
   for(let n=0;n<60&&!host.result;n++){
     if(r.caught){step({});continue}
     if(!portal&&dist(s,item)<1.86){
       s.yaw=Math.atan2(s.x-item.x,s.z-item.z)
       if(r.target?.id===item.id){host.action(kind==='power'?'restart':'use');break}
     }
     if(r.danger&&s.items.flare&&dist(s,r.hunter)<3.64)host.action('flare')
     if(s.hp<=50&&s.items.med)host.action('med')
     while(route.length&&dist(s,route[0])<.21)route.shift()
     const p=portal&&dist(s,item)<1.8?item:route[0]||item
     s.yaw=Math.atan2(s.x-p.x,s.z-p.z)
     const door=r.target?.door
     if(door&&!door.open&&(!door.type||door.type===kind))host.action('use')
     const floor=s.floor
     step({z:-1,run:r.danger})
     if(s.floor!==floor)break
     assert.ok(!blocked(r.l,s.x,s.z))
   }
 }
 assert.equal(host.result,'won')
 for(const c of clients)assert.equal(c.result,'won')
})
