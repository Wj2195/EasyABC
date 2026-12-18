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
const {initLife}=await import('../life.js')
const {stepBalls,clearBalls,launchBall}=await import('../orbs.js')
const {startingState,tick,travel,service,fly}=await import('../play.js')
const {action,attackPath,grabbable,tickStory,startEvent,clearStory,hurt}=await import('../story.js')
const {imprison}=await import('../bastion.js')
const {resetStructures}=await import('../structures.js')
const {createRivals,tickRivals,findCover,exposed,hitRival}=await import('../rivals.js')
const {eye}=await import('../paths.js')
const {Squad,validPose}=await import('../squad.js')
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
test('A shield raised in flight blocks a shot. Cover is solid.',()=>{
 const g=arena(1),[b]=g.bots
 action(g,'air',1);steps(g,9);b.guard=true;steps(g,28)
 assert.equal(b.hp,120)
 const w=buildings.find(w=>w.h>60)
 g.p.pos.set(w.a-5,28,w.z);b.pos.set(w.b+3,28,w.z);b.guard=false
 g.p.yaw=Math.PI/2;g.cool=0
 const preview=attackPath(g,'air',1)
 assert.equal(preview.hit,w);action(g,'air',1);steps(g,25)
 assert.equal(b.hp,120);assert(w.burn>0)
})
test('Melee and Nova resolve after wind-up against current positions',()=>{
 for(const [kind,delay] of [['jab',6],['uppercut',11],['skill',16]]){
   const g=arena(1),[b]=g.bots
   b.pos.copy(g.p.pos).z-=2
   action(g,kind);assert.equal(b.hp,120)
   b.pos.x=18;steps(g,delay);assert.equal(b.hp,120)
   b.pos.x=0;g.cool=0;g.skillReady=null;action(g,kind);steps(g,delay)
   assert(b.hp<120)
 }
})
test('Lift can miss, be shielded or hold and throw a rival, without resetting its life',()=>{
 const g=arena(),[b]=g.bots
 assert.equal(grabbable(g),b)
 action(g,'skill');b.pos.x=4;steps(g,30);assert(!g.p.held)
 b.pos.x=0;b.guard=true;g.cool=0;action(g,'skill');steps(g,30);assert(!g.p.held)
 b.guard=false;g.cool=0;action(g,'skill');steps(g,30);assert.equal(g.p.held,b)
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
 g.hero=1;action(g,'extra');assert.equal(g.shots.length,3)
 assert.equal(new Set(g.shots.map(s=>s.dir.x)).size,3)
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
test('Bot lift, flight, counterplay and a real change of direction after release',()=>{
 const g=arena(1),kai=g.bots[0]
 kai.pos.set(0,310,0);kai.hero=0;kai.cool=0;kai.skillReady=0;kai.think=0
 g.bots=[kai]
 const update=()=>tickRivals(g,.025,noop)
 steps(g,1,update)
 assert(g.shots[0]?.shot.grip)
 g.p.pos.x=8;steps(g,26,update);assert(!g.p.captor)
 g.p.pos.x=0;kai.pos.set(0,310,2);kai.cool=0;kai.skillReady=0
 steps(g,22,update);assert.equal(g.p.captor,kai)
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


test('Aegis sends a moving prison shot. A sidestep or a shield defeats it.',()=>{
 for(const mode of ['dodge','shield','lock']){
   const g=arena(4),[b]=g.bots
   g.bots=[b]
   assert.equal(attackPath(g,'prison').dest,b)
   action(g,'skill')
   assert.equal(g.p.xp,78);assert.equal(g.skillReady[4],9)
   steps(g,6);assert(!g.locks?.size)
   if(mode==='dodge')b.pos.x+=6
   if(mode==='shield')b.guard=true
   steps(g,50)
   if(mode==='lock'){
     const cage=g.locks.get(b)
     assert.equal(cage.root.parent,scene)
     assert(Math.abs(b.prisonUntil-cage.start-4)<.001)
     const pos=b.pos.clone()
     for(let i=0;i<80;i++)tick(g,.025,{})
     assert(b.pos.equals(pos));assert.equal(b.mode,'imprisoned')
     g.t=b.prisonUntil;tick(g,.025,{})
     assert.equal(cage.root.parent,null)
   }
   assert(!g.locks?.size)
   clearStory(g)
 }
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
 hurt(g,13,b);assert.equal(g.p.hp,100);assert.equal(b.hp,107)
 g.t=4.99;hurt(g,7,b);assert.equal(b.hp,100)
 g.t=5.01;hurt(g,10,b);assert.equal(g.p.hp,90);assert.equal(b.hp,100)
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

