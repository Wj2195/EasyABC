import {V,clamp,EDGE,cos,sin} from './engine.js'
import {trace,solidAt} from './city.js'
import {eye,forward} from './paths.js'
import {heroes} from './heroes.js'
import {flashLine,ring,burst} from './fx.js'
import {sfx} from './sound.js'

const up=V(0,1,0)
export const concealed=(o,t)=>!!(o.disguised||o.mistUntil>t)
export function unmask(o){
 o.mistUntil=0;o.disguised=false
}
export function extraFX(id,a,b,volume=1){
 const color=heroes[id].color
 if(id===4){
   sfx('mirror',volume)
   for(let i=0;i<4;i++)ring(a.clone().add(V(0,i*.43-.65,0)),up,1.82,color,.46+i*.095)
 }else if(id===0){
   sfx('lift',volume*.55)
   if(a.distanceToSquared(b)>1){flashLine(a,b,color,.34);burst(a,color,.6)}
   for(let i=0;i<3;i++)ring(b.clone().add(V(0,i*.44-.65,0)),up,1.8-i*.22,color,.65)
 }else if(id===2){
   sfx('arc',volume*.55)
   for(let i=0;i<9;i++){
     const angle=i*2.4
     flashLine(a.clone().add(V(0,2,0)),a.clone().add(V(cos(angle),-.94,sin(angle))),i%2?0xffffff:color,.2+i*.04)
   }
   ring(a,up,2.2,color,.52)
 }else if(id===3){
   sfx('water',volume*.47)
   for(let i=0;i<5;i++)ring(a.clone().add(V(0,i*.44-.85,0)),up,2.1+.38*i,i%2?0xb3f4ff:color,.72+i*.09)
   burst(a,0xa6efff,1.26)
 }
}
// Both bots and players mark a real safe location. Check it again at recall
// in case a collapsed building has been rebuilt there.
export function utility(g,o,id,locked=false){
 const from=eye(o)
 if(id===0){
   if(o.anchor?.until>g.t){
     const {pos,fly}=o.anchor
     o.anchor=null
     if((solidAt(pos.x,pos.z,.37)?.h||0)>pos.y+.01)return false
     o.pos.copy(pos);o.vel.setScalar(0);o.impulse?.setScalar(0)
     o.fly=fly;o.grounded=!fly
   }else o.anchor={pos:o.pos.clone(),fly:o.fly,until:g.t+8,ring:g.t}
 }else if(id===2)o.surgeUntil=g.t+5
 else if(id===3)o.mistUntil=g.t+5
 else if(id===4){
   o.reflectUntil=g.t+5
   if(o===g.p&&g.party?.battle&&!locked)g.party.mirror()
 }
 const to=eye(o)
 extraFX(id,from,to,o.bot?.16:1)
 if(o===g.p&&!locked)g.party?.cast(from,to,-10)
 return true
}
export function clearPowers(p){
 p.anchor=null;p.surgeUntil=p.mistUntil=p.reflectUntil=p.prisonUntil=0
}
export function updatePowers(g,p){
 if(p.anchor&&p.anchor.until<=g.t)p.anchor=null
 if(p.anchor&&g.t>=p.anchor.ring){
   p.anchor.ring=g.t+.7
   ring(p.anchor.pos.clone().add(V(0,.14,0)),up,1.35,heroes[0].color,1.24)
 }
 if(p.surgeUntil>g.t&&g.t>=(p.arcTime||0)){
   p.arcTime=g.t+.16
   const a=eye(p),z=g.t*11
   flashLine(a.clone().add(V(cos(z)*.52,.74,sin(z)*.52)),a.addScaledVector(p.vel,-.07).add(V(-cos(z)*.42,-.74,-sin(z)*.42)),0xd4c2ff,.16)
 }
}
export function holdPoint(holder){
 const a=eye(holder),b=a.clone().addScaledVector(forward(holder),4.45)
 b.add(V(1.02*cos(holder.yaw),.86,1.02*sin(holder.yaw)))
 b.y=clamp(b.y,1.5,349)
 const c=trace(a,b,.65)
 return c.hit?a.lerp(b,Math.max(0,c.t-.03)):b
}
export function catchHero(g,o,by,time=2.65){
 if(o.prisonUntil>g.t||o.guard||o.reflectUntil>g.t||o.hp<=0||o.protectUntil>g.t||o.captor||o.held||o.thrown)return false
 if(o===g.p&&(g.invul>0||g.drive||g.room||g.seat||g.party?.safe>0))return false
 unmask(o)
 o.captor=by;o.heldUntil=g.t+time;o.fly=true;o.grounded=false;o.vel.setScalar(0)
 o.toss=null;o.charge=0
 if(o===g.p){
   g.charge=null;g.liftedUntil=o.heldUntil
   g.note('Lifted  ·  Use Shield to break free',time)
 }else{o.guard=false;o.target=null;o.stun=.18}
 return true
}
export function dropHero(g,o,dir=null){
 o.captor=null;o.heldUntil=0
 if(o===g.p)g.liftedUntil=0
 if(dir){
   o.toss={dir:dir.clone().normalize(),until:g.t+.56}
   o.fly=true;o.grounded=false
   ring(eye(o),dir,2.13,heroes[0].color)
 }
}
// Authoritative movement for the local victim. No teleport through walls.
// Shield, a lost caster or an expired grip always gives control back.
export function controlled(g,o,dt){
 if(o.prisonUntil>g.t){o.vel.setScalar(0);return true}
 const by=o.captor
 if(by){
   if(o.guard||by.hp<=0||by.prisonUntil>g.t||by.visible===false||by.bot&&!g.bots?.includes(by)||by.peer&&!g.party?.avatar.has(by.peer)||
      o.heldUntil<=g.t||by.pos.distanceToSquared(o.pos)>51*51||trace(eye(by),eye(o),.03).hit){
     dropHero(g,o);return false
   }
   const next=o.pos.clone().lerp(holdPoint(by),1-Math.exp(-dt*10))
   if(trace(o.pos,next,.2).hit){dropHero(g,o);return false}
   o.pos.copy(next);o.vel.setScalar(0)
   if(g.t>=(o.gripRing||0)){
     ring(eye(o),up,1.36,heroes[0].color,.44);o.gripRing=g.t+.18
   }
   return true
 }
 if(o.toss){
   if(o.guard||g.t>=o.toss.until){o.toss=null;return false}
   const next=o.pos.clone().addScaledVector(o.toss.dir,45*dt)
   next.y=clamp(next.y,.24,350)
   next.x=clamp(next.x,-EDGE,EDGE);next.z=clamp(next.z,-EDGE,EDGE)
   if(trace(o.pos,next,.36).hit){o.toss=null;return false}
   o.pos.copy(next);o.vel.setScalar(0)
   return true
 }
 return false
}
