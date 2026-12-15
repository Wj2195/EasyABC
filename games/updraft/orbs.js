import {V,clamp,min,max} from './engine.js'
import {ballMesh} from './energy.js'
import {heroes} from './heroes.js'
import {trace} from './city.js'
import {ring,burst} from './fx.js'
import {sfx} from './sound.js'

export const reach=(f,g)=>95+(g?.party?.battle?35:145)*f
export const charged=f=>f>=.12
export const speed=f=>124-36*f

// Shot timing is independent of animation frame rate. Each simulation step checks
// its swept path against the city, including when a moving target turns a corner.
export function launchBall(g,id,shot,impact,track=null,volume=1){
 const {palm,end,strength}=shot
 const pos=palm.clone(),dir=end.clone().sub(pos).normalize()
 const ball=ballMesh(id),goal=end.clone()
 const range=reach(strength,g),radius=.42+.77*strength
 let flight={id,ball,shot,impact,track,pos,goal,dir,radius,remaining:range,room:g.room,age:0}
 ;(g.shots??=[]).push(flight)
 ball.show(pos,dir,radius*.42,g.t)
 sfx(['air','fireball','arc','water'][id],volume*.52)
 ring(pos,dir,.67+strength*.5,heroes[id].color,.26)
 return flight
}
export function stepBalls(g,dt){
 const list=g.shots
 if(!list?.length)return
 for(let i=list.length-1;i>=0;i--){
   const f=list[i],{ball,shot,pos,dir,goal,id}=f
   if(f.room!==g.room){ball.release();list.splice(i,1);continue}
   f.age+=dt
   let follow=f.track?.(),life=shot.strength
   if(follow&&follow.distanceTo(shot.end)<20+24*life){
     const next=follow.clone().sub(pos).normalize()
     if(next.dot(dir)>.47)goal.copy(follow)
   }
   let distance=pos.distanceTo(goal),step=min(f.remaining,distance,dt*speed(life))
   if(distance>.001)dir.subVectors(goal,pos).normalize()
   let next=pos.clone().addScaledVector(dir,step)
   let cut=g.room?null:trace(pos,next,.015)
   if(cut?.hit)next.lerpVectors(pos,next,cut.t)
   f.remaining-=step
   pos.copy(next)
   const r=f.radius*(.42+.58*clamp(f.age*8))
   ball.show(pos,dir,r,g.t)
   if(f.local){
     g.blastTrail={palm:pos.clone().addScaledVector(dir,-min(f.age*speed(life),8)),end:pos.clone(),
       strength:life,born:g.t,life:.09,moving:true,id}
   }
   if(!cut?.hit&&distance>step+.01&&f.remaining>.01)continue
   list.splice(i,1);ball.release()
   let dest=shot.dest
   if(cut?.hit||dest&&(!follow||pos.distanceTo(follow)>max(1.8,r*2.3,dest.radius||0)))dest=null
   let hit=cut?.hit||(pos.distanceTo(shot.end)<.45?shot.hit:null)
   ring(pos,dir,2.8+life*4,heroes[id].color,.5)
   burst(pos,heroes[id].color,.64+.56*life)
   f.impact?.({...shot,end:pos.clone(),dest,dir:dir.clone(),hit,contact:!!(dest||hit||shot.contact),arrived:true})
 }
}
export function showCharge(g,model){
 let p=g.p
 if(!model.root.visible||!charged(p.charge)||!g.charge){
   g.gather?.release();g.gather=null;return
 }
 g.gather??=ballMesh(g.hero)
 let pos=model.hands[1-p.hand].getWorldPosition(V())
 g.gather.show(pos,V(0,0,1),.075+p.charge*.24,g.t)
}
export function clearBalls(g){
 for(let f of g.shots||[])f.ball.release()
 g.shots=[];g.gather?.release();g.gather=null;g.blastTrail=null
}
