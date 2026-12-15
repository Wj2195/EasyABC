import {scene,T,Batch,V,clamp} from './engine.js'
import {sign} from './city.js'
import {person,shadow} from './actors.js'
let room,fixtures=[]
export function showRoom(p){
 if(room){room.geometry.dispose();room.removeFromParent();room=null}
 if(!p)return
 let b=new Batch(),accent=p.c
 fixtures=[]
 let box=(...a)=>b.box(...a)
 let object=(x,z,w,d,h,c)=>{
   box(x,0,z,w,h,d,c);fixtures.push({x,z,w,d})
 }
 box(0,-.17,0,15,.17,16,0xa5a49b,7)
 box(0,4.85,0,15,.12,16,0xadaea9,0,2,3,0xadadad,true)
 for(let s of [-1,1]){
   box(s*7.47,0,0,.18,5,16,0xd1cebf)
   box(s*7.35,0,0,.18,1.03,16,0x433d3d)
   box(s*7.33,1.03,0,.22,.077,16,accent)
   box(0,0,s*7.92,15,5,.18,s<0?accent:0xe0d8c9)
   for(let j=-2;j<=2;j++){
     box(s*3,4.74,j*3,3.9,.13,.46,0xffefcb,10,2,2,0xf5f5f5,true)
     box(s*7.27,1.52,j*3,.13,2.14,1.94,0x698ca0,5,1,2)
   }
 }
 sign(b,0,1.64,-7.76,6.84,2.83,p.sign,1)
 box(0,0,7.78,2.87,3.32,.32,0x193343)
 box(0,.02,7.58,2.37,2.95,.17,0x5d8997,5,1.18,3)
 box(0,3.06,7.57,.93,.19,.24,0x69efc5,10)
 box(0,.016,6.72,3.66,0,1.6,0x244249)
 object(0,-3.3,6.2,1.43,1.12,0x564c41);box(0,1.11,-3.3,6.32,.118,1.57,0xd4c4a3)
 box(0,.68,-2.58,6.23,.081,.07,0x66efcf,10)
 box(-1.96,1.19,-3.3,.33,.29,.23,0x171e24);box(-1.96,1.46,-3.3,.75,.43,.11,0x283338)
 for(let x of [-5.83,5.83]){
   object(x,-5.91,.89,.89,.75,0x94806b)
   for(let j=-2;j<=2;j++)b.pipe([x,.75,-5.91],[x+j*.27,2.5-Math.abs(j)*.39,-5.79+j*.22],.128,0x3c6541,0,6,.063)
 }
 if(['shop','fuel'].includes(p.id)){
   for(let x of [-4.38,4.38]){
    object(x,1.63,1.33,5.2,.25,0x413f39)
    box(x,.18,1.63,.15,1.8,5.2,0x585c66)
    for(let h of [.24,.78,1.32,1.86]){
      box(x,h,1.63,1.32,.076,5.2,0xe3d6be)
      for(let j=0;j<14;j++)for(let a of [-1,1]){
       let c=[0xff8336,0xa4422b,0x8dac62,0xeec050,0x2379a8,0x7f4178][(j+Math.floor(h*2.4))%6]
       box(x+a*.411,h+.07,j*.363-.71,.37,.371,.283,c)
       box(x+a*.411,h+.22,j*.363-.71,.381,.104,.295,0xf2deb9)
      }
    }
   }
 }else if(p.id==='rest'){
   for(let x of [-4.9,4.9])for(let z of [-.91,4.02]){
    object(x,z,2.55,3.69,.51,0x5a4637)
    box(x,.51,z,2.46,.32,3.59,0xd1c7bb);box(x,.83,z+.47,2.48,.168,2.62,0x917599)
    box(x,.83,z-1.34,1.67,.21,.62,0xece5da)
    box(x,0,z-1.84,2.6,1.37,.18,0x78654e)
   }
 }else{
   for(let s of [-1,1]){
    let x=s*6.25
    for(let z of [-2,.1,2.2]){
     object(x,z,1.18,1.83,2.37,0x253946)
     box(x-s*.62,1.13,z,.18,.72,1.18,0x5aafbf,10)
     box(x-s*.78,.89,z,.53,.16,1.38,0x404a54)
    }
    object(s*4.63,4.91,3.28,1.14,.57,0x233c4b)
    box(s*4.63,.52,5.32,3.22,.74,.32,0x294554)
   }
 }
 room=b.mesh(scene)
}
export function indoorCollision(a,b){
 for(let {x,z,w,d} of fixtures)if(Math.abs(x-a)<w*.5+.35&&Math.abs(z-b)<d*.5+.35)return true
 return Math.abs(a)>6.8||Math.abs(b)>7.29
}
// The cashier and visitor are persistent actors while the interior is open.
export function welcome(g){
 g.tenants=[{name:'Staff',pos:V(.24,.03,-4.76),skin:g.room.sign%3,shirt:0xacc6ce},
   {name:'Visitor',pos:V(-2.4,.03,1.24),skin:1,shirt:0x786768}].map((o,id)=>({
    ...o,indoor:true,home:o.pos.clone(),role:'civilian',kind:'person',hp:100,id,
    face:Math.PI,move:0,step:0,down:0,spin:0,impulse:V()
   }))
 g.lastCivilian=null
}
export function leaveInterior(g){
 g.tenants=[];g.lastCivilian=null
 g.fling=g.fling.filter(o=>!o.indoor);showRoom(null)
}
export function updateTenants(g,dt){
 for(let o of g.tenants){
   if(o.held||o.thrown)continue
   o.pos.y=Math.max(.03,o.pos.y-dt*13)
   if(o.down>0){
     o.down=Math.max(0,o.down-dt);o.move=0
     if(!o.down)o.hp=100
     continue
   }
   if(o.stun>0){
     o.stun-=dt;o.move=0
     let at=o.pos.clone().addScaledVector(o.impulse,dt)
     if(!indoorCollision(at.x,at.z))o.pos.copy(at)
     o.impulse.multiplyScalar(Math.exp(-6*dt));continue
   }
   let goal=o.home.clone()
   if(o.id)goal.z+=Math.sin(g.t*.55)*1.82
   if(o.flee>0){
     goal.set(o.pos.x>0?2:-2,.03,o.id?6:-6)
     o.flee=Math.max(0,o.flee-dt)
   }
   let delta=goal.sub(o.pos);delta.y=0
   o.move=delta.length()>.026?(o.flee?.98:.58):.018
   o.face=o.move>.1?Math.atan2(delta.x,-delta.z):Math.PI+Math.sin(g.t)*.14
   delta.clampLength(0,dt*(o.flee?2.7:1.38))
   if(!indoorCollision(o.pos.x+delta.x,o.pos.z))o.pos.x+=delta.x
   if(!indoorCollision(o.pos.x,o.pos.z+delta.z))o.pos.z+=delta.z
   o.step+=dt*6*o.move
 }
}
export function occupants(g){
 for(let o of g.tenants)person(o,g.t)
 shadow(g.p.pos.x,.045,g.p.pos.z)
}
