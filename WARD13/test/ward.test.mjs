import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {plan,clear,path,point,dist,blocked} from '../plan.js'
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
test('each objective can be reached from the hall without crossing a wall',()=>{
 for(let n=0;n<2;n++){
   const l=plan(n),entry=point(0,n?-14:14)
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
test('apparition appears in line of sight and leaves, separate from the hunter',()=>{
 const g=sim();tick(g,306)
 assert.ok(g.ghost&&clear(g.l,g.s,g.ghost))
 assert.ok(dist(g.hunter,g.ghost)>1);tick(g,260);assert.equal(g.ghost,null)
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
 assert.ok(Object.keys(cues).length>=27)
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
   const route=path(g.l,s,item)
   for(let f=0;f<60&&!won&&!dead;f++){
     if(g.caught){tick(g);continue}
     if(dist(s,item)<1.86){
       s.yaw=Math.atan2(s.x-item.x,s.z-item.z)
       if(g.target?.id===item.id){log.push(kind);g.interact();break}
     }
     if(g.danger&&s.items.flare&&dist(s,g.hunter)<3.64&&s.floor)g.use('flare')
     if(s.hp<=50&&s.items.med)g.use('med')
     while(route.length&&dist(s,route[0])<.21)route.shift()
     const p=route[0]||item
     s.yaw=Math.atan2(s.x-p.x,s.z-p.z)
     tick(g,1,{z:-1,run:g.danger})
     assert.ok(!blocked(g.l,s.x,s.z))
   }
 }
 assert.ok(won)
 assert.deepEqual(log,['memory','map','card','stairs','fuse','power','stairs','exit'])
})
