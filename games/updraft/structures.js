import {reflects,throughShield} from './combat.js'
import {crime,stars} from './law.js'
import {T,V,scene,Batch,rng,abs,clamp,min,max,sin,cos,tau,hypot,canvas,texture,glow} from './engine.js'
import {city,buildings,blocks,darken} from './city.js'
import {crack,clearCracks,burst,ring} from './fx.js'
import {sfx} from './sound.js'

// A building owns contiguous vertex ranges in the street and skyline meshes.
// Keep only the original ranges of buildings which actually start falling.
const active=new Set()
let shadowsDue=false
function deform(b,t){
 if(!b.buffers){
   const {mesh,detail}=blocks[b.block]
   b.buffers=b.ranges.map(([i,j],n)=>{
     const attr=(n?detail:mesh).geometry.attributes.position
     return {i,attr,source:attr.array.slice(i,j)}
   })
 }
 const fall=t*t,depth=(b.top+32)*fall
 for(let {i,attr,source} of b.buffers){
  const p=attr.array
  if(t===0)p.set(source,i)
  else for(let j=0;j<source.length;j+=3){
    let x=source[j]-b.x,z=source[j+2]-b.z,y=source[j+1]
    let shear=sin(t*Math.PI)*Math.min(y/30,1)
    p[i+j]=source[j]+shear*(1.47+.26*sin(y*.87))
    p[i+j+2]=source[j+2]+shear*(.88+.18*cos(y*.44))
    p[i+j+1]=max(-1.5,y-depth+shear*(.16*x-.08*z))
  }
  attr.needsUpdate=true
 }
 b.h=max(.18,b.top-depth)
 if(!t){b.buffers=null;b.h=b.top}
}
const tongues=[]
function flameTexture(index){
 if(tongues[index])return tongues[index]
 // Irregular flame silhouettes with a bright core and a translucent, curling tip.
 const c=canvas(96,160),im=c.getImageData(0,0,96,160)
 for(let y=0;y<160;y++)for(let x=0;x<96;x++){
   let a=1-y/160,k=index*2.73
   let q=x/48-1+a*(.23*sin(a*8+k)+.16*sin(17*a+k)+.076*sin(31*a))
   let w=.56*(1-a)**.73*(1+.16*sin(a*14+k))+.048
   let f=clamp(1-abs(q)/w+.14*sin(13*q+13*a+k)+.087*sin(39*q-17*a))
   let i=(y*96+x)*4
   im.data[i]=255;im.data[i+1]=104+f*143;im.data[i+2]=43+f*f*162
   im.data[i+3]=Math.floor(255*clamp(f*2.4)*clamp(8*a)*clamp((1-a)*5))
 }
 c.putImageData(im,0,0)
 return tongues[index]=texture(c)
}

