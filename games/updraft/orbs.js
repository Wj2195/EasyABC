import {V,clamp,min} from './engine.js'
import {ballMesh} from './energy.js'
import {heroes} from './heroes.js'
import {blastRadius} from './combat.js'
import {ring,explosionFX,flashLine} from './fx.js'
import {sfx} from './sound.js'
import {radiusFor,surface,sweep,stepMoves} from './paths.js'

export const reach=(f,g)=>95+(g?.party?.battle?35:145)*f
export const charged=f=>f>=.12
export const speed=f=>124-36*f
export const fan=[0,-.122,.122]

// The preview may end at a person. The real shot has no target or steering.
// That person can dodge, or someone else can cross the trajectory instead.
export function launchBall(g,id,shot,impact,actors=null,volume=1){
 const {palm,strength}=shot
 const pos=palm.clone(),dir=(shot.dir||shot.end.clone().sub(pos)).clone().normalize()
 const ball=ballMesh(id),radius=shot.radius??radiusFor(strength)
 const range=shot.range??min(reach(strength,g),pos.distanceTo(shot.end))
 const f={id,ball,shot,impact,actors,pos,dir,radius,remaining:range,room:g.room,age:0,
   speed:shot.speed||speed(strength),owner:shot.owner||g.p,life:shot.owner?.life}
 ;(g.shots??=[]).push(f)
 ball.show(pos,dir,radius*.55,g.t)
 if(volume>0)sfx(['air','fireball','arc','water','disc'][id],volume*.5)
 ring(pos,dir,.48+strength*.58,heroes[id].color,.22)
 return f
}
export function stepBalls(g,dt){
 stepMoves(g)
 const list=g.shots
 if(!list?.length)return
 for(let i=list.length-1;i>=0;i--){
   const f=list[i],{ball,shot,pos,dir,id}=f
   if(f.room!==g.room){ball.release();list.splice(i,1);continue}
   f.age+=dt
   const step=min(f.remaining,dt*f.speed)
   const cut=surface(g,pos,pos.clone().addScaledVector(dir,step))
   const body=f.actors&&sweep(pos,cut.end,f.actors(),f.radius,f.owner)
   const result=body||cut
   f.remaining-=step
   pos.copy(result.end)
   const r=f.radius*(.55+.45*clamp(f.age*10))
   ball.show(pos,dir,r,g.t)
   if(f.local){
     g.blastTrail={palm:pos.clone().addScaledVector(dir,-min(f.age*f.speed,8)),end:pos.clone(),
       strength:shot.strength,born:g.t,life:.09,moving:true,id}
   }
   if(!result.contact&&f.remaining>.001)continue
   list.splice(i,1);ball.release()
   if(result.contact&&!shot.grip){
     const audible=clamp(1-g.p.pos.distanceTo(pos)/175)
     explosionFX(id,pos,dir,blastRadius(shot.strength),f.local?.84:audible*.42)
   }
   if(shot.grip)flashLine(shot.palm,pos,heroes[0].color,.18)
   f.impact?.({...shot,dest:null,hit:null,...result,dir:dir.clone(),arrived:true})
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
 g.shots=[];g.pendingMoves=[];g.gather?.release();g.gather=null;g.blastTrail=null
}
