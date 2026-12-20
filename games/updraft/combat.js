import {aimAt} from './paths.js'
import {trace} from './city.js'

// A reflected hit can be absorbed, but can never create another counter.
export function reflects(g,o){
 return (o===g.p?g.hero:o.hero)===4&&(o.guard||o.reflectUntil>g.t)
}
export function throughShield(g,o,amount){
 if(reflects(g,o))return 0
 return o.guard?amount*.25:amount
}
export const blastRadius=charge=>5+7*charge
// Snapshot the bodies before applying effects. A kill, throw or change of
// allegiance during the blast must not change who was inside the radius.
export function area(g,center,radius,bodies,direct,owner,dir){
 const hits=[],seen=new Set()
 const origin=dir?center.clone().addScaledVector(dir,-.08):center
 for(const o of direct?[direct,...bodies]:bodies){
   if(!o||o===owner||seen.has(o)||o.hp<=0||o.hidden||o.disabled||o.held||o.thrown||o.visible===false)continue
   seen.add(o)
   const delta=aimAt(o).sub(center)
   const distance=Math.max(0,delta.length()-(o.radius||0))
   if(o!==direct&&(distance>radius||!g.room&&trace(origin,aimAt(o),0).hit))continue
   const scale=o===direct?1:1-.75*distance/radius
   const away=dir&&(o===direct||delta.lengthSq()<.00001)?dir:delta.normalize()
   hits.push({o,scale,away:away.clone()})
 }
 return hits
}
