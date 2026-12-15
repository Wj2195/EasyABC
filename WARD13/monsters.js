import * as T from './vendor/three.module.min.js'
import {Batch} from './ward.js?v=4.6'
import {clamp,damp} from './plan.js?v=4.5'
const {sin,cos,abs}=Math
const palette={skin:0x907b6b,linen:0xd7d3bf,trim:0x958771,button:0x4b3027,hair:0x161311,silk:0x362c22,face:0xffffff,glint:0xffe2be,oxblood:0x801611}
export function figure(lens,patient=false,spectre=false,weeping=false,ally=0){
 const g=new T.Group(),limbs={},batches=new Map()
 for(const [name,shape] of Object.entries(lens.art.shapes)){
   const [joint,surface]=name.split(':')
   if(ally&&(['cap','head'].includes(joint)&&!['skin','face'].includes(surface)))continue
   if(joint==='bed'||(weeping&&joint==='cap')||(patient&&['cap:linen','cap:oxblood','head:hair','head:silk'].includes(name)))continue
   const j=joint==='cap'?'head':joint
   if(!batches.has(j))batches.set(j,new Batch())
   const b=batches.get(j)
   let color=palette[surface],style=({face:9,linen:joint==='torso'?10:11,skin:11,button:4,glint:7})[surface]||0
   if(ally){
     if(surface==='linen'){color=ally;style=12}
     if(surface==='trim'){color=ally;style=7}
     if(surface==='face'||surface==='skin'){color=0xba917b;style=0}
   }
   if(patient&&surface==='linen')color=0x708580
   if(spectre){color=surface==='linen'?0x99bab6:color;style+=20}
   if(weeping&&surface==='linen')color=0x696e68
   if(weeping&&['silk','hair'].includes(surface))b.put(shape,0,-.114,0,1.09,1.54,1.08,color,style)
   else b.put(shape,0,0,0,1,1,1,color,style)
 }
 if(ally){
   const head=batches.get('head'),body=batches.get('torso')
   // Patients wear theatre caps, a folded surgical mask and an ID patch.
   const cap=new T.SphereGeometry(1,18,12)
   head.put(cap,0,.194,-.018,.102,.09,.137,ally,12,0,-.18)
   head.put(cap,0,.072,.074,.078,.053,.052,0xa1c6c3,0,0,.16)
   for(const sign of [-1,1]){
     head.put(cap,.034*sign,.132,.084,.013,.006,.007,0x211a16)
     head.line([.061*sign,.081,.1],[.085*sign,.1,-.011],.003,0xe2e3db)
     body.box(0,1.286,sign*.157,.177,.057,.012,ally,7)
   }
   for(let i=0;i<3;i++)head.box(0,.058+i*.012,.124,.083,.003,.003,0x598280)
   cap.dispose()
 }
 if(patient){
   const b=batches.get('head')
   const wrap=new T.CylinderGeometry(1,1,1,30,1,true)
   for(let i=0;i<6;i++)b.put(wrap,0,.104+.011*i,.002,.088+.0008*i,.019,.112+.0005*i,i%2?0x887663:0x9a886e,spectre?31:11,0,.036,.038*i-.09)
 }
 for(const [name,b] of batches){const m=limbs[name]=b.mesh(lens.mat);g.add(m)}
 const head=limbs.head,torso=limbs.torso
 torso.add(head);head.position.set(0,1.539,.043)
 for(let j=0;j<2;j++){
   const sign=j?-1:1,upper=limbs['arm'+j],fore=limbs['fore'+j],thigh=limbs['thigh'+j],shin=limbs['leg'+j]
   torso.add(upper);upper.position.set(sign*.191,1.415,.003);upper.add(fore);fore.position.set(sign*.04,-.311,0)
   thigh.position.set(sign*.093,.882,0);thigh.add(shin);shin.position.set(0,-.429,0)
 }
 if(patient)g.scale.set(1.17,1.061,1.07)
 if(weeping){
   for(const s of [-1,1]){
     const arm=limbs['arm'+(s<0?1:0)]
     arm.rotation.z=.07*s
   }
 }
 let stare=0
 function pose(t,phase,speed,anger,look,dt,close=0,squat=0){
   const stride=clamp(speed*.67),lunge=anger?1:0
   const h=sin(phase),drop=.021*(1-abs(h))*stride
   torso.position.y=.0035*sin(t*3.36)-drop
   torso.rotation.y=.086*h*stride
   torso.rotation.z=.019*sin(t*1.9)+.034*cos(phase)*stride
   // Lean about the waist, with the neck counter-rotating toward the player.
   torso.rotation.x=(patient?.128:.052)+lunge*.07+.018*sin(t*2)+close*.09
   torso.position.z=-torso.rotation.x*.92
   stare=damp(stare,clamp(look,-.73,.73),anger?13:4,dt)
   head.rotation.y=stare+.067*sin(t*1.26)
   head.rotation.z=(patient?-.24:.17)+.044*sin(t*3.4)+.073*(sin(t*2.06)>.96?1:0)-close*.17
   head.rotation.x=.118+.044*cos(t*2.4)-torso.rotation.x-close*.115
   for(let j=0;j<2;j++){
     const sign=j?-1:1,wave=h*sign,footLift=Math.max(0,sign*cos(phase))
     const arm=limbs['arm'+j],fore=limbs['fore'+j],thigh=limbs['thigh'+j],shin=limbs['leg'+j]
     arm.rotation.x=.29*wave*stride-.079-.24*lunge-.053*sin(3.3*t+j)-close*.68
     arm.rotation.z=sign*(.049+.063*stride*footLift+.076*lunge)
     fore.rotation.x=-.18-.09*cos(phase)*sign*stride-.35*lunge-.24*close
     fore.rotation.z=-.087*sign
     if(weeping){
       arm.rotation.x=-1.02;arm.rotation.z=-.179*sign
       fore.rotation.x=-2.28;fore.rotation.z=-.182*sign
     }
     thigh.rotation.x=-.39*wave*stride-.24*footLift*stride
     shin.rotation.x=.48*footLift*stride+.037
     thigh.position.y=.882-drop
     if(ally){
       thigh.rotation.x-=squat*1.18;shin.rotation.x+=squat*2.16
       thigh.position.y-=squat*.434
       arm.rotation.x-=.33;fore.rotation.x-=.61
     }
   }
   if(ally){
     torso.position.y-=squat*.434
     torso.rotation.x+=squat*.16;torso.position.z-=squat*.14
     head.rotation.z=.025*sin(t*2);head.rotation.x-=squat*.16
   }
 }
 return {g,pose,head}
}
