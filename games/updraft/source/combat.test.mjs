// Offline checks for the actual game simulation. Run with Node 22+.
// No accounts, network calls or browser extensions are needed.
import assert from 'node:assert/strict'
import {test} from 'node:test'
globalThis.WebSocket=undefined
const noop=()=>{}
const context=new Proxy({canvas:{},getImageData:(_,__,w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  createLinearGradient:()=>context,createRadialGradient:()=>context},{get:(o,k)=>o[k]||noop})
globalThis.document={getElementById:()=>context,createElement:()=>({getContext:()=>context}),addEventListener:noop}
globalThis.window=globalThis
globalThis.addEventListener=noop
globalThis.localStorage={getItem(){return null},setItem:noop}
const {V,scene,T,makeSky,lighting,rng}=await import('../engine.js')
const {makeCity,buildings,trace,solidAt}=await import('../city.js')
const {setupFX}=await import('../fx.js')
const {initLife,items,cabs}=await import('../life.js')
const {stepBalls,clearBalls,launchBall}=await import('../orbs.js')
const {startingState,tick,travel,service,fly}=await import('../play.js')
const {action,attackPath,grabbable,tickStory,startEvent,clearStory,hurt}=await import('../story.js')
const {imprison}=await import('../bastion.js')
const {resetStructures}=await import('../structures.js')
const {createRivals,tickRivals,findCover,exposed,hitRival}=await import('../rivals.js')
const {eye}=await import('../paths.js')
const {Squad,validPose,pose}=await import('../squad.js')
scene.fog=new T.FogExp2();makeSky();lighting(17,'Clear',4);makeCity();initLife();setupFX()
Math.random=rng(4495)
function arena(id=0){
 const g=startingState({},noop,noop,false)
 g.hero=id;g.incident=null;g.nextCrime=Infinity;g.invul=0
 g.p.pos.set(0,310,35);g.p.pitch=g.p.yaw=0
 createRivals(g)
 g.bots.forEach((o,i)=>{o.pos.set(0,310,-10-i*15);o.protectUntil=0;o.home.copy(o.pos)})
 return g
}
function steps(g,n,run=null){
 for(let i=0;i<n;i++){g.t+=.025;run?.();stepBalls(g,.025)}
}
for(const hero of [0,1,2,3,4])for(const charge of [0,1]){
 test('Fixed path, dodge and interception · hero '+hero+' charge '+charge,()=>{
   const g=arena(hero),[first,second,third]=g.bots
   const preview=attackPath(g,'air',charge)
   assert.equal(preview.dest,first)
   action(g,'air',charge);assert.equal(first.hp,120)
   steps(g,4);const shot=g.shots[0],dir=shot.dir.clone()
   first.pos.x+=4;g.p.yaw=.5
   steps(g,5);assert(shot.dir.equals(dir))
   steps(g,35)
   assert.equal(first.hp,120);assert(second.hp<120);assert.equal(third.hp,120)
   assert.equal(g.shots.length,0)
   first.pos.x=3.1;second.pos.x=3.1;third.pos.x=3.1;g.p.yaw=0;g.cool=0
   assert(!attackPath(g,'air',charge).dest)
   const before=second.hp
   action(g,'air',charge);steps(g,130)
   assert.equal(first.hp,120);assert.equal(second.hp,before);assert.equal(third.hp,120)
 })
}
test('A shield raised in flight absorbs 75% of a shot. Cover is solid.',()=>{
 const g=arena(1),[b]=g.bots
 action(g,'air',1);steps(g,9);b.guard=true;steps(g,28)
 const remaining=120-Math.round(156*.67)*.25
 assert.equal(b.hp,remaining)
 const w=buildings.find(w=>w.h>60)
 g.p.pos.set(w.a-5,28,w.z);b.pos.set(w.b+3,28,w.z);b.guard=false
 g.p.yaw=Math.PI/2;g.cool=0
 const preview=attackPath(g,'air',1)
 assert.equal(preview.hit,w);action(g,'air',1);steps(g,25)
 assert.equal(b.hp,remaining);assert(w.burn>0)
})
test('Melee swings resolve after wind-up against current positions',()=>{
 for(const [kind,delay] of [['jab',6],['uppercut',11]]){
   const g=arena(1),[b]=g.bots
   b.pos.copy(g.p.pos).z-=2
   action(g,kind);assert.equal(b.hp,120)
   b.pos.x=18;steps(g,delay);assert.equal(b.hp,120)
   b.pos.x=0;g.cool=0;g.skillReady=null;action(g,kind);steps(g,delay)
   assert(b.hp<120)
 }
})
test('Lift hits a moving rival. Shield resists the hold, and Throw remains directed.',()=>{
 const g=arena(),[b]=g.bots
 assert.equal(grabbable(g),b)
 b.guard=true;action(g,'skill');assert(!g.p.held);assert(b.hp<120&&b.hp>114)
 b.guard=false;g.cool=0;g.t+=5.1;b.pos.x=4;action(g,'skill')
 assert.equal(g.p.held,b);assert(!g.shots?.length)
 const life=b.life
 steps(g,19,()=>tickStory(g,.025))
 assert(b.pos.distanceTo(g.p.pos)<6)
 g.cool=0;g.p.yaw=Math.PI/2;action(g,'skill')
 assert(!g.p.held&&b.thrown&&b.velocity.x>40)
 steps(g,56,()=>tickStory(g,.025))
 assert(!b.thrown&&!b.held);assert.equal(b.life,life);assert(b.pos.x>40)
})
test('Four new powers, independent cooldowns, flight, landing and food without hunger',()=>{
 const g=arena()
 const origin=g.p.pos.clone()
 action(g,'extra');assert(g.p.anchor)
 g.p.pos.x+=22;g.cool=0;action(g,'extra');assert(g.p.pos.equals(origin));assert(!g.p.anchor)
 g.cool=0;action(g,'extra');assert(!g.p.anchor)
 const before=g.bots[0].hp
 g.hero=1;action(g,'extra');assert.equal(g.bots[0].hp,before-Math.round(87*.67))
 assert(!g.shots?.length)
 clearBalls(g);g.hero=2;g.cool=0;action(g,'extra')
 assert(g.p.surgeUntil>g.t)
 g.bots=[];for(let i=0;i<28;i++)tick(g,.025,{z:1})
 assert(g.p.vel.length()>31)
 g.hero=3;g.cool=0;action(g,'extra');assert(!exposed(g))
 g.cool=0;action(g,'air');assert(exposed(g))
 travel(g,V(0,0,19));tick(g,.025,{rise:true});assert(g.p.fly)
 for(let i=0;i<60;i++)tick(g,.025,{down:true})
 assert(!g.p.fly&&g.p.grounded);assert(!('hunger' in g.snapshot()))
 g.p.hp=30;g.p.stamina=5;service(g,'meal')
 assert.equal(g.p.hp,55);assert.equal(g.p.stamina,50)
})
test('Mobile Fly and Land toggle takeoff, descent and re-hover independently of powers',()=>{
 const g=arena()
 g.bots=[];travel(g,V(0,0,19))
 const p=g.p
 fly(g);assert(p.fly&&p.vel.y>0)
 for(let i=0;i<16;i++)tick(g,.025,{rise:true})
 assert(p.fly&&p.pos.y>3)
 fly(g);tick(g,.025,{})
 assert(!p.fly&&!p.grounded&&p.vel.y<0)
 fly(g);assert(p.fly&&p.vel.y>0)
 fly(g)
 for(let i=0;i<50;i++)tick(g,.025,{})
 assert(!p.fly&&p.grounded&&!p.anchor)
 p.captor={};fly(g);assert(!p.fly);p.captor=null
 p.hp=0;fly(g);assert(!p.fly)
})
test('Three opponents use cover and civilian disguises, recover and return to flight',()=>{
 const g=arena()
 travel(g,V(0,0,0));assert(!exposed(g))
 const [b]=g.bots
 const threat=V(0,6,45),spot=findCover(b,threat)
 assert(!solidAt(spot.x,spot.z,.55))
 assert(trace(threat,spot.clone().add(V(0,1,0))).hit)
 b.pos.set(0,18,12);b.hp=24
 g.bots.slice(1).forEach(other=>{other.hp=0;other.revive=500})
 const modes=new Set()
 for(let i=0;i<480;i++){
   steps(g,1,()=>tickRivals(g,.025,noop))
   modes.add(b.mode)
   assert(!b.target)
   if(b.disguised)assert(b.grounded&&!b.fly&&!b.guard)
 }
 assert(modes.has('retreat')&&modes.has('disguise')&&modes.has('patrol'),[...modes].join(','))
 assert(b.hp>24&&b.fly)
})
test('Rivals choose evasion, shield and chase according to incoming shots and resources',()=>{
 const g=arena(3),[b]=g.bots
 g.bots=[b];b.hero=1;b.cool=5;b.stamina=4;b.pos.z=-40
 steps(g,1,()=>tickRivals(g,.025,noop))
 assert.equal(b.mode,'chase');assert.equal(b.target,g.p)
 b.pos.z=-3;b.vel.setScalar(0)
 const attack=()=>launchBall(g,3,{palm:eye(g.p),end:eye(b),strength:.9,owner:g.p},noop)
 attack()
 steps(g,8,()=>tickRivals(g,.025,noop))
 assert(b.guard)
 b.shieldUntil=0;b.dodgeReady=0;b.shieldReady=99;b.stamina=100
 clearBalls(g);attack()
 steps(g,8,()=>tickRivals(g,.025,noop))
 assert.equal(b.mode,'dodge');assert(!b.guard)
 hitRival(g,b,98,V(0,0,-1));steps(g,4,()=>tickRivals(g,.025,noop));assert(b.flee)
})
test('Battle dodge on the receiving device, a confirmed hit, grip, throw and shield escape',async()=>{
 const games=[arena(0),arena(1)]
 const members=games.map((g,i)=>({id:'demo'+i,hero:i,peer:'peer'+i,playing:true,hp:100,kos:0,outs:0,wins:0,safe:0}))
 let hits=0
 for(const [i,g] of games.entries()){
   g.bots=null;g.p.pos.set(0,310,i?0:32)
   const room=new Squad({peer:members[i].peer,code:'LOCAL',stamp:1,members,mode:'battle',age:0},noop)
   clearInterval(room.timer)
   room.attach(g,Array.from({length:5},()=>({root:{},update:noop})),noop)
   room.call=async op=>{if(op==='strike')hits++;return {}}
   room.poll=noop
   room.relay={ready:true,close:noop,watch:noop,
     send(q){assert(validPose(q));games[1-i].party.receive(room.peer,q,true)},
     message(event,data){games[1-i].party.contact(room.peer,event,data)}}
 }
 const [kai,ember]=games
 function sync(){
   for(const g of games)g.party.relay.send(g.party.pack())
   for(const g of games)g.party.frame(.075)
 }
 sync()
 const shoot=async dodge=>{
   kai.cool=0;kai.p.xp=100;action(kai,'air',0)
   if(dodge)ember.p.pos.x=8
   steps(kai,15);await Promise.resolve()
   ember.p.pos.x=0
 }
 await shoot(true);assert.equal(hits,0)
 await shoot(false);assert.equal(hits,1)
 const grip=()=>{
   kai.p.xp=100;kai.cool=0;kai.skillReady=null
   action(kai,'skill');sync()
   steps(kai,19);sync();sync()
   assert(ember.p.captor);assert(kai.p.held?.carried)
   for(let i=0;i<15;i++){tick(ember,.025,{});tick(kai,.025,{});sync()}
   assert(ember.p.pos.distanceTo(kai.p.pos)<6)
 }
 grip();tick(ember,.025,{shield:true});sync();tick(kai,.025,{})
 assert(!ember.p.captor&&!kai.p.held)
 tick(ember,.025,{});ember.t+=9;ember.p.pos.set(0,310,0);sync()
 grip();kai.cool=0;kai.p.yaw=Math.PI/2;action(kai,'skill');sync()
 assert(!ember.p.captor&&ember.p.toss)
 const start=ember.p.pos.x
 tick(ember,.025,{});assert(ember.p.pos.x>start+1)
 for(const g of games)g.party.stop()
})


test('Shoulder camera aims through the reticle at short and long distances, including vertical dodges',async()=>{
 const {follow}=await import('../play.js')
 const {camera}=await import('../engine.js')
 camera.aspect=16/9
 for(const range of [3,16,70,194]){
   const g=arena(3),b=g.bots[0]
   g.bots=[b]
   follow(g,.025)
   const sight=g.sight
   b.pos.copy(sight.origin).addScaledVector(sight.dir,range+4.4);b.pos.y-=1.05
   const projected=eye(b).project(camera)
   assert(Math.hypot(projected.x,projected.y)<.0001)
   assert.equal(attackPath(g,'air',1).dest,b)
   action(g,'air',1)
   b.pos.y+=5
   steps(g,130);assert.equal(b.hp,120)
 }
})
test('Bot Lift locks instantly and a raised shield frees the player',()=>{
 const g=arena(1),kai=g.bots[0]
 kai.pos.set(0,310,0);kai.hero=0;kai.cool=0;kai.skillReady=0;kai.think=0
 g.bots=[kai]
 const update=()=>tickRivals(g,.025,noop)
 steps(g,1,update)
 assert(!g.shots?.length);assert.equal(g.p.captor,kai)
 g.p.pos.x=8;steps(g,5,update);assert.equal(g.p.captor,kai)
 tick(g,.025,{shield:true});assert(!g.p.captor)
})
test('A released bot blast can be avoided by flying sideways during its flight',()=>{
 const g=arena(0),b=g.bots[1]
 b.pos.set(0,310,-27);b.cool=0;b.think=0;b.skillReady=50;b.extraReady=50
 g.bots=[b]
 let damage=0
 const run=()=>tickRivals(g,.025,(g,n)=>damage+=n)
 steps(g,2,run)
 assert.equal(g.shots[0].owner,b)
 for(let i=0;i<30;i++){g.p.pos.x+=.4;steps(g,1,run)}
 assert.equal(damage,0)
})


test('Prison auto-locks and binds a moving rival immediately, then releases after four seconds',()=>{
 const g=arena(4),[b]=g.bots
 g.bots=[b];b.pos.x=12;b.vel.set(21,14,-5)
 assert(!attackPath(g,'air',1).dest)
 assert.equal(attackPath(g,'prison').dest,b)
 action(g,'skill')
 assert.equal(g.p.xp,78);assert.equal(g.skillReady[4],9)
 assert(!g.shots?.length)
 const cage=g.locks.get(b),pos=b.pos.clone()
 assert.equal(cage.root.parent,scene);assert.equal(b.prisonUntil,4)
 for(let i=0;i<158;i++)tick(g,.025,{})
 assert(b.pos.equals(pos));assert.equal(b.mode,'imprisoned')
 g.t=b.prisonUntil;tick(g,.025,{})
 assert.equal(cage.root.parent,null);assert(!g.locks.size)
 clearStory(g)
})
test('Prison prioritises the reticle, skips hidden and protected targets and spends nothing on an empty cast',()=>{
 const g=arena(4),[near,centre,last]=g.bots
 near.pos.set(15,310,29);last.pos.z=-120
 assert.equal(attackPath(g,'prison').dest,centre)
 centre.guard=true
 assert.equal(attackPath(g,'prison').dest,centre)
 centre.protectUntil=1
 assert.equal(attackPath(g,'prison').dest,near)
 near.mistUntil=5
 assert(!attackPath(g,'prison').dest)
 action(g,'skill')
 assert.equal(g.p.xp,100);assert.equal(g.cool,0);assert(!g.skillReady[4])
 centre.guard=false;centre.protectUntil=1
 assert(!attackPath(g,'prison').dest)
 centre.protectUntil=0;centre.disguised=true
 assert(!attackPath(g,'prison').dest)
 const w=buildings.find(w=>w.h>45&&w.b-w.a<76)
 g.p.pos.set(w.a-4,32,w.z);g.p.yaw=Math.PI/2
 last.pos.set(w.b+4,32,w.z)
 assert(!attackPath(g,'prison').dest)
 last.pos.set(w.a-2,32,w.z)
 action(g,'skill');assert(g.locks.has(last))
 clearStory(g)
})
test('Battle Prison sends the selected peer directly. A normal shot still needs collision confirmation.',async()=>{
 const g=arena(4),other=arena(1)
 g.bots=null;other.p.pos.set(8,310,0);other.p.vel.x=29
 const members=[4,1].map((hero,i)=>({id:'user'+i,hero,peer:'p'+i,playing:true,hp:100,safe:0,outs:0,kos:0,wins:0}))
 const room=new Squad({peer:'p0',code:'LOCAL',members,mode:'battle',age:0,stamp:1},noop)
 clearInterval(room.timer)
 room.attach(g,Array.from({length:5},()=>({root:{},update:noop})),noop)
 room.relay={ready:true,send:noop,watch:noop,close:noop,message:noop}
 const calls=[]
 let checks=0
 room.confirmHit=async()=>{checks++;return false}
 room.call=async(op,body)=>{calls.push([op,body.kind,body.target]);return {trapped:true}}
 room.receive('p1',pose(other,1,[]),true);room.frame(.02)
 action(g,'skill');await Promise.resolve()
 assert.equal(checks,0);assert.deepEqual(calls,[['strike','prison','p1']])
 const foe=room.avatar.get('p1')
 g.p.pos.x=foe.pos.x;g.cool=0;action(g,'air')
 steps(g,16);await Promise.resolve()
 assert.equal(checks,1);assert.equal(calls.length,1)
 room.stop();clearStory(g)
})
test('Co-op Prison chooses a moving shared alien and leaves teammates alone',()=>{
 const g=arena(4)
 g.bots=null;g.p.pos.set(0,64,40)
 let index
 g.party={avatar:new Map(),cast:noop,trapAlien:i=>index=i}
 startEvent(g,'alien',{x:0,z:0})
 for(const [i,o] of g.event.targets.entries()){o.teamTarget=i;o.pos.x=10}
 const pick=attackPath(g,'prison').dest
 action(g,'skill')
 assert(Number.isInteger(index));assert.equal(pick.teamTarget,index)
 assert(!g.locks?.size)
 clearStory(g)
})
test('A prisoner cannot move, attack or shield until release',()=>{
 const g=arena(4)
 g.bots=[]
 const p=g.p,pos=p.pos.clone()
 assert(imprison(g,p,3,true))
 for(let i=0;i<118;i++){
   tick(g,.025,{z:1,boost:true,rise:true,shield:true})
   action(g,'air');action(g,'skill');action(g,'extra')
 }
 assert(p.pos.equals(pos)&&!p.guard&&!g.shots?.length&&!p.reflectUntil)
 for(let i=0;i<16;i++)tick(g,.025,{z:1})
 assert(!p.pos.equals(pos))
 action(g,'air');assert.equal(g.shots.length,1)
 clearStory(g)
})
test('Reflect returns the full hit once, expires at five seconds and has a separate cooldown',()=>{
 const g=arena(4),[b]=g.bots
 action(g,'extra');assert.equal(g.p.xp,76)
 assert.equal(g.p.reflectUntil,5);assert.equal(g.extraReady[4],13)
 const afterCast=b.hp;assert(afterCast<120)
 hurt(g,13,b);assert.equal(g.p.hp,100);assert.equal(b.hp,afterCast-13)
 g.t=4.99;hurt(g,7,b);assert.equal(b.hp,afterCast-20)
 g.t=5.01;hurt(g,10,b);assert.equal(g.p.hp,90);assert.equal(b.hp,afterCast-20)
 g.cool=0;action(g,'extra');assert.equal(g.p.xp,76)
 action(g,'skill');assert.equal(g.p.xp,54)
 clearStory(g)
})
function sky(){
 const g=arena(4)
 g.bots=[];g.p.pos.set(0,108,175)
 startEvent(g,'alien',{x:0,z:112})
 g.invul=100
 return g
}
test('Invaders descend, jump, fire lasers and rockets, and damage the city without wanted stars',()=>{
 const g=sky(),e=g.event
 assert(e.invasion);assert.equal(e.targets.length,8)
 const high=e.targets[0].pos.y
 let laser=false,rocket=false,leap=false,danger=false
 for(let i=0;i<750;i++){
   tick(g,.025,{})
   if(i===53)assert(e.targets[0].pos.y<high-18)
   laser||=e.targets.some(o=>o.aim&&!o.aim.rocket)
   rocket||=e.rockets.length>0
   leap||=e.targets.some(o=>o.jumps&&o.vel.y>45)
   danger||=e.dangerUntil>g.t
 }
 assert(laser&&rocket&&leap&&danger)
 assert(e.hits>0);assert.equal(g.heat,0)
 e.timer=.01;tick(g,.025,{})
 assert(!g.event&&!e.gate.parent&&!e.rockets.length)
 assert(e.targets.every(o=>!o.model.parent&&!o.aim));assert.equal(g.cash,42)
 resetStructures();clearStory(g)
})
test('Three waves, giant creatures, alien prison, reflected kills and a single payout',()=>{
 const g=sky(),e=g.event,first=e.targets[0]
 assert(imprison(g,first))
 const pos=first.pos.clone()
 for(let i=0;i<48;i++)tick(g,.025,{})
 assert(first.pos.equals(pos))
 let giants=0
 for(const [i,count] of [8,10,12].entries()){
   assert.equal(e.round,i+1);assert.equal(e.targets.length,count)
   g.p.reflectUntil=g.t+5
   for(const o of e.targets){
     if(o.huge){
       giants++
       assert(imprison(g,o))
       const size=g.locks.get(o).size
       const bounds=new T.Box3().setFromCenterAndSize(o.pos,V(2*size,2*size,2*size))
       assert(bounds.containsBox(new T.Box3().setFromObject(o.model,true)))
     }
     hurt(g,o.hp,o)
     assert.equal(o.hp,0)
   }
   g.p.xp=0
   for(let n=0;n<125;n++)tick(g,.025,{})
 }
 assert.equal(giants,3);assert.equal(e.kills,30)
 assert.equal(g.saves,1);assert.equal(g.cash,682);assert.equal(g.morale,30)
 assert(!g.event&&!g.locks.size&&!e.gate.parent)
 clearStory(g)
})


test('During the same invasion, rivals duel, hit alien targets and retaliate only against an exposed attacker',()=>{
 const g=arena(4),[a,b]=g.bots
 g.bots=[a,b];g.p.pos.set(0,275,21)
 startEvent(g,'alien',{x:0,z:0})
 const e=g.event,[alien,...others]=e.targets
 for(const o of others)o.pos.x=180
 a.pos.set(0,275,-10);b.pos.set(0,275,0)
 alien.pos.set(10,276,0)
 for(const o of g.bots){o.skillReady=o.extraReady=100;o.cool=0;o.vel.setScalar(0)}
 tickRivals(g,.025,hurt)
 assert.equal(a.target,b);assert.equal(b.target,alien)
 steps(g,8)
 assert(b.hp<120&&alien.hp<alien.maxHp)
 assert.equal(g.p.hp,100);assert.equal(g.reticle,0)
 hitRival(g,a,5,V(1,0,0),g.p)
 tickRivals(g,.025,hurt);assert.equal(a.target,g.p)
 g.p.fly=false;g.p.grounded=true
 tickRivals(g,.025,hurt);assert.notEqual(a.target,g.p)
 clearStory(g)
})
test('Bot Aegis uses the same instant Prison on a moving rival. Other heroes can keep fighting.',()=>{
 const g=arena(1),[a,b]=g.bots
 g.bots=[a,b];g.p.fly=false
 a.hero=4;a.cool=a.skillReady=a.think=0;b.vel.x=20
 tickRivals(g,.025,hurt)
 assert.equal(a.target,b);assert.equal(b.prisonUntil,3)
 assert(!g.shots?.length);assert.equal(a.xp,78)
 clearStory(g)
})


for(const id of [0,1,2,3,4]){
 test('Instant G and F locks on a moving opponent and original effects · hero '+id,()=>{
   for(const key of ['skill','extra']){
     const g=arena(id),[target]=g.bots
     g.bots=[target];target.pos.set(9,311,1);target.vel.x=44
     if(id===3){g.p.hp=54;g.p.stamina=28}
     assert.equal(attackPath(g,key).dest,target);assert(!attackPath(g,'air').dest)
     const start=g.p.pos.clone()
     action(g,key)
     const hp=target.hp
     assert(hp<120);assert(!g.shots?.length)
     if(key==='extra'){
       if(id===0)assert(g.p.anchor)
       if(id===2)assert.equal(g.p.surgeUntil,5)
       if(id===3)assert.equal(g.p.mistUntil,5)
       if(id===4)assert.equal(g.p.reflectUntil,5)
     }else{
       if(id===0)assert.equal(g.p.held,target)
       if(id===2)assert.equal(g.p.pos.distanceTo(start),24)
       if(id===3){assert.equal(g.p.hp,79);assert.equal(g.p.stamina,73)}
       if(id===4)assert.equal(target.prisonUntil,4)
     }
     target.pos.x+=100;steps(g,20);assert.equal(target.hp,hp)
     clearStory(g)
   }
 })
 for(const f of [0,1])test('One contact, one hit per target and radial falloff · hero '+id+' charge '+f,()=>{
   const g=arena(id),[a,b,c]=g.bots
   b.pos.copy(a.pos);b.pos.x=f?9:3
   c.pos.copy(a.pos);c.pos.x=f?13:6
   action(g,'air',f);steps(g,40)
   const damage=[38,51,46,32,48][id]+f*[114,105,104,108,109][id]
   assert.equal(a.hp,120-Math.round(damage*.67))
   assert(a.hp<b.hp&&b.hp<120);assert.equal(c.hp,120);assert.equal(g.p.hp,100)
   assert(!g.shots.length)
   clearStory(g)
 })
}
test('The ground, a parked taxi, a crate and a facade all trigger nearby damage',()=>{
 const g=arena(0),[b]=g.bots
 g.bots=[b];g.fleet=[]
 const shoot=()=>{g.cool=0;g.p.xp=100;b.hp=120;action(g,'air');steps(g,25);assert(b.hp<120)}
 g.p.pos.set(0,10,0);g.p.pitch=Math.PI/2;b.pos.set(3,.1,0)
 assert(!attackPath(g,'air').dest);shoot()
 g.p.pitch=0
 for(const obj of [cabs[0],items.find(o=>o.kind==='crate')]){
   const old=obj.pos.clone();obj.pos.set(0,10,-10);b.pos.set(3,10,-9)
   assert.equal(attackPath(g,'air').dest,obj)
   shoot()
   assert.equal(g.fling.includes(obj),!obj.parked)
   obj.pos.copy(old);obj.thrown=false;g.fling=[]
 }
 const w=buildings.find(w=>w.h>60)
 g.p.pos.set(w.a-6,31,w.z);g.p.yaw=Math.PI/2;b.pos.set(w.a-1,31,w.z+3)
 assert.equal(attackPath(g,'air').hit,w);shoot()
 clearStory(g)
})
test('Ordinary guards reduce damage. Aegis returns direct and area hits once, even against another shield.',()=>{
 for(const id of [0,1,2,3,4]){
   const g=arena(id),[b]=g.bots
   g.p.guard=true;hurt(g,20,b)
   assert.equal(g.p.hp,id===4?100:95)
   assert.equal(b.hp,id===4?100:120)
   if(id===4){
     b.hero=4;b.guard=true
     hurt(g,20,b);assert.equal(g.p.hp,100);assert.equal(b.hp,100)
     hitRival(g,b,20,V(0,0,1));assert.equal(b.hp,100);assert.equal(g.p.hp,100)
   }
   clearStory(g)
 }
 const g=arena(1),[a,b,c]=g.bots
 b.hero=4;b.guard=true;b.pos.copy(a.pos);b.pos.x=3
 c.guard=true;c.pos.copy(a.pos);c.pos.x=-3
 action(g,'air');steps(g,30)
 assert.equal(b.hp,120);assert(a.hp<c.hp&&c.hp<120)
 assert(g.p.hp<100);assert.equal(100-g.p.hp,4*(120-c.hp))
 clearStory(g)
})
test('No lock through cover or disguise, no charge on an empty attack, utility powers still work',()=>{
 for(const id of [0,1,2,3,4]){
   const g=arena(id),[b]=g.bots
   g.bots=[b];b.disguised=true
   assert(!attackPath(g,'skill').dest);assert(!attackPath(g,'extra').dest)
   b.disguised=false
   const w=buildings.find(w=>w.h>60)
   g.p.pos.set(w.a-2,31,w.z);b.pos.set(w.b+2,31,w.z)
   assert(!attackPath(g,'skill').dest);assert(!attackPath(g,'extra').dest)
   action(g,'extra')
   if(id===1)assert.equal(g.p.xp,100)
   else assert(g.p.xp<100)
   assert.equal(b.hp,120)
   clearStory(g)
 }
})
