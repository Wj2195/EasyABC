import {crime} from './law.js'
import {T,V,Batch,scene,clamp,abs,min,max,hypot,sin,cos,tau,turn,glow} from './engine.js'
import {buildings,trace} from './city.js'
import {mesh as geometry} from './actors.js'
import {burst,ring} from './fx.js'
import {damageBuilding,plume} from './structures.js'
import {sfx} from './sound.js'
import {cancelCharge} from './controls.js'

const silver=0xa2adb4,pearl=0xf5f3ec,navy=0x172c41,teal=0x14beaa,glass=0x193949,metal=0x374859,graphite=0x21262b,amber=0xff8d2b
const skin=new T.MeshStandardMaterial({vertexColors:true,metalness:.28,roughness:.39,side:T.DoubleSide})
const model=(B,root)=>{let m=new T.Mesh(geometry(B),skin);root.add(m);return m}
// Closed cross-sections run from the nose (-Z) to the tail (+Z).
function body(B,rows,paint,n=28){
 let prev
 rows.forEach(([z,w,h,y,x=0],i)=>{
   let pts=Array.from({length:n},(_,j)=>[x+w*cos(j*tau/n),y+h*sin(j*tau/n),z])
   if(prev)for(let j=0;j<n;j++){
    let k=(j+1)%n
    B.quad(prev[j],prev[k],pts[k],pts[j],typeof paint==='function'?paint(i,j,sin((j+.5)*tau/n)):paint)
   }
   prev=pts
 })
}
function foil(B,pts,c,depth=.11,axis=1){
 let q=pts.map(a=>a.map((v,j)=>v-(j===axis?depth:0)))
 B.quad(...pts,c);B.quad(...q,c)
 for(let i=0;i<4;i++){let j=(i+1)%4;B.quad(pts[i],pts[j],q[j],q[i],silver)}
}
function jet(){
 const B=new Batch(),root=new T.Group()
 body(B,[[-10.9,.01,.01,-.28],[-10.63,.48,.39,-.21],[-10.15,.87,.74,-.13],[-9.56,1.09,1.15,-.06],[-8.8,1.26,1.34,0],[-7.4,1.32,1.42,0],[5,1.32,1.42,0],[7.4,1.03,1.1,.28],[9.31,.54,.6,.69],[10.9,.04,.04,.87]],(i,j,a)=>i===4&&a>.21&&a<.83?glass:a<-.32?navy:a<-.1?teal:pearl)
 // Swept tail with a contrasting leading edge.
 foil(B,[[.1,1.21,5.4],[.1,5.09,9.08],[.1,5.14,10.54],[.1,.98,10.1]],navy,.2,0)
 foil(B,[[.11,2.31,6.51],[.11,3.74,7.83],[.11,4.39,10.4],[.11,3.08,10.2]],teal,.22,0)
 for(let s of [-1,1]){
   foil(B,[[s*.78,-.29,-3.35],[s*11.65,.45,1.75],[s*11.8,.53,3.14],[s*.81,-.29,2.14]],0xe3ebee,.25)
   foil(B,[[s*11.65,.47,1.73],[s*12.18,1.81,2.44],[s*12.1,1.77,3.05],[s*11.79,.42,3.19]],teal,.08,0)
   foil(B,[[s*.5,.82,7.4],[s*4.65,1.29,9.2],[s*4.65,1.29,10.25],[s*.54,.94,9.74]],pearl,.13)
   for(let f of [.22,.49,.7]){
    let x=s*(.82+f*10.8)
    B.box(x,-.77+.81*f,.74+1.38*f,.17,.42,2.11,silver)
   }
   let x=s*4.02
   B.box(x,-1.16,-1.43,.29,1.04,1.97,metal)
   body(B,[[-3.57,.75,.75,-1.34,x],[-3.49,.85,.85,-1.34,x],[-3.14,.9,.9,-1.34,x],[-1.22,.81,.81,-1.34,x],[-.43,.62,.62,-1.34,x],[-.31,.42,.42,-1.34,x]],(i)=>i===1?silver:i>3?metal:teal,18)
   B.pipe([x,-1.34,-3.52],[x,-1.34,-3.5],.758,graphite,0,20,0)
   B.pipe([x,-1.34,-3.52],[x,-1.34,-3.73],.18,silver,0,12,.025)
   B.pipe([x,-1.34,-.31],[x,-1.34,-.28],.45,graphite,0,16,0)
   for(let j=0;j<17;j++){
    let a=tau*j/17
    B.pipe([x+.21*cos(a),-1.34+.21*sin(a),-3.56],[x+.71*cos(a+.18),-1.34+.71*sin(a+.18),-3.56],.026,metal,0,4,.064)
   }
   for(let i=0;i<21;i++){
    let z=-6.58+i*.54
    B.box(s*1.278,.14,z,.091,.384,.29,0x8b999f)
    B.box(s*1.29,.17,z,.096,.31,.216,glass)
   }
   B.box(s*1.28,-.59,-7.21,.17,1.43,.73,silver)
   B.box(s*1.3,-.53,-7.21,.17,1.31,.61,pearl)
   B.box(s*1.34,.19,-7.21,.16,.31,.2,glass)
   B.pipe([s*.45,.9,-9.45],[s*.54,.48,-9.89],.044,pearl,0,6)
 }
 // A fold-down observation perch just above the right wing.
 B.box(1.78,-.25,.4,.74,.69,.99,navy)
 B.box(1.46,-.09,.4,.11,1.19,.98,teal)
 model(B,root)
 return root
}
function helicopter(){
 let B=new Batch(),root=new T.Group()
 body(B,[[-3.23,.02,.02,-.49],[-3.03,.58,.58,-.34],[-2.53,.94,.92,-.11],[-1.68,1.12,1.17,.03],[.88,1.14,1.21,.04],[1.95,.81,.88,.18],[2.94,.27,.31,.42],[7.28,.154,.18,.88],[7.53,.02,.025,.89]],(i,j,a)=>i<=3&&a>-.26&&a<.89?glass:i===4&&a>-.15&&a<.76?glass:a<-.4?navy:i>5||a<-.22?amber:pearl,24)
 foil(B,[[.069,.67,6.4],[.069,2.56,7.24],[.069,2.61,7.71],[.069,.29,7.33]],amber,.138,0)
 B.box(0,.79,5.95,3,.099,.47,navy)
 B.box(0,1.12,.41,1.44,.54,2.28,metal)
 B.pipe([0,1.37,0],[0,2.03,0],.117,silver,0,8)
 for(let s of [-1,1]){
   for(let z of [-1.41,1.15]){
    B.pipe([s*.74,-.61,z],[s*1.18,-1.57,z+.27],.069,silver,0,6)
    B.pipe([s*1.11,-.43,z],[s*1.03,.82,z],.077,pearl)
   }
   B.pipe([s*1.18,-1.57,-2.44],[s*1.18,-1.57,2.12],.07,metal,0,8)
   B.pipe([s*1.18,-1.57,-2.44],[s*1.18,-1.37,-2.92],.066,metal)
   B.pipe([s*.42,1.33,1.06],[s*.42,1.4,2.11],.224,silver,0,10)
   B.pipe([s*.42,1.4,2.11],[s*.42,1.41,2.12],.19,graphite,0,10,0)
   B.box(s*1.11,-.59,.03,.123,1.39,1.5,graphite)
   B.box(s*1.2,-.65,.03,.68,.14,1.6,amber)
   B.box(s*1.16,-.54,.03,.53,.18,1.3,metal)
   B.box(s*1.18,.58,.03,.12,.15,1.48,pearl)
   B.box(s*1.15,-.03,-.94,.069,.068,.28,pearl)
   B.box(s*.74,1.19,.21,.15,.21,1.24,navy)
   for(let i=0;i<7;i++)B.box(s*.82,1.19,-.27+i*.15,.027,.19,.054,silver)
 }
 B.pipe([0,-.38,-3.239],[0,.97,-2.21],.05,pearl)
 B.box(0,-1.01,-2.32,.41,.16,.36,0xffefbf)
 model(B,root)
 let blades=new Batch(),tail=new Batch()
 for(let i=0;i<4;i++){
  const p=(r,w)=>[r*cos(i*tau/4)-w*sin(i*tau/4),0,r*sin(i*tau/4)+w*cos(i*tau/4)]
  foil(blades,[p(0,-.133),p(6.45,.04),p(6.38,.32),p(.1,.19)],graphite,.045)
  foil(blades,[p(6.06,.03),p(6.36,.04),p(6.34,.32),p(6.04,.32)],amber,.057)
 }
 tail.box(0,-.86,0,.07,1.72,.147,graphite);tail.box(0,-.078,0,.07,.156,1.68,graphite)
 for(let y of [-.82,.73])tail.box(0,y,0,.084,.086,.16,amber)
 let rotor=model(blades,root),fan=model(tail,root)
 rotor.name='rotor';rotor.position.y=2.02;fan.name='fan';fan.position.set(.24,1.39,7.16)
 return root
}

