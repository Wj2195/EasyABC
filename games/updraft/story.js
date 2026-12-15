import {heroes} from './heroes.js'
import {indoorCollision} from './interiors.js'
import {charged,launchBall,clearBalls,reach} from './orbs.js'
import {tickRivals,hitRival} from './rivals.js'
import {crime,stars} from './law.js'
import {clearFleet,damageAir,resetAir} from './aviation.js'
import {damageBuilding,extinguish} from './structures.js'
import {T,V,U,scene,camera,STEP as L,EDGE as E,nearest,clamp,mix,damp,turn,hypot,floor,max,min,abs,sin,cos,tau} from './engine.js'
import {trace,solidAt,places,buildings} from './city.js'
import {horizontal,items,people} from './life.js'
import {person,car,light} from './actors.js'
import {specialFX,ring,burst,flashLine,powerFX,meteor,alien,apparition,dispose} from './fx.js'
import {sfx} from './sound.js'
const rand=Math.random,up=V(0,1),pink=0xff5340,blue=0x439bfc,cyan=0x6efff0,amber=0xffbd63
export const forward=p=>V(sin(p.yaw)*cos(p.pitch),-sin(p.pitch),-cos(p.yaw)*cos(p.pitch))
const eye=p=>p.pos.clone().add(V(0,1.13,0))
export const ghostSite=V(33,.35,-72)
export function startIncident(g,first=false){
 let a=g.p.pos
 let pos=first?V(8,.17,40):V(clamp(nearest(a.x)+(rand()<.5?L:-L),-E+L,E-L),.17,clamp(nearest(a.z)+(rand()<.5?34:-34),-E+20,E-20))
 let title=first?'Bank getaway':['Street robbery','Getaway crew','Warehouse theft','Courier ambush'][floor(rand()*4)]
 let incident=g.incident={title,pos,side:null,team:[],started:false,age:0,patrol:{type:'patrol',color:0xe5e5e4,pos:pos.clone().add(V(-4,-.12,8)),face:-.35}}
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
function hurt(g,amt,from){
 let p=g.p
 if(p.guard||g.invul>0){
  if(p.guard){p.deflect=.52;p.xp=max(0,p.xp-amt*.49);sfx('block');ring(eye(p),forward(p),1.61,heroes[g.hero].color,.26)}
  return
 }
 let v=eye(p);burst(v,0xff9978,.54);p.hp=max(0,p.hp-amt);g.damage=.48;g.shake=.115;g.lastHit=g.t
 sfx('hit')
}
const hostile=(g,o)=>o.role==='alien'||o.role==='meteor'||o.pursuit||!g.incident?.side||o.role!==g.incident.side
export const aimAt=o=>o.pos.clone().add(V(0,o.kind==='aircraft'||o.role==='alien'||o.role==='meteor'?0:1,0))
export function enemies(g){
 if(g.party?.battle)return [...g.party.avatar.values()].filter(o=>o.visible&&o.hp>0)
 if(g.room)return []
 return [...(g.bots||[]),...(g.event?.targets||[]),...(g.incident?.team||[]),...g.pursuit].filter(o=>o.hp>0&&!o.held&&!o.thrown&&hostile(g,o))
}
// Incidents keep gentle aim assistance. A civilian must be directly in the
// line of sight. Aircraft use a larger silhouette, including the wings.
function extraTarget(g,A,dir,range,limit=Infinity){
 let found,lowest=limit
 for(let group of g.room?[g.tenants]:[people,g.fleet]){
  for(let o of group){
   if(o.hidden||o.disabled||o.held||o.thrown||o.hp<=0||g.seat===o)continue
   let plane=o.kind==='aircraft'
   if(o.pos.distanceToSquared(A)>(range+4)**2)continue
   let v=aimAt(o).sub(A),d=v.length(),along=v.dot(dir)
   if(along<0||d>range+(plane?o.radius:0))continue
   let err=Math.sqrt(max(0,d*d-along*along))
   let radius=plane?o.radius+d*.056:.66+min(.98,d*.042)
   if(!plane&&d<3.4)radius=max(radius,.97)
   if(err>radius)continue
   let score=d*.33+err/radius*3.5
   if(score<lowest&&!trace(A,aimAt(o),.02).hit){found=o;lowest=score}
  }
 }
 return found
}
export function target(g,range=90,cone=.84){
 let p=g.p,A=eye(p),dir=forward(p),best=1e6,out
 for(let o of enemies(g)){
  let at=aimAt(o),v=at.clone().sub(A),d=v.length()
  if(d>range*(o.model&&range<=95?1.62:1))continue
  let fac=v.normalize().dot(dir)
  if(d>3.8&&fac<(o.model?.71:cone))continue
  if(trace(A,at,.02).hit)continue
  let score=d*.34+(1-fac)*55+(o.model?-18:0)
  if(score<best){out=o;best=score}
 }
 if(g.party?.battle)return out
 return extraTarget(g,A,dir,range,out?best-4:Infinity)||out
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
   crime(g,g.t<(o.reportAfter||0)&&stars(g)?0:1)
   o.reportAfter=g.t+2
 }
}
function damage(g,o,amt,vel){
 if(!o||o.hp<=0)return
 if(o.bot)return hitRival(g,o,Math.round(amt*.67),vel)
 if(o.teamTarget!=null&&g.party){
   g.party.hit(o.teamTarget,amt)
   g.reticle=.24;burst(aimAt(o),cyan,1.45);return
 }
 if(o.kind==='aircraft'){damageAir(g,o,amt);return}
 if(o.role==='civilian'){
   g.lastCivilian=o;g.civilianUntil=g.t+3.7
   o.hp=max(0,o.hp-amt);o.stun=.42;o.wound=3.7;o.flee=6;o.returning=true
   o.impulse.copy(vel).setY(0).normalize().multiplyScalar(min(13,amt*.17))
   if(o.hp===0)o.down=14
   g.reticle=.24;sfx('thud');burst(aimAt(o),0xe4d9be,.51)
   offence(g,o,o.hp?6:13);return
 }
 if(!o.model)provoke(g,o)
 if(!hostile(g,o))return
 o.hp-=amt;o.stun=.4;g.reticle=.24
 let at=aimAt(o)
 if(!o.model){o.impulse.copy(vel).setY(0).normalize().multiplyScalar(amt*.28)}
 burst(at,o.model?amber:cyan,o.model?1.85:.82)
 sfx('thud')
 if(o.hp<=0){
   if(o.model){burst(at,0xff8844,3.2);ring(at,up,14,amber,.68);sfx('heavy',.72);g.shake=.24;dispose(o.model)}
   else{ring(o.pos.clone().add(V(0,.29,0)),up,2.72,cyan);o.dead=g.t}
   if(o.pursuit)g.morale=max(-100,g.morale-5)
   if(g.incident?.side&&g.incident.team.every(e=>e.hp<=0||e.role==g.incident.side))closeCase(g,true)
 }
}
// Preview and impact share the same target selection and surface intersection.
// Resolving the path must never mutate a target or damage a wall.
function surface(g,start,end){
 if(g.room){
   let dir=end.clone().sub(start),s=1
   for(let [axis,lo,hi] of [['x',-7.1,7.1],['y',.1,4.74],['z',-7.63,7.5]]){
     if(dir[axis])s=min(s,((dir[axis]>0?hi:lo)-start[axis])/dir[axis])
   }
   return {end:start.clone().addScaledVector(dir,clamp(s)),contact:s<1}
 }
 let {hit,t}=trace(start,end,0)
 let ground=end.y<.12&&start.y>.12?(start.y-.12)/(start.y-end.y):1
 if(ground<t)return {end:start.clone().lerp(end,ground),contact:true}
 return {end:start.clone().lerp(end,t),hit,contact:!!hit}
}
export function attackPath(g,kind='air',strength=0){
 let p=g.p,heavy=kind==='uppercut',air=kind==='air',start=eye(p),dir=forward(p)
 let dest=target(g,heavy?5:air?reach(strength,g):3.2,air?.86:.27)
 let travel=air?(charged(strength)?reach(strength,g):86):heavy?5:2.42
 let line=dest?{end:aimAt(dest),contact:true}:surface(g,start,start.clone().addScaledVector(dir,travel))
 if(dest)dir.copy(line.end).sub(start).normalize()
 let palm=start.clone().add(V(cos(p.yaw)*.26,.06,sin(p.yaw)*.26)).addScaledVector(dir,min(.49,start.distanceTo(line.end)*.37))
 return {...line,start,palm,dest,dir,strength}
}
function elemental(g,kind,shot){
 let {palm,end,strength,dir,dest,hit}=shot
 const power=kind===1?51+105*strength:kind===2?46+104*strength:32+108*strength
 if(dest)damage(g,dest,Math.round(power),dir)
 if(hit&&kind!==3)damageBuilding(g,hit,end,Math.round(power*.88),true,kind===1)
 powerFX(kind,shot.arrived?end.clone().addScaledVector(dir,-1.6):palm,end,strength,shot.arrived?.48:1)
 let targets=enemies(g).filter(o=>o!==dest)
 if(kind===1){
   let r=4.5+6.5*strength
   for(let o of targets){
    let to=aimAt(o),d=to.distanceTo(end)
    if(d<r&&!trace(end.clone().addScaledVector(dir,-.12),to,.01).hit)
      damage(g,o,Math.round(power*(.84-.41*d/r)),to.sub(end))
   }
 }else if(kind===2){
   if(dest?.kind==='person')dest.stun=1.12+strength
   let node=end
   for(let i=0;i<2+Math.floor(2*strength);i++){
    let next=targets.filter(o=>o.hp>0&&aimAt(o).distanceTo(node)<12+16*strength&&!trace(node,aimAt(o),0).hit)
      .sort((a,b)=>a.pos.distanceTo(node)-b.pos.distanceTo(node))[0]
    if(!next)break
    let to=aimAt(next)
    flashLine(node,to,0xdeb5ff,.65);ring(to,up,1.6,0xc4a7ff,.45)
    damage(g,next,Math.round(power*(.78-.095*i)),to.clone().sub(node))
    next.stun=1.21+strength;node=to
    targets=targets.filter(o=>o!==next)
   }
 }else{
   let r=8+strength*11
   if(!g.room)extinguish(g,end,r)
   for(let o of [dest,...targets]){
    if(!o||o.hp<=0||o.pos.distanceTo(end)>r)continue
    if(o!==dest){
      if(trace(end.clone().addScaledVector(dir,-.08),aimAt(o),0).hit)continue
      damage(g,o,Math.round(power*.58),dir)
    }
    if(o.impulse){o.impulse.copy(dir).setY(0).normalize().multiplyScalar(34+strength*44);o.stun=.92+strength}
   }
 }
 g.shake=.076+strength*.15;g.noise=1.3
}
export function signature(g){
 const p=g.p,id=g.hero,hero=heroes[id],battle=g.party?.battle
 if(g.drive||g.seat||p.hp<=0||g.charge||g.cool>0||g.party?.gone)return
 if((g.liftedUntil||0)>g.t)return
 if(p.guard){g.note('Lower your shield first',1.2);return}
 if(!id&&!battle)return lift(g)
 g.skillReady??=[0,0,0,0]
 const wait=g.skillReady[id]-g.t
 if(wait>0){g.note(hero.skill+'  ·  '+Math.ceil(wait)+'s',.95);return}
 const cost=[16,24,16,25][id]
 if(p.xp<cost){g.note(hero.skill+' needs '+cost+' XP',1.5);return}
 const from=eye(p),to=from.clone(),targets=[]
 if(id===0){
   const o=target(g,46,.76)
   if(!o)return g.note('Face a rival within 46 m',1.5)
   targets.push(o.peer);to.copy(aimAt(o))
 }else if(id===1){
   for(const o of enemies(g)){
     const point=aimAt(o)
     if(from.distanceTo(point)>16||trace(from,point,.02).hit)continue
     if(battle)targets.push(o)
     else damage(g,o,65,point.sub(from).normalize())
   }
   g.shake=.15
 }else if(id===2){
   const dir=forward(p)
   if(!p.fly)dir.setY(0).normalize()
   let maxD=g.room?9:24
   if(!g.room){
     // Sweep at foot and head height, stopping short of the nearest facade.
     for(const y of [.08,1.73]){
       let a=p.pos.clone().add(V(0,y,0)),c=trace(a,a.clone().addScaledVector(dir,maxD),.02)
       if(c.hit)maxD=Math.max(0,maxD*c.t-.56)
     }
   }
   let last=p.pos.clone()
   for(let d=.25;d<=maxD;d+=.25){
     let q=p.pos.clone().addScaledVector(dir,d)
     if(g.room?indoorCollision(q.x,q.z):q.y<.025||q.y>350||abs(q.x)>E||abs(q.z)>E||(solidAt(q.x,q.z,.4)?.h||0)>q.y+.01)break
     last.copy(q)
   }
   if(last.distanceTo(p.pos)<.8)return g.note('Dash path blocked',1.1)
   p.pos.copy(last);p.vel.set(0,0,0);to.copy(eye(p))
 }else{
   let putOut=!g.room&&!battle&&extinguish(g,from,15)
   if((battle||p.hp>=p.max.hp)&&p.stamina>=p.max.stamina&&!putOut)return g.note(battle?'Stamina is full':'Health and stamina are full',1.15)
   p.stamina=min(p.max.stamina,p.stamina+45);p.exhausted=false
   if(!battle)p.hp=min(p.max.hp,p.hp+25)
 }
 p.xp-=cost
 g.skillReady[id]=g.t+[8,7,4,12][id];g.cool=.42;g.revealUntil=g.t+2.2
 p.action='air';p.duration=p.swing=.4;p.hand=1-p.hand
 specialFX(id,from,to)
 g.party?.cast(from,to,-1)
 if(battle&&id===1&&targets.length){
   targets.sort((a,b)=>p.pos.distanceToSquared(a.pos)-p.pos.distanceToSquared(b.pos))
   g.party.strike(targets[0],'air',.32)
 }
 g.note(['Force lift','Fire nova','Lightning dash','Tidal recovery'][id]+'  ·  −'+cost+' XP',1.17)
}
export function action(g,kind,charge=0){
 let p=g.p
 if(g.drive||g.seat||g.cool>0||g.charge||p.hp<=0)return
 if(kind==='skill'){
   if(g.hero||g.party?.battle)return signature(g)
   kind='lift'
 }
 if(kind==='lift'&&g.hero)return
 if(g.party?.battle){
   if(p.hp<=0||g.party.gone||g.liftedUntil>g.t||kind==='lift')return
   if(p.guard){if(g.t>=(g.guardHint||0)){g.note('Lower your shield to attack',1.2);g.guardHint=g.t+1.5}return}
 }
 if(kind==='lift'||kind==='air'&&p.held){if(!g.hero)return lift(g);return}
 let heavy=kind==='uppercut',air=kind==='air'
 let strength=air?clamp(charge,0,1):0,casesBefore=g.cases
 let cost=air?9+Math.round(21*strength):heavy?10:0
 let effort=air?0:heavy?24:9
 if(p.stamina<effort){if(g.t>=(g.lowStamina||0)){g.note('Out of stamina',1.1);g.lowStamina=g.t+1.5}return}
 if(p.xp<cost){if(g.t>(g.lowFocus||0)){g.note('Let your XP recover',1.25);g.lowFocus=g.t+5}return}
 p.xp-=cost
 if(air||heavy)g.revealUntil=g.t+1.85
 if(effort){p.stamina-=effort;p.restUntil=g.t+.82}
 p.action=kind;p.duration=p.swing=heavy?.57:air?.35+.19*strength:.295;p.hand=1-p.hand;g.cool=heavy?.8:air?.31+.41*strength:.26
 const shot=attackPath(g,kind,strength),hero=g.hero||0
 if(air){
   const {palm,end,start,dest}=shot
   g.noiseAt=start
   g.party?.cast(palm,end,strength)
   if(charged(strength)){
     const life=dest?.life,outs=g.party?.mine?.outs,wave=g.event
     const follow=()=>{
       if(!dest||dest.hp<=0||dest.hidden||dest.disabled||dest.bot&&dest.life!==life)return null
       if(dest.model&&g.event!==wave||dest.peer&&g.party?.avatar.get(dest.peer)!==dest)return null
       return aimAt(dest)
     }
     g.shake=.05+strength*.05
     const f=launchBall(g,hero,shot,result=>{
       if(g.party?.battle&&(g.p.hp<=0||g.party.mine.outs!==outs))return
       impact(g,hero,kind,result,casesBefore)
     },follow)
     f.local=true
     return
   }
   g.blastTrail={palm,end,strength,born:g.t,life:.48+.26*strength}
 }
 impact(g,hero,kind,shot,casesBefore)
}
function impact(g,hero,kind,shot,casesBefore){
 let p=g.p,air=kind==='air',heavy=kind==='uppercut'
 let {start,palm,dest,dir,end,hit,contact,strength}=shot
 if(air&&hero&&!g.party?.battle)return elemental(g,hero,shot)
 if(g.party?.battle){
   if(air)powerFX(hero,shot.arrived?end.clone().addScaledVector(dir,-1.3):palm,end,strength,shot.arrived?.5:1)
   else{
     if(dest){p.yaw=Math.atan2(dir.x,-dir.z);p.face=p.yaw}
     sfx(heavy?'heavy':'jab')
     ring(palm,dir,heavy?3.5:.65,0xffe2be,.29)
     if(dest)burst(end,0xffcc89,heavy?1.26:.55)
   }
   if(dest)g.party.strike(dest,kind,strength)
   g.shake=heavy?.23:air?.06+strength*.12:.025
   return
 }
 if(dest){
  if(!air){p.yaw=Math.atan2(dir.x,-dir.z);p.face=p.yaw}
  damage(g,dest,heavy?109:air?38+Math.round(114*strength):29,dir)
 }else if(hit)damageBuilding(g,hit,end,air?29+Math.round(123*strength):heavy?126:5)
 else if(contact)burst(end,0xb9ad96,.62)
 g.noise=1;g.noiseAt=start
 if(air){
  if(!shot.arrived)powerFX(0,palm,end,strength)
  let len=palm.distanceTo(end)
  g.shake=.066
  if(strength>=.35){
   // Expand from the selected target into a forward cone. An opaque wall stops the wave.
   let full=strength>=1,reach=23+strength*27
   let within=(v,range,width)=>{
     let offset=v.clone().sub(start),d=offset.length(),along=offset.dot(dir)
     return d<=range&&along>0&&d*d-along*along<(1.6+along*width)**2&&!trace(start,v,.035).hit
   }
   let width=.12+.24*strength
   for(let o of enemies(g)){
    if(o===dest||!within(aimAt(o),reach,width))continue
    damage(g,o,Math.round(102*strength),aimAt(o).sub(start))
   }
   for(let o of g.room?g.tenants:[...people,...g.fleet]){
    if(o===dest||o.held||o.thrown||o.hidden||o.disabled||o.hp<=0)continue
    if(o.pos.distanceToSquared(start)>reach*reach||!within(aimAt(o),reach,width))continue
    damage(g,o,Math.round(91*strength),aimAt(o).sub(start))
   }
   let count=0
   if(!g.room)for(let o of items){
    if(o.held||o.thrown||o.hidden||!within(o.pos,reach,width+.06))continue
    let flingDir=o.pos.clone().sub(start).normalize().lerp(dir,.62)
    flingDir.y=max(.098,flingDir.y)
    throwItem(g,o,flingDir.normalize(),29+strength*32)
    if(++count>=5)break
   }
   let color=full?0xf2fff3:cyan
   ring(end,dir,2.1+3.7*strength,color,.39)
   for(let i=1;i<4;i++)ring(end.clone().addScaledVector(dir,-i*.45),dir,(1.67+i*1.35)*strength,cyan,.36+i*.09)
   if(dest||len<85)burst(end,color,1.5+strength)
   if(full){ring(end,dir,9,cyan,.65);sfx('surge');if(g.cases===casesBefore)g.note('Full blast',1)}
   else sfx('heavy',strength*.36)
   g.shake=.12+strength*.21;g.noise=1.7
  }else if(!dest&&!shot.arrived){let obj=grabbable(g,32,.96,true);if(obj)throwItem(g,obj,dir,21)}
 }else if(heavy){
  g.shake=.31;ring(start.clone().addScaledVector(dir,1.2),dir,5.1,0xffefc4,.43)
  burst(palm,0xffd297,1.34);sfx('heavy',.87)
  for(let o of enemies(g))if(o!==dest&&horizontal(o.pos,p.pos)<4.2&&abs(o.pos.y-p.pos.y)<3)damage(g,o,63,aimAt(o).sub(start))
 }else{sfx('jab');ring(palm,dir,.53,0xffe2be,.19)}
}
export function grabbable(g,range=46,cone=.72,objectsOnly=false){
 if(g.hero||g.party?.battle)return
 let best=Infinity,out,p=g.p,A=eye(p),dir=forward(p)
 if(!g.room&&!objectsOnly&&g.airFocus&&g.airUntil>g.t&&g.airFocus.pos.distanceTo(A)<92&&!g.airFocus.disabled&&!g.airFocus.thrown&&!trace(A,g.airFocus.pos).hit)return g.airFocus
 const sets=g.room?(objectsOnly?[]:[g.tenants]):objectsOnly?[items]:[g.fleet,g.incident?.team||[],g.pursuit,people,items]
 for(let group of sets)for(let o of group){
  if(o.thrown||o.held||o.hidden||o.disabled||o.hp<=0||o===g.seat)continue
  const person=o.kind==='person',air=o.kind==='aircraft',lim=air?92:range
  if(o.pos.distanceToSquared(A)>(lim+2)**2)continue
  let at=person?aimAt(o):o.pos
  let v=at.clone().sub(A),d=v.length()
  if(d>lim)continue
  let fac=v.normalize().dot(dir)
  if(fac<(d<3.6?.21:air?.87:person?.91:cone))continue
  let score=d*.22+(air?38:83)*(1-fac)-(person?1.32:0)-(o.role&&o.role!=='civilian'?1.12:0)
  if(score<best&&!trace(A,at,.016).hit){best=score;out=o}
 }
 return out
}
function throwItem(g,o,dir,speed=48){
 o.held=false;o.thrown=true;o.life=o.kind==='person'||o.kind==='aircraft'?7.5:2.4
 o.spin=0;o.velocity=dir.clone().multiplyScalar(speed);o.velocity.y+=4
 g.fling.push(o)
}
function lift(g){
 let p=g.p
 if(p.held){
   let o=p.held,dest=target(g,76,.9)
   if(dest?.role==='civilian'||dest?.kind==='aircraft')dest=null
   let dir=dest?aimAt(dest).sub(o.pos).normalize():forward(p)
   throwItem(g,o,dir,o.kind==='aircraft'?61:o.kind==='person'?33:48);p.held=null;g.cool=.4;sfx('air')
   g.airFocus=null
 }else{
   let o=grabbable(g)
   if(!o){g.note('Face a person, crate or car within 46 m, or aircraft within 92 m');return}
   let cost=o.kind==='aircraft'?24:12
   if(p.xp<cost){g.note('Lift needs '+cost+' XP');return}
   if(o.role==='civilian')offence(g,o,4)
   else if(o.kind==='person')provoke(g,o)
   g.revealUntil=g.t+1.5;p.xp-=cost;p.held=o;o.held=true;o.spin=0;g.airFocus=null;sfx('lift');g.cool=.25
   g.note((o.name||o.role||'Object')+' held   /   Use Throw or Blast')
 }
}
export function resetObject(o){
 if(!o)return
 o.held=false;o.thrown=false;o.spin=0
 if(o.indoor)return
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
 if(p.held){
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
  let o=g.fling[i],a=o.pos.clone(),air=o.kind==='aircraft',human=o.kind==='person',radius=air?o.radius:o.kind==='car'?2.2:.9
  if(!!o.indoor!==!!g.room)continue
  o.life-=dt;o.velocity.y-=dt*22;o.pos.addScaledVector(o.velocity,dt);o.spin+=dt*(air?1.64:human?4.05:6.3)
  if(o.indoor){
    let v=o.pos,collide=abs(v.x)>6.81||abs(v.z)>7.29||v.y>3||v.y<.1
    let other=g.tenants.find(n=>n!==o&&!n.thrown&&!n.held&&!n.down&&n.pos.distanceTo(v)<1.27)
    if(collide||other||o.life<=0){
      v.x=clamp(v.x,-6.81,6.81);v.y=clamp(v.y,.03,2.99);v.z=clamp(v.z,-7.29,7.29)
      if(other)damage(g,other,59,o.velocity)
      o.thrown=false;o.spin=0;damage(g,o,81,o.velocity);g.fling.splice(i,1)
      ring(v,up,1.8,amber);sfx('heavy',.4)
    }
    continue
  }
  let wall=trace(a,o.pos,radius*.46)
  let hit=enemies(g).find(e=>e!==o&&aimAt(e).distanceTo(o.pos)<radius+(e.model?4.2:1.15))
  if(!hit)hit=people.find(e=>e!==o&&!e.held&&!e.thrown&&e.hp>0&&e.pos.distanceToSquared(o.pos)<(radius+1.07)**2)
  if(!hit)hit=g.fleet.find(e=>e!==o&&!e.held&&!e.thrown&&!e.disabled&&!e.hidden&&e.pos.distanceToSquared(o.pos)<(radius+e.radius)**2)
  if(o.life<=0||hit||wall.hit||o.pos.y<(air?1.4:.35)||max(abs(o.pos.x),abs(o.pos.z))>E+52){
   if(wall.hit){
    o.pos.lerpVectors(a,o.pos,wall.t)
    damageBuilding(g,wall.hit,o.pos,air?245:o.kind==='car'?132:human?20:56)
   }else if(hit)damage(g,hit,air?196:human?69:124,o.velocity)
   ring(o.pos,up,air?8:3.9,amber);burst(o.pos,0xffb370,air?3.2:1.18);sfx('heavy',.47)
   g.fling.splice(i,1)
   if(air){
     o.thrown=false;damageAir(g,o,wall.hit||hit||o.pos.y<1.5?o.maxHP:82)
     if(!o.disabled){o.rejoin=true;o.returnStage=0}
   }else if(human){
     o.thrown=false;o.spin=0;o.move=0;o.pos.y=max(.178,o.pos.y)
     if(o.role==='civilian')o.returning=true
     damage(g,o,wall.hit||hit?102:78,o.velocity)
   }else resetObject(o)
  }
 }
}
function ringAt(g,o){if(g.t>g.nextRing){g.nextRing=g.t+.23;ring(o.pos,up,o.kind==='aircraft'?o.radius+2:o.kind==='car'?2.88:1.23,cyan,.47)}}

