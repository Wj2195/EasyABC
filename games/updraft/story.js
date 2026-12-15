import {T,V,U,scene,camera,STEP as L,EDGE as E,nearest,clamp,mix,damp,turn,hypot,floor,max,min,abs,sin,cos,tau} from './engine.js'
import {trace,solidAt,places} from './city.js'
import {horizontal,items} from './life.js'
import {person,car,light} from './actors.js'
import {ring,burst,flashLine,crack,meteor,alien,apparition,dispose} from './fx.js'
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
   incident.team.push({role,pos:mark.clone(),home:mark,step:i,move:0,face:cop?0:Math.PI,attack:0,skin:cop?3:i%3,shirt:cop?0x1f4c8d:0x9c282e,pants:0x172031,height:1.025,hp:100,cool:1.5+i,stun:0,dead:0,impulse:V()})
  }
 }
 if(!first){sfx('radio');g.note('Dispatch   /   '+title)}
}
export function join(g,side){
 let a=g.incident
 if(!a||a.side||g.room||g.drive)return false
 a.side=side
 if(side==='criminal'){
  g.heat=min(5,g.heat+2);g.note('Crew job   /   Stop police in blue')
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
  else g.heat=min(g.heat+1,5)
  g.pay(cash,rep,good?'Crew detained':'Getaway secured')
 }else g.note('Dispatch closed   /   No payout')
 g.incident=null;g.nextCrime=g.t+14;g.save()
}
function hurt(g,amt,from){
 let p=g.p
 if(p.guard||g.invul>0){
  if(p.guard){p.deflect=.52;p.power=max(0,p.power-amt*.49);sfx('block');ring(eye(p),forward(p),1.61,cyan,.26)}
  return
 }
 let v=eye(p);burst(v,0xff9978,.54);p.hp=max(0,p.hp-amt);g.damage=.48;g.shake=.115;g.lastHit=g.t
 sfx('hit')
}
const hostile=(g,o)=>o.role==='alien'||o.role==='meteor'||o.pursuit||!g.incident?.side||o.role!==g.incident.side
const aimAt=o=>o.pos.clone().add(V(0,o.role==='alien'||o.role==='meteor'?0:1,0))
export function enemies(g){
 return [...(g.event?.targets||[]),...(g.incident?.team||[]),...g.pursuit].filter(o=>o.hp>0&&hostile(g,o))
}
export function target(g,range=90,cone=.84){
 let p=g.p,A=eye(p),dir=forward(p),best=1e6,out
 for(let o of enemies(g)){
  let at=aimAt(o),v=at.clone().sub(A),d=v.length()
  if(d>range*(o.model?1.62:1))continue
  let fac=v.normalize().dot(dir)
  if(d>3.8&&fac<(o.model?.71:cone))continue
  if(trace(A,at,.02).hit)continue
  let score=d*.34+(1-fac)*55+(o.model?-18:0)
  if(score<best){out=o;best=score}
 }
 return out
}
function damage(g,o,amt,vel){
 if(!o||o.hp<=0)return
 if(!o.model&&!o.pursuit&&!g.incident?.side)join(g,o.role==='police'?'criminal':'police')
 if(!hostile(g,o))return
 o.hp-=amt;o.stun=.4;g.reticle=.24
 let at=aimAt(o)
 if(!o.model){o.impulse.copy(vel).setY(0).normalize().multiplyScalar(amt*.28)}
 burst(at,o.model?amber:cyan,o.model?1.85:.82)
 sfx('thud')
 if(o.hp<=0){
   if(o.model){burst(at,0xff8844,3.2);ring(at,up,14,amber,.68);sfx('heavy',.72);g.shake=.24;dispose(o.model)}
   else{ring(o.pos.clone().add(V(0,.29,0)),up,2.72,cyan);o.dead=g.t}
   if(o.pursuit){g.morale=max(-100,g.morale-5);g.heat=min(5,g.heat+.41)}
   if(g.incident?.side&&g.incident.team.every(e=>e.hp<=0||e.role==g.incident.side))closeCase(g,true)
 }
}
function hitWall(g,start,end,heavy){
 let {hit,t}=trace(start,end,0)
 if(!hit)return end
 let a=start.clone().lerp(end,t)
 if(heavy){
  let n=abs(a.x-hit.a)<.01?V(-1):abs(a.x-hit.b)<.01?V(1):abs(a.z-hit.c)<.01?V(0,0,-1):abs(a.z-hit.e)<.01?V(0,0,1):V(0,1)
  crack(a,n);burst(a,0xc8af8b,2.3)
  if(g.t>g.vandal){
   g.morale=max(-100,g.morale-2);g.vandal=g.t+6;g.heat=min(5,g.heat+.51);g.note('Property damage   /   −2 reputation')
  }
 }else burst(a,cyan,.5)
 return a
}
export function action(g,kind,charge=0){
 let p=g.p
 if(g.drive||g.room||g.cool>0||g.charge)return
 if(kind==='lift'||kind==='air'&&p.held)return lift(g)
 let heavy=kind==='uppercut',air=kind==='air'
 let strength=air?clamp(charge,0,1):0,casesBefore=g.cases
 let cost=air?9+Math.round(21*strength):heavy?23:0
 if(p.power<cost){if(g.t>(g.lowFocus||0)){g.note('Let your focus recover',1.25);g.lowFocus=g.t+5}return}
 p.power-=cost
 p.action=kind;p.duration=p.swing=heavy?.57:air?.35+.19*strength:.295;p.hand=1-p.hand;g.cool=heavy?.8:air?.31+.41*strength:.26
 let start=eye(p),dest=target(g,heavy?5:air?95+35*strength:3.2,air?.86:.27),dir=forward(p),end
 if(dest){
  end=aimAt(dest);dir.copy(end).sub(start).normalize()
  if(!air){p.yaw=Math.atan2(dir.x,-dir.z);p.face=p.yaw}
  damage(g,dest,heavy?109:air?38+Math.round(114*strength):29,dir)
 }else end=hitWall(g,start,start.clone().addScaledVector(dir,air?86+42*strength:heavy?5:2.42),heavy)
 let palm=start.clone().add(V(cos(p.yaw)*.26,.06,sin(p.yaw)*.26)).addScaledVector(dir,.49)
 g.noise=1;g.noiseAt=start
 if(air){
  sfx('air');flashLine(palm,end,0x98ffff,.148)
  let len=palm.distanceTo(end)
  for(let i=0;i<5;i++)ring(palm.clone().lerp(end,Math.sqrt(i/5)),dir,min(1.94,.59+i*.36+len*.002),i==0?0xf6fffd:0x5bcbef,.19+i*.068)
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
   let count=0
   for(let o of items){
    if(o.held||o.thrown||o.hidden||!within(o.pos,reach,width+.06))continue
    let flingDir=o.pos.clone().sub(start).normalize().lerp(dir,.62)
    flingDir.y=max(.098,flingDir.y)
    throwItem(g,o,flingDir.normalize(),29+strength*32)
    if(++count>=5)break
   }
   let color=full?0xf2fff3:cyan
   burst(palm,color,.9+strength);ring(palm,dir,2.1+3.7*strength,color,.39)
   for(let i=1;i<=4;i++)ring(palm.clone().lerp(end,i*.238),dir,(1.67+i*1.35)*strength,cyan,.36+i*.09)
   if(dest||len<85)burst(end,color,1.5+strength)
   if(full){ring(end,dir,9,cyan,.65);sfx('surge');if(g.cases===casesBefore)g.note('Full blast',1)}
   else sfx('heavy',strength*.36)
   g.shake=.12+strength*.21;g.noise=1.7
  }else if(!dest){let obj=grabbable(g,32,.96);if(obj)throwItem(g,obj,dir,21)}
 }else if(heavy){
  g.shake=.31;ring(start.clone().addScaledVector(dir,1.2),dir,5.1,0xffefc4,.43)
  burst(palm,0xffd297,1.34);sfx('heavy',.87)
  for(let o of enemies(g))if(o!==dest&&horizontal(o.pos,p.pos)<4.2&&abs(o.pos.y-p.pos.y)<3)damage(g,o,63,aimAt(o).sub(start))
 }else{sfx('jab');ring(palm,dir,.53,0xffe2be,.19)}
}
export function grabbable(g,range=46,cone=.72){
 let best=1e6,out,p=g.p,A=eye(p),dir=forward(p)
 for(let o of items){
  if(o.thrown||o.held||o.hidden)continue
  let v=o.pos.clone().sub(A),d=v.length()
  if(d>range)continue
  let fac=v.normalize().dot(dir)
  if(d>5&&fac<cone)continue
  let score=d+42*(1-fac)
  if(score<best&&!trace(A,o.pos).hit){best=score;out=o}
 }
 return out
}
function throwItem(g,o,dir,speed=48){
 o.held=false;o.thrown=true;o.life=2.4;o.velocity=dir.clone().multiplyScalar(speed);o.velocity.y+=4
 g.fling.push(o)
}
function lift(g){
 let p=g.p
 if(p.held){
   let dest=target(g,76,.72),o=p.held
   let dir=dest?aimAt(dest).sub(o.pos).normalize():forward(p)
   throwItem(g,o,dir);p.held=null;g.cool=.4;sfx('air')
 }else{
   if(p.power<12){g.note('Let your focus recover');return}
   let o=grabbable(g)
   if(!o){g.note('Aim at a passing car or a street crate within 46 m');return}
   p.power-=12;p.held=o;o.held=true;sfx('lift');g.cool=.25;g.note('Object held   /   Use lift or blast to throw')
 }
}
export function resetObject(o){
 if(!o)return
 o.held=false;o.thrown=false;o.spin=0
 if(o.home)o.pos.copy(o.home)
 else {o.along+=14*o.dir;o.pos.set(o.axis?o.street:o.along,.04,o.axis?o.along:o.street)}
}
function physics(g,dt){
 let p=g.p
 if(p.held){
    let o=p.held,dir=forward(p),a=eye(p),reach=o.kind==='car'?6.2:4.27
    let b=a.clone().addScaledVector(dir,reach).add(V(.91*cos(p.yaw),1.16+sin(g.t*4)*.14,.91*sin(p.yaw)))
    let t=trace(a,b,o.kind==='car'?1.17:.43).t
    b.lerp(a,1-t);b.y=max(b.y,1.5);o.pos.lerp(b,1-Math.exp(-11*dt));o.face+=dt*1.26;o.spin=.19*sin(g.t)
    ringAt(g,o)
    if(p.power<=0){resetObject(o);p.held=null}
 }
 for(let i=g.fling.length-1;i>=0;i--){
  let o=g.fling[i],a=o.pos.clone(),radius=o.kind==='car'?2.2:.9
  o.life-=dt;o.velocity.y-=dt*22;o.pos.addScaledVector(o.velocity,dt);o.spin+=dt*6.3
  let wall=trace(a,o.pos,radius*.46)
  let hit=enemies(g).find(e=>aimAt(e).distanceTo(o.pos)<radius+(e.model?4.2:1.15))
  if(o.life<=0||hit||wall.hit||o.pos.y<.35){
   if(hit)damage(g,hit,124,o.velocity)
   ring(o.pos,up,3.9,amber);burst(o.pos,0xffb370,1.7);sfx('heavy',.47)
   resetObject(o);g.fling.splice(i,1)
  }
 }
}
function ringAt(g,o){if(g.t>g.nextRing){g.nextRing=g.t+.23;ring(o.pos,up,o.kind==='car'?2.88:1.23,cyan,.47)}}
function fight(g,o,dt){
 let a=g.incident,p=g.p,dist=p.pos.distanceTo(o.pos),active=o.pursuit||a?.side
 let opponent=active&&hostile(g,o),goal=opponent?p.pos:o.home
 o.stun-=dt;o.cool-=dt;o.attack=max(0,o.attack-3*dt)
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
 if(o.stun>0)pace=0
 o.face=turn(o.face,Math.atan2(v.x,-v.z),7,dt)
 v.multiplyScalar(pace*dt).addScaledVector(o.impulse,dt);o.impulse.multiplyScalar(Math.exp(-6*dt))
 if(!solidAt(o.pos.x+v.x,o.pos.z,.38))o.pos.x+=v.x
 if(!solidAt(o.pos.x,o.pos.z+v.z,.38))o.pos.z+=v.z
 o.move=clamp(abs(pace)/2);o.step+=dt*max(2,abs(pace)*2.4)
 if(opponent&&dist<31&&o.cool<=0&&o.stun<=0){
   let a=aimAt(o),b=eye(p)
   if(!trace(a,b).hit){
    o.attack=1;o.cool=1.42+rand()*.82
    flashLine(a,b,o.role==='police'?blue:pink,.219);sfx('jab');hurt(g,dist<5?13:8,o)
   }
 }
}
export function startEvent(g,type){
 if(g.event)return
 if(type==='ghost'){g.ghostUntil=g.t+112;g.waypoint={pos:ghostSite,label:'Park apparition'};g.note('Strange lights at Central Park');return}
 let p=g.p.pos,targets=[],isRock=type==='meteor'
 let x=clamp(nearest(p.x),-E+106,E-106),z=clamp(nearest(p.z)-L,-E+106,E-106)
 if(isRock){
   targets.push({role:type,hp:188,pos:V(x-27,284,z),model:meteor()})
 }else{
   for(let i=0;i<3;i++)targets.push({role:type,hp:103,pos:V(x,64+i*16,z+i*23),model:alien(),cool:4+i})
 }
 g.event={type,targets,timer:isRock?98:142,age:0,x,z}
 for(let o of targets)o.model.position.copy(o.pos)
 g.waypoint=null;sfx('alarm');g.note(isRock?'Meteor inbound   /   Fly up and blast the core':'Sky breach   /   Drive off three alien craft')
}
function rare(g,dt){
 if(!g.event&&g.t>g.nextRare&&!g.drive)startEvent(g,rand()<.5?'alien':'meteor')
 let e=g.event
 if(e){
  e.timer-=dt;e.age+=dt
  let left=0
  for(let [i,o] of e.targets.entries()){
   if(o.hp<=0)continue
   left++
   if(o.role==='meteor'){o.pos.y=2+282*clamp(e.timer/98);o.pos.x=e.x-27*clamp(e.timer/98);o.model.rotation.y=sin(e.age*.31)*.38}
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
  if(left===0||e.timer<=0){
    if(!left){
      g.cash+=330;g.morale=clamp(g.morale+25,-100,100);g.heat=0;g.saves++;g.pay(330,25,'City saved')
    }else{
      for(let o of e.targets)if(o.hp>0)dispose(o.model)
      let at=V(e.x,.3,e.z);burst(at,0xffad40,9);ring(at,up,43,amber,1.8);sfx('heavy');g.shake=.54;g.note('Emergency failed   /   The city took damage')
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
   if(d<4.3){g.p.power=100;g.p.hp=100;g.ghostCooldown=g.t+173;burst(ghostSite,cyan,1.2);g.note('Park spirit   /   Health and focus restored');g.waypoint=null}
 }
}
export function tickStory(g,dt){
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
   if(a.age>155&&!g.event)closeCase(g,false)
 }
 if((g.heat>=1.75||g.morale< -42)&&g.t>g.nextPursuit&&g.pursuit.length<2&&!g.drive&&p.pos.y<12&&!a?.side){
   g.nextPursuit=g.t+19;g.heat=max(g.heat,1)
   let X=nearest(p.pos.x)+6,Z=clamp(p.pos.z+22,-E,E)
   let o={role:'police',pursuit:true,home:V(X,.16,Z),pos:V(X,.16,Z),face:0,step:0,move:0,skin:3,shirt:0x264982,attack:0,hp:94,cool:2.7,impulse:V(),stun:0}
   g.pursuit.push(o);g.note('Police pursuit   /   Break away or take to the sky')
 }
 for(let o of g.pursuit)fight(g,o,dt)
 g.pursuit=g.pursuit.filter(o=>o.hp>0&&o.pos.distanceTo(p.pos)<83&&g.heat>.2)
 if(!g.pursuit.length&&!a?.side)g.heat=max(0,g.heat-dt*(p.pos.y>35?.084:.019))
 physics(g,dt);rare(g,dt)
}
export function drawStory(g){
 let a=g.incident,p=g.p
 if(a&&horizontal(a.pos,p.pos)<245){
   car(a.patrol,g.t)
   for(let o of a.team)if(o.hp>0)person(o,g.t)
 }
 for(let o of g.pursuit)person(o,g.t)
 if(g.event)for(let o of g.event.targets)if(o.hp>0)light(o.pos.x,o.pos.y-.9,o.pos.z,0x9fff5f,.47)
}
export function clearStory(g){
 for(let o of g.event?.targets||[])if(o.hp>0)dispose(o.model)
 if(g.ghost)dispose(g.ghost)
 if(g.p.held)resetObject(g.p.held)
 for(let o of g.fling)resetObject(o)
}
