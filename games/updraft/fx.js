import {T,V,scene,U,camera,tau,sin,cos,abs,min,max,clamp,glow,canvas,texture,rng} from './engine.js'
import {heroes,heroOf} from './heroes.js'
import {light} from './actors.js'
import {lamps} from './city.js'
import {blastRadius} from './combat.js'
import {sfx} from './sound.js'
const fx=[],rand=rng(741765),marks=[],up=V(0,1),forward=V(0,0,1)
const halo=new T.RingGeometry(.93,1,72),rock=new T.DodecahedronGeometry(1,0)
let rain,snow,rainGeo,snowGeo,clouds=[],trails=[],cooldown=3
function chain(points,col,alpha=.95,additive=true){
 let line=new T.Line(new T.BufferGeometry().setFromPoints(points),new T.LineBasicMaterial({color:col,transparent:true,opacity:alpha,depthWrite:false,blending:additive?T.AdditiveBlending:T.NormalBlending}))
 scene.add(line);return line
}
export function setupFX(){
 for(let hand=0;hand<2;hand++)for(let i=0;i<3;i++){
  let pts=Array.from({length:25},()=>V())
  trails.push({hand,i,pts,line:chain(pts,i?0x41e4fc:0xb8fffa)})
 }
 rainGeo=new T.BufferGeometry();snowGeo=new T.BufferGeometry()
 rainGeo.setAttribute('position',new T.BufferAttribute(new Float32Array(1120*6),3))
 snowGeo.setAttribute('position',new T.BufferAttribute(new Float32Array(1710*3),3))
 rain=new T.LineSegments(rainGeo,new T.LineBasicMaterial({color:0xb7d2eb,transparent:true,opacity:.36,depthWrite:false}))
 snow=new T.Points(snowGeo,new T.PointsMaterial({size:.099,color:0xf8fdff,transparent:true,opacity:.91,depthWrite:false}))
 rain.frustumCulled=snow.frustumCulled=false
 scene.add(rain,snow)
 for(let i=0;i<1710;i++)clouds.push([rand()*44-22,rand()*32,rand()*44-22,rand()])
}
export function ring(p,dir,size,col=0x57fff4,life=.45){
 let mesh=new T.Mesh(halo,new T.MeshBasicMaterial({color:col,side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
 mesh.position.copy(p);mesh.quaternion.setFromUnitVectors(forward,dir.clone().normalize());mesh.scale.setScalar(.03);scene.add(mesh)
 fx.push({mesh,life,age:0,update(a){mesh.scale.setScalar(.08+size*(1-(1-a)**2));mesh.material.opacity=(1-a)**1.4}})
}
export function burst(p,col=0x85fffc,size=1){
 let flash=glow(col,5*size,1)
 flash.position.copy(p)
 fx.push({mesh:flash,life:.34,age:0,update(a){flash.material.opacity=1-a}})
 for(let i=0;i<min(32,9+size*4);i++){
  let piece=new T.Mesh(rock,new T.MeshBasicMaterial({color:i%3?col:0x4f535c}))
  piece.position.copy(p);let sc=(rand()*.066+.014)*size;piece.scale.setScalar(sc);scene.add(piece)
  let vel=V(rand()-.5,rand()-.34,rand()-.5).multiplyScalar(7+size*3.3)
  fx.push({mesh:piece,life:rand()*.65+.29,age:0,update(a,dt){vel.y-=15*dt;piece.position.addScaledVector(vel,dt);piece.rotation.x+=dt*6;piece.rotation.z+=dt*4;piece.scale.setScalar(sc*(1-a*a))}})
 }
}
export function flashLine(a,b,color,life=.21){
 let line=chain([a.clone(),b.clone()],color)
 fx.push({mesh:line,life,age:0,free:true,update(k){line.material.opacity=1-k}})
}
const shellGeometry=new T.SphereGeometry(1,24,16)
export function explosionFX(id,point,dir,radius,volume){
 const color=heroes[id].color
 const material=new T.MeshBasicMaterial({color,transparent:true,depthWrite:false,
   side:T.DoubleSide,blending:T.AdditiveBlending})
 const mesh=new T.Mesh(shellGeometry,material)
 mesh.userData.shockwave=true
 mesh.position.copy(point);mesh.scale.setScalar(.08);scene.add(mesh)
 fx.push({mesh,life:.37+radius*.015,age:0,update(t){
   mesh.scale.setScalar(radius*(1-(1-t)**3))
   material.opacity=.36*(1-t)**2
 }})
 ring(point,up,radius,color,.66)
 ring(point,dir,radius,0xf9ffff,.48)
 burst(point,color,.72+radius*.085)
 if(volume>.015)sfx('detonate',volume*(.42+radius*.044))
}
// Two abilities share a lock, but each retains its own presentation.
export function lockFX(id,extra,from,to,volume=1){
 if(id===1&&!extra){
   flashLine(from,to,heroes[id].color,.32);specialFX(1,to,to,volume)
 }else if(id===1){
   const side=to.clone().sub(from).cross(up).normalize()
   for(const i of [-1,0,1]){
     const bend=from.clone().lerp(to,.45).addScaledVector(side,i*3.2)
     bend.y+=i===0?3:.4
     flashLine(from,bend,0xff932f,.31);flashLine(bend,to,0xffcf76,.36)
     ring(bend,to.clone().sub(bend),1.16,0xff7322,.41)
   }
   explosionFX(1,to,to.clone().sub(from).normalize(),blastRadius(.26),volume)
   sfx('fireball',.35*volume)
 }else{
   if(id===4)flashLine(from,to,heroes[4].color,.34)
   powerFX(id,from,to,.38,volume*.52)
 }
}
// A shot also plays on other squad members' screens.
export function powerFX(id,a,b,charge,volume=1){
 let dir=b.clone().sub(a).normalize(),color=heroes[id].color
 if(id===4){
  sfx('disc',volume)
  for(let k=0;k<3;k++)ring(b,dir,(1.8+charge*3.7)*(1-.2*k),k===1?0xfff4d3:color,.33+k*.12)
 }else if(id===1){
  sfx('fireball',volume)
  flashLine(a,b,0xffab4c,.42)
  for(let i=0;i<6;i++){
   let mesh=glow(i%2?0xff5011:0xffde68,.91+charge*1.9,.98)
   mesh.position.copy(a)
   fx.push({mesh,life:.33+i*.027,age:0,update(t){
    mesh.position.lerpVectors(a,b,min(1,t*1.42))
    mesh.position.y+=.19*sin(t*9+i)
    mesh.material.opacity=1-t*t
   }})
  }
  burst(b,0xff6a25,1.53+charge*2);ring(b,up,4+charge*6,0xffb364,.59)
 }else if(id===2){
  sfx('arc',volume)
  for(let j=0;j<3;j++){
   let last=a
   for(let i=1;i<=11;i++){
     let d=min(a.distanceTo(b)*.07,.46+charge*.65)
     let point=a.clone().lerp(b,i/11)
     if(i<11)point.add(V(rand()-.5,rand()-.5,rand()-.5).multiplyScalar(d*2))
     flashLine(last,point,j===0?0xffffff:color,.19+j*.075)
     last=point
   }
  }
  burst(b,color,.87+charge)
 }else if(id===3){
  sfx('water',volume)
  flashLine(a,b,color,.44)
  for(let i=0;i<10;i++)ring(a.clone().lerp(b,i*.11),dir,(.49+.29*i)*(1+charge),i%2?color:0xc4faff,.3+i*.044)
  burst(b,0x87e6ff,1.45+charge);ring(b,up,5+charge*8,color,.72)
 }else{
  sfx('air',volume);flashLine(a,b,0x98ffff,.3+.15*charge)
  let len=a.distanceTo(b)
  for(let i=0;i<5;i++)ring(a.clone().lerp(b,Math.sqrt(i/5)),dir,min(1.94,.59+i*.36+len*.002),i===0?0xf6fffd:0x5bcbef,.19+i*.068)
 }
}
let crackMap
export function clearCracks(owner){
 for(let i=marks.length-1;i>=0;i--){
  let m=marks[i]
  if(owner&&m.userData.owner!==owner)continue
  m.removeFromParent();m.material.dispose();m.geometry.dispose();marks.splice(i,1)
 }
}
export function crack(p,n,owner){
 if(!crackMap){
  let c=canvas(512)
  for(let i=0;i<16;i++){
   let a=tau*(rand()*.72+i)/16,x=256,y=256
   for(let j=0,m=3+rand()*9;j<m;j++){
    a+=rand()*.63-.315
    let X=x+cos(a)*18,Y=y+sin(a)*18
    c.strokeStyle='#aec1bd';c.lineWidth=7*(1-j/m);c.beginPath();c.moveTo(x+2,y);c.lineTo(X+2,Y);c.stroke()
    c.strokeStyle='#101923';c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()
    if(rand()<.48){c.lineWidth=1.89;c.beginPath();c.moveTo(x,y);c.lineTo(x+sin(a)*14,y+cos(a)*22);c.lineTo(x+sin(a)*32,y+cos(a)*29);c.stroke()}
    x=X;y=Y
   }
  }
  crackMap=texture(c,true)
 }
 let m=new T.Mesh(new T.PlaneGeometry(5.35,5.35),new T.MeshBasicMaterial({map:crackMap,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,side:T.DoubleSide}))
 m.position.copy(p).addScaledVector(n,.063);m.quaternion.setFromUnitVectors(forward,n);scene.add(m)
 m.userData.owner=owner;marks.push(m);if(marks.length>32){let x=marks.shift();x.removeFromParent();x.material.dispose();x.geometry.dispose()}
}
function lightning(g){
 let a=g.p.pos.clone().add(V(rand()*360-180,290,rand()*320-180)),points=[a.clone()]
 for(let i=0;i<23;i++){a.add(V(rand()*18-9,-14,rand()*15-7.5));points.push(a.clone())}
 let mesh=chain(points,0xd6efff)
 fx.push({mesh,age:0,life:.36,free:true,update(a){mesh.material.opacity=(1-a)*(.7+sin(a*20)*.42)}})
 U.storm.value=g.settings.flashes?.64:.044
 sfx('thunder')
}
export function updateFX(dt,g,boy){
 let p=g.p,t=g.t,speed=p.vel.length(),h=p.pos
 for(let {hand,i,pts,line} of trails){
   line.material.color.setHex(g.hero?heroOf(g).color:i?0x41e4fc:0xb8fffa)
   let head=boy.hands[hand].getWorldPosition(V()),stretch=clamp(speed/33)
   line.visible=boy.root.visible&&!!(p.fly||p.guard||p.held||p.swing>0)
   if(!line.visible)continue
   for(let j=pts.length-1;j>=0;j--){
    let point=pts[j],a=j/pts.length,k=t*(5+i)+j*.45+i*2+hand,r=.024+.26*a
    point.copy(head).addScaledVector(p.vel,-a*(.083+i*.017)).add(V(cos(k)*r,(a*.48-.044)+sin(k*1.37)*r,(1-stretch)*a*.33+sin(k)*r))
    line.geometry.attributes.position.setXYZ(j,...point.toArray())
   }
   line.frustumCulled=false;line.geometry.attributes.position.needsUpdate=true;line.material.opacity=i?.35:.77
 }
 for(let i=fx.length-1;i>=0;i--){
   let f=fx[i];f.age+=dt;f.update(clamp(f.age/f.life),dt)
   if(f.age>=f.life){f.mesh.removeFromParent();f.mesh.material.dispose();if(f.free)f.mesh.geometry.dispose();fx.splice(i,1)}
 }
 U.storm.value=max(0,U.storm.value-dt*2.2)
 rain.visible=!g.room&&/Rain|Thunder/.test(g.weather);snow.visible=!g.room&&g.weather==='Snow'
 if(rain.visible||snow.visible){
  let r=rain.visible,b=(r?rainGeo:snowGeo).attributes.position
  for(let i=0;i<(r?1120:1710);i++){
   let [x,y,z,s]=clouds[i],X=camera.position.x+x+sin(t+s*13)*.64,Y=camera.position.y+((y+320000-t*(r?23+s*6:2+s))%32)-15,Z=camera.position.z+z
   if(r){b.setXYZ(i*2,X,Y,Z);b.setXYZ(i*2+1,X+.128,Y-.83,Z+.034)}
   else b.setXYZ(i,X,Y,Z)
  }
  b.needsUpdate=true
 }
 if(!g.room&&g.weather==='Thunderstorm'&&(cooldown-=dt)<0){cooldown=6+rand()*9;lightning(g)}
 if(!g.room&&U.day.value<.66){
   for(let [x,y,z] of lamps)if(abs(h.x-x)<118&&abs(h.z-z)<118)light(x,y,z,0xffdc8b,.28)
 }
}
export function meteor(){
 let root=new T.Group()
 let core=new T.Mesh(new T.IcosahedronGeometry(4.1,1),new T.MeshStandardMaterial({flatShading:true,color:0x703519,emissive:0xbe370e}))
 root.add(core);glow(0xff7316,22,.94,root)
 for(let i=1;i<=13;i++)glow(i<5?0xffb437:0xd74b22,13-i*.39,1-i/15,root).position.set(-i*1.37,i*2.66,.2*i)
 scene.add(root);return root
}
export function alien(){
 let root=new T.Group()
 for(let [y,s,c] of [[0,1,0x385370],[.07,.78,0x96b6b9],[.41,.5,0x235c69]]){
  let part=new T.Mesh(new T.SphereGeometry(3.2*s,24,12),new T.MeshStandardMaterial({color:c,metalness:.51,roughness:.3}))
  part.scale.y=y>.4?.56:.22;part.position.y=y;root.add(part)
 }
 let arc=new T.Mesh(new T.TorusGeometry(3.02,.082,8,48),new T.MeshBasicMaterial({color:0xa6ff91}));arc.rotation.x=Math.PI/2;root.add(arc)
 for(let j=0;j<8;j++)glow(0x7aff9d,2,.85,root).position.set(3*cos(j*tau/8),0,3*sin(j*tau/8))
 glow(0x84ff97,6,.75,root).position.y=-.82;scene.add(root);return root
}
export function apparition(){
 let root=new T.Group()
 let robe=new T.Mesh(new T.LatheGeometry([[0,0],[.52,.03],[.29,.51],[.242,1.36],[.31,1.68],[.14,1.81],[.2,2.02],[.16,2.16],[0,2.22]].map(p=>new T.Vector2(...p)),16),new T.MeshBasicMaterial({color:0xacc9c9,transparent:true,opacity:.43,depthWrite:false,side:T.DoubleSide}))
 root.add(robe);glow(0x79e5f1,5,.35,root).position.y=1.3
 for(let s of [-1,1])glow(0xe8ffff,.156,1,root).position.set(s*.056,2.03,-.189)
 scene.add(root);return root
}
export function dispose(group){group.traverse(m=>{if(!m.isSprite)m.geometry?.dispose();m.material?.dispose()});group.removeFromParent()}

// Shared by the local hero and the other players in a room.
export function specialFX(id,origin,end,volume=1){
 const color=heroes[id].color
 if(id===0){
   sfx('air',.48*volume);flashLine(origin,end,color,.31)
   for(let i=0;i<6;i++)ring(end.clone().add(V(0,i*1.25,0)),up,1.35+.12*i,color,.34+.115*i)
 }else if(id===1){
   sfx('fireball',.66*volume)
   for(let i=0;i<4;i++)ring(origin.clone().add(V(0,.38*i-.6,0)),up,16-i,i%2?color:0xffc753,.42+i*.09)
   for(let i=0;i<18;i++){
     const angle=i*tau/18,m=glow(i%2?color:0xffbe50,3,.86)
     m.position.copy(origin)
     fx.push({mesh:m,age:0,life:.62,update(t){
       const d=16*t*(2-t)
       m.position.set(origin.x+d*cos(angle),origin.y+sin(angle*3)*t+1.8*t*t,origin.z+d*sin(angle))
       m.material.opacity=1-t*t
     }})
   }
 }else if(id===2){
   powerFX(id,origin,end,.54,.52*volume)
   const dir=end.clone().sub(origin).normalize()
   for(let i=0;i<5;i++)ring(origin.clone().lerp(end,i/4),dir,1.18,color,.38)
 }else{
   sfx('water',.52*volume)
   for(let i=0;i<7;i++)ring(origin.clone().add(V(0,-.85+i*.31,0)),up,2.7-i*.22,i%2?0xc1faff:color,.38+i*.088)
   ring(origin,up,15,color,.8)
 }
}
