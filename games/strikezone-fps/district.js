// Operation Meridian — lighting, surface finish and architecture.
export function buildDistrict(T,scene,gunScene,renderer,bridge,randomSeed) {
 const maxAnisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 const rng=randomSeed(148);
 function canvas(w,h=w){
  const el=document.createElement('canvas');el.width=w;el.height=h;
  return el.getContext('2d');
 }
 const loader=new T.TextureLoader();
 const sky=new T.Mesh(new T.SphereGeometry(265,64,32),new T.MeshBasicMaterial({
  color:0xb9b3ad,side:T.BackSide,depthWrite:false,fog:false,toneMapped:false
 }));
 sky.rotation.y=Math.atan2(-.81,-.585);sky.frustumCulled=false;
 sky.renderOrder=8;scene.add(sky);
 loader.load('./assets/horizon.webp',texture=>{
  texture.colorSpace=T.SRGBColorSpace;
  sky.material.map=texture;sky.material.color.set(0xffffff);sky.material.needsUpdate=true;
  // The same skyline lights brushed steel in the world and in the foreground.
  const c=canvas(512,256);c.drawImage(texture.image,0,0,512,256);
  const env=new T.CanvasTexture(c.canvas);
  env.mapping=T.EquirectangularReflectionMapping;env.colorSpace=T.SRGBColorSpace;
  scene.environment=gunScene.environment=env;
 });
 const finish={},listeners={};
 for(const key of ['apron','shuttering','bitumen','steel']){
  listeners[key]=[];
  loader.load('./assets/'+key+'.webp',texture=>{
   texture.colorSpace=T.SRGBColorSpace;
   texture.wrapS=texture.wrapT=T.MirroredRepeatWrapping;
   texture.anisotropy=maxAnisotropy;
   finish[key]=texture;
   for(const run of listeners[key])run(texture);
   listeners[key].length=0;
  });
 }
 // A world-space occlusion atlas for wall footings and ground. Draw out from
 // the actual collider edges, keeping doorways and passage floors brighter.
 const ao=canvas(1024);
 ao.fillStyle='#fff';ao.fillRect(0,0,1024,1024);
 ao.setTransform(8,0,0,6,512,512);
 const shapes=bridge.obstacles();
 for(const [r,alpha] of [[1.3,.065],[.9,.075],[.59,.085],[.39,.095],[.245,.14],[.115,.22],[.058,.38]]){
  ao.fillStyle='rgba(14,14,14,'+alpha+')';
  for(const b of shapes){
   ao.beginPath();ao.roundRect(b.x-r,b.z-r,b.X-b.x+2*r,b.Z-b.z+2*r,r);
   ao.fill();
  }
 }
 const occlusion=new T.CanvasTexture(ao.canvas);occlusion.channel=1;
 occlusion.anisotropy=4;
 const palette={
  0:['bitumen',0xbeb5a8],1:['shuttering',0xffe2bd],2:['shuttering',0xffedce],
  3:['steel',0x8299a4],9:['steel',0x667689],21:['steel',0xb2c3c6],
  23:['bitumen',0xe6ddd1],26:['apron',0xfff3d8],28:['apron',0xa28169],
  31:['steel',0x879699],32:['shuttering',0xf0e3cf],33:['steel',0x9ca489],
  36:['shuttering',0xe8a274],37:['steel',0x757c81],38:['steel',0xda7250],
  39:['apron',0xe2dcd1],40:['steel',0x6caaa5]
 };
 function weather(id,m){
  if(palette[id]){
   const [key,tint]=palette[id],metal=key==='steel';
   const install=texture=>{
    m.color.setHex(tint);m.map=texture;
    m.bumpMap=texture;m.bumpScale=metal?.014:key==='bitumen'?.036:.024;
    m.metalness=metal?.36:.025;
    m.roughness=metal?.47:key==='apron'?.66:.9;
    m.needsUpdate=true;
   };
   if(finish[key])install(finish[key]);else listeners[key].push(install);
  }
  if(id===25||id===35){m.color.setHex(0x487388);m.metalness=.47;m.roughness=.22;}
  if(id===29)m.color.setHex(0xa97b52);
  m.envMapIntensity=.52;
  return m;
 }
 function shadeGeometry(geo,mat,id){
  const p=geo.attributes.position,n=geo.attributes.normal;
  const values=new Float32Array(p.count*3),uv=new Float32Array(p.count*2);
  const lit=[15,18,19,24,34].includes(id);
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   const wall=Math.abs(n.getY(i))<.4;
   const edge=wall?.57+.43*Math.min(1,Math.max(0,y)/2.2):1;
   const tint=lit?1:edge*(.95+.045*Math.sin(x*.79+z*.42));
   values[i*3]=tint;values[i*3+1]=tint;values[i*3+2]=tint;
   uv[i*2]=(x+n.getX(i)*.5)/128+.5;
   uv[i*2+1]=.5-(z+n.getZ(i)*.5)*6/1024;
  }
  geo.setAttribute('color',new T.BufferAttribute(values,3));
  geo.setAttribute('uv1',new T.BufferAttribute(uv,2));
  mat.vertexColors=true;
  if(!lit){mat.aoMap=occlusion;mat.aoMapIntensity=.83;}
 }
 // Group the hundreds of small metalwork pieces into one instanced draw.
 const pieces=[],tf=new T.Object3D(),axis=new T.Vector3(0,1,0);
 function block(x,y,z,w,h,d,color,rotation=0){
  tf.position.set(x,y,z);tf.scale.set(w,h,d);tf.rotation.set(0,rotation,0);
  tf.updateMatrix();pieces.push([tf.matrix.clone(),color]);
 }
 function beam(a,b,size,color){
  const v=new T.Vector3(...b).sub(new T.Vector3(...a));
  tf.position.set(...a).addScaledVector(v,.5);tf.scale.set(size,v.length(),size);
  tf.quaternion.setFromUnitVectors(axis,v.normalize());
  tf.updateMatrix();pieces.push([tf.matrix.clone(),color]);
 }
 function wire(a,b,sag,r=.033){
  let prev=a;
  for(let j=1;j<=12;j++){
   const p=j/12,next=a.map((s,i)=>s+(b[i]-s)*p-(i===1?Math.sin(Math.PI*p)*sag:0));
   beam(prev,next,r,0x171f23);prev=next;
  }
 }
 function plate(c,w,h,x,y,z,yaw,lit=false){
  const map=new T.CanvasTexture(c.canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const geo=new T.PlaneGeometry(w,h);
  const mat=lit?new T.MeshBasicMaterial({map}):new T.MeshStandardMaterial({map,roughness:.82});
  const item=new T.Mesh(geo,mat);item.position.set(x,y,z);item.rotation.y=yaw;
  item.receiveShadow=!lit;scene.add(item);return item;
 }
 function hazard(ctx,w,h){
  ctx.fillStyle='#241f17';ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#dda63d';
  for(let x=-h;x<w;x+=70){
   ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+33,0);
   ctx.lineTo(x+33+h*.62,h);ctx.lineTo(x+h*.62,h);ctx.fill();
  }
 }
 const steel=0x464e50,iron=0x292d2e,ochre=0xad6e35;
 for(const s of [-1,1]){
  const z=s*60,yaw=s<0?Math.PI:0,tint=s<0?'#287b9d':'#a23926';
  for(const x of [-11,0,11]){
   for(const dir of [-1,1]){
    const u=x+dir*2.74;
    block(u,2.18,z,.31,4.36,1.03,steel);
    block(u,.61,z,.48,1.22,1.14,iron);
    block(u,2.67,z+s*.54,.14,2.68,.08,ochre);
    for(let k=0;k<4;k++)block(u,.18+k*.28,z+s*.59,.4,.105,.06,0xdca43d);
    beam([u,3.1,z],[u-dir*.88,4.18,z],.13,steel);
   }
   block(x,4.19,z,5.95,.98,1.08,iron);
   block(x,4.78,z,6.27,.18,1.68,steel);
   block(x,3.67,z,5.34,.1,1.29,steel);
   const c=canvas(1024,192);
   c.fillStyle='#202c32';c.fillRect(0,0,1024,192);
   c.fillStyle=tint;c.fillRect(0,0,206,192);
   c.fillStyle='#f2ebd8';c.font='bold 112px Arial';c.textAlign='center';
   c.fillText((s<0?'N':'S')+(2+Math.round(s*x/11)),103,137);
   c.font='bold 68px Arial';c.fillText(x===0?'CHECKPOINT':s*x<0?'WEST DEPOT':'EAST YARD',558,115);
   c.font='bold 111px Arial';c.fillText('↑',923,130);
   c.fillRect(214,174,804,5);
   for(let j=0;j<3200;j++){
    c.fillStyle=rng()>.28?'#111c2440':'#ddd6bc22';c.fillRect(rng()*1024,rng()*192,1+rng()*6,rng()*4);
   }
   plate(c,5.29,.93,x,4.19,z+s*.55,yaw,true);
   const v=canvas(512,56);hazard(v,512,56);plate(v,1.88,.2,x,3.56,z+s*.62,yaw);
  }
  for(const u of [-1,1]){
   const x=16.55*u;
   for(const k of [62,69,76,81]){
    block(x,2.28,k*s,.32,4.56,.38,steel);
    block(x-u*.22,1.07,k*s,.18,2.14,.61,iron);
   }
   for(const k of [3.15,3.4])block(x-u*.1,k,71*s,.14,.14,20.5,steel);
   for(const k of [0,1]){
    block(u*12,6.15,62.5*s,.12,3.1,.12,steel);
    block(u*12,7.55,62.5*s,1.42,.12,.15,steel);
    wire([u*(12+k*.5),7.5,62.5*s],[u*(14+k*.25),7,47*s],1.26+k*.28);
    block(u*(14+k*.25),3.5,s*47,.09,7,.09,steel);
   }
   const c=canvas(512,420);
   c.fillStyle=tint;c.fillRect(0,0,512,420);
   c.fillStyle='#f3eedb';c.font='bold 60px Arial';c.textAlign='center';c.fillText('SECTOR',256,93);
   c.font='bold 260px Arial';c.fillText(s<0?'01':'03',256,338);c.fillRect(37,367,438,10);
   plate(c,2.93,2.46,5.48*u,2,z+s*.33,yaw);
   for(const off of [-1,1])block(5.48*u+off*1.88,1.88,z+s*.35,.095,3.75,.15,steel);
  }
  wire([-12,7.5,62.5*s],[12,7.5,62.5*s],1.82);
  wire([-12,7.44,62.5*s],[12,7.44,62.5*s],1.5);
  // Elevated maintenance walkways define the skyline above each spawn.
  for(const x of [-24,24]){
   block(x,8.3,s*48,8,.38,3,steel);
   for(const dx of [-3.2,3.2])block(x+dx,4.16,s*48,.32,8.32,.38,iron);
   for(let i=-4;i<=4;i++)block(x+i,9,s*49.42,.046,1.23,.046,steel);
   for(const h of [8.94,9.62])block(x,h,s*49.42,8.08,.062,.052,ochre);
  }
 }
 // A skyline with physical parallax sits outside the map perimeter.
 const facade=canvas(256,512);
 facade.fillStyle='#917f69';facade.fillRect(0,0,256,512);
 for(let y=0;y<512;y+=32){
  facade.fillStyle='#3b3834';facade.fillRect(0,y,256,3);
  for(let x=0;x<256;x+=32){
   facade.fillStyle=rng()<.1?'#ad9c79':rng()<.42?'#394148':'#242c30';
   facade.fillRect(x+5,y+6,23,18);
   facade.fillStyle='#6c675c';facade.fillRect(x+15,y+6,2,18);
  }
 }
 const cladding=new T.CanvasTexture(facade.canvas);cladding.colorSpace=T.SRGBColorSpace;
 const towers=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial({map:cladding}),64);
 for(let i=0;i<64;i++){
  const a=i*2.4,x=Math.sin(a)*(77+rng()*43),z=Math.cos(a)*(106+rng()*39);
  const height=12+rng()**2*32,width=9+12*rng();
  tf.position.set(x,height*.5-1,z);tf.scale.set(width,height,9+rng()*8);
  tf.rotation.set(0,Math.round(a*3)*.1,0);tf.updateMatrix();towers.setMatrixAt(i,tf.matrix);
  block(x,height-.8,z,width+.6,.36,15,steel);
  block(x+1,height,z,width*.46,2.3,6,0x7b7770);
  if(rng()>.45)block(x-2,height+2.4,z,.14,7,.14,iron);
 }
 scene.add(towers);
 for(const [x,z,h] of [[47,76,31],[-51,79,23],[58,-61,33],[-68,-36,24]]){
  for(const k of [-1,1])block(x+k*1.22,h/2,z,.26,h,.26,ochre);
  for(let k=0;k<10;k++)beam([x+(k%2?1:-1)*1.22,k*h/10,z],[x-(k%2?1:-1)*1.22,(k+1)*h/10,z],.16,steel);
  block(x-7,h,z,37,.62,1.72,ochre);block(x+8,h-1,z,4,2.1,2.6,iron);
  block(x-2.4,h-1,z,2.1,2.8,2.4,steel);
  for(const k of [-23,-14,9])beam([x,h+5.8,z],[x+k,h,z],.114,iron);
  block(x,h+2.8,z,.35,5.8,.51,ochre);
  block(x-18,h-5,z,.09,10,.09,iron);block(x-18,h-10,z,.51,.82,.42,ochre);
 }
 // Loose material near existing walls, always below the movement plane.
 for(let i=0;i<880;i++){
  const b=shapes[Math.floor(rng()*shapes.length)],x=b.x+rng()*(b.X-b.x),z=(rng()<.5?b.z-.2:b.Z+.2)+(rng()-.5)*.64;
  const size=.026+rng()**3*.19;
  block(x,.045,z,size,.014+rng()*.035,size*.56,[0x786a55,0x464342,0x5b5346,0xb5a58d][i%4],rng()*Math.PI);
 }
 const kit=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.79,metalness:.12}),pieces.length);
 pieces.forEach(([matrix,color],i)=>{kit.setMatrixAt(i,matrix);kit.setColorAt(i,new T.Color(color));});
 kit.castShadow=true;kit.receiveShadow=true;scene.add(kit);
 // Contact shadows track animated feet even on the performance preset.
 const c=canvas(96),g=c.createRadialGradient(48,48,0,48,48,48);
 g.addColorStop(0,'#0d0c0ade');g.addColorStop(.32,'#100e0b81');g.addColorStop(1,'#100d0800');
 c.fillStyle=g;c.fillRect(0,0,96,96);
 const feet=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({
  map:new T.CanvasTexture(c.canvas),transparent:true,depthWrite:false,toneMapped:false,opacity:.84
 }),70);
 feet.frustumCulled=false;feet.renderOrder=1;scene.add(feet);
 function ground(actors,monsters){
  let i=0;
  for(const set of [actors,monsters])for(const b of set){
   if(i>=70)break;
   const size=(b.boss?3.8:b.downed?1.65:1.25)/(1+(b.airHeight||0)*.68);
   tf.position.set(b.x,.074,b.z);tf.rotation.set(-Math.PI/2,0,0);tf.scale.set(size,.71*size,1);
   tf.updateMatrix();feet.setMatrixAt(i++,tf.matrix);
  }
  feet.count=i;feet.instanceMatrix.needsUpdate=true;
 }
 return {sky,weather,shadeGeometry,ground};
}
