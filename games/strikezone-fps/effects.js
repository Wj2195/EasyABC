// Bounded, local effects. Rendering consumes events once and never changes HP.
export function makeEffects(T,scene,bridge,randomSeed) {
 const rand=randomSeed(4742),between=(a,b)=>a+(b-a)*rand();
 const tau=Math.PI*2,clamp=x=>Math.min(1,Math.max(0,x));
 const V=T.Vector3;
 const fine=new Float32Array(128*128);
 for(let i=0;i<fine.length;i++)fine[i]=rand();
 function noise(x,y){
  const i=Math.floor(x),j=Math.floor(y);
  let u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);
  const a=(i&127),b=(i+1)&127,c=(j&127)*128,d=((j+1)&127)*128;
  return (fine[a+c]*(1-u)+fine[b+c]*u)*(1-v)+(fine[a+d]*(1-u)+fine[b+d]*u)*v;
 }
 // Billboard alpha comes from multi-scale noise. Hot cores cool to soot
 // independently of each cloud's expansion and velocity.
 function makeMap(kind){
  const canvas=document.createElement('canvas'),w=canvas.width=canvas.height=192;
  const c=canvas.getContext('2d'),pixels=c.createImageData(w,w),p=pixels.data;
  for(let j=0;j<w;j++)for(let i=0;i<w;i++){
   const x=2*i/w-1,y=2*j/w-1,d=Math.hypot(x,y),idx=4*(j*w+i);
   if(d>=1)continue;
   let f=0;
   for(let k=0;k<6;k++){
    const scale=2.45*(1<<k);
    f+=noise(x*scale+19.3,y*scale+3.9)*(.51/(1<<k));
   }
   const wisp=clamp((.87-d+(f-.5)*1.45)*1.83)*clamp((1-d)*5);
   let r=255,g=255,b=255,a=wisp;
   if(kind==='soot'){
    r=g=b=66+178*f-42*y;a=wisp*clamp(f*1.27);
   }else if(kind==='glow'){
    a=(1-d)**3;
   }else if(kind==='fire'){
    const hot=clamp(f*2.1-d*.78);
    r=254;g=40+201*hot*hot;b=4+163*hot**4;a=wisp*clamp((1-d)*1.9);
   }else if(kind==='mark'){
    r=31;g=25;b=20;
    a=clamp((.73-d+(f-.5)*.95)*2.8)*clamp((1-d)*5);
   }else if(kind==='chip'){
    const l=d+(f-.5)*.25;
    r=g=b=l<.22?15:l<.35?175+65*y:85;
    a=clamp((.54-l)*4.1)*(l<.34?1:.52);
   }
   p[idx]=r;p[idx+1]=g;p[idx+2]=b;p[idx+3]=255*a;
  }
  c.putImageData(pixels,0,0);const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;return tex;
 }
 const maps={};
 for(const name of ['soot','glow','fire','mark','chip'])maps[name]=makeMap(name);
 const sparks=[],clouds=[],marks=[];
 let fast=false;
 const flash=new T.PointLight(0xff7029,0,10,2);scene.add(flash);
 const plane=new T.PlaneGeometry(1,1);
 const holder=new T.Object3D(),white=new T.Color(),normal=new V(),front=new V(0,0,1);
 const fragments=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({toneMapped:false}),220);
 fragments.frustumCulled=false;fragments.count=0;scene.add(fragments);
 const pool=[],decals=[];
 for(let i=0;i<100;i++){
  const sprite=new T.Sprite(new T.SpriteMaterial({depthWrite:false,transparent:true,toneMapped:false}));
  sprite.visible=false;scene.add(sprite);pool.push(sprite);
 }
 for(let i=0;i<54;i++){
  const mesh=new T.Mesh(plane,new T.MeshBasicMaterial({transparent:true,depthWrite:false,
   polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,toneMapped:false}));
  mesh.visible=false;mesh.renderOrder=1;scene.add(mesh);decals.push(mesh);
 }
 let lightTime=0;
 function puff(kind,x,y,z,vx,vy,vz,diameter,grow,ttl,tint,opacity,delay=0) {
  if(!pool.length)pool.push(clouds.shift().mesh);
  const mesh=pool.pop(),mat=mesh.material;
  mat.map=maps[kind];mat.color.setHex(tint);mat.rotation=rand()*tau;
  mat.blending=kind==='soot'?T.NormalBlending:T.AdditiveBlending;
  mesh.renderOrder=kind==='soot'?3:4;mesh.visible=false;
  mesh.position.set(x,y,z);
  clouds.push({mesh,kind,age:-delay,ttl,diameter,grow,opacity,vx,vy,vz,spin:between(-1.25,1.25)});
 }
 function stamp(e,size,large=false){
  if(!e.nx&&!e.ny&&!e.nz)return;
  if(!decals.length)decals.push(marks.shift().mesh);
  const mesh=decals.pop(),mat=mesh.material;
  mat.map=large?maps.mark:maps.chip;
  const lift=e.ny===1&&e.y<.11?.048:.014;
  normal.set(e.nx,e.ny,e.nz).normalize();
  mesh.quaternion.setFromUnitVectors(front,normal);
  mesh.rotateZ(rand()*tau);mesh.scale.set(size,size*between(.79,1.1),1);
  mesh.position.set(e.x,e.y,e.z).addScaledVector(normal,lift);
  mesh.visible=true;mat.opacity=.93;
  marks.push({mesh,age:0,ttl:large?20:12});
 }
 function debris(e,count,hot,color,v,life){
  for(let i=0;i<count;i++){
   if(sparks.length===220)sparks.shift();
   const a=rand()*tau,k=between(.22,1)*v;
   const vx=(Math.sin(a)+e.nx*.95)*k,vz=(Math.cos(a)+e.nz*.95)*k;
   const vy=(between(-.23,1.06)+e.ny*.8)*k;
   const ttl=life*between(.46,1.23);
   const speed=Math.hypot(vx,vy,vz)||1;
   const hit=bridge.trace(e,{x:vx/speed,y:vy/speed,z:vz/speed},ttl*speed);
   sparks.push({x:e.x,y:e.y,z:e.z,vx,vy,vz,age:0,ttl:hit.material>=0&&hit.ny!==1?
    Math.min(ttl,hit.distance/speed):ttl,hot,color,size:hot?between(.008,.021):between(.012,.049)});
  }
 }
 function detonate(e){
  const {x,y,z}=e;
  const cx=x+.2*e.nx,cy=y+.1*e.ny,cz=z+.2*e.nz;
  flash.position.set(x+e.nx*.74,y+e.ny*.74,z+e.nz*.74);
  lightTime=.29;
  stamp(e,3.25,true);
  puff('glow',cx,cy,cz,0,0,0,5.1,3.9,.22,0xffaf56,1.5);
  puff('glow',cx,cy,cz,0,0,0,2.75,.7,.17,0x99faff,2.8);
  for(let i=0;i<(fast?5:10);i++){
   const a=rand()*tau,d=rand()*.68,dx=Math.sin(a)*d,dz=Math.cos(a)*d;
   const xx=cx+dx,yy=cy+rand()*.38,zz=cz+dz;
   const visible=bridge.clear(e,xx,yy,zz);if(!visible)continue;
   puff('fire',xx,yy,zz,dx*3.85,between(1,4.8),dz*3.85,.43,between(1.4,3.1),between(.31,.58),0xffffff,1.12,rand()*.056);
   puff('soot',xx,yy,zz,dx*2.6+.3,between(1.6,4.1),dz*2.6,.63,between(2.3,4.3),between(1.68,3.16),
    i%2?0x605752:0x998975,.85,between(.08,.2));
  }
  // Pressure kicks up a ring of dust only near ground. Its travel is
  // limited by the same structures that occlude the NOVA damage.
  if(y<3.25){
   const count=fast?8:17;
   for(let k=0;k<count;k++){
    const a=k*tau/count,dx=Math.cos(a),dz=Math.sin(a);
    const src={x,y:.19,z};if(!bridge.clear(e,x,.19,z))continue;
    const stop=bridge.trace(src,{x:dx,y:0,z:dz},5.4).distance;
    const speed=Math.min(11,stop*2.35);
    if(speed<.39)continue;
    puff('soot',x,.17,z,dx*speed,between(.15,1),dz*speed,.24,between(1.9,3),.94,0xe3c39a,.65,.048);
   }
  }
  const pos={...e,x:cx,y:cy,z:cz};
  debris(pos,fast?19:48,true,0xffbc4b,11,.84);
  debris(pos,fast?9:24,false,0x53493e,7,1.12);
 }
 function strike(e){
  const metal=e.type==='metal',shield=e.type==='shield',armor=e.type==='armor',wood=e.type==='wood';
  const {nx,ny,nz}=e,x=e.x+.055*nx,y=e.y+.055*ny,z=e.z+.055*nz;
  if(!shield&&!armor)stamp(e,wood?.31:.224);
  if(metal||shield){
   puff('glow',x,y,z,0,0,0,shield?1.5:.61,.3,.15,shield?0x47dcff:0xffbe6b,1.35);
   debris({...e,x,y,z},fast?5:10,true,shield?0x5bdfff:0xffc672,5.8,.35);
  }else if(!armor)debris({...e,x,y,z},fast?3:6,false,wood?0xb2814c:0x796f63,2.6,.49);
  if(!shield)for(let i=0;i<(fast||armor?1:3);i++){
   puff('soot',x,y,z,nx*.58+between(-.55,.55),ny*.41+rand()*.87,nz*.58+between(-.55,.55),
    .08,armor?.44:between(.44,.93),armor?.3:between(.36,.78),
    wood?0xf3c38a:armor?0xc0ad90:metal?0xa6b1ba:0xe4d6c4,armor?.48:.76);
  }
 }
 function clear(){
  for(const p of clouds){p.mesh.visible=false;pool.push(p.mesh);}
  for(const p of marks){p.mesh.visible=false;decals.push(p.mesh);}
  clouds.length=marks.length=sparks.length=fragments.count=lightTime=flash.intensity=0;
 }
 window.addEventListener('strike-zone-clear-effects',clear);
 const vel=new V(),Y=new V(0,1,0);
 function update(dt,cam,quality){
  fast=quality==='performance';
  const events=bridge.events();
  let quota=fast?5:14;
  for(const e of events){
   const dist=cam.distanceToSquared(e);
   if(e.type==='blast')detonate(e);
   else if(dist<(fast?580:1850)&&quota-->0)strike(e);
  }
  lightTime=Math.max(0,lightTime-dt);
  flash.intensity=92*(lightTime/.29)**2;
  for(let i=marks.length-1;i>=0;i--){
   const p=marks[i];p.age+=dt;
   p.mesh.material.opacity=.93*clamp((p.ttl-p.age)*.58);
   if(p.age>=p.ttl){p.mesh.visible=false;decals.push(p.mesh);marks.splice(i,1);}
  }
  for(let i=clouds.length-1;i>=0;i--){
   const p=clouds[i],m=p.mesh;p.age+=dt;
   if(p.age<0)continue;
   if(p.age>=p.ttl){m.visible=false;pool.push(m);clouds.splice(i,1);continue;}
   m.visible=true;
   const t=p.age/p.ttl,drag=Math.exp(-dt*2.2),soot=p.kind==='soot';
   p.vx*=drag;p.vz*=drag;p.vy*=Math.exp(-dt*1.56);
   m.position.x+=p.vx*dt;m.position.z+=p.vz*dt;m.position.y+=(p.vy+(soot?.20:0))*dt;
   const size=p.diameter+p.grow*(1-(1-t)**2);
   m.scale.set(size,size*(soot?.92:1),1);
   m.material.rotation+=dt*p.spin;
   const near=clamp((m.position.distanceTo(cam)-.16)*1.4);
   m.material.opacity=p.opacity*(soot?clamp(t*10)*(1-t)**1.35:(1-t)**1.6)*near;
  }
  let count=0;
  for(let i=sparks.length-1;i>=0;i--){
   const p=sparks[i];p.age+=dt;
   if(p.age>=p.ttl){sparks.splice(i,1);continue;}
   p.vy-=11.4*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
   if(p.y<.067){
    p.y=.067;p.vy=Math.abs(p.vy)*.32;p.vx*=.48;p.vz*=.48;
   }
   const fade=1-p.age/p.ttl;
   holder.position.set(p.x,p.y,p.z);
   if(p.hot){
    vel.set(p.vx,p.vy,p.vz);
    holder.scale.set(p.size,.02+Math.min(.27,vel.length()*.027)*fade,p.size);
    holder.quaternion.setFromUnitVectors(Y,vel.normalize());
   }else{
    holder.rotation.set(p.age*17,p.age*14,i);holder.scale.set(p.size,p.size*1.6,p.size*.75);
   }
   holder.updateMatrix();fragments.setMatrixAt(count,holder.matrix);
   fragments.setColorAt(count++,white.setHex(p.color).multiplyScalar(p.hot?.3+1.8*fade:fade+.23));
  }
  fragments.count=count;
  if(count){fragments.instanceMatrix.needsUpdate=true;fragments.instanceColor.needsUpdate=true;}
 }
 return {update,maps};
}
