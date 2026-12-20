import {startInvasion,invasionStep,removeAlien,clearInvasion} from './invasion.js'
import {imprison,lockPath,prisonFX,ricochet,updatePrisons} from './bastion.js'
import {area,blastRadius,reflects,throughShield} from './combat.js'
import {heroes} from './heroes.js'
import {indoorCollision} from './interiors.js'
import {launchBall,clearBalls,reach} from './orbs.js'
import {eye,aimAt,forward,radiusFor,ray,after,sweep} from './paths.js'
import {unmask,utility,holdPoint} from './abilities.js'
export {aimAt,forward} from './paths.js'
import {tickRivals,hitRival} from './rivals.js'
import {crime,stars} from './law.js'
import {clearFleet,damageAir,resetAir} from './aviation.js'
import {damageBuilding,extinguish} from './structures.js'
import {T,V,U,scene,camera,STEP as L,EDGE as E,nearest,clamp,mix,damp,turn,hypot,floor,max,min,abs,sin,cos,tau} from './engine.js'
import {trace,solidAt,places,buildings} from './city.js'
import {horizontal,items,people,cabs} from './life.js'
import {person,car,light} from './actors.js'
import {specialFX,ring,burst,flashLine,lockFX,meteor,alien,apparition,dispose} from './fx.js'
import {sfx} from './sound.js'
const rand=Math.random,up=V(0,1),pink=0xff5340,blue=0x439bfc,cyan=0x6efff0,amber=0xffbd63
export const ghostSite=V(33,.35,-72)
export function startIncident(g,first=false){
 let a=g.p.pos
 let pos=first?V(8,.17,40):V(clamp(nearest(a.x)+(rand()<.5?L:-L),-E+L,E-L),.17,clamp(nearest(a.z)+(rand()<.5?34:-34),-E+20,E-20))
 let title=first?'Bank getaway':['Street robbery','Getaway crew','Warehouse theft','Courier ambush'][floor(rand()*4)]
 let incident=g.incident={title,pos,side:null,team:[],started:false,age:0,patrol:{kind:'car',parked:true,type:'patrol',color:0xe5e5e4,pos:pos.clone().add(V(-4,-.12,8)),face:-.35}}
 for(let role of ['criminal','police']){
  for(let i=0;i<2+(g.cases>=4?1:0);i++){
   let cop=role==='police'
   let mark=pos.clone().add(V(i*2.88-1.65,0,(cop?5:-5)+rand()*1.8))
   incident.team.push({kind:'person',role,jetpack:!cop&&i===1,spin:0,pos:mark.clone(),home:mark,step:i,move:0,face:cop?0:Math.PI,attack:0,skin:cop?3:i%3,shirt:cop?0x1f4c8d:0x9c282e,pants:0x172031,height:1.025,hp:100,cool:1.5+i,stun:0,dead:0,impulse:V()})
  }
 }
 if(!first){sfx('radio');g.note('Dispatch   /   '+title)}
}
export function join(g,side){
 let a=g.incident
 if(!a||a.side||g.room||g.drive)return false
 a.side=side
 if(side==='criminal'){
  crime(g,2);g.note('Crew job   /   Stop police in blue')
 }else{g.note('Police assist   /   Stop the crew in red')}
 g.waypoint=null;sfx('radio');return true
}
function closeCase(g,success){
 let a=g.incident
 if(success){
  let good=a.side==='police'
  let cash=good?85+max(0,floor(g.morale*.35)):128+max(0,-floor(g.morale*.25)),rep=good?16:-21
  g.morale=clamp(g.morale+rep,-100,100);g.cash+=cash;g.cases++
  if(good)g.heat=max(0,g.heat-2)
  else crime(g)
  g.pay(cash,rep,good?'Crew detained':'Getaway secured')
 }else g.note('Dispatch closed   /   No payout')
 g.incident=null;g.nextCrime=g.t+14;g.save()
}
export function hurt(g,amt,from){
 let p=g.p
 if(reflects(g,p)&&p.hp>0){
   if(from?.hp>0){
     ricochet(g,p,from,amt)
     const dir=aimAt(from).sub(eye(p)).normalize()
     if(from.bot)hitRival(g,from,amt,dir,p,true)
     else damage(g,from,amt,dir)
   }
   return
 }
 if(g.invul>0||p.hp<=0)return
 if(p.guard){
   p.deflect=.52;p.xp=max(0,p.xp-amt*.49);sfx('block')
   ring(eye(p),forward(p),1.61,heroes[g.hero].color,.26)
   amt=throughShield(g,p,amt)
 }
 let v=eye(p);burst(v,0xff9978,.54);p.hp=max(0,p.hp-amt);g.damage=.48;g.shake=.115;g.lastHit=g.t
 sfx('hit')
}
const hostile=(g,o)=>o.role==='alien'||o.role==='meteor'||o.pursuit||!g.incident?.side||o.role!==g.incident.side
export function enemies(g){
 if(g.party?.battle)return [...g.party.avatar.values()].filter(o=>o.visible&&o.hp>0)
 if(g.room)return []
 return [...(g.bots||[]),...(g.event?.targets||[]),...(g.incident?.team||[]),...g.pursuit].filter(o=>o.hp>0&&!o.held&&!o.thrown&&hostile(g,o))
}
function bodies(g){
 if(g.party?.battle)return enemies(g)
 if(g.room)return g.tenants
 return [...enemies(g),...people,...g.fleet]
}
// The camera sits over one shoulder. Converge the hand ray at the
// depth under the centre pixel without bending toward an actor's centre.
// Shooting from behind cover still hits the wall in front of the hand.
function sight(g,range,objects){
 const p=g.p,s=g.sight,start=eye(p)
 if(!s||s.yaw!==p.yaw||s.pitch!==p.pitch||s.room!==g.room||s.at.distanceToSquared(p.pos)>.25)return forward(p)
 const plane=start.clone().sub(s.origin).dot(s.dir)
 const near=s.origin.clone().addScaledVector(s.dir,plane)
 const point=ray(g,near,s.dir,range,objects,0)
 const depth=point.dest?aimAt(point.dest).sub(near).dot(s.dir):near.distanceTo(point.end)
 const aim=near.addScaledVector(s.dir,clamp(depth,.48,range)).sub(start)
 return aim.normalize()
}
export function target(g,range=95){
 const objects=bodies(g)
 const o=ray(g,eye(g.p),sight(g,range,objects),range,objects,radiusFor(0)).dest
 return o?.bot&&o.disguised?null:o
}
function offence(g,o,loss){
 if(g.t<(o.penaltyUntil||0)){crime(g,0);return}
 o.penaltyUntil=g.t+1.6
 g.morale=max(-100,g.morale-loss);crime(g,2)
 g.note('Civilian harmed   /   −'+loss+' reputation',2.4)
}
function provoke(g,o){
 if(!o.pursuit&&!g.incident?.side){
   join(g,o.role==='police'?'criminal':'police')
 }else if(o.role==='police'&&hostile(g,o)){
   // Repeated hits renew the countdown without adding a star every frame.
   crime(g,(g.t<(o.reportAfter||0)||g.lastAssault===g.t)&&stars(g)?0:1)
   g.lastAssault=g.t;o.reportAfter=g.t+2
 }
}
function damage(g,o,amt,vel,playerHit=true){
 if(!o||o.hp<=0)return
 if(o.bot)return hitRival(g,o,Math.round(amt*.67),vel)
 if(o.teamTarget!=null&&g.party){
   g.party.hit(o.teamTarget,amt)
   g.reticle=.24;burst(aimAt(o),cyan,1.45);return
 }
 if(o.kind==='aircraft'){damageAir(g,o,amt,playerHit);return}
 if(o.role==='civilian'){
   if(playerHit){g.lastCivilian=o;g.civilianUntil=g.t+3.7}
   o.hp=max(0,o.hp-amt);o.stun=.42;o.wound=3.7;o.flee=6;o.returning=true
   o.impulse.copy(vel).setY(0).normalize().multiplyScalar(min(13,amt*.17))
   if(o.hp===0)o.down=14
   if(playerHit){g.reticle=.24;sfx('thud');offence(g,o,o.hp?6:13)}
   burst(aimAt(o),0xe4d9be,.51);return
 }
 if(!o.model&&playerHit)provoke(g,o)
 if(playerHit&&!hostile(g,o))return
 o.hp=max(0,o.hp-amt);o.stun=.4
 if(playerHit)g.reticle=.24
 let at=aimAt(o)
 if(!o.model){o.impulse.copy(vel).setY(0).normalize().multiplyScalar(amt*.28)}
 burst(at,o.model?amber:cyan,o.model?1.85:.82)
 sfx('thud')
 if(o.hp<=0){
   if(o.species){
     removeAlien(o);g.event.kills++
     ring(at,up,o.huge?18:5.7,0xff6384,.64);sfx('heavy',o.huge?.72:.21)
     if(o.huge){g.shake=.24;g.note('Crown beast destroyed',1.6)}
   }else if(o.model){burst(at,0xff8844,3.2);ring(at,up,14,amber,.68);sfx('heavy',.72);g.shake=.24;dispose(o.model)}
   else{ring(o.pos.clone().add(V(0,.29,0)),up,2.72,cyan);o.dead=g.t}
   if(playerHit&&o.pursuit)g.morale=max(-100,g.morale-5)
   if(playerHit&&g.incident?.side&&g.incident.team.every(e=>e.hp<=0||e.role==g.incident.side))closeCase(g,true)
 }
}
function line(g,start,dir,kind,strength,objects=bodies(g)){
 const air=kind==='air',heavy=kind==='uppercut'
 const range=air?reach(strength,g):heavy?4.6:2.65
 const radius=air?radiusFor(strength):heavy?.85:.51
 const palm=start.clone()
 const info=ray(g,start,dir,range,objects,radius)
 return {...info,start,palm,dir,range,radius,strength}
}
function blastBodies(g,owner=g.p){
 if(g.party?.battle||g.room)return bodies(g)
 const set=[...bodies(g),...items,...cabs]
 if(g.incident?.patrol)set.push(g.incident.patrol)
 if(owner!==g.p&&!g.drive&&!g.seat)set.push(g.p)
 return set
}
export function attackPath(g,kind='air',strength=0){
 if(kind==='skill'||kind==='extra'||kind==='prison'||kind==='lift'||kind==='volley'){
   const extra=kind==='extra'||kind==='volley',lift=!extra&&g.hero===0
   const name=heroes[g.hero][extra?'extra':'skill']
   const path=lockPath(g,enemies(g),kind,lift?46:95)
   // Keep explicit aiming for aircraft and props, even around a crowd.
   // Without a pointed object, Lift acquires an exposed foe like Prison.
   if(lift){
     const obj=grabbable(g)
     if(obj&&(!obj.bot&&!obj.peer&&(obj.kind==='aircraft'||!obj.role||obj.role==='civilian')||g.room)){
       path.dest=obj;path.end=aimAt(obj);path.dir=path.end.clone().sub(path.start).normalize()
       path.contact=true
     }
   }
   return {...path,name}
 }
 const objects=kind==='air'?blastBodies(g):bodies(g)
 return line(g,eye(g.p),sight(g,reach(strength,g),objects),kind,strength,objects)
}
function propertyBlast(g,hero,shot,radius,power,blame){
 if(g.room||g.party?.battle)return
 if(hero===3){extinguish(g,shot.end,8+shot.strength*11);return}
 const {end,hit,dir}=shot
 const origin=end.clone().addScaledVector(dir,-.08)
 // Use the closest point on each facade, so a tower's centre needn't
 // be within the explosion. The first wall shelters the street behind it.
 for(const b of buildings){
   if(!b.ranges||b.flattening||b.h+radius<end.y||end.x<b.a-radius||end.x>b.b+radius||
      end.z<b.c-radius||end.z>b.e+radius)continue
   const at=V(clamp(end.x,b.a,b.b),clamp(end.y,0,b.h),clamp(end.z,b.c,b.e))
   const d=at.distanceTo(end)
   if(b!==hit){
     if(d>=radius)continue
     const wall=trace(origin,at,0).hit
     if(wall&&wall!==b)continue
   }
   const factor=b===hit?.88:.55*(1-d/radius)
   damageBuilding(g,b,at,Math.round(power*factor),blame,hero===1)
 }
}
function resolveArea(g,id,shot,owner,power,radius,kind='air'){
 const {end,strength,dir,dest}=shot,local=owner===g.p,blast=kind==='air'
 const hits=area(g,end,radius,blast?blastBodies(g,owner):enemies(g),dest,owner,dir)
 if(g.party?.battle){
   const nearby=hits.filter(h=>h.o!==dest).map(h=>h.o)
   if(dest||nearby.length)g.party.strike(dest,kind,strength,{...shot,nearby})
   return
 }
 const team=[]
 for(const {o,scale,away} of hits){
   let amount=Math.max(1,Math.round(power*scale))
   if(o.teamTarget!=null){
     team.push({target:o.teamTarget,damage:amount});g.reticle=.24;continue
   }
   if(o.kind==='car'||o.kind==='crate'){
     if(!o.parked&&local){
       away.y=max(.16,away.y)
       throwItem(g,o,away.normalize(),(id===0?29+strength*32:12+strength*19)*scale)
     }
     continue
   }
   if(o===g.p){hurt(g,Math.max(1,Math.round(amount*.35)),owner);continue}
   if(!local&&o.bot)hitRival(g,o,amount,away,owner)
   else damage(g,o,!local&&o.species?Math.round(amount*.65):amount,away,local)
   if(!blast||o.guard||reflects(g,o)||o.protectUntil>g.t||o.hp<=0)continue
   if(id===2&&o.kind==='person')o.stun=(1.12+strength)*scale
   if(id===3&&o.impulse){
     o.impulse.copy(away).multiplyScalar((34+strength*44)*scale)
     o.stun=o.bot?.36:(.92+strength)*scale
   }
 }
 if(team.length)g.party.hit(team[0].target,team[0].damage,team.slice(1))
 if(blast)propertyBlast(g,id,shot,radius,power,local)
}
function detonate(g,id,shot,owner=g.p){
 const f=shot.strength,local=owner===g.p
 const power=local?[38,51,46,32,48][id]+f*[114,105,104,108,109][id]:f>.6?34:20
 resolveArea(g,id,shot,owner,power,blastRadius(f))
 const near=clamp(1-shot.end.distanceTo(g.p.pos)/45)
 g.shake=max(g.shake||0,(local?.055:0)+near*(.10+.18*f))
 if(local){g.noise=1.3+f*.42;g.noiseAt=shot.end}
}
const botWorld={blastBodies,detonate}
function fire(g,id,shot){
 const outs=g.party?.mine?.outs
 const {palm,range,dir,strength}=shot
 // Transmit an open ray. Previewed actors can still move during flight.
 const end=palm.clone().addScaledVector(dir,range)
 g.party?.cast(palm,end,strength)
 launchBall(g,id,{...shot,end,dest:null,hit:null,contact:false},result=>{
   if(!result.contact||g.party?.battle&&(g.p.hp<=0||g.party.mine.outs!==outs))return
   detonate(g,id,result)
 },()=>blastBodies(g)).local=true
}
// Resolve the lock at the instant of the cast. The visible arc is an
// effect only. Neither motion afterwards nor a second aim test can cancel it.
function lockedHit(g,path,extra=false){
 const {start,end,dest:o,dir}=path,id=g.hero
 const key=extra?'extra':id===4?'prison':'skill'
 if(!o)return
 const power=(extra?[43,87,49,38,46]:[22,65,55,42,27])[id]
 if(id===4&&!extra)prisonFX(start,end)
 else lockFX(id,extra,start,end)
 if(!extra&&id===0&&o.peer)g.party.cast(start,end,o.hero===4?-13:-2-o.hero)
 else g.party?.cast(start,end,key==='prison'?-15:extra?-17:-16)
 if(id===1){
   resolveArea(g,id,{...path,strength:extra?.26:0},g.p,power,extra?blastRadius(.26):16,key)
 }else if(g.party?.battle)g.party.strike(o,key,0)
 else if(key==='prison'&&o.teamTarget!=null&&g.party)g.party.trapAlien(o.teamTarget)
 else{
   damage(g,o,power,dir)
   if(key==='prison'&&imprison(g,o)){
     if(o.bot){o.focus=g.p;o.focusUntil=o.prisonUntil+3}
     g.reticle=.25
   }
 }
}
export function secondary(g){
 const p=g.p,id=g.hero,h=heroes[id],back=id===0&&p.anchor?.until>g.t
 if(p.prisonUntil>g.t||g.drive||g.room||g.seat||p.hp<=0||g.charge||p.captor||p.toss||p.held||g.party?.gone)return
 if(p.guard&&id!==4)return g.note('Lower your shield first',1)
 if(g.cool>0)return
 g.extraReady??=heroes.map(()=>0)
 const wait=g.extraReady[id]-g.t
 if(!back&&wait>0)return g.note(h.extra+'  ·  '+Math.ceil(wait)+'s',.9)
 if(!back&&p.xp<h.cost)return g.note(h.extra+' needs '+h.cost+' XP',1.2)
 const path=back?null:attackPath(g,'extra')
 if(id===1&&!path.dest)return g.note('No exposed enemy within 95 m',1.2)
 // A free return is the second half of Recall, not another paid attack.
 if(id!==1&&!utility(g,p,id,!!path?.dest))return g.note('Recall point blocked',1)
 if(!back){
   p.xp-=h.cost;g.extraReady[id]=g.t+h.wait
   if(path.dest){
     lockedHit(g,path,true)
     p.action='air';p.duration=p.swing=.47;p.hand=1-p.hand;g.shake=.068
   }
 }
 g.cool=.4;g.revealUntil=g.t+1.85
 g.note(back?'Recalled':id===0?'Anchor set  ·  Use Recall again within 8s':h.extra+(id>=2?'  ·  5s':''),1.7)
}
export function signature(g){
 const p=g.p,id=g.hero,hero=heroes[id],battle=g.party?.battle
 if(g.drive||g.seat||p.hp<=0||g.charge||g.cool>0||g.party?.gone)return
 if(p.prisonUntil>g.t||(g.liftedUntil||0)>g.t)return
 if(p.guard){g.note('Lower your shield first',1.2);return}
 if(!id)return lift(g)
 g.skillReady??=heroes.map(()=>0)
 const wait=g.skillReady[id]-g.t
 if(wait>0){g.note(hero.skill+'  ·  '+Math.ceil(wait)+'s',.95);return}
 const cost=[16,24,16,25,22][id]
 if(p.xp<cost){g.note(hero.skill+' needs '+cost+' XP',1.5);return}
 const path=attackPath(g,'skill'),from=path.start,to=from.clone()
 if((id===1||id===4)&&!path.dest)return g.note('No exposed enemy within 95 m',1.2)
 if(id===1)g.shake=.15
 if(id===2){
   // Dash retains the player's steering even when a bolt locks to the side.
   const dir=forward(p)
   if(!p.fly)dir.setY(0).normalize()
   let maxD=g.room?9:24
   if(!g.room){
     for(const y of [.08,1.73]){
       let a=p.pos.clone().add(V(0,y,0)),c=trace(a,a.clone().addScaledVector(dir,maxD),.02)
       if(c.hit)maxD=Math.max(0,maxD*c.t-.56)
     }
   }
   for(let d=.25;d<=maxD;d+=.25){
     const q=p.pos.clone().addScaledVector(dir,d)
     if(g.room?indoorCollision(q.x,q.z):q.y<.025||q.y>350||abs(q.x)>E||abs(q.z)>E||(solidAt(q.x,q.z,.4)?.h||0)>q.y+.01)break
     to.copy(q).y+=1.05
   }
   if(to.distanceTo(from)<.8&&!path.dest)return g.note('Dash path blocked',1.1)
 }else if(id===3){
   const putOut=!g.room&&!battle&&extinguish(g,from,15)
   if(!path.dest&&(battle||p.hp>=p.max.hp)&&p.stamina>=p.max.stamina&&!putOut)return g.note(battle?'Stamina is full':'Health and stamina are full',1.15)
   p.stamina=min(p.max.stamina,p.stamina+45);p.exhausted=false
   if(!battle)p.hp=min(p.max.hp,p.hp+25)
 }
 unmask(p);p.xp-=cost
 g.skillReady[id]=g.t+[8,7,4,12,9][id];g.cool=.42;g.revealUntil=g.t+2.2
 p.action='air';p.duration=p.swing=.4;p.hand=1-p.hand
 lockedHit(g,path)
 if(id===2||id===3){
   if(id===2){p.pos.copy(to).y-=1.05;p.vel.set(0,0,0)}
   specialFX(id,from,to)
   if(!path.dest)g.party?.cast(from,to,-1)
 }
 g.note(hero.skill+(path.dest?'  ·  Locked':'')+'  ·  −'+cost+' XP',1.17)
}
export function action(g,kind,charge=0){
 let p=g.p
 if(g.drive||g.seat||g.cool>0||g.charge||p.hp<=0)return
 if(p.prisonUntil>g.t||p.captor||p.toss||g.party?.gone)return
 if(kind==='extra')return secondary(g)
 if(kind==='skill')return signature(g)
 if(kind==='lift'&&g.hero)return
 if(p.guard){
   if(g.t>=(g.guardHint||0)){g.note('Lower your shield to attack',1.2);g.guardHint=g.t+1.5}
   return
 }
 if(kind==='lift'||kind==='air'&&p.held){if(!g.hero)return lift(g);return}
 let heavy=kind==='uppercut',air=kind==='air'
 let strength=air?clamp(charge,0,1):0
 let cost=air?9+Math.round(21*strength):heavy?10:0
 let effort=air?0:heavy?24:9
 if(p.stamina<effort){if(g.t>=(g.lowStamina||0)){g.note('Out of stamina',1.1);g.lowStamina=g.t+1.5}return}
 if(p.xp<cost){if(g.t>(g.lowFocus||0)){g.note('Let your XP recover',1.25);g.lowFocus=g.t+5}return}
 p.xp-=cost
 unmask(p);g.revealUntil=g.t+(air||heavy?1.85:.85)
 if(effort){p.stamina-=effort;p.restUntil=g.t+.82}
 p.action=kind;p.duration=p.swing=heavy?.57:air?.35+.19*strength:.295;p.hand=1-p.hand;g.cool=heavy?.8:air?.31+.41*strength:.26
 const hero=g.hero||0
 if(air){
   const shot=attackPath(g,kind,strength)
   if(p.surgeUntil>g.t)g.cool*=.8
   g.noiseAt=shot.start;g.shake=.045+strength*.05
   fire(g,hero,shot)
 }else{
   // Commit to the swing direction and origin. No 360-degree auto-hit.
   const dir=sight(g,10,bodies(g)),start=eye(p),outs=g.party?.mine?.outs
   after(g,heavy?.245:.115,()=>{
     if(!p.hp||p.captor||p.prisonUntil>g.t||g.party?.mine?.outs!==outs)return
     meleeImpact(g,kind,line(g,start,dir,kind,0))
   })
 }
}
function meleeImpact(g,kind,shot){
 const heavy=kind==='uppercut',{start,palm,dest,dir,end,hit,contact}=shot
 if(g.party?.battle){
   sfx(heavy?'heavy':'jab')
   ring(palm,dir,heavy?3.5:.65,0xffe2be,.29)
   if(dest){burst(end,0xffcc89,heavy?1.26:.55);g.party.strike(dest,kind,0,shot)}
   g.shake=heavy?.23:.025
   return
 }
 if(dest)damage(g,dest,heavy?109:29,dir)
 else if(hit)damageBuilding(g,hit,end,heavy?126:5)
 else if(contact)burst(end,0xb9ad96,.62)
 g.noise=1;g.noiseAt=start
 if(heavy){
  g.shake=.31;ring(start.clone().addScaledVector(dir,1.2),dir,5.1,0xffefc4,.43)
  burst(palm,0xffd297,1.34);sfx('heavy',.87)
 }else{sfx('jab');ring(palm,dir,.53,0xffe2be,.19)}
}
function liftables(g){
 if(g.party?.battle)return enemies(g)
 if(g.room)return g.tenants
 return [...(g.bots||[]),...g.fleet,...(g.incident?.team||[]),...g.pursuit,...people,...items]
}
export function grabbable(g,dir=null,objects=null){
 if(g.hero||g.p.held)return
 objects??=liftables(g)
 const a=eye(g.p),d=dir||sight(g,92,objects)
 let o=ray(g,a,d,92,objects,.44).dest
 if(!o||o.kind!=='aircraft'&&aimAt(o).distanceTo(a)>47)return
 return o
}
const throwSpeed=o=>o.kind==='aircraft'?61:o.bot?44:o.kind==='person'?33:48
// Paint the first part of the real gravity arc from the held position.
// Battle heroes are displaced for a fixed interval instead of falling.
export function throwGuide(g){
 const p=g.p,o=p.held
 if(!o)return []
 const speed=o.peer?45:throwSpeed(o),dir=forward(p),points=[]
 const a=o.pos.clone(),duration=o.peer?.56:g.room?.38:1.2
 const limit=o.kind==='aircraft'?1.4:.35
 for(let i=0;i<=18;i++){
   const t=duration*i/18
   const q=a.clone().addScaledVector(dir,speed*t)
   if(!o.peer)q.y+=t*(4-11*t)
   if(g.room?(abs(q.x)>6.81||abs(q.z)>7.29||q.y>3||q.y<.1):q.y<limit)break
   if(i&&!g.room&&trace(points[i-1],q,o.peer?.36:.46*(o.kind==='aircraft'?o.radius:o.kind==='car'?2.2:.9)).hit)break
   points.push(q)
 }
 return points
}
function throwItem(g,o,dir,speed=48){
 o.held=false;o.thrown=true;o.flingTime=o.bot?1.25:o.kind==='person'||o.kind==='aircraft'?7.5:2.4
 o.spin=0;o.velocity=dir.clone().multiplyScalar(speed);o.velocity.y+=4
 g.fling.push(o)
}
function lift(g){
 const p=g.p
 if(p.held){
   const o=p.held,dir=forward(p)
   if(o.peer){
     if(!o.carried&&g.t<g.awaitLift)return g.note('Waiting for grip',.55)
     if(o.carried)g.party.cast(eye(o),eye(o).addScaledVector(dir,20),o.hero===4?-14:-6-o.hero)
     g.awaitLift=0
   }else{
     throwItem(g,o,dir,throwSpeed(o))
   }
   p.held=null;g.cool=.4;sfx('air');g.revealUntil=g.t+1.6
   g.airFocus=null;return
 }
 if(g.lifting)return
 const battle=g.party?.battle,wait=(g.skillReady?.[0]||0)-g.t
 if(wait>0)return g.note('Lift  ·  '+Math.ceil(wait)+'s',.9)
 const path=attackPath(g,'lift'),o=path.dest
 if(!o)return g.note('Aim at an object or get within 46 m of an enemy',1.25)
 const cost=o.kind==='aircraft'?24:battle?16:12
 if(p.xp<cost)return g.note('Lift needs '+cost+' XP')
 p.xp-=cost;g.revealUntil=g.t+1.9;g.cool=.36
 p.action='air';p.duration=p.swing=.41;p.hand=1-p.hand
 if(o.bot||o.peer||o.model||o.kind==='person'&&o.role!=='civilian'){
   if(o.kind!=='person'){g.skillReady??=heroes.map(()=>0);g.skillReady[0]=g.t+(battle?8:5)}
   lockedHit(g,path)
   if(o.model||o.hp<=0||o.prisonUntil>g.t||o.guard||reflects(g,o)||o.protectUntil>g.t)return
 }else{
   lockFX(0,false,path.start,path.end)
   g.party?.cast(path.start,path.end,-16)
 }
 if(o.peer){
   g.awaitLift=g.t+1.1;g.holdUntil=g.t+3.1
 }else{
   if(o.role==='civilian')offence(g,o,4)
   if(o.bot){
     unmask(o);o.target=null;o.guard=false;o.charge=o.swing=0;o.vel.setScalar(0);o.impulse.setScalar(0)
     o.fly=true;o.grounded=false;g.holdUntil=g.t+2.8
     o.breakAt=g.t+1.55+(o.slot||0)*.29
   }
   o.held=true;o.spin=0
 }
 p.held=o;g.airFocus=null;sfx('lift');g.cool=.22
 g.note((o.name||o.id||o.role||'Object')+' held  ·  Aim and use Throw or Blast',1.7)
}
export function heldPeer(g){
 const p=g.p,o=p.held
 if(!o?.peer)return
 if(o.carried)g.awaitLift=0
 if(!o.visible||!o.hp||o.guard||p.xp<=0||g.t>g.holdUntil||!o.carried&&g.t>=g.awaitLift){
   p.held=null;g.awaitLift=0;g.note('Grip released',.84)
 }
}
export function resetObject(o){
 if(!o)return
 o.held=false;o.thrown=false;o.spin=0
 if(o.bot){
   o.fly=true;o.grounded=false;o.think=0;o.stun=.35;o.cool=.58
   o.vel.setScalar(0);o.impulse.setScalar(0)
   return
 }
 if(o.peer||o.indoor)return
 if(o.kind==='aircraft'){resetAir(o);return}
 if(o.kind==='person'){
   o.pos.y=max(.178,solidAt(o.pos.x,o.pos.z)?.h||0)
   o.move=0;o.stun=.43;o.impulse.set(0,0,0)
   if(o.role==='civilian'){o.returning=true;o.flee=5}
   else if(o.home)o.pos.copy(o.home)
   return
 }
 if(o.home)o.pos.copy(o.home)
 else {o.along+=14*o.dir;o.pos.set(o.axis?o.street:o.along,.04,o.axis?o.along:o.street)}
}
function physics(g,dt){
 let p=g.p
 if(p.held?.bot){
   const o=p.held
   const escaped=g.t>o.breakAt&&o.shieldReady<=g.t&&o.xp>=12
   if(g.t>g.holdUntil||escaped||p.xp<=0||!o.hp||!g.bots.includes(o)){
     resetObject(o);p.held=null
     if(escaped){o.shieldUntil=g.t+.78;o.shieldReady=g.t+4.7;o.xp-=12;o.guard=true}
     g.note(escaped?o.name+' broke free':'Grip released',1.2)
   }else{
     const next=o.pos.clone().lerp(holdPoint(p),1-Math.exp(-dt*10))
     if(trace(o.pos,next,.12).hit){resetObject(o);p.held=null}
     else{o.pos.copy(next);o.yaw=p.yaw+Math.PI;ringAt(g,o)}
   }
 }else if(p.held){
    let o=p.held,dir=forward(p),a=eye(p),air=o.kind==='aircraft',reach=air?(o.plane?19:11.8):o.kind==='car'?6.2:4.27
    let b=a.clone().addScaledVector(dir,reach).add(V(.91*cos(p.yaw),(air?2.72:o.kind==='person'?.29:1.16)+sin(g.t*4)*.14,.91*sin(p.yaw)))
    let t=trace(a,b,air?1.2:o.kind==='car'?1.17:.43).t
    b.lerp(a,1-t);b.y=max(b.y,air?4.8:1.5)
    if(g.room){b.x=clamp(b.x,-6.55,6.55);b.z=clamp(b.z,-7.15,7.15);b.y=min(b.y,2.83)}
    o.pos.lerp(b,1-Math.exp(-(air?5:11)*dt))
    o.face+=dt*(air?.63:1.26);o.spin=.19*sin(g.t)
    ringAt(g,o)
    if(p.xp<=0){
      o.held=false;p.held=null
      if(air){o.rejoin=true;o.returnStage=0}
      else if(o.kind==='person')throwItem(g,o,V(0,-1,0),6)
      else resetObject(o)
    }
 }
 for(let i=g.fling.length-1;i>=0;i--){
  let o=g.fling[i],a=o.pos.clone(),air=o.kind==='aircraft',human=o.kind==='person'||o.bot,radius=air?o.radius:o.kind==='car'?2.2:.9
  if(!!o.indoor!==!!g.room)continue
  o.flingTime-=dt;o.velocity.y-=dt*22;o.pos.addScaledVector(o.velocity,dt);o.spin+=dt*(air?1.64:human?4.05:6.3)
  if(o.indoor){
    let v=o.pos,collide=abs(v.x)>6.81||abs(v.z)>7.29||v.y>3||v.y<.1
    let other=g.tenants.find(n=>n!==o&&!n.thrown&&!n.held&&!n.down&&n.pos.distanceTo(v)<1.27)
    if(collide||other||o.flingTime<=0){
      v.x=clamp(v.x,-6.81,6.81);v.y=clamp(v.y,.03,2.99);v.z=clamp(v.z,-7.29,7.29)
      if(other)damage(g,other,59,o.velocity)
      o.thrown=false;o.spin=0;damage(g,o,81,o.velocity);g.fling.splice(i,1)
      ring(v,up,1.8,amber);sfx('heavy',.4)
    }
    continue
  }
  let wall=trace(a,o.pos,radius*.46)
  const start=human?a.clone().add(V(0,.9,0)):a
  const finish=human?o.pos.clone().add(V(0,.9,0)):o.pos
  const contact=sweep(start,finish,bodies(g),radius,o)
  const hit=contact?.dest
  if(hit&&(!wall.hit||contact.end.distanceTo(start)<start.distanceTo(finish)*wall.t)){
    wall.hit=null;o.pos.copy(contact.end);if(human)o.pos.y-=.9
  }
  if(o.flingTime<=0||hit||wall.hit||o.pos.y<(air?1.4:.35)||max(abs(o.pos.x),abs(o.pos.z))>E+52){
   if(wall.hit){
    o.pos.lerpVectors(a,o.pos,wall.t)
    damageBuilding(g,wall.hit,o.pos,air?245:o.kind==='car'?132:human?20:56)
   }else if(hit)damage(g,hit,air?196:human?69:124,o.velocity)
   ring(o.pos,up,air?8:3.9,amber);burst(o.pos,0xffb370,air?3.2:1.18);sfx('heavy',.47)
   g.fling.splice(i,1)
   if(air){
     o.thrown=false;damageAir(g,o,wall.hit||hit||o.pos.y<1.5?o.maxHP:82)
     if(!o.disabled){o.rejoin=true;o.returnStage=0}
   }else if(o.bot){
     if(wall.hit)o.pos.addScaledVector(o.velocity.clone().normalize(),-.47)
     o.pos.y=max(1.6,o.pos.y);resetObject(o)
     if(hit||wall.hit||o.pos.y<=1.6)damage(g,o,70,o.velocity)
   }else if(human){
     o.thrown=false;o.spin=0;o.move=0;o.pos.y=max(.178,o.pos.y)
     if(o.role==='civilian')o.returning=true
     damage(g,o,wall.hit||hit?102:78,o.velocity)
   }else resetObject(o)
  }
 }
}
function ringAt(g,o){if(g.t>g.nextRing){g.nextRing=g.t+.23;ring(o.pos,up,o.kind==='aircraft'?o.radius+2:o.kind==='car'?2.88:1.23,cyan,.47)}}

