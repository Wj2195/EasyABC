import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {plan,clear,path,point,dist,blocked,slide} from '../plan.js'
import {Run,fresh,restore,goal,modes} from '../hauntings.js'
import {field} from '../film.js'
import cues from '../cues.js'
const sim=(s=fresh())=>new Run(s,()=>{})
const tick=(r,n=1,keys={})=>{for(let j=0;j<n;j++)r.update(1/60,keys)}
test('initial interaction and ordered goals',()=>{
 const r=sim()
 assert.equal(r.target.kind,'memory')
 r.interact();assert.equal(goal(r.s).kind,'map')
 r.s.x=0;r.s.z=-15.2;r.interact()
 assert.equal(r.s.floor,0)
 r.s.z=15;r.s.yaw=Math.PI;r.interact();assert.equal(r.s.won,false)
})
test('each objective is reachable through open doors without crossing walls',()=>{
 for(let n=0;n<2;n++){
   const l=plan(n),entry=point(0,n?-14:14)
   for(const door of l.doors)slide(door,1)
   for(const o of l.items){
     let start=entry,route=path(l,entry,o)
     assert.ok(route.length)
     for(const p of route){
       assert.ok(clear(l,start,p,.212),o.kind+' path')
       start=p
     }
     assert.ok(dist(o,start)<1.2,o.kind)
   }
   assert.ok(!clear(l,point(0,1.5),point(-5,1.5)))
   assert.ok(clear(l,point(0,3.5),point(-5,3.5)))
 }
})
test('wall blocks sight, attack and interaction',()=>{
 const g=sim();Object.assign(g.s,{x:1.83,z:1.5})
 Object.assign(g.hunter,{x:2.6,z:1.5,angle:-Math.PI/2,wait:20})
 g.grace=0;tick(g,26)
 assert.equal(g.hunter.state,'patrol');assert.equal(g.caught,0)
 assert.equal(g.target,null)
})
test('crouch, analog speed, diagonal normalization, sprint fatigue and wall clearance',()=>{
 const slow=sim(),fast=sim(),diag=sim()
 tick(slow,45,{z:-1,crouch:true});tick(fast,45,{z:-1});tick(diag,45,{x:-1,z:1})
 assert.ok(slow.eye<1.05&&fast.eye>1.5)
 assert.ok(slow.s.z>fast.s.z);assert.ok(Math.abs(dist(diag.s,fresh())-dist(fast.s,fresh()))<.05)
 tick(fast,80,{z:-1,run:true});assert.ok(fast.s.stamina<85)
 tick(slow,240,{x:1,z:1,run:true});assert.ok(!blocked(slow.l,slow.s.x,slow.s.z));assert.ok(slow.s.z<16.5)
})
test('dropping a bottle attracts a hunting search while a flare provides cover',()=>{
 const g=sim();g.grace=0
 Object.assign(g.hunter,{x:0,z:3,angle:Math.PI,wait:10})
 g.use('bottle');tick(g,69);assert.equal(g.bottle,null);assert.equal(g.hunter.state,'search')
 assert.equal(g.s.items.bottle,1)
 Object.assign(g.hunter,{x:0,z:14,angle:0})
 g.use('flare');tick(g,26)
 assert.equal(g.hunter.state,'flee');assert.equal(g.caught,0)
})
test('hiding stops movement, holding breath drains a separate reserve',()=>{
 const g=sim();Object.assign(g.s,{x:.6,z:13.62})
 g.hide();assert.ok(g.hidden)
 tick(g,120,{z:-1,hold:true});assert.equal(g.s.z,13.62);assert.ok(g.hold&&g.breath<80&&g.torch<.1)
 tick(g,290,{hold:true});assert.equal(g.hold,false)
 g.hide();assert.equal(g.hidden,null)
})
test('legacy objectives and loot survive restore and are placed safely',()=>{
 const s=restore({...fresh(),floor:1,version:3,card:true,x:21,z:87,seconds:94})
 assert.equal(s.floor,1);assert.equal(goal(s).kind,'fuse')
 assert.ok(s.memory&&s.map&&s.card);assert.equal(s.x,0)
 assert.equal(restore({won:true}),null)
 const game=sim(s)
 assert.ok(!blocked(game.l,s.x,s.z))
})
test('a full stack remains collectable, collected items and moved carts persist',()=>{
 const g=sim(),o=g.l.items.find(t=>t.kind==='battery')
 Object.assign(g.s,{x:o.x,z:o.z+1,yaw:0});g.s.items.battery=5;g.interact()
 assert.ok(!g.s.taken.includes(o.id))
 g.s.items.battery=4;g.interact();assert.ok(g.s.taken.includes(o.id))
 const p=g.l.props.find(a=>a.type==='cart'&&a.x>0)
 assert.ok(g.moveProp(p,p.x-.24,p.z))
 const h=sim(restore(JSON.parse(JSON.stringify(g.s))))
 assert.ok(h.s.taken.includes(o.id));assert.equal(h.l.props.find(a=>a.id===p.id).x,p.x)
})
test('idle stays quiet, a turn spawns an instant motionless harmless shadow, then it vanishes',()=>{
 const sounds=[],g=new Run(fresh(),(k,name)=>{if(k==='sound')sounds.push(name)})
 tick(g,330)
 assert.equal(g.ghost,null);assert.deepEqual(sounds,[])
 g.s.yaw+=.29;tick(g)
 assert.ok(g.ghost&&clear(g.l,g.s,g.ghost))
 const {x,z,angle}=g.ghost
 assert.equal(g.ghost.opacity,1);tick(g,26)
 assert.deepEqual([g.ghost.x,g.ghost.z,g.ghost.angle],[x,z,angle])
 assert.deepEqual(sounds,['startle'])
 tick(g,39);assert.equal(g.ghost,null);assert.equal(g.s.hp,100);assert.equal(g.caught,0)
 tick(g,90,{z:-1});assert.equal(g.ghost,null)
})
test('walking can trigger a visible shadow without turning',()=>{
 const g=sim();g.haunt=0;tick(g,42,{z:-1})
 assert.ok(g.ghost&&clear(g.l,g.s,g.ghost))
 assert.ok(dist(g.s,g.ghost)<5.61)
})
test('main ghost wails once on approach and never through a closed door',()=>{
 const sounds=[],g=new Run(fresh(),(k,name)=>{if(k==='sound')sounds.push(name)})
 const o=g.l.doors.find(o=>o.name==='RECEPTION')
 Object.assign(g.s,{x:o.x+1.05,z:o.z,yaw:Math.PI/2})
 Object.assign(g.hunter,{x:o.x-1,z:o.z,wait:20})
 g.grace=0;tick(g,45)
 assert.equal(g.caught,0);assert.equal(g.hunter.state,'patrol');assert.deepEqual(sounds,[])
 assert.equal(g.target.door,o);g.interact();tick(g,105)
 assert.equal(sounds.filter(s=>s==='approach').length,1)
 assert.ok(sounds.includes('open'))
})
test('every room and connecting door starts closed and operates from both sides',()=>{
 for(const floor of [0,1]){
   const g=sim({...fresh(),floor})
   for(const door of g.l.doors){
     assert.ok(!door.open&&!door.amount)
     if(door.type)continue
     const axis=door.side?'x':'z',a=point(door.x,door.z),b=point(door.x,door.z)
     a[axis]-=.75;b[axis]+=.75
     assert.ok(!clear(g.l,a,b))
     assert.ok(blocked(g.l,door.x,door.z))
     for(const [from,to] of [[a,b],[b,a]]){
       Object.assign(g.s,from,{yaw:Math.atan2(from.x-to.x,from.z-to.z)})
       assert.equal(g.target?.door?.id,door.id,'open '+door.id)
       g.interact();g.doors(.29);assert.ok(door.gap>0&&door.gap<1)
       g.doors(.32);assert.ok(clear(g.l,a,b))
       assert.ok(!blocked(g.l,door.x,door.z))
       Object.assign(g.s,to,{yaw:Math.atan2(to.x-from.x,to.z-from.z)})
       assert.equal(g.target?.door?.id,door.id,'close '+door.id)
       g.interact();g.doors(.61);assert.ok(!clear(g.l,a,b))
     }
   }
 }
})
test('door cannot close on player or cart and open state persists on reload',()=>{
 const g=sim(),door=g.l.doors.find(d=>d.name==='RECEPTION')
 Object.assign(g.s,{x:-1,z:door.z,yaw:Math.PI/2})
 g.interact();tick(g,42)
 const h=sim(restore(JSON.parse(JSON.stringify(g.s))))
 assert.ok(h.l.doors.find(d=>d.id===door.id).open)
 g.s.x=door.x+.17;g.interact();assert.ok(door.open)
 g.s.x=-1;g.interact();g.s.x=door.x;tick(g,12)
 assert.ok(door.open&&!blocked(g.l,g.s.x,g.s.z))
 g.s.x=-1
 const cart=g.l.props.find(p=>p.type==='cart')
 assert.ok(g.moveProp(cart,door.x,door.z))
 g.interact();assert.ok(door.open)
})
test('stairwell, ambulance bay and staff shutters can be reopened and closed before crossing',()=>{
 for(const floor of [0,1])for(const sign of [-1,1]){
   const g=sim({...fresh(),floor,card:true,power:true,x:0,z:sign*15,yaw:sign<0?0:Math.PI})
   const o=g.target.door
   assert.ok(o.type&&!o.open);g.interact();tick(g,95)
   assert.equal(g.s.floor,floor);assert.ok(!g.s.won&&o.open)
   assert.equal(g.target.door,o);g.interact();tick(g,95)
   assert.ok(!o.open&&!o.amount)
 }
})
test('captures deal damage, death stops simulation, new run can load checkpoint',()=>{
 let dead=0
 const r=new Run(fresh('Nightmare'),k=>{if(k==='lost')dead++})
 const save=restore(r.s)
 for(let j=0;j<2;j++){r.grace=0;Object.assign(r.hunter,{x:r.s.x,z:r.s.z-.5});tick(r,130)}
 assert.equal(r.s.hp,0);tick(r,120);assert.equal(dead,1)
 assert.equal(sim(save).s.hp,100)
})
test('bounded light fields, offline entry points, packed model and sound bank',()=>{
 const read=(name)=>fs.readFileSync(new URL('../'+name,import.meta.url))
 assert.ok(read('play.html').equals(read('index.html')))
 const script=read('sw.js').toString()
 for(const f of script.matchAll(/'\.\/([^']+)'/g))assert.ok(read(f[1].split('?')[0]).length)
 const bytes=read('media/figures.bin'),len=bytes.readUInt32LE(0),parts=JSON.parse(bytes.subarray(4,4+len))
 assert.equal(parts.reduce((sum,[name,v,i])=>sum+14*v+2*i,4+len),bytes.length)
 assert.ok(parts.find(([name])=>name==='head:face'))
 for(const cue of ['open','close','shutter','startle','approach','drip','cart','step0','step1','caught'])assert.ok(cues[cue])
 for(const cue of ['rain','air','motor','heart','storm','dread','page','hush','fan'])assert.equal(cues[cue],undefined)
 for(const n of [0,1]){
   const t=field(plan(n));assert.equal(t.image.data.length,4*240*396);t.dispose()
 }
})
// Steer toward the next interactable via the floor's walkable graph. All
// movement, resources, enemies and damage use the actual 60 Hz game updates.
for(const mode of modes)test('escape from new game using normal inputs on '+mode,()=>{
 let won=false,dead=false
 const log=[]
 const g=new Run(fresh(mode),t=>{
   if(t==='won')won=true
   if(t==='lost')dead=true
   if(t==='breaker')g.restart()
 })
 const s=g.s
 for(let j=0;j<180&&!won&&!dead;j++){
   const kind=goal(s).kind,item=g.l.items.find(o=>o.kind===kind)
   const route=path(g.l.nav,s,item),portal=kind==='exit'||kind==='stairs'
   for(let f=0;f<60&&!won&&!dead;f++){
     if(g.caught){tick(g);continue}
     if(!portal&&dist(s,item)<1.86){
       s.yaw=Math.atan2(s.x-item.x,s.z-item.z)
       if(g.target?.id===item.id){log.push(kind);g.interact();break}
     }
     if(g.danger&&s.items.flare&&dist(s,g.hunter)<3.64)g.use('flare')
     if(s.hp<=50&&s.items.med)g.use('med')
     while(route.length&&dist(s,route[0])<.21)route.shift()
     const p=portal&&dist(s,item)<1.8?item:route[0]||item
     s.yaw=Math.atan2(s.x-p.x,s.z-p.z)
     const door=g.target?.door
     if(door&&!door.open&&(!door.type||door.type===kind))g.interact()
     const floor=s.floor
     tick(g,1,{z:-1,run:g.danger})
     if(s.floor!==floor||won){log.push(kind);break}
     assert.ok(!blocked(g.l,s.x,s.z))
   }
 }
 assert.ok(won,JSON.stringify({log,goal:goal(s),hp:s.hp,x:s.x,z:s.z,target:g.target?.name}))
 assert.deepEqual(log,['memory','map','card','stairs','fuse','power','stairs','exit'])
})
test('quiet mix allows only sparse drips, including after pause or a scare',async()=>{
 const {Sound}=await import('../audio.js')
 const a=new Sound({volume:70}),heard=[]
 a.bind(fresh(),plan(0));a.buffer={};a.play=name=>heard.push(name)
 a.mix(60,false);assert.deepEqual(heard,[])
 a.enable(true);a.mix(60,true);assert.deepEqual(heard,[])
 for(let i=0;i<600;i++)a.mix(.1,false)
 assert.ok(heard.length>=4&&heard.length<=11)
 assert.ok(heard.every(c=>c==='drip'))
})
test('a closed door delays pursuit until the hunter physically opens it',()=>{
 const g=sim(),door=g.l.doors.find(d=>d.name==='RECEPTION')
 Object.assign(g.s,{x:-4.1,z:door.z})
 Object.assign(g.hunter,{x:-1.6,z:door.z,target:point(g.s.x,g.s.z),state:'search',wait:0,time:8})
 g.grace=0;tick(g,56)
 assert.equal(door.amount,0);assert.ok(g.hunter.x>door.x);assert.equal(g.caught,0)
 tick(g,110)
 assert.ok(door.open&&door.amount===1);assert.ok(g.hunter.x<door.x)
})