function fight(g,o,dt){
 if(o.held||o.thrown)return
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
    flashLine(a,b,o.role==='police'?blue:pink,.219);sfx('jab');hurt(g,dist<5?3:2,o)
   }
 }
}
export function startEvent(g,type,center=null){
 if(g.event)return
 if(type==='ghost'){g.ghostUntil=g.t+112;g.waypoint={pos:ghostSite,label:'Park apparition'};g.note('Strange lights at Central Park');return}
 let p=g.p.pos,targets=[],isRock=type==='meteor'
 let x=center?.x??clamp(nearest(p.x),-E+106,E-106),z=center?.z??clamp(nearest(p.z)-L,-E+106,E-106)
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
 }
}
function rare(g,dt){
 if(g.party)squadWave(g)
 if(!g.party&&!g.event&&g.t>g.nextRare&&!g.drive&&!g.seat)startEvent(g,rand()<.5?'alien':'meteor')
 let e=g.event
 if(e){
  if(!e.wave){e.timer-=dt;e.age+=dt}
  let left=0
  for(let [i,o] of e.targets.entries()){
   if(o.hp<=0)continue
   left++
   if(o.role==='meteor'){o.pos.y=2+282*clamp(e.timer/(e.wave?180:98));o.pos.x=e.x-27*clamp(e.timer/(e.wave?180:98));o.model.rotation.y=sin(e.age*.31)*.38}
   else{
    o.pos.set(e.x+sin(e.age*.32+i)*8,71+12*i+sin(e.age*.43+i)*10,e.z+i*23+cos(e.age*.53)*9)
    o.model.rotation.y+=dt*1.74;o.model.rotation.z=sin(e.age+i)*.17
    if((o.cool-=dt)<0){
      o.cool=3.6+rand()*2
      if(g.p.pos.distanceTo(o.pos)<64&&!trace(o.pos,eye(g.p)).hit){
       flashLine(o.pos,eye(g.p),0x96ff58);hurt(g,11,o)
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
 tickRivals(g,dt,hurt)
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
 if(g.event)for(let o of g.event.targets)if(o.hp>0)light(o.pos.x,o.pos.y-.9,o.pos.z,0x9fff5f,.47)
}
export function clearStory(g,discard=true){
 clearBalls(g)
 if(discard)clearFleet(g)
 for(let o of g.event?.targets||[])if(o.hp>0)dispose(o.model)
 if(g.ghost)dispose(g.ghost)
 if(g.p.held)resetObject(g.p.held);g.p.held=null
 for(let o of g.fling)resetObject(o)
}
