import {imprison,prisonFX,canLock,ricochet} from './bastion.js'
import {area,blastRadius,reflects,throughShield} from './combat.js'
import {V,clamp,cos,sin,turn,EDGE,nearest,STEP,hypot} from './engine.js'
import {solidAt,trace,buildings} from './city.js'
import {heroes} from './heroes.js'
import {ring,burst,specialFX,lockFX} from './fx.js'
import {launchBall,speed} from './orbs.js'
import {aimAt,eye,forward,after,ray} from './paths.js'
import {controlled,catchHero,dropHero,concealed,unmask,utility,updatePowers,clearPowers} from './abilities.js'
import {person} from './actors.js'

const street=x=>clamp(nearest(x),-EDGE+STEP,EDGE-STEP)
const random=Math.random
const alive=(g,b,life)=>b.hp>0&&b.life===life&&g.bots.includes(b)
export function exposed(g){
 const p=g.p
 return !g.room&&!g.drive&&!g.seat&&p.hp>0&&!concealed(p,g.t)&&!!(p.fly||p.guard||p.held||g.charge||g.t<g.revealUntil)
}
function place(g,b,i){
 const p=g.p.pos,x=street(p.x),z=street(p.z)
 b.pos=V(x+[0,36,-34][i],clamp(p.y+12+i*4,24,315),z+[-41,0,0][i])
 b.vel.setScalar(0);b.impulse.setScalar(0)
 clearPowers(b)
 Object.assign(b,{hp:120,maxHp:120,xp:100,stamina:100,fly:true,grounded:false,guard:false,
   held:false,thrown:false,captor:null,toss:null,disguised:false,target:null,focus:null,
   memory:null,cover:null,route:null,holding:null,evade:null,mode:'patrol',flee:false,
   cool:1.15+i*.46,think:.09*i,charge:0,swing:0,stun:0,deflect:0,heavy:false,
   huntAt:g.t+.8+i*.45,duelAt:g.t+i*2.2,focusUntil:0,evadeUntil:0,shieldUntil:0,shieldReady:0,dodgeReady:0,
   skillReady:g.t+1.1,extraReady:g.t+1.8,protectUntil:g.t+1.25,lastHit:-50,
   nextHide:g.t+10+i*4,home:V(x,b.pos.y,z),life:(b.life||0)+1})
}
function rival(g,hero,i){
 const b={hero,name:heroes[hero].name,bot:true,kind:'hero',role:'rival',slot:i,
   vel:V(),impulse:V(),yaw:0,face:0,pitch:0,strafe:0,hand:0,action:'air',duration:.48,
   id:1200+hero,skin:[0,2,1,3,0][hero],shirt:[0x697277,0x885747,0x525c80,0x41685f,0xa68657][hero],
   pants:0x243347,step:i,move:0}
 place(g,b,i)
 return b
}
export function createRivals(g){
 if(g.party)return
 g.bots=heroes.map((_,i)=>i).filter(id=>id!==g.hero).slice(0,3).map((id,i)=>rival(g,id,i))
}
export function swapRival(g,newHero){
 if(!g.bots||newHero===g.hero)return
 let i=g.bots.findIndex(b=>b.hero===newHero)
 if(i<0)i=g.bots.length-1
 if(i<0){clearPowers(g.p);return}
 const old=g.bots[i],next=rival(g,g.hero,i)
 next.pos.copy(old.pos);next.home.copy(old.home)
 old.hp=0
 g.bots[i]=next
 g.fling=g.fling.filter(o=>o!==old)
 for(const b of [...g.bots,g.p]){
   if(b.captor===old)dropHero(g,b)
   if(b.target===old){b.target=null;b.think=0}
   if(b.holding===old)b.holding=null
 }
 clearPowers(g.p);g.lifting=null
}
export function drawRivals(g,models,dt){
 for(const b of g.bots||[]){
   const m=models[b.hero],near=!g.room&&b.hp>0&&b.pos.distanceToSquared(g.p.pos)<360*360
   m.root.visible=near&&!concealed(b,g.t)
   if(m.root.visible)m.update(b,dt,g.t)
   else if(near&&b.disguised)person(b,g.t)
 }
}
export function hitRival(g,b,amount,dir,attacker=g.p,returned=false){
 if(b.hp<=0)return
 if(b.protectUntil>g.t)return
 if(reflects(g,b)){
   if(returned||!(attacker?.hp>0))return
   ricochet(g,b,attacker,amount)
   if(attacker===g.p){
     if(g.invul<=0&&!reflects(g,attacker)){
       amount=throughShield(g,attacker,amount)
       attacker.hp=Math.max(0,attacker.hp-amount);g.damage=.42;g.lastHit=g.t;g.shake=.096
       g.note('Aegis reflected your hit',1)
     }
   }else if(attacker.bot)hitRival(g,attacker,amount,dir.clone().negate(),b,true)
   else if(attacker.role==='alien')g.event?.counter?.(attacker,amount)
   return
 }
 if(b.guard){
   b.deflect=.45;ring(eye(b),dir,1.53,heroes[b.hero].color)
   amount=throughShield(g,b,amount)
 }
 unmask(b)
 b.hp=Math.max(0,b.hp-amount)
 b.impulse.copy(dir).normalize().multiplyScalar(Math.min(30,amount*.4))
 b.stun=.15;b.focus=attacker;b.focusUntil=g.t+3;b.think=0;b.lastHit=g.t
 if(attacker===g.p)g.reticle=.21
 burst(eye(b),heroes[b.hero].color,.62)
 if(!b.hp){
   b.revive=g.t+13;b.target=null;b.guard=false
   if(b.holding?.captor===b)dropHero(g,b.holding)
   ring(eye(b),V(0,1,0),4.2,heroes[b.hero].color,.61)
   if(attacker===g.p)g.note(b.name+' down  ·  Returns in 13s',2)
 }
}
function visible(g,b,o){
 return o&&o!==b&&o.hp>0&&!o.held&&!o.thrown&&!concealed(o,g.t)&&(o!==g.p||exposed(g))&&
   b.pos.distanceToSquared(o.pos)<156*156&&!trace(eye(b),aimAt(o),.08).hit
}
function acquire(g,b){
 let closest=null,best=Infinity,threats=0
 const raid=g.event?.invasion?g.event:null
 const candidates=[...g.bots,g.p]
 if(raid)candidates.push(...raid.targets)
 for(const o of candidates){
   if(!visible(g,b,o))continue
   const range=b.pos.distanceTo(o.pos)
   const recent=o===b.focus&&g.t<b.focusUntil
   if(raid&&o===g.p&&!recent)continue
   if(range<60&&(o.target===b||o===g.p&&g.charge||o.aim))threats++
   let score=range+(o.guard?26:0)+(o===g.p?9:0)-(o===b.target?16:0)
      -(recent?48:0)-(o.hp<38?10:0)
   if(raid){
     // Reconsider neglected threats after each attack. Stagger the rivals
     // so the city stays under fire even while two heroes duel.
     if(o.species){
       score-=g.t>=b.huntAt?120:27
       if(o.aim||o.huge)score-=17
     }else if(o===g.p)score-=80
     else if(g.t>=b.duelAt)score-=96
   }
   if(score<best){closest=o;best=score}
 }
 b.target=closest
 if(closest)b.memory={pos:closest.pos.clone(),until:g.t+3.1,who:closest}
 b.think=.13+.026*b.slot
 if(!b.flee&&(b.hp<42||b.xp<10||threats>=2&&b.hp<72)){
   b.flee=true;b.retreatAt=g.t;b.cover=null;b.route=null
 }
}
function sense(g,b){
 // React only after a cast is visible. A near miss or a shot moving away
 // should not spend a shield. Different heroes have different reaction times.
 const a=eye(b)
 let urgent=null,best=.59
 for(const f of g.shots||[]){
   if(f.owner===b||f.age<.095+.032*b.slot||f.room!==g.room)continue
   const delta=a.clone().sub(f.pos),d=f.dir.dot(delta),eta=d/f.speed
   if(d<0||d>f.remaining+1||eta>=best)continue
   delta.addScaledVector(b.vel,eta*.67).addScaledVector(f.dir,-d)
   if(delta.length()>f.radius+1.5||trace(a,f.pos,.01).hit)continue
   best=eta;urgent=f
 }
 // Step out of a telegraphed beam or an incoming rocket's path.
 if(g.event?.invasion){
   const danger=(o,from,d,eta,reach,width)=>{
     if(eta<0||eta>=best)return
     const delta=a.clone().sub(from).addScaledVector(b.vel,eta*.42)
     const along=delta.dot(d)
     if(along<0||along>reach+width||delta.addScaledVector(d,-along).length()>width)return
     best=eta;urgent=o
   }
   for(const o of g.event.targets){
     const a=o.aim
     if(a&&!a.rocket&&a.left<.44)danger(a,a.from,a.dir,a.left,a.length+6,1.6)
   }
   for(const rocket of g.event.rockets){
     const eta=a.distanceTo(rocket.pos)/rocket.speed
     danger(rocket,rocket.pos,rocket.dir,eta,rocket.remaining,5)
   }
 }
 return urgent
}
function dash(g,b,dir){
 const from=eye(b)
 const goal=from.clone().addScaledVector(dir,15)
 const c=trace(from,goal,.7)
 const to=from.clone().lerp(goal,Math.max(0,c.t-.05))
 if(to.distanceTo(from)<3||Math.max(Math.abs(to.x),Math.abs(to.z))>EDGE)return false
 b.pos.copy(to).y-=1.05;b.vel.setScalar(0)
 specialFX(2,from,to,.14);b.skillReady=g.t+4.9;b.xp-=16
 return true
}
function defend(g,b){
 if(g.t<b.dodgeReady||b.stun>0||b.disguised||b.guard||b.captor)return
 const shot=sense(g,b)
 if(!shot)return
 b.dodgeReady=g.t+1.1+random()*.68
 const flank=V(-shot.dir.z,0,shot.dir.x).normalize().multiplyScalar(random()<.5?-1:1)
 if(flank.lengthSq()<.1)flank.x=1
 if(b.hero===2&&b.xp>=16&&b.skillReady<=g.t&&dash(g,b,flank))return
 if(b.shieldReady<=g.t&&b.xp>=16&&(b.flee||b.stamina<20||random()<.57)){
   b.shieldUntil=g.t+.73;b.shieldReady=g.t+4.6;b.guard=true;b.xp-=12;b.charge=0
 }else if(b.stamina>16){
   b.evade=flank;b.evadeUntil=g.t+.39;b.stamina-=16
 }
}
// Choose a street corner with a real facade between the retreating hero
// and the last seen threat. Check both ends so a bot can run around cover.
export function findCover(b,threat){
 let score=Infinity,choice
 for(const w of buildings){
   if(w.h<9||Math.abs(b.pos.x-w.x)>104||Math.abs(b.pos.z-w.z)>104)continue
   for(const x of [w.a-1.7,w.b+1.7])for(const z of [w.c-1.7,w.e+1.7]){
     const dx=x-b.pos.x,dz=z-b.pos.z,d=hypot(dx,dz)
     if(d>98||d>score+30||solidAt(x,z,.58))continue
     const spot=V(x,.18,z),head=spot.clone().add(V(0,1.05,0))
     const hidden=trace(threat,head,.02).hit
     const cost=d+(hidden?0:64)+(trace(eye(b),head,.52).hit?16:0)-Math.min(16,spot.distanceTo(threat)*.2)
     if(cost<score){score=cost;choice=spot}
   }
 }
 return choice||V(street(b.pos.x),.18,street(b.pos.z))
}
// Steer to a visible corner of the first obstruction, then try the route
// again. Only climb over a roof when the detour is shorter vertically.
function navigate(g,b,goal,pace){
 const pos=b.pos
 if(!b.route||g.t>b.route.until||b.route.to.distanceTo(pos)<1.35){
   const head=eye(b),end=goal.clone().add(V(0,1.05,0))
   const wall=trace(head,end,.85).hit
   let to=goal.clone()
   if(wall){
     let best=Infinity
     for(const x of [wall.a-2,wall.b+2])for(const z of [wall.c-2,wall.e+2]){
       const p=V(x,Math.max(1,Math.min(pos.y,goal.y+8)),z)
       const top=p.clone().add(V(0,1.05,0))
       const distance=p.distanceTo(pos)
       if(distance<1.8||trace(head,top,.6).hit)continue
       const value=distance+p.distanceTo(goal)+(trace(top,end,.6).hit?15:0)
       if(value<best){best=value;to=p}
     }
     if(best===Infinity||wall.h+2-pos.y<8&&goal.y>wall.h)to=V(pos.x,wall.h+2,pos.z)
   }
   b.route={to,until:g.t+.4}
 }
 return b.route.to.clone().sub(pos).multiplyScalar(3.2).clampLength(0,pace)
}
function shelter(g,b,hurt){
 const now=g.t,threat=b.target?aimAt(b.target):b.memory?.pos.clone().add(V(0,1,0))||eye(b)
 if(!b.cover||now>b.replan){
   b.cover=findCover(b,threat);b.replan=now+4.6;b.route=null
 }
 if(b.hero===3&&b.hp<95&&b.xp>=25&&b.skillReady<=now){
   bind(g,b,b.target,false,hurt)
   b.hp=Math.min(120,b.hp+25);b.stamina=Math.min(100,b.stamina+45)
   b.xp-=25;b.skillReady=now+12;specialFX(3,eye(b),eye(b),.15)
 }
 if(b.hero===0&&b.anchor?.until>now&&b.anchor.pos.distanceTo(threat)>b.pos.distanceTo(threat)+5){
   utility(g,b,0);b.cover=null;b.route=null;return V()
 }
 if(b.hero===3&&b.extraReady<=now&&b.xp>=18&&b.target&&!b.guard){
   bind(g,b,b.target,true,hurt);utility(g,b,3);b.extraReady=now+11;b.xp-=18
 }
 const safe=!b.target||!!trace(eye(b),threat).hit||b.mistUntil>now
 const grounded=b.pos.y<.6&&!solidAt(b.pos.x,b.pos.z,.55)
 if(grounded&&safe&&!b.guard&&now-b.lastHit>1.7){
   b.disguised=true;b.mistUntil=0;b.hideUntil=now+3.6;b.mode='disguise'
   b.hideStart=now;b.vel.setScalar(0)
 }
 if(now-b.retreatAt>12){b.flee=false;b.nextHide=now+17;b.cover=null;b.route=null;return V()}
 b.mode=b.disguised?'disguise':'retreat'
 return navigate(g,b,b.cover,27)
}
function blendIn(g,b,dt){
 b.mode='disguise';b.fly=false;b.grounded=true;b.target=null;b.charge=0;b.guard=false
 b.hp=Math.min(120,b.hp+dt*8)
 const x=Math.abs(b.pos.x-nearest(b.pos.x)),z=Math.abs(b.pos.z-nearest(b.pos.z))
 const dir=x<z?V(0,0,b.slot===1?-1:1):V(b.slot===1?1:-1,0,0)
 if(solidAt(b.pos.x+dir.x*2,b.pos.z+dir.z*2,.5))dir.setScalar(0)
 b.move=dir.lengthSq();b.step+=dt*4;b.vel.copy(dir).multiplyScalar(1.42)
 b.pos.addScaledVector(b.vel,dt);b.pos.y=.178;b.face=Math.atan2(dir.x,-dir.z)
 if(g.t>=b.hideUntil){
   unmask(b);b.flee=false;b.nextHide=g.t+20;b.cover=b.route=b.memory=null
   b.think=0;b.cool=.96;b.fly=true;b.grounded=false;b.vel.y=9
 }
}
function targets(g,b,grip=false){
 const list=g.bots.filter(o=>o!==b&&o.hp>0&&!o.captor)
 // Never acquire a non-powered pedestrian as a target.
 if(exposed(g)&&!g.p.captor)list.push(g.p)
 if(!grip&&g.event?.invasion)list.push(...g.event.targets)
 return list
}
function harm(g,b,victim,dir,points,hurt){
 if(victim===g.p)hurt(g,Math.round(points*.35),b)
 else if(victim.species){
   if(g.event?.invasion&&g.event.targets.includes(victim))g.event.counter(victim,Math.round(points*.65),dir)
 }else hitRival(g,victim,points,dir,b)
}
function bind(g,b,o,extra,hurt){
 if(!visible(g,b,o)||!canLock(g,o,true))return
 const id=b.hero,a=eye(b),v=aimAt(o),delta=v.clone().sub(a)
 if(delta.length()>(id===0&&!extra?46:95))return
 const dir=delta.normalize()
 if(id===4&&!extra)prisonFX(a,v,.15)
 else lockFX(id,extra,a,v,.18)
 const points=(extra?[19,34,21,17,21]:[12,33,24,18,12])[id]
 const victims=id===1?area(g,v,extra?blastRadius(.26):16,targets(g,b),o,b,dir):[{o,scale:1,away:dir}]
 for(const h of victims)harm(g,b,h.o,h.away,Math.round(points*h.scale),hurt)
 if(id===0&&!extra&&!o.species&&b.hp>0&&catchHero(g,o,b,1.45)){
   b.holding=o;b.throwAt=g.t+.89
 }
 if(id===4&&!extra&&imprison(g,o,o.species?4:3)&&o.bot){o.focus=b;o.focusUntil=o.prisonUntil+3}
}
function shoot(g,b,o,hurt,world){
 const strength=b.heavy?.87:.18
 const life=b.life,palm=eye(b),goal=aimAt(o),d=palm.distanceTo(goal)
 // A brief lead based on observed motion, with imperfect prediction. Once
 // released, even a fully charged sphere travels on this original heading.
 goal.addScaledVector(o.vel||V(),d/speed(strength)*(.62+random()*.37))
 const dir=goal.sub(palm).normalize()
 dir.x+=(random()-.5)*.018;dir.y+=(random()-.5)*.021;dir.normalize()
 b.yaw=Math.atan2(dir.x,-dir.z);b.pitch=-Math.asin(clamp(dir.y,-1,1))
 const range=strength>.6?185:112
 const actors=()=>world?world.blastBodies(g,b):targets(g,b)
 launchBall(g,b.hero,{palm,end:palm.clone().addScaledVector(dir,range),range,dir,owner:b,strength},shot=>{
   if(!shot.contact||!g.bots?.includes(b)||b.life!==life)return
   if(world)return world.detonate(g,b.hero,shot,b)
   for(const h of area(g,shot.end,blastRadius(strength),actors(),shot.dest,b,dir))
     harm(g,b,h.o,h.away,Math.round((strength>.6?34:20)*h.scale),hurt)
 },actors,.12*clamp(1-g.p.pos.distanceTo(b.pos)/150))
 b.xp-=strength>.6?24:10
 b.cool=(1.5+random()*1.32)*(b.surgeUntil>g.t?.8:1)
 b.heavy=b.xp>=26&&random()<.47;b.swing=b.duration=.45;b.hand=1-b.hand;b.action='air';b.charge=0
}
function engage(g,b,o,d,hurt,world){
 if(b.guard||reflects(g,o)||o.protectUntil>g.t||b.stun>0||b.evadeUntil>g.t||b.holding||b.mistUntil>g.t||o.captor)return
 const now=g.t
 if(b.extraReady<=now&&b.xp>=38&&((b.hero===0&&!b.anchor&&d>19)||(b.hero===2&&d>26))){
   bind(g,b,o,true,hurt);utility(g,b,b.hero);b.extraReady=now+heroes[b.hero].wait;b.xp-=heroes[b.hero].cost
 }
 if(b.hero===4&&b.extraReady<=now&&b.xp>=34&&(o.charge>.1||b.hp<88||d<34)){
   bind(g,b,o,true,hurt);utility(g,b,4);b.extraReady=now+13;b.xp-=24
 }
 if(b.hero===3&&b.hp<81&&b.xp>=35&&b.skillReady<=now){
   bind(g,b,o,false,hurt)
   b.hp=Math.min(120,b.hp+25);b.stamina=Math.min(100,b.stamina+45)
   b.xp-=25;b.skillReady=now+12;specialFX(3,eye(b),eye(b),.15);b.cool=.54;return
 }
 if(b.cool>0||!visible(g,b,o))return
 const start=eye(b),life=b.life
 if(b.hero===1&&d<28&&b.xp>=24&&b.skillReady<=now){
   bind(g,b,o,false,hurt);b.cool=1.6;b.skillReady=now+7;b.xp-=24
 }else if(b.hero===2&&d>23&&d<70&&b.xp>=36&&b.skillReady<=now){
   bind(g,b,o,false,hurt)
   const dir=aimAt(o).sub(start).normalize()
   const next=b.pos.clone().addScaledVector(dir,Math.min(19,d-8))
   if(!trace(b.pos,next,.62).hit&&next.y>1)b.pos.copy(next)
   b.cool=.98;b.skillReady=now+6;b.xp-=16
 }else if(b.hero===4&&b.skillReady<=now&&start.distanceTo(aimAt(o))<=95&&b.xp>=22&&canLock(g,o)){
   bind(g,b,o,false,hurt)
   b.skillReady=now+9;b.xp-=22;b.cool=1.48
   b.action='air';b.duration=b.swing=.4;b.hand=1-b.hand;b.charge=0
 }else if(d<3.25&&b.stamina>=22){
   const dir=aimAt(o).sub(start).normalize()
   b.action='uppercut';b.duration=b.swing=.56;b.hand=1-b.hand;b.cool=.95;b.stamina-=22
   after(g,.245,()=>{
     if(!alive(g,b,life)||b.held||b.stun>0)return
     const hit=ray(g,start,dir,4.6,targets(g,b),.85)
     if(hit.dest)harm(g,b,hit.dest,dir,28,hurt)
   })
 }else if(b.hero===0&&!(o.prisonUntil>now)&&b.skillReady<=now&&d<39&&b.xp>=16){
   bind(g,b,o,false,hurt);b.skillReady=now+8;b.cool=1.8;b.xp-=16
 }else if(b.hero===1&&d<60&&b.xp>=22&&b.extraReady<=now){
   bind(g,b,o,true,hurt);b.extraReady=now+6;b.cool=1.65;b.xp-=22
 }else if(d<(b.heavy?143:100)&&b.xp>=(b.heavy?24:10))shoot(g,b,o,hurt,world)
 if(g.event?.invasion&&b.cool>0){
   if(o.species)b.huntAt=now+3.4
   else b.duelAt=now+5.8+random()*1.7
 }
}

