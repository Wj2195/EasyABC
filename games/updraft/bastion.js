// Prison binds the selected enemy at cast time. All other shots use swept collisions.
import {Batch,T,V,scene,clamp,sin} from './engine.js'
import {mesh} from './actors.js'
import {aimAt,eye,forward} from './paths.js'
import {trace} from './city.js'
import {concealed} from './abilities.js'
import {ring,flashLine,burst} from './fx.js'
import {sfx} from './sound.js'

const gold=0xffcc55,up=V(0,1,0)
const prisonRange=95
export function canLock(g,o){
 if(!o||o.hp<=0||o.role==='meteor'||o.role==='civilian'||o.visible===false||o.hidden||
    o.held||o.thrown||o.captor||o.carried||o.guard||o.prisonUntil>g.t||o.protectUntil>g.t||
    o.reflectUntil>g.t||concealed(o,g.t)||o===g.p&&g.invul>0)return false
 if(o.peer&&(o.safeUntil>performance.now()||performance.now()-o.at>2300))return false
 return true
}
export function prisonPath(g,actors){
 const p=g.p,start=eye(p),s=g.sight
 const current=s&&s.yaw===p.yaw&&s.pitch===p.pitch&&s.at.distanceToSquared(p.pos)<.25
 const origin=current?s.origin:start,look=current?s.dir:forward(p)
 let best=Infinity,dest=null,end=start.clone().addScaledVector(look,prisonRange)
 for(const o of actors){
   if(!canLock(g,o))continue
   const at=aimAt(o),distance=start.distanceTo(at)
   if(distance>prisonRange)continue
   const toward=at.clone().sub(origin).normalize().dot(look)
   // Don't automatically take a criminal job for a police officer at the edge of view.
   if(o.role==='police'&&!o.pursuit&&!g.incident?.side&&toward<.998)continue
   // Favour the reticle. If the player faces away, still catch a nearby threat.
   const score=toward>.57?(1-toward)*190+distance*.035:100+distance
   if(score>=best||trace(start,at,.015).hit)continue
   best=score;dest=o;end=at
 }
 return {kind:'prison',dest,start,palm:start.clone(),end,dir:end.clone().sub(start).normalize(),
   contact:!!dest,range:prisonRange,strength:.39}
}
export function prisonFX(from,to,volume=.5){
 const axis=to.clone().sub(from).normalize()
 flashLine(from,to,gold,.21)
 for(const t of [.04,.47,.92])ring(from.clone().lerp(to,t),axis,.47+t*.63,gold,.21+t*.13)
 sfx('disc',volume)
}
let frame,trim
function bars(){
 if(!frame){
   const steel=new Batch(),inlay=new Batch()
   for(const i of [-1,1])for(const j of [-1,1]){
     const wall=0x6e8197
     steel.box(i,-1,j,.115,2,.115,wall,0,1,1,wall,true)
     steel.box(0,i-.057,j,2,.115,.114,wall,0,1,1,wall,true)
     steel.box(i,j-.057,0,.114,.115,2,wall,0,1,1,wall,true)
     for(const k of [-1,1])inlay.box(i,j-.089,k,.18,.178,.18,gold,0,1,1,gold,true)
     for(const k of [.25,.53,.8]){
       steel.box(k*i,-1,j,.036,2,.042,0xc4d5de)
       steel.box(j,-1,k*i,.042,2,.036,0xc4d5de)
       steel.box(k*i,j-.016,0,.038,.032,2,0x8199b2,0,1,1,0x8199b2,true)
     }
     inlay.box(0,i*.69-.014,j,2,.028,.061,gold)
     inlay.box(j,i*.69-.014,0,.061,.028,2,gold)
   }
   frame=new T.Mesh(mesh(steel),new T.MeshStandardMaterial({vertexColors:true,metalness:.42,roughness:.33,side:T.DoubleSide}))
   trim=new T.Mesh(mesh(inlay),new T.MeshBasicMaterial({color:gold,side:T.DoubleSide}))
 }
 const root=new T.Group()
 root.add(frame.clone(),trim.clone())
 scene.add(root)
 return root
}
export function imprison(g,o,seconds=4,confirmed=false){
 if(!o||o.hp<=0||o.role==='meteor'||!confirmed&&!canLock(g,o))return false
 const locks=g.locks??=new Map()
 o.prisonUntil=g.t+seconds
 o.toss=null
 o.vel?.setScalar(0);o.impulse?.setScalar(0)
 o.guard=false;o.charge=0;o.swing=0;o.aim?.beam.removeFromParent();o.aim=null
 if(o.bot){o.target=null;o.shieldUntil=0;o.think=0;o.disguised=false}
 if(o===g.p){g.charge=g.aimSkill=null;g.lifting=null}
 if(locks.has(o))return true
 const root=bars(),point=aimAt(o)
 let size=o.model?4.95:1.12
 if(o.species){
   // Collision follows the body. The cage must also contain the frozen wings and tail.
   const bounds=new T.Box3().setFromObject(o.model,true)
   const u=bounds.max.sub(point),v=point.clone().sub(bounds.min)
   size=1.07*Math.max(u.x,u.y,u.z,v.x,v.y,v.z)
 }
 root.position.copy(point);root.scale.setScalar(size*1.3)
 locks.set(o,{root,size,start:g.t})
 ring(point,up,size*1.32,gold,.36);sfx('lock',o===g.p?.62:.44)
 if(o===g.p)g.note('Steel prison  ·  Movement and attacks locked',1.6)
 return true
}
export function updatePrisons(g,reset=false){
 if(!g.locks)return
 for(const [o,cage] of g.locks){
   const left=o.prisonUntil-g.t
   if(reset||!(left>0)||o.hp<=0||o.peer&&!g.party?.avatar.has(o.peer)||o.model&&!g.event?.targets.includes(o)||
      o.bot&&!g.bots?.includes(o)||o.kind==='person'&&!g.incident?.team.includes(o)&&!g.pursuit.includes(o)){
     if(!reset&&left<=0)ring(cage.root.position,up,cage.size*1.3,gold,.31)
     cage.root.removeFromParent();g.locks.delete(o);o.prisonUntil=0
     continue
   }
   const root=cage.root
   root.visible=!g.room&&o.visible!==false
   root.position.copy(aimAt(o))
   root.scale.setScalar(cage.size*(1+.32*(1-clamp((g.t-cage.start)*6))+.24*(1-clamp(left*6))))
   root.children[1].visible=left>.85||sin(g.t*24)>-.25
 }
}
export function ricochet(g,source,target,amount){
 const start=aimAt(source),end=aimAt(target),axis=end.clone().sub(start).normalize()
 source.deflect=.62
 flashLine(start,end,0xffce55,.25)
 ring(start,axis,2.3,gold,.44);ring(end,axis,1.4,0xfff1b6,.29)
 burst(end,gold,.52);sfx('mirror',.51)
 if(source===g.p){g.reticle=.28;g.note('Reflected  ·  '+amount+' damage',.84)}
}

