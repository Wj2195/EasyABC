import {V,clamp,min,max,abs,sin,cos} from './engine.js'
import {trace} from './city.js'

// One world-space ray for the reticle, the preview and the released attack.
export const forward=p=>V(sin(p.yaw)*cos(p.pitch),-sin(p.pitch),-cos(p.yaw)*cos(p.pitch))
export const eye=p=>p.pos.clone().add(V(0,1.05,0))
export const aimAt=o=>o.pos.clone().add(V(0,o.kind==='aircraft'||o.model?0:o.kind==='crate'?.55:o.kind==='car'?.82:1.05,0))
export const radiusFor=f=>.23+.79*f
export function surface(g,a,b){
 const delta=b.clone().sub(a)
 let t=1,hit
 if(g.room){
   for(let [axis,lo,hi] of [['x',-7.1,7.1],['y',.1,4.74],['z',-7.63,7.5]]){
     if(delta[axis])t=min(t,((delta[axis]>0?hi:lo)-a[axis])/delta[axis])
   }
 }else{
   const wall=trace(a,b,0)
   t=wall.t;hit=wall.hit
   if(delta.y<0&&b.y<.10){
     const ground=(.1-a.y)/delta.y
     if(ground<t){t=ground;hit=null}
   }
 }
 return {end:a.clone().addScaledVector(delta,clamp(t)),contact:t<1,hit}
}
// Intersect the swept segment with each current body, not a stored target.
// The three overlapping body spheres cover the legs, torso and head. Testing
// the whole segment prevents a fast sphere skipping past someone in one tick.
export function sweep(a,end,actors,r=.12,exclude=null){
 const dir=end.clone().sub(a),length=dir.length()
 if(length<.00001)return
 dir.multiplyScalar(1/length)
 let best=length+1,found
 for(const o of actors){
   if(!o||o===exclude||o.hp<=0||o.hidden||o.disabled||o.held||o.thrown||o.visible===false)continue
   const dx=o.pos.x-a.x,dz=o.pos.z-a.z,dy=o.pos.y-a.y
   const body=o.kind==='aircraft'?o.radius:o.model?(o.radius||(o.role==='meteor'?4.1:3.9)):o.kind==='car'?1.65:o.kind==='crate'?.75:0
   if(abs(dx)>length+body+r+1||abs(dz)>length+body+r+1||abs(dy)>length+body+r+2)continue
   const radius=(body||.47)+r,rr=radius*radius
   for(let j=0;j<(body?1:3);j++){
     const y=dy+(body?(o.kind==='car'?.82:o.kind==='crate'?.55:0):.47+j*.53)
     const along=dx*dir.x+y*dir.y+dz*dir.z
     if(along<0||along>min(best,length)+radius)continue
     const h=rr-(dx*dx+y*y+dz*dz-along*along)
     if(h<0)continue
     const entry=max(0,along-Math.sqrt(h))
     if(entry<=length&&entry<best){best=entry;found=o}
   }
 }
 if(found)return {dest:found,end:a.clone().addScaledVector(dir,best),contact:true}
}
export function ray(g,a,dir,range,actors,r){
 const wall=surface(g,a,a.clone().addScaledVector(dir,range))
 return sweep(a,wall.end,actors,r)||wall
}
// Tasks advance in game time. Changing areas cancels attacks mid-animation.
export function after(g,delay,run){
 ;(g.pendingMoves??=[]).push({at:g.t+delay,room:g.room,run})
}
export function stepMoves(g){
 const list=g.pendingMoves
 if(!list?.length)return
 for(let i=list.length-1;i>=0;i--){
   const item=list[i]
   if(item.room!==g.room||item.at<=g.t){
     list.splice(i,1)
     if(item.room===g.room)item.run()
   }
 }
}