// Show the aim line first. A step sideways, a shield or cover can defeat it.
function incoming(g,o,a,b,amount,color,delay){
 const dir=b.clone().sub(a).normalize(),end=b.clone().addScaledVector(dir,1)
 flashLine(a,b,color,delay)
 after(g,delay,()=>{
   if(o.hp<=0||o.held||o.thrown||o.prisonUntil>g.t||o.stun>0||o.role==='police'&&!stars(g))return
   if(o.model?!g.event?.targets.includes(o):!g.incident?.team.includes(o)&&!g.pursuit.includes(o))return
   const hit=ray(g,a,dir,end.distanceTo(a),[g.p],.13)
   flashLine(a,hit.end,color,.085)
   if(hit.dest)hurt(g,amount,o)
 })
}
function fight(g,o,dt){
 if(o.held||o.thrown||o.prisonUntil>g.t)return
 let a=g.incident,p=g.p,dist=p.pos.distanceTo(o.pos),active=o.pursuit||a?.side
 let opponent=active&&hostile(g,o)&&(o.role!=='police'||stars(g)>0),goal=opponent?p.pos:o.home
 o.stun-=dt;o.cool-=dt;o.attack=max(0,o.attack-3*dt)
 // One crew member takes to the air. A hit cuts the jets briefly.
 o.thrust=o.jetpack&&o.hp>0&&o.stun<=0
 if(o.thrust||o.pos.y>.19){
   let ground=solidAt(o.pos.x,o.pos.z)?.h||.17
   if(o.thrust){
    const hover=5.2+sin(g.t*2.1+o.home.x)*.77
    let y=max(ground+1.1,opponent?min(84,p.pos.y+hover):hover)
    o.pos.y+=clamp((y-o.pos.y)*2.8,-10,13)*dt
   }else o.pos.y=max(ground,o.pos.y-dt*(o.jetpack?7:18))
 }
 if(o.hp<=0)return
 let d=horizontal(goal,o.pos),v=goal.clone().sub(o.pos).setY(0).normalize()
 let pace=opponent&&d>4.3?min(5.4,(d-4.2)*1.2):0
 if(opponent&&d<17&&d>4.4){
   let circle=sin(g.t*1.6+o.home.x)*.51
   v.set(v.x-v.z*circle,0,v.z+v.x*circle).normalize()
 }
 if(!opponent){
   pace=d>1.4?2:0
   if(!pace){
    v=V(0,0,o.role==='police'?-1:1)
    if(!active&&dist<70){
      let offset=sin(g.t*1.05+o.home.x)*.72
      o.pos.x=damp(o.pos.x,o.home.x+offset,4,dt)
      o.move=.26
    }
   }
 }
 if(d<2&&opponent)pace=-.89
 let drift=0
 if(o.thrust&&opponent){
   // Keep a little distance in the sky and bank across the hero's view.
   pace=clamp((d-9)*1.25,-4,10)
   drift=3.6*sin(g.t*1.17+o.home.z)
 }
 if(o.stun>0)pace=0
 o.face=turn(o.face,Math.atan2(v.x,-v.z),7,dt)
 v.multiplyScalar(pace*dt).addScaledVector(o.impulse,dt);o.impulse.multiplyScalar(Math.exp(-6*dt))
 if(drift){v.x+=cos(o.face)*drift*dt;v.z+=sin(o.face)*drift*dt}
 let bx=solidAt(o.pos.x+v.x,o.pos.z,.38)
 if(!bx||o.thrust&&o.pos.y>bx.h+.65)o.pos.x+=v.x
 let bz=solidAt(o.pos.x,o.pos.z+v.z,.38)
 if(!bz||o.thrust&&o.pos.y>bz.h+.65)o.pos.z+=v.z
 o.move=clamp(abs(pace)/2);o.step+=dt*max(2,abs(pace)*2.4)
 if(opponent&&dist<31&&o.cool<=0&&o.stun<=0){
   let a=aimAt(o),b=eye(p)
   if(!trace(a,b).hit){
    o.attack=1;o.cool=1.42+rand()*.82
    incoming(g,o,a,b,dist<5?3:2,o.role==='police'?blue:pink,.19);sfx('jab')
   }
 }
}
export function startEvent(g,type,center=null){
 if(g.event)return
 if(type==='ghost'){g.ghostUntil=g.t+112;g.waypoint={pos:ghostSite,label:'Park apparition'};g.note('Strange lights at Central Park');return}
 let p=g.p.pos,targets=[],isRock=type==='meteor'
 let x=center?.x??clamp(nearest(p.x),-E+106,E-106),z=center?.z??clamp(nearest(p.z)-L,-E+106,E-106)
 if(type==='alien'&&!g.party){
   startInvasion(g,x,z)
   g.event.counter=(o,n,dir=up)=>damage(g,o,n,dir,false)
   return
 }
 if(isRock){
   targets.push({role:type,hp:188,pos:V(x-27,284,z),model:meteor()})
 }else{
   for(let i=0;i<3;i++)targets.push({role:type,hp:103,pos:V(x,64+i*16,z+i*23),model:alien(),cool:4+i})
 }
 g.event={type,targets,timer:isRock?98:142,age:0,x,z}
 for(let o of targets)o.model.position.copy(o.pos)
 g.waypoint=null;sfx('alarm');g.note(isRock?'Meteor inbound   /   Fly up and blast the core':'Sky breach   /   Drive off three alien craft')
}
// Shared waves run on server time. Joining late or changing the host does
// not reset the targets, damage or remaining time.
export function squadWave(g){
 const squad=g.party
 if(!squad)return
 const {wave,hp}=squad.data,age=squad.age
 if(g.event&&(squad.gone||g.event.wave!==wave)){
   for(let o of g.event.targets)if(o.hp>0)dispose(o.model)
   g.event=null
 }
 if(squad.gone)return
 const wins=squad.mine.wins-squad.wins
 if(wins>0){
    squad.wins=squad.mine.wins
    g.cash+=330*wins;g.morale=clamp(g.morale+25*wins,-100,100);g.saves+=wins;g.heat=0
    g.pay(330*wins,25*wins,'Squad victory')
 }
 if(age<0||age>=180)return
 if(!g.event){
   startEvent(g,wave%2?'alien':'meteor',{x:0,z:0})
   g.event.wave=wave
   for(const [i,o] of g.event.targets.entries()){o.teamTarget=i;o.maxHp=wave%2?240:520}
 }
 g.event.timer=180-age;g.event.age=age
 for(const [i,o] of g.event.targets.entries()){
   if(o.hp>0&&!hp[i]){
    burst(o.pos,amber,3);ring(o.pos,up,12,cyan);dispose(o.model)
   }
   o.hp=hp[i]
   const cell=squad.data.cell
   if(o.hp>0&&cell?.[0]===i){
     const remaining=cell[2]-Math.max(0,squad.age-squad.data.age)
     if(remaining>0){
       orbit(g.event,o,i,cell[1])
       o.model.position.copy(o.pos)
       imprison(g,o,remaining,true)
     }
   }
 }
}
function orbit(e,o,i,t){
 o.pos.set(e.x+sin(t*.32+i)*8,71+12*i+sin(t*.43+i)*10,e.z+i*23+cos(t*.53)*9)
}
function rare(g,dt){
 if(g.party)squadWave(g)
 if(!g.party&&!g.event&&g.t>g.nextRare&&!g.drive&&!g.seat)startEvent(g,!g.hasInvasion||rand()<.5?'alien':'meteor')
 let e=g.event
 if(e?.invasion){
   e.timer-=dt;e.age+=dt
   if(invasionStep(g,dt,(victim,amount,source)=>{
     if(victim===g.p)hurt(g,amount,source)
     else hitRival(g,victim,amount,eye(victim).sub(source.pos).normalize(),source)
   })){
     clearInvasion(e);g.event=null;g.nextRare=g.t+265+rand()*230
     if(g.waypoint?.label==='Sky rift')g.waypoint=null
     if(!e.left){
       g.cash+=640;g.morale=clamp(g.morale+30,-100,100);g.saves++
       g.pay(640,30,'Rift sealed')
     }else{
       g.morale=max(-100,g.morale-7)
       g.note('Overrun  ·  '+e.kills+' defeated  ·  −7 rep',4)
     }
     g.save()
   }
 }else if(e){
  if(!e.wave){e.timer-=dt;e.age+=dt}
  let left=0
  for(let [i,o] of e.targets.entries()){
   if(o.hp<=0)continue
   left++
   if(o.prisonUntil>g.t)continue
   if(o.role==='meteor'){o.pos.y=2+282*clamp(e.timer/(e.wave?180:98));o.pos.x=e.x-27*clamp(e.timer/(e.wave?180:98));o.model.rotation.y=sin(e.age*.31)*.38}
   else{
    orbit(e,o,i,e.age)
    o.model.rotation.y+=dt*1.74;o.model.rotation.z=sin(e.age+i)*.17
    if((o.cool-=dt)<0){
      o.cool=3.6+rand()*2
      if(g.p.pos.distanceTo(o.pos)<64&&!trace(o.pos,eye(g.p)).hit){
       incoming(g,o,o.pos.clone(),eye(g.p),11,0x96ff58,.39)
      }else{let b=V(o.pos.x,.25,o.pos.z);flashLine(o.pos,b,0xaaff55,.34);burst(b,0x90ff89,1.8)}
    }
   }
   o.model.position.copy(o.pos)
  }
  if(!e.wave&&(left===0||e.timer<=0)){
    if(!left){
      g.cash+=330;g.morale=clamp(g.morale+25,-100,100);g.heat=0;g.saves++;g.pay(330,25,'City saved')
    }else{
      for(let o of e.targets)if(o.hp>0)dispose(o.model)
      let at=V(e.x,.3,e.z);burst(at,0xffad40,9);ring(at,up,43,amber,1.8);sfx('heavy');g.shake=.54;g.note('Emergency failed   /   The city took damage')
      if(e.type==='meteor'){
        for(let b of buildings)if(hypot(b.x-e.x,b.z-e.z)<57)damageBuilding(g,b,V(b.x,b.h,b.z),b.strength+50,false)
      }
      g.morale=max(-100,g.morale-7)
      if(at.distanceTo(g.p.pos)<44)hurt(g,46)
    }
    g.event=null;g.nextRare=g.t+265+rand()*230;g.save()
  }
 }
 let haunting=(g.hour>=21||g.hour<5||g.ghostUntil>g.t)&&g.t>g.ghostCooldown
 if(haunting&&!g.ghost){g.ghost=apparition();g.ghost.position.copy(ghostSite)}
 if(g.ghost){
   if(!haunting){dispose(g.ghost);g.ghost=null;return}
   g.ghost.position.y=.51+.21*sin(g.t*1.9);let d=g.ghost.position.distanceTo(g.p.pos)
   g.ghost.rotation.y=Math.atan2(ghostSite.x-g.p.pos.x,ghostSite.z-g.p.pos.z)
   if(d<24&&g.t>g.whisper){sfx('ghost');g.whisper=g.t+22}
   if(d<4.3){g.p.xp=g.p.max.xp;g.p.hp=g.p.max.hp;g.ghostCooldown=g.t+173;burst(ghostSite,cyan,1.2);g.note('Park spirit   /   Health and XP restored');g.waypoint=null}
 }
}
export function tickIndoor(g,dt){physics(g,dt)}
export function tickStory(g,dt){
 tickRivals(g,dt,hurt,botWorld)
 let a=g.incident,p=g.p
 if(!a&&g.t>g.nextCrime)startIncident(g)
 if(a){
   let dist=p.pos.distanceTo(a.pos)
   if(a.side||dist<39)a.started=true
   if(a.started&&!g.drive)a.age+=dt
   if(dist<146&&!g.drive){
    for(let o of a.team)fight(g,o,dt)
    if(!a.side&&g.t>g.nextScuffle){
      g.nextScuffle=g.t+1.92
      let c=a.team[0],b=a.team.find(o=>o.role==='police')
      flashLine(aimAt(c),aimAt(b),0xff8d45,.16)
      c.attack=1;b.attack=.75
    }
   }
   if(a.age>155&&!g.event&&!a.team.some(o=>o.held||o.thrown))closeCase(g,false)
 }
 if(stars(g)>0&&g.t>g.nextPursuit&&g.pursuit.length<2&&!g.drive&&p.pos.y<12&&!a?.side){
   g.nextPursuit=g.t+19
   let X=nearest(p.pos.x)+6,Z=clamp(p.pos.z+22,-E,E)
   let o={kind:'person',spin:0,role:'police',pursuit:true,home:V(X,.16,Z),pos:V(X,.16,Z),face:0,step:0,move:0,skin:3,shirt:0x264982,attack:0,hp:94,cool:2.7,impulse:V(),stun:0}
   g.pursuit.push(o);g.note('Police pursuit   /   Stay out of trouble to lose stars')
 }
 for(let o of g.pursuit)fight(g,o,dt)
 g.pursuit=g.pursuit.filter(o=>o.held||o.thrown||o.hp>0&&o.pos.distanceTo(p.pos)<83&&stars(g)>0)
 physics(g,dt);rare(g,dt)
}
export function drawStory(g){
 let a=g.incident,p=g.p
 if(a&&(horizontal(a.pos,p.pos)<245||a.team.some(o=>o.held||o.thrown))){
   car(a.patrol,g.t)
   for(let o of a.team)if(o.hp>0)person(o,g.t)
 }
 for(let o of g.pursuit)person(o,g.t)
 if(g.event)for(let o of g.event.targets)if(o.hp>0)light(o.pos.x,o.pos.y-.9,o.pos.z,o.species?0xff4958:0x9fff5f,.47)
}
export function clearStory(g,discard=true){
 clearBalls(g);updatePrisons(g,true)
 if(discard)clearFleet(g)
 if(g.event?.invasion)clearInvasion(g.event)
 else for(let o of g.event?.targets||[])if(o.hp>0)dispose(o.model)
 if(g.ghost)dispose(g.ghost)
 if(g.p.held)resetObject(g.p.held);g.p.held=null
 for(let o of g.fling)resetObject(o)
}
