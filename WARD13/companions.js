import * as T from './vendor/three.module.min.js'
import {figure} from './monsters.js?v=5.0'
import {Batch} from './ward.js?v=4.6'
import {colors,label} from './room.js?v=5.0'
import {clear,damp,dist} from './plan.js?v=4.5'
const clothes=[0xc18a43,0x399488,0x986599,0x557cac]
export class Companions{
 constructor(scene,lens,room,tags,sound){
   Object.assign(this,{scene,lens,room,tags,sound})
   this.rendered=new Map();this.vector=new T.Vector3()
 }
 add(m,v){
   const f=figure(this.lens,false,false,false,clothes[m.slot-1])
   const tag=document.createElement('span')
   tag.textContent='P'+m.slot+'   '+label(m);tag.style.color=colors[m.slot-1]
   this.tags.append(tag);this.scene.add(f.g)
   const torch=new Batch()
   torch.box(0,1.41,.17,.065,.04,.052,0xd9fff2,7)
   const glow=torch.mesh(this.lens.mat);f.g.add(glow)
   const a={...f,tag,glow,x:v.pose.x,z:v.pose.z,yaw:v.pose.yaw,phase:v.body.step*Math.PI,squat:0,step:Math.floor(v.body.step)}
   this.rendered.set(m.id,a);return a
 }
 sync(views,r,c,dt){
   c.updateMatrixWorld()
   for(const [id,a] of this.rendered)if(!views.some(p=>p.id===id)){
     this.scene.remove(a.g);a.g.traverse(m=>m.geometry?.dispose());a.tag.remove();this.rendered.delete(id)
   }
   for(const v of views){
     const m=this.room.members.find(p=>p.id===v.id)
     if(!m)continue
     const a=this.rendered.get(m.id)||this.add(m,v),p=v.pose,b=v.body
     const k=dist(a,p)>2.6?10000:this.room.direct?17:10
     a.x=damp(a.x,p.x,k,dt);a.z=damp(a.z,p.z,k,dt)
     a.yaw+=Math.atan2(Math.sin(p.yaw-a.yaw),Math.cos(p.yaw-a.yaw))*(1-Math.exp(-dt*14))
     a.squat=damp(a.squat,b.crouch||v.hide?1:0,10,dt)
     const range=dist(r.s,a),visible=range>.42&&clear(r.l,r.s,a)
     a.g.visible=visible;a.tag.hidden=true
     const foot=Math.floor(b.step)
     if(foot!==a.step&&range<7&&Math.abs(foot-a.step)<=3)this.sound.play('step'+(foot%2),b.crouch?.08:b.run?.49:.27,a,.97)
     a.step=foot
     if(!visible)continue
     a.phase=damp(a.phase,b.step*Math.PI,k,dt)
     a.g.position.set(a.x,0,a.z);a.g.rotation.y=Math.PI+a.yaw
     a.glow.visible=p.light&&!v.hide;a.glow.position.y=-a.squat*.41
     a.pose(r.s.seconds,a.phase,b.speed,false,0,dt,0,a.squat);a.head.rotation.x+=p.pitch*.54
     const q=this.vector.set(a.x,2-a.squat*.42,a.z).project(c)
     if(q.z<=-1||q.z>=1||Math.abs(q.x)>.99||Math.abs(q.y)>.99||r.caught)continue
     a.tag.hidden=false;a.tag.style.left=(q.x+1)*50+'%';a.tag.style.top=(1-q.y)*50+'%'
   }
 }
}