function steer(g,b,dir,dt){
 const at=b.pos
 if(b.stun>0)dir.multiplyScalar(.08)
 if(b.surgeUntil>g.t)dir.multiplyScalar(1.42)
 b.vel.lerp(dir,1-Math.exp(-dt*(b.evadeUntil>g.t?12:5)))
 const step=b.vel.clone().add(b.impulse).multiplyScalar(dt)
 b.impulse.multiplyScalar(Math.exp(-dt*4.4))
 const clear=(x,z)=>(solidAt(x,z,.62)?.h||0)<at.y-.02
 if(clear(at.x+step.x,at.z))at.x+=step.x
 else b.vel.x=0
 if(clear(at.x,at.z+step.z))at.z+=step.z
 else b.vel.z=0
 at.x=clamp(at.x,-EDGE-7,EDGE+7);at.z=clamp(at.z,-EDGE-7,EDGE+7)
 const floor=solidAt(at.x,at.z,.62)?.h
 at.y=clamp(at.y+step.y,floor?floor+.28:.178,350)
 b.grounded=!floor&&at.y<.25&&b.vel.y<=0;b.fly=!b.grounded
 if(dir.lengthSq()>1&&!b.target)b.yaw=turn(b.yaw,Math.atan2(dir.x,-dir.z),6,dt)
 b.face=b.yaw
}
export function tickRivals(g,dt,hurt,world){
 if(!g.bots||g.party||g.room)return
 let seen=0
 const t=g.t
 for(const b of g.bots){
   if(b.hp<=0){
     if(t>=b.revive)place(g,b,b.slot)
     continue
   }
   if(b.target===g.p&&!exposed(g)){b.target=null;b.think=0}
   if(b.held||b.thrown)continue
   if(b.prisonUntil>t){b.mode='imprisoned';b.guard=false;continue}
   if(b.pos.distanceToSquared(g.p.pos)>315**2&&b.home.distanceTo(g.p.pos)>205)place(g,b,b.slot)
   b.cool-=dt;b.think-=dt;b.stun-=dt
   b.swing=Math.max(0,b.swing-dt);b.deflect=Math.max(0,b.deflect-dt)
   b.guard=t<b.shieldUntil&&b.xp>1
   b.stamina=clamp(b.stamina+dt*7,0,100)
   b.xp=clamp(b.xp+dt*(b.guard?-9:b.disguised?14:b.cool<1.05?7.2:2.5),0,100)
   updatePowers(g,b)
   if(b.captor&&t>=b.heldUntil-.4&&t>=b.shieldReady&&b.xp>16){
     b.guard=true;b.shieldUntil=t+.55;b.shieldReady=t+4;b.xp-=13
   }
   if(controlled(g,b,dt)){b.mode='lifted';continue}
   if(b.holding){
     const held=b.holding
     if(held.captor!==b)b.holding=null
     else if(t>=b.throwAt||b.stun>0){
       const dir=forward(b);dir.y=-.51
       dropHero(g,held,b.stun>0?null:dir);b.holding=null
     }
   }
   if(b.target?.species&&!g.event?.targets.includes(b.target)){b.target=null;b.memory=null;b.think=0}
   if(b.disguised){blendIn(g,b,dt);continue}
   if(b.think<=0||b.target?.hp<=0||b.target&&concealed(b.target,t))acquire(g,b)
   const o=b.target,at=b.pos
   if(o===g.p)seen++
   defend(g,b)
   if(!g.event?.invasion&&!o&&!b.flee&&t>b.nextHide&&at.y<65){
     b.flee=true;b.retreatAt=t;b.cover=null;b.route=null
   }
   const phase=t*.41+b.slot*2.09
   let dir=V()
   b.strafe=0;b.charge=0
   if(b.flee){
     dir=shelter(g,b,hurt)
     if(b.disguised){blendIn(g,b,dt);continue}
     if(!o&&t-b.lastHit>2.5)b.hp=Math.min(120,b.hp+dt*3)
   }else if(o){
     b.route=null
     dir.subVectors(o.pos,at)
     const d=dir.length()
     dir.normalize()
     b.yaw=turn(b.yaw,Math.atan2(dir.x,-dir.z),10,dt)
     b.pitch=-Math.asin(clamp(dir.y,-1,1))
     const desired=o.huge?44:o.species?28:[22,12,32,37,28][b.hero]
     const pursue=d>desired+16
     b.mode=pursue?'chase':o.species?'hunt':o.guard?'flank':'duel'
     const side=sin(phase*2.1)*(o.guard?11:pursue?3:5.2)
     b.strafe=side/11
     dir.multiplyScalar(clamp((d-desired)*.64,-10,27))
        .add(V(cos(b.yaw)*side,1.7*sin(phase*1.8)+(o.pos.y<2?3.3:0),sin(b.yaw)*side))
     if(!b.guard&&!o.guard&&b.cool>0&&b.cool<.65)b.charge=clamp(1-b.cool/.65)*(b.heavy?.87:.18)
     engage(g,b,o,d,hurt,world)
   }else if(g.event?.invasion){
     // Regroup at the breach when sight is lost or a new wave is forming.
     const e=g.event,a=e.age*.19+b.slot*2.09
     b.mode='search';b.memory=null
     dir=navigate(g,b,V(e.x+40*cos(a),Math.min(160,e.gate.position.y-65),e.z+40*sin(a)),24)
   }else if(b.memory?.until>t){
     b.mode='search'
     // Search the last visible position, never the player's hidden coordinates.
     dir=navigate(g,b,b.memory.pos,18)
   }else{
     b.mode='patrol';b.memory=null
     b.home.x=street(g.p.pos.x);b.home.z=street(g.p.pos.z)
     b.home.y=clamp(g.p.pos.y+16,22,320)
     dir=navigate(g,b,b.home.clone().add(V(26*cos(phase),sin(phase)*7,26*sin(phase))),14)
     b.pitch=0
   }
   if(b.evadeUntil>t&&b.evade){b.mode='dodge';dir.copy(b.evade).multiplyScalar(22)}
   if(b.guard&&!b.flee)dir.multiplyScalar(.48)
   steer(g,b,dir,dt)
 }
 if(seen&&!g.spotted&&t>=(g.nextSpot||0)){
   g.note('Rival spotted you  ·  Land and stop using powers to hide',2.7)
   g.nextSpot=t+16
 }
 g.spotted=seen
}
