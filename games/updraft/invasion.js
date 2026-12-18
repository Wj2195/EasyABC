import {T,V,clamp,cos,sin,min,max,turn,tau,glow,scene} from './engine.js'
import {creature,breach,missile,removeCreature} from './swarm.js'
import {trace,solidAt,buildings} from './city.js'
import {damageBuilding} from './structures.js'
import {ray,eye,surface} from './paths.js'
import {burst,ring,flashLine,dispose} from './fx.js'
import {sfx} from './sound.js'
import {concealed} from './abilities.js'
import {launchBall} from './orbs.js'

// Three escalating formations. Model radius is used by both the
// shoulder-camera preview and the projectile's swept collision test.
const roster={
 H:['hunter','Razorwing',42,1.64], B:['bomber','Bombardier',78,2.25],
 J:['jumper','Vault stalker',68,1.87], T:['titan','Crown beast',365,6.6]
}
const waves=['HHBJHHJH','THBHHJJHBH','THBJHHBTJHBJ']
const up=V(0,1),axis=V(0,0,1),ruby=0xff2665,orange=0xff8739
const laserGeo=new T.CylinderGeometry(1,1,1,6).rotateX(Math.PI/2)
const beamMat=new T.MeshBasicMaterial({color:0xff3f69})
const glints=[]
const near=(g,p)=>clamp(1-g.p.pos.distanceTo(p)/190)
const defenders=g=>[g.p,...g.bots||[]].filter(o=>o.hp>0&&!o.held&&!o.thrown)
const ground=(x,z,r=.1)=>solidAt(x,z,r)?.h||.16
function wave(g,e){
 const row=waves[e.round++]
 const height=e.gate.position.y
 e.targets=[]
 for(let i=0;i<row.length;i++){
   const [species,name,hp,radius]=roster[row[i]]
   const a=tau*i/row.length+.27*e.round
   const r=i===0?0:i%2?18:10
   const pos=V(e.x+r*cos(a),height-7-((i*11)%37),e.z+r*sin(a))
   const model=creature(species)
   model.position.copy(pos)
   const o={role:'alien',species,name,model,hp,maxHp:hp,radius,pos,vel:V(),index:i,angle:a,
     huge:species==='titan',jumper:species==='jumper',cool:3.9+.55*i,age:0,stun:0,
     jumps:0,shots:0,phase:i*1.37,face:Math.PI,drop:2.3+(i%4)*.38}
   e.targets.push(o)
 }
 e.count=row.length;e.left=row.length;e.next=0
 sfx('rift',.79)
 if(e.round>1)g.note('Wave '+e.round+' of 3  ·  Crown beast inbound',2.3)
}
export function startInvasion(g,x,z){
 const height=clamp(g.p.pos.y+69,147,274)
 const gate=breach(V(x,height,z))
 const towers=buildings.filter(b=>b.ranges&&!b.place&&!b.flattening&&Math.hypot(b.x-x,b.z-z)<142)
 towers.sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))
 const e=g.event={type:'alien',invasion:true,x,z,gate,towers,targets:[],rockets:[],round:0,
   timer:285,age:0,playerNext:0,cityNext:0,hits:0,breaches:0,kills:0}
 g.waypoint=null;g.spotted=0;g.hasInvasion=true
 for(const b of g.bots||[]){
   b.target=null;b.memory=null;b.cover=null;b.route=null;b.think=0;b.defendAt=g.t+4+b.slot
   b.flee=b.disguised=false
 }
 wave(g,e);g.note('Sky rift  ·  Defend Utropolis with the other heroes',3.2)
}
function warning(o,from,to,rocket){
 const diff=to.clone().sub(from),length=diff.length()
 const beam=new T.Group(),line=new T.Mesh(laserGeo,beamMat)
 const dir=diff.normalize()
 line.quaternion.setFromUnitVectors(axis,dir)
 line.position.lerpVectors(from,to,.5);line.scale.set(.075,.075,length)
 beam.add(line)
 const k=rocket?1:0
 const flare=glints[k]?glints[k].clone():(glints[k]=glow(rocket?orange:ruby,3.4,.87,beam))
 flare.position.copy(from)
 if(!flare.parent)beam.add(flare)
 scene.add(beam)
 o.aim={from,dir,length,beam,rocket,left:rocket?.69:.56}
}
export function removeAlien(o){
 o.aim?.beam.removeFromParent();o.aim=null
 if(o.model.parent)removeCreature(o.model)
}
export function clearInvasion(e){
 for(const o of e.targets)removeAlien(o)
 for(const shot of e.rockets)removeCreature(shot.model)
 e.rockets.length=0
 if(e.gate.parent)dispose(e.gate)
}
function takeAim(g,e,o){
 const p=g.p,n=o.shots++,d=o.pos.distanceTo(p.pos)
 const rocket=o.species==='bomber'||o.huge&&n%3!==1||o.jumper&&n%2===1
 const clear=d<165&&!g.drive&&!g.seat&&!concealed(p,g.t)&&!trace(o.pos,eye(p)).hit
 const canHit=clear&&g.t>=e.playerNext&&(n+o.index)%4!==2
 let to
 if(canHit){
   e.playerNext=g.t+1.22
   to=eye(p)
   if(rocket)to.addScaledVector(p.vel,min(.65,d/56)*.55)
   e.dangerUntil=g.t+(rocket?1.3:.58);e.warning=rocket?'ROCKET':'LASER'
 }else{
   const ally=g.bots?.[o.index%3]
   if(ally?.hp>0&&!ally.held&&!concealed(ally,g.t)&&ally.pos.distanceTo(o.pos)<113&&
      (n+o.index)%3===1&&!trace(o.pos,eye(ally)).hit)to=eye(ally)
   else if(g.t>=e.cityNext){
     const intact=e.towers.filter(b=>!b.flattening)
     if(intact.length){
       const b=intact[(o.index+n)%min(6,intact.length)]
       to=V(b.x,b.h*(.35+.13*((n+o.index)%4)),b.z)
       e.cityNext=g.t+1.42
     }
   }
 }
 if(!to){o.cool=.55;return}
 const origin=o.pos.clone()
 const path=surface(g,origin,to)
 warning(o,origin,path.end,rocket)
 o.cool=o.huge?2.95:o.jumper?3.37:4.05+Math.random()*1.65
}
function buildingHit(g,e,b,pos,power,flame){
 if(!b?.ranges||b.flattening)return
 damageBuilding(g,b,pos,power,false,flame)
 e.hits++
 if(b.flattening)e.breaches++
}
function fire(g,e,o,a,hit){
 a.beam.removeFromParent();o.aim=null
 const {dir,from,length,rocket}=a
 const vol=near(g,from)
 if(rocket){
   const model=missile()
   const pos=from.clone()
   model.position.copy(pos);model.quaternion.setFromUnitVectors(axis,dir)
   e.rockets.push({model,owner:o,pos,dir,remaining:min(204,length+12),speed:o.huge?43:51,trail:0})
   if(vol>.04)sfx('rocket',vol*.59)
   return
 }
 const result=ray(g,from,dir,min(191,length+6),defenders(g),.18)
 const {end,dest}=result
 flashLine(from,end,ruby,.26)
 flashLine(from.clone().add(V(0,.09,0)),end,0xffdfb6,.17)
 if(vol>.04)sfx('laser',vol*.76)
 if(dest)hit(dest,o.huge?12:6,o)
 else if(result.hit)buildingHit(g,e,result.hit,end,o.huge?68:27,false)
 else if(result.contact)burst(end,ruby,.54)
}
function rockets(g,e,dt,hit){
 for(let i=e.rockets.length-1;i>=0;i--){
   const s=e.rockets[i],a=s.pos.clone(),dist=min(s.remaining,s.speed*dt)
   const r=ray(g,a,s.dir,dist,defenders(g),.43)
   s.pos.copy(r.end);s.model.position.copy(r.end);s.remaining-=dist
   if((s.trail-=dt)<=0){
     s.trail=.074
     flashLine(s.pos,s.pos.clone().addScaledVector(s.dir,-4.2),orange,.19)
   }
   if(!r.contact&&s.remaining>.001)continue
   const at=s.pos,heavy=s.owner.huge
   const radius=heavy?7.3:5.1,damage=heavy?19:13
   if(r.hit)buildingHit(g,e,r.hit,at,heavy?140:89,true)
   for(const o of defenders(g)){
     const d=eye(o).distanceTo(at)
     if(o===r.dest)hit(o,damage,s.owner)
     else if(d<radius&&!trace(at.clone().addScaledVector(s.dir,-.22),eye(o),.01).hit)
       hit(o,max(1,Math.round(damage*(1-d/radius))),s.owner)
   }
   ring(at,up,radius,orange,.57);burst(at,orange,heavy?2.5:1.35)
   const vol=near(g,at)
   if(vol>.08)sfx('heavy',vol*.39)
   if(at.distanceTo(g.p.pos)<16)g.shake=.18
   removeCreature(s.model);e.rockets.splice(i,1)
 }
}
function fly(g,e,o,dt){
 const pos=o.pos,p=g.p.pos,i=o.index
 const hunt=!concealed(g.p,g.t)&&!g.drive&&!g.seat&&Math.hypot(p.x-e.x,p.z-e.z)<181
 const angle=o.angle+e.age*(i%2?-.136:.146)
 const wing=o.huge?8:2,range=o.huge?53:24+(i%4)*7
 const track=hunt&&i%3!==2
 const cx=track?p.x:e.x,cz=track?p.z:e.z
 const goal=V(cx+range*cos(angle),clamp((track?p.y:41)+(o.huge?27:9)+9*sin(o.phase+e.age*.67),17,327),cz+range*sin(angle))
 const vel=goal.sub(pos).multiplyScalar(.91).clampLength(0,o.huge?14:19)
 if(o.age<o.drop)vel.set(cos(o.angle)*8.5,-25,sin(o.angle)*8.5)
 if(o.aim)vel.multiplyScalar(.14)
 const floor=ground(pos.x+vel.x*.38,pos.z+vel.z*.38,wing)
 if(pos.y<floor+wing+3)vel.y=max(vel.y,17)
 o.vel.lerp(vel,1-Math.exp(-dt*3.6))
 const dx=pos.x+o.vel.x*dt,dz=pos.z+o.vel.z*dt
 if(ground(dx,pos.z,wing)+wing<pos.y)pos.x=dx
 if(ground(pos.x,dz,wing)+wing<pos.y)pos.z=dz
 pos.y=clamp(pos.y+dt*o.vel.y,ground(pos.x,pos.z,wing)+wing+1,340)
 const to=o.aim?.dir|| (track?p.clone().sub(pos):o.vel)
 o.face=turn(o.face,Math.atan2(to.x,-to.z),3.7,dt)
}
function leap(g,e,o,dt){
 const p=o.pos,h=3.22
 if(o.wait>0){
   o.wait-=dt
   if(o.wait<=0){
     // Jump between clear points along the two streets under the rift.
     const axis=(o.index+o.jumps)%2,dir=sin(o.angle+o.jumps*1.43)
     const x=e.x+(axis?dir*61:0),z=e.z+(axis?0:dir*61)
     const v=63+o.index%3*5
     o.vel.set((x-p.x)*16/v,v,(z-p.z)*16/v);o.jumps++
     ring(p.clone().add(V(0,-2.7,0)),up,4.4,orange,.36)
   }
 }else{
   o.vel.y-=32*dt
   const x=p.x+o.vel.x*dt,z=p.z+o.vel.z*dt
   const b=ground(x,z,1.72)
   if(p.y>=b+h-.05){p.x=x;p.z=z}
   p.y+=o.vel.y*dt
   const floor=ground(p.x,p.z,1.72)+h
   if(p.y<=floor&&o.vel.y<=0){
     p.y=floor;o.vel.setScalar(0);o.wait=1.1+.37*(o.index%3)
     ring(p.clone().add(V(0,-2.9,0)),up,4.15,0xca896e,.45)
   }
 }
 o.face=turn(o.face,Math.atan2(g.p.pos.x-p.x,p.z-g.p.pos.z),5,dt)
}
// Rivals call a truce for the emergency. They cover the airspace and
// fire intercepting shots that can miss. The hero still has to lead the fight.
export function defendCity(g,b,dt,damage){
 const e=g.event
 if(b.prisonUntil>g.t||b.held||b.thrown||b.captor||b.hp<=0)return
 b.mode='defend';b.guard=false;b.target=null;b.charge=0
 const a=e.age*.19+b.slot*tau/3
 const goal=V(e.x+51*cos(a),66+9*sin(a*2),e.z+51*sin(a))
 const dir=goal.sub(b.pos).multiplyScalar(1.8).clampLength(0,27)
 if(ground(b.pos.x+dir.x*.16,b.pos.z+dir.z*.16,1)+2>b.pos.y)dir.y=25
 b.vel.lerp(dir,1-Math.exp(-dt*4))
 if(ground(b.pos.x+b.vel.x*dt,b.pos.z+b.vel.z*dt,.7)+.5<b.pos.y){
   b.pos.x+=b.vel.x*dt;b.pos.z+=b.vel.z*dt
 }
 b.pos.y=max(ground(b.pos.x,b.pos.z,.7)+.8,b.pos.y+b.vel.y*dt)
 b.fly=true;b.grounded=false;b.disguised=false
 if(b.defendAt>g.t)return
 b.defendAt=g.t+3.25+Math.random()*1.4
 const targets=e.targets.filter(o=>o.hp>0&&o.pos.distanceTo(b.pos)<105&&!trace(eye(b),o.pos).hit)
 if(!targets.length)return
 const o=targets[b.slot%targets.length],palm=eye(b),d=o.pos.clone().sub(palm).normalize()
 b.yaw=b.face=Math.atan2(d.x,-d.z);b.pitch=-Math.asin(clamp(d.y,-1,1))
 b.action='air';b.duration=b.swing=.34
 launchBall(g,b.hero,{palm,dir:d,end:palm.clone().addScaledVector(d,108),range:108,owner:b,strength:.25},r=>{
   if(g.event===e&&r.dest)damage(g,r.dest,14,r.dir)
 },()=>g.event===e?e.targets:[],.05)
}
export function invasionStep(g,dt,hit){
 const e=g.event
 e.gate.rotation.y=e.age*.24
 e.gate.scale.setScalar(1+sin(e.age*3)*.021)
 for(const o of e.targets){
   if(o.hp<=0||o.prisonUntil>g.t)continue
   o.age+=dt;o.stun-=dt
   if(o.jumper)leap(g,e,o,dt)
   else fly(g,e,o,dt)
   o.model.position.copy(o.pos);o.model.rotation.y=-o.face
   o.model.userData.animate(o.age+o.phase,!(o.wait>0),o.aim?0:sin(o.angle+e.age*1.44)*.13)
   if(o.aim){
     if(o.stun>0){o.aim.beam.removeFromParent();o.aim=null;o.cool=.83}
     else if((o.aim.left-=dt)<=0)fire(g,e,o,o.aim,hit)
   }else if((o.cool-=dt)<=0&&o.stun<=0)takeAim(g,e,o)
 }
 rockets(g,e,dt,hit)
 e.left=e.targets.reduce((n,o)=>n+Number(o.hp>0),0)
 if(e.left===0&&e.round<waves.length&&e.timer>0){
   if(!e.next){
     e.next=g.t+3
     g.p.xp=min(g.p.max.xp,g.p.xp+35);g.p.hp=min(g.p.max.hp,g.p.hp+18)
     g.note('Wave clear  ·  Regroup  +18 HP  +35 XP',2.7)
   }else if(g.t>=e.next)wave(g,e)
   return false
 }
 return e.left===0||e.timer<=0
}