let smokeMap
function cloudTexture(){
 if(smokeMap)return smokeMap
 let c=canvas(128),r=rng(70713)
 for(let i=0;i<62;i++){
  let x=64+(r()-.5)*69,y=64+(r()-.5)*63,q=9+r()*22
  let g=c.createRadialGradient(x,y,0,x,y,q)
  g.addColorStop(0,'rgba(240,240,240,.44)');g.addColorStop(1,'rgba(255,255,255,0)')
  c.fillStyle=g;c.fillRect(0,0,128,128)
 }
 return smokeMap=texture(c)
}
export function plume(parent,smokeOnly=false){
 let group=new T.Group(),clouds=[],flames=[]
 parent.add(group)
 for(let i=0;i<11;i++){
  let m=new T.Sprite(new T.SpriteMaterial({color:0x34373a,map:cloudTexture(),depthWrite:false,transparent:true}))
  m.userData.smoke=true;group.add(m);clouds.push(m)
 }
 if(!smokeOnly)for(let i=0;i<12;i++){
  let m=glow([0xff490b,0xff8011,0xffca49][i%3],2,1,group)
  if(i%3!==0){
   m.material.map=flameTexture(i%4);m.material.blending=T.NormalBlending
   m.material.color.setHex(i%3===1?0xffbd59:0xffe892)
   m.userData.flame=true
  }
  flames.push(m)
 }
 return {group,update(t,at,size,heat=1,wind=1){
  group.position.copy(at);group.scale.setScalar(size)
  for(let [i,m] of clouds.entries()){
    let a=(i/11+t*.25)%1
    m.position.set(a*a*5*wind+1.2*sin(11*a+i*72),a*13+.82,cos(i*17+a*6)*(.52+a))
    m.scale.setScalar(3.2+a*8.5)
    m.material.opacity=.82*(1-a**2)*min(1,heat*2)
    m.material.rotation=sin(i*7)*2+a*1.86
  }
  for(let [i,m] of flames.entries()){
    let a=(i/12+t*(.91+i*.022))%1,k=i%3
    m.position.set(1.68*sin(3.64*i)+sin(31*a+i)*.15+a*a*wind*.57,a*(4.7-k)+.17,1.12*cos(i*3.64))
    m.scale.set((3.68-.57*k)*(1-a*.75),(.73+sin(i+t*14)*.22)*(5.3-2*a),1)
    m.material.opacity=min(1,2-2*a)*heat;m.material.rotation=.18*sin(9*t+i)-a*.23
  }
 },remove(){
   group.removeFromParent()
   for(let m of [...clouds,...flames])m.material.dispose()
 }}
}
function remove(m){if(m){m.removeFromParent();m.geometry.dispose()}}
function restore(b){
 if(b.buffers)deform(b,0)
 b.hp=b.strength;b.fall=b.burn=b.repair=0
 b.flattening=b.closed=false
 if(b.place)b.place.closed=false
 clearCracks(b);b.fire?.remove();b.fire=null
 remove(b.debris);b.debris=null
 for(let m of b.scars||[])remove(m)
 b.scars=[];active.delete(b);shadowsDue=true
}
export function resetStructures(){
 for(let b of active)restore(b)
 clearCracks()
}
function face(b,v){
 let list=[ [Math.abs(v.x-b.a),-1,0,0],[Math.abs(v.x-b.b),1,0,0],[Math.abs(v.z-b.c),0,0,-1],[Math.abs(v.z-b.e),0,0,1],[Math.abs(v.y-b.top),0,1,0] ]
 let [,x,y,z]=list.sort((a,b)=>a[0]-b[0])[0]
 return V(x,y,z)
}
function mark(b,at,n,amount){
 let C=new Batch(),r=rng(18+b.id*197+Math.floor(b.hp)),w=amount>70?2.95:1.33
 let u=V(n.z,0,-n.x),v=V(0,1,0)
 if(n.y){u.set(1,0,0);v.set(0,0,-1)}
 let pt=(x,y,offset)=>at.clone().addScaledVector(u,x*w).addScaledVector(v,y*w).addScaledVector(n,offset).toArray()
 for(let j=0;j<18;j++){
   let x=(r()-.5)*1.68,y=(r()-.5)*1.32,l=(.21+r()*.34),h=.13+r()*.35
   let c=[0x192126,0x252529,0x363033,0x433931,0x121923][j%5],o=.12+j*.009
   C.quad(pt(x-l,y-h,o),pt(x+l,y-h,o),pt(x+l,y+h,o),pt(x-l,y+h,o),c)
   if(j%4===0)C.quad(pt(x-l,y-h,o),pt(x+l,y-h,o),pt(x+l,y-h+.05,o+.39),pt(x-l,y-h+.07,o+.31),0x878080)
 }
 b.scars??=[]
 b.scars.push(C.mesh(city))
 if(b.scars.length>6)remove(b.scars.shift())
 crack(at.clone().addScaledVector(n,.29),n,b)
}
function debris(b){
 let C=new Batch(),r=rng(1013+b.id)
 for(let i=0;i<125;i++){
   let u=r()-.5,v=r()-.5,w=1+r()*5,d=.8+r()*4
   let x=b.x+u*(b.w-w),z=b.z+v*(b.d-d)
   let rise=clamp(1.21-hypot(u,v)*1.6)*1.75
   let y=.16+rise*r()*.92,h=.18+r()*.44
   let start=C.p.length
   C.box(x,y,z,w,h,d,[0x555053,0x858484,0x877d73,0x5e666b,0x394550][i%5],0,2,3,0x828384,true)
   let roll=(r()-.5)*.74
   for(let j=start;j<C.p.length;j+=3)C.p[j+1]+=(C.p[j]-x)*roll
   if(i%5===0)C.pipe([x,.1,z],[x+r()*2,y+1+r()*2,z-r()*2],.093,0x464345,0,5)
 }
 return C.mesh(city)
}
function fail(g,b){
 b.flattening=true;b.fall=0;b.hp=0;b.burn=0;b.repair=120
 b.closed=true;if(b.place)b.place.closed=true
 b.fire?.remove();b.fire=null
 b.debris=debris(b);b.debris.visible=false
 clearCracks(b)
 for(let m of b.scars||[])remove(m)
 b.scars=[]
 let center=V(b.x,.4,b.z)
 if(center.distanceTo(g.p.pos)<b.top+170){
  sfx('collapse');g.shake=.34
  g.note((b.place?.name||'Tower')+' collapsed   /   Stay clear',3)
 }
}
function lightFire(b){
 b.burn=max(b.burn||0,22)
 if(!b.fire)b.fire=plume(city)
}
export function extinguish(g,pt,r){
 let count=0
 for(let b of active)if(!b.flattening&&b.burn>0&&b.hit.distanceTo(pt)<r){
   b.burn=0;b.fire?.remove();b.fire=null;count++
   burst(b.hit,0x95e3ff,1.47)
 }
 if(count){g.note('Fire extinguished');sfx('pay',.4)}
 return count
}
export function damageBuilding(g,b,at,amount,blame=true,ignite=false){
 if(!b||b.flattening||!b.ranges||amount<=0)return
 let n=face(b,at)
 active.add(b)
 b.hit=V(clamp(at.x,b.a,b.b),clamp(at.y,.7,b.top),clamp(at.z,b.c,b.e))
 b.hp=max(0,b.hp-amount);b.repair=115
 b.source=b.hit.clone().addScaledVector(n,.89)
 mark(b,b.hit,n,amount)
 if(ignite||amount>=112||b.hp<b.strength*.62)lightFire(b)
 if(b.hit.distanceTo(g.p.pos)<155){
   g.lastBuilding=b;g.buildingUntil=g.t+3.3;sfx('fracture',min(1,amount/110))
   burst(b.source,0xb6aaa0,clamp(amount*.021,.41,2.5))
 }
 if(blame&&g.t<g.vandal)crime(g,stars(g)?0:1)
 if(blame&&g.t>=g.vandal){
   g.vandal=g.t+3;g.morale=max(-100,g.morale-2);crime(g)
   g.note(b.burn?'Building on fire   /   −2 reputation':'Property damage   /   −2 reputation',2)
 }
 if(b.hp<=0)fail(g,b)
}
export function tickStructures(g,dt){
 g.fireLevel=0
 let wet=/Rain|Thunder/.test(g.weather)
 for(let b of active){
  let p=g.p,near=p.pos.distanceTo(b.source)
  if(!b.flattening&&b.burn>0){
   b.burn=max(0,b.burn-dt*(wet?2.2:1))
   b.hp=max(0,b.hp-dt*(wet?2.8:6))
   g.fireLevel=max(g.fireLevel,1-near/58)
   if(near<4&&!reflects(g,p)&&g.invul<=0){p.hp=max(0,p.hp-throughShield(g,p,6*dt));g.damage=.2}
   if(!b.hp)fail(g,b)
   else if(!b.burn){b.fire?.remove();b.fire=null}
  }else if(b.flattening&&b.fall<1){
   let before=b.fall
   b.fall=min(1,b.fall+dt/(1.9+b.top*.011))
   deform(b,b.fall)
   if(b.fall>.43)b.debris.visible=true
   if(!b.fire)b.fire=plume(city,true)
   if(Math.floor(before*5)!==Math.floor(b.fall*5)&&near<200){
     let a=b.fall*tau
     burst(V(b.x+cos(a)*b.w*.46,max(.9,b.h*.5),b.z+sin(a)*b.d*.46),0x9f9b92,2.65)
   }
   if(b.fall===1){
     shadowsDue=true;b.repair=120
     let c=V(b.x,1,b.z)
     if(c.distanceTo(p.pos)<160){
       ring(c,V(0,1,0),b.w*.93,0xb1a99b,1.17)
       if(c.distanceTo(p.pos)<29&&!reflects(g,p)&&g.invul<=0){p.hp=max(0,p.hp-throughShield(g,p,18));g.damage=.4}
       g.shake=.42;sfx('heavy')
     }
   }
  }else{
    b.repair-=dt
    if(b.fire&&b.repair<112){b.fire.remove();b.fire=null}
    if(b.repair<=0&&!(Math.abs(b.x-p.pos.x)<b.w*.5+3&&Math.abs(b.z-p.pos.z)<b.d*.5+3&&p.pos.y<b.top+1)){
     restore(b);continue
    }
  }
  if(b.fire){
    b.fire.group.visible=near<480
    if(near<480){
     let at=b.flattening?V(b.x,1+min(12,b.h*.42),b.z):b.source
     b.fire.update(g.t,at,b.flattening?4:1.28+.69*(1-b.hp/b.strength),b.flattening?clamp((b.repair-112)*.23):min(1,b.burn),wet?1.65:1)
    }
  }
 }
 if(shadowsDue){darken(true);shadowsDue=false}
}
// Keep structural progress across reloads without serializing geometry or particles.
export function saveStructures(){
 return [...active].slice(-120).map(b=>[b.id,b.hp,b.hit.toArray(),b.burn||0,b.fall||0,max(.2,b.repair)])
}
export function loadStructures(g,records){
 for(let [id,hp,pt,fire,fall,repair] of (records||[])){
   let b=buildings[id]
   if(!b||!Array.isArray(pt))continue
   let at=V(...pt)
   b.hit=at;b.source=at.clone().addScaledVector(face(b,at),.89)
   b.hp=clamp(hp,0,b.strength);active.add(b)
   if(!b.hp){
    fail(g,b);b.fall=clamp(fall);deform(b,b.fall);b.debris.visible=b.fall>.43;shadowsDue=true
    if(repair>112)b.fire=plume(city,true)
   }else{
    mark(b,b.hit,face(b,b.hit),b.strength-b.hp)
    if(fire>0){lightFire(b);b.burn=fire}
   }
   b.repair=repair
 }
}