let planeModel,heliModel
const routes=[
 // Type, centre, radius, initial angle, speed, minimum height
 ['heli',0,290,111,Math.PI,15,116],
 ['plane',-52,-103,335,.27,36,298],
 ['heli',-293,-62,184,-.68,18,151],
 ['heli',344,-89,181,1.31,17,158],
 ['plane',75,90,518,2.14,-43,265]
]
const routePoint=(o,t)=>V(o.cx+sin(t)*o.r,o.alt+sin(3*t)*3.35,o.cz+cos(t)*o.r)
const frameYaw=o=>Math.atan2(o.speed*cos(o.phase),o.speed*sin(o.phase))
function cruise(o){
 o.pos.copy(routePoint(o,o.phase));o.face=frameYaw(o)
 o.direction.set(sin(o.face),0,-cos(o.face))
 o.spin=0
}
export function createFleet(){
 planeModel??=jet();heliModel??=helicopter()
 return routes.map(([type,cx,cz,r,phase,speed,alt],i)=>{
   const plane=type==='plane',root=(plane?planeModel:heliModel).clone()
   // Include the highest roof equipment even if the tower is currently damaged.
   for(let b of buildings){
    if(abs(hypot(b.x-cx,b.z-cz)-r)<hypot(b.w,b.d)/2+(plane?15:8))alt=max(alt,(b.top||b.h)+36)
   }
   let o={kind:'aircraft',type,cx,cz,r,phase,speed,alt,root,plane,role:type,name:plane?'Airplane':'Helicopter',code:(plane?'P':'H')+(i+1),
    hp:plane?265:188,maxHP:plane?265:188,radius:plane?5.1:2.68,direction:V(),pos:V(),face:0,
    rotor:root.getObjectByName('rotor'),fan:root.getObjectByName('fan')}
   root.visible=false;scene.add(root)
   for(let s of [-1,1])glow(s===1?0x4bffb5:0xff3232,plane?2.41:1.04,1,root).position.set((plane?12.15:1.5)*s,plane?1.72:.91,plane?2.83:5.9)
   o.beacon=glow(0xff3727,plane?3.2:1.75,1,root)
   o.beacon.position.set(0,plane?5.16:2.58,plane?10.34:7.49)
   o.motor=glow(0xffffc3,plane?2.81:1.66,.86,root)
   o.motor.position.set(0,plane?-.4:-1.14,plane?-11:-2.45)
   cruise(o)
   return o
 })
}
export function clearFleet(g){
 for(let o of g.fleet||[]){
  o.root.removeFromParent();o.exhaust?.remove()
  for(let m of o.root.children)if(m.isSprite)m.material.dispose()
 }
}
export function nearestAir(g,kind,r=Infinity){
 let found=null
 for(let o of g.fleet||[]){
  if(o.disabled||o.hidden||o.thrown||kind&&kind!==o.type)continue
  let d=o.pos.distanceTo(g.p.pos)
  if(d<r){r=d;found=o}
 }
 return found
}
export function flightOffer(g){
 if(g.room||g.drive||g.seat)return
 if(g.p.held?.kind==='aircraft')return g.p.held
 const o=nearestAir(g,null,19)
 if(o&&(o.held||!trace(g.p.pos,o.pos).hit))return o
}
const side=o=>V(cos(o.face),0,sin(o.face))
function sit(g,dt){
 let o=g.seat,p=g.p
 let local=o.plane?V(1.83,-.344,.43):V(1.34,-1.21,.02)
 local.applyEuler(new T.Euler(0,-o.face,o.bank||0,'YXZ'))
 p.pos.copy(o.pos).add(local);p.face=o.face+Math.PI/2;p.vel.copy(o.direction).multiplyScalar(abs(o.speed))
 if(g.t-g.lookTime>4)p.yaw=turn(p.yaw,o.face-1.07,1.1,dt)
}
export function board(g,o){
 if(!o||o.disabled||o.thrown||o.hidden||g.drive||g.room)return
 let p=g.p
 cancelCharge(g)
 if(p.held===o){o.held=false;p.held=null;o.rejoin=true;o.returnStage=0}
 g.seat=o;p.seated=true;p.guard=p.fly=p.grounded=false;p.swing=0;p.strafe=0;g.waypoint=null
 p.pitch=.21;p.yaw=o.face-1.07;g.lookTime=g.t
 sit(g,0);sfx('door')
 g.note('Riding '+o.name+'   /   '+(g.touch?'Tap Leave to fly':'E to leave'),3.5)
}
export function leaveAir(g,quiet=false){
 const o=g.seat
 if(!o)return
 let p=g.p
 g.seat=null;p.seated=false;p.fly=true;p.grounded=false
 p.pos.copy(o.pos).addScaledVector(side(o),o.plane?15:9).add(V(0,4,0))
 p.vel.copy(o.direction).multiplyScalar(abs(o.speed)*.88)
 p.yaw=o.face-Math.PI/2;p.pitch=Math.atan2(5.05,o.plane?15:9)
 g.airFocus=o;g.airUntil=g.t+3.25;g.lookTime=g.t
 if(!quiet){sfx('lift');g.note(g.hero?'Back in flight':'Hovering   /   '+(g.touch?'Tap Lift':'G to lift')+' the '+o.name.toLowerCase())}
}
export function damageAir(g,o,amount,blame=true){
 if(o.disabled||o.hidden)return
 o.hp=max(0,o.hp-amount)
 if(blame){crime(g);g.morale=max(-100,g.morale-5)}
 burst(o.pos,0xffa952,1.28);sfx('fracture',.79)
 if(o.hp>0){
   g.note(o.name+'   /   Hull '+Math.ceil(100*o.hp/o.maxHP)+'%',1.6)
   return
 }
 if(g.seat===o)leaveAir(g,true)
 if(g.p.held===o)g.p.held=null
 if(g.waypoint?.air===o)g.waypoint=null
 o.held=false;o.disabled=true;o.thrown=false;o.rejoin=false
 o.exhaust?.remove();o.exhaust=null
 o.velocity=o.direction.clone().multiplyScalar(abs(o.speed)*.8)
 o.velocity.y=-6;g.note(o.name+' disabled',2.4);sfx('heavy')
}
export function resetAir(o){
 o.held=o.thrown=o.disabled=o.hidden=o.rejoin=false;o.hp=o.maxHP;o.returnStage=0
 o.exhaust?.remove();o.exhaust=null;o.velocity=null;o.phase+=1.72;cruise(o)
}
export function tickFleet(g,dt){
 let rotors=0,jet=0
 for(let o of g.fleet){
   let d=g.p.pos.distanceTo(o.pos)
   if(o.hidden){
     if((o.replace-=dt)<=0)resetAir(o)
     else continue
   }
   let level=clamp(1-d/(o.plane?146:106))
   if(!o.disabled){
     if(o.plane)jet=max(jet,level);else rotors=max(rotors,level)
   }
   if(o.held||o.thrown)continue
   if(o.disabled){
     let a=o.pos.clone()
     o.velocity.y=max(-54,o.velocity.y-dt*17)
     o.pos.addScaledVector(o.velocity,dt);o.spin+=dt*.94
     let {hit,t}=trace(a,o.pos,1.2)
     if(hit||o.pos.y<1.6||max(abs(o.pos.x),abs(o.pos.z))>850){
       o.hidden=true;o.replace=30
       if(hit)damageBuilding(g,hit,a.lerp(o.pos,t),188,false)
       if(d<320){burst(o.pos,0xff852b,4.2);ring(o.pos,V(0,1),14,0xffaa5a,1.12);sfx('heavy',.8)}
     }
     continue
   }
   o.phase+=dt*o.speed/o.r
   if(o.rejoin){
     // Climb above the skyline before crossing back to the flight circuit.
     let dest=routePoint(o,o.phase),dx=dest.x-o.pos.x,dz=dest.z-o.pos.z
     let y=max(o.alt+9,308)
     if(!o.returnStage&&o.pos.y>=y-.9)o.returnStage=1
     if(!o.returnStage)dest.set(o.pos.x,y,o.pos.z)
     else if(hypot(dx,dz)>10&&o.returnStage===1)dest.y=y
     else o.returnStage=2
     let v=dest.sub(o.pos)
     if(v.length()<2&&o.returnStage===2){o.rejoin=false;o.returnStage=0;cruise(o)}
     else{
      v.clampLength(0,(abs(o.speed)+33)*dt);o.pos.add(v)
      if(hypot(v.x,v.z)>.001)o.face=turn(o.face,Math.atan2(v.x,-v.z),3,dt)
      o.spin*=Math.exp(-5*dt);o.direction.set(sin(o.face),0,-cos(o.face))
     }
   }else cruise(o)
   o.bank=(o.plane?-.112:-.046)*Math.sign(o.speed)+.017*sin(3*o.phase)
 }
 if(g.seat)sit(g,dt)
 g.rotorLevel=rotors;g.jetLevel=jet
}
export function drawFleet(g){
 for(let o of g.fleet){
   let m=o.root
   m.visible=!g.room&&!o.hidden
   if(o.exhaust)o.exhaust.group.visible=m.visible
   if(!m.visible)continue
   let signal=sin(g.t*5.8+o.cx)
   o.beacon.material.opacity=signal>.65?1:.08
   m.position.copy(o.pos)
   m.rotation.set(o.disabled?-.55:o.thrown?o.spin:o.held?-.17*sin(g.t*2):o.plane?.032:-.059,-o.face,o.disabled?o.spin:o.bank||0,'YXZ')
   if(o.rotor){o.rotor.rotation.y=g.t*25.2;o.fan.rotation.x=g.t*47.6}
   if(o.hp<o.maxHP*.71){
     o.exhaust??=plume(scene,!o.disabled)
     o.exhaust.update(g.t,o.pos.clone().addScaledVector(o.direction,o.plane?-4:-2),o.disabled?1.1:.57,1,1.3)
   }
 }
}
