/* STRIKEZONE FPS v4.0 · Operation Meridian */
import {buildDistrict} from './district.js?v=4.0.1-test3';
import {makeEffects} from './effects.js?v=4.0.1-test3';
const bridge = window.StrikeZoneRenderBridge;
const status = document.getElementById('rendererState');
const tag = document.getElementById('gfxTag');
const updateStatus=(s)=>{if(status)status.textContent=s;};
const updateTag=(s)=>{if(tag){tag.textContent=s+(s.startsWith('ENHANCED WEBGL2')?' · PRESS G TO CHANGE':'');tag.dataset.rendererLabel=s;}};

if (!bridge) {
  updateStatus('Graphics bridge unavailable — classic renderer active');
} else {
  let webgl2=false;
  try {const probe=document.createElement('canvas');const g=probe.getContext('webgl2',{powerPreference:'high-performance',antialias:true});webgl2=!!g;g?.getExtension('WEBGL_lose_context')?.loseContext();} catch (_) {}
  if (!webgl2) {
    updateStatus('SOFTWARE MODE · Enable graphics acceleration in Chrome Settings → System for GPU quality');
    updateTag('SOFTWARE GRAPHICS · GPU UNAVAILABLE');
    document.querySelectorAll('#qualityBtns button').forEach(btn=>{btn.disabled=true;btn.title='This PC/browser has WebGL2 disabled; enable graphics acceleration to use HIGH/ULTRA GPU graphics';});
  } else {
    try {
      let THREE;
      try {THREE=await import('https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js');}
      catch (_) {THREE=await import('https://unpkg.com/three@0.160.1/build/three.module.js');}
      await startModernRenderer(THREE);
    } catch (e) {
      console.warn('STRIKEZONE: enhanced renderer failed. Retaining working classic renderer.',e);
      window.__strike3DActive=false;
      updateStatus('Classic WebGL active · GPU engine module unavailable');
      updateTag('CLASSIC WEBGL · SAFE FALLBACK');
      document.querySelectorAll('#qualityBtns button').forEach(btn=>{btn.disabled=true;btn.title='Enhanced engine unavailable; classic renderer is running';});
    }
  }
}

async function startModernRenderer(THREE){
  const parent=document.body;
  const renderer=new THREE.WebGLRenderer({alpha:false,antialias:false,powerPreference:'high-performance',precision:'highp'});
  renderer.domElement.id='modernCanvas';
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.17;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  renderer.setClearColor(0x708d9f,1);
  parent.insertBefore(renderer.domElement, document.getElementById('gfxTag'));
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0x88aab7);
  scene.fog=new THREE.FogExp2(0xcbb8a0,.0122);
  const camera=new THREE.PerspectiveCamera(77,innerWidth/innerHeight,.055,330);
  const gunScene=new THREE.Scene();
  const gunCam=new THREE.PerspectiveCamera(69,innerWidth/innerHeight,.045,15);
  gunCam.position.set(0,0,0);
  gunCam.rotation.set(0,0,0);
  gunScene.add(new THREE.AmbientLight(0xc7dded,.84));
  const gunKey=new THREE.DirectionalLight(0xffe3bd,2.72);gunKey.position.set(-2,4,4);gunScene.add(gunKey);
  // Soft blue opposing fill light reveals receiver edges, scope and grips without flattening the metal.
  const gunFill=new THREE.DirectionalLight(0x9fc2de,1.44);gunFill.position.set(3,1,2);gunScene.add(gunFill);
  const hemi=new THREE.HemisphereLight(0xc7defe,0x987153,1.57);scene.add(hemi);
  const sun=new THREE.DirectionalLight(0xffd0a1,3.59);
  sun.position.set(-91,85,126);sun.target.position.set(0,0,0);sun.castShadow=true;
  sun.shadow.camera.left=-90;sun.shadow.camera.right=90;sun.shadow.camera.top=68;sun.shadow.camera.bottom=-68;
  sun.shadow.camera.near=.8;sun.shadow.camera.far=310;sun.shadow.bias=-.00019;sun.shadow.normalBias=.051;
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun,sun.target);
  const rim=new THREE.DirectionalLight(0x93bed6,.53);rim.position.set(48,26,-45);scene.add(rim);

  // Keep cached procedural materials until each high-detail map is available.
  function randomSeed(id){let seed=(15485863 + id*32452843)>>>0;return ()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967295;};}
  const district=buildDistrict(THREE,scene,gunScene,renderer,bridge,randomSeed);
  const effects=makeEffects(THREE,scene,bridge,randomSeed);
  const idPalette=bridge.materials();
  const neutral=(idPalette||[]).map(rgb=>new THREE.Color(`rgb(${rgb.map(v=>Math.max(0,Math.min(255,v))).join(',')})`));
  const mats=new Map();
  const matFor=(id)=>{
    id=Math.max(0,Math.min(neutral.length-1,id));
    if(mats.has(id))return mats.get(id);
    const rng=randomSeed(id);
    const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const c=canvas.getContext('2d');
    const stone=[0,1,2,23,26,28,32,36,39].includes(id),wood=[4,7,14].includes(id),metal=[3,8,9,20,21,25,31,33,37,38].includes(id);
    const glass=[10,25,35,40].includes(id),light=[15,18,19,24,34].includes(id);
    const masonryColor=stone?'#bfc0ae':wood?'#d2c19b':metal?'#b7c4ce':glass?'#accbd5':'#f0ede0';
    c.fillStyle=masonryColor;c.fillRect(0,0,256,256);
    if(stone){
      for(let row=0;row<8;row++)for(let col=-1;col<7;col++){
        const x=col*46+(row%2?23:0),y=row*34;
        c.fillStyle=`rgba(16,28,40,${(.19+rng()*.11).toFixed(3)})`;c.fillRect(x,y,45,2.1);c.fillRect(x,y,2.2,34);
        c.fillStyle=`rgba(255,255,240,${(.09+rng()*.09).toFixed(3)})`;c.fillRect(x+3,y+4,40,1.2);
        c.fillStyle=`rgba(48,50,53,${(.035+rng()*.05).toFixed(3)})`;c.fillRect(x+6,y+10,10+rng()*26,2+rng()*7);
      }
    }else if(wood){
      for(let y=0;y<=256;y+=30){c.fillStyle='rgba(36,26,17,.39)';c.fillRect(0,y,256,3);c.fillStyle='rgba(255,234,181,.24)';c.fillRect(0,y+5,256,2)}
      for(let j=0;j<50;j++){c.fillStyle='rgba(63,38,13,.11)';c.fillRect(rng()*256,rng()*256,rng()*160,1+rng()*3);}
    }else if(metal){
      for(let y=0;y<=256;y+=34){c.fillStyle='rgba(11,25,40,.36)';c.fillRect(0,y,256,2);c.fillStyle='rgba(252,255,255,.13)';c.fillRect(0,y+4,256,1);}
      for(let x=12;x<256;x+=36)for(let y=10;y<256;y+=34){c.beginPath();c.arc(x,y,2.3,0,Math.PI*2);c.fillStyle='rgba(11,25,40,.45)';c.fill();}
      if(id===25||id===35){const g=c.createLinearGradient(0,0,256,256);g.addColorStop(0,'#345e74');g.addColorStop(.48,'#6ca2ba');g.addColorStop(1,'#1f374f');c.fillStyle=g;c.globalAlpha=.78;c.fillRect(0,0,256,256);c.globalAlpha=1;}
    }else if(id===0){
      for(let j=0;j<900;j++){c.fillStyle=rng()>.5?'rgba(81,54,23,.1)':'rgba(255,255,225,.1)';c.fillRect(rng()*256,rng()*256,2+rng()*5,2+rng()*5);}
    }

    // Grime, serial plates, rolling shutter seams and weather staining create
    // a more believable urban material scale than uniformly colored cubes.
    if([31,37,38].includes(id)){
      for(let y=0;y<256;y+=11){
        c.fillStyle='rgba(0,0,0,.19)';c.fillRect(0,y,256,1.4);
        c.fillStyle='rgba(255,255,255,.045)';c.fillRect(0,y+2,256,1);
      }
      for(let j=0;j<23;j++){
        const x=rng()*256,y=rng()*256;
        c.fillStyle=id===38?'rgba(115,39,20,.20)':'rgba(16,24,28,.16)';
        c.fillRect(x,y,3+rng()*21,2+rng()*7);
      }
    }
    if(id===32||id===36){
      for(let j=0;j<180;j++){
        const x=rng()*256,y=rng()*256;
        c.fillStyle='rgba(24,22,20,.08)';c.fillRect(x,y,1+rng()*13,1+rng()*5);
      }
      for(const lineY of [34,92,152,213]){
        c.strokeStyle='rgba(20,33,33,.21)';c.lineWidth=1.5;
        c.beginPath();c.moveTo(0,lineY);c.lineTo(256,lineY+4*rng());c.stroke();
      }
    }
    if(id===39){
      for(let x=0;x<256;x+=38)for(let y=0;y<256;y+=38){
        c.strokeStyle='rgba(43,54,62,.22)';c.lineWidth=2;
        c.strokeRect(x,y,38,38);
      }
    }
    if(id===34){
      c.fillStyle='rgba(17,26,26,.42)';
      for(let x=-256;x<450;x+=48){
        c.save();c.translate(x,0);c.rotate(-.30);c.fillRect(0,-40,13,410);c.restore();
      }
    }
    for(let i=0;i<1350;i++){
      const a=rng();c.fillStyle=a>.52?'rgba(255,255,255,.09)':'rgba(23,31,36,.07)';
      c.fillRect(rng()*256,rng()*256,1+rng()*3,1+rng()*3);
    }
    const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
    map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    const m=new THREE.MeshStandardMaterial({color:neutral[id]||0xc2b2a0,map,roughness:glass?.24:metal?.52:wood?.88:.94,
      metalness:metal?.53:glass?.18:.02,side:THREE.DoubleSide,bumpMap:(stone||wood||metal)?map:null,bumpScale:stone?.036:wood?.025:metal?.016:0,emissive:light?new THREE.Color(neutral[id]||0xffffff):new THREE.Color(0x000000),
      emissiveIntensity:light?.16:0,depthWrite:true});
    district.weather(id,m);mats.set(id,m);return m;
  };
  function grouped(data,{weapon=false,dynamic=false}={}){
    const sets=new Map();
    for(let i=0;i+20<data.length;i+=21){
      // packed original: x,y,z,nx,ny,nz,material, repeated every vertex
      const id=Math.max(0,Math.min((idPalette||[]).length-1,Math.round(data[i+6])));
      let e=sets.get(id);if(!e){e={pos:[],normal:[],uv:[]};sets.set(id,e);}
      for(let j=i;j<i+21;j+=7){const x=data[j],y=data[j+1],z=data[j+2],nx=data[j+3],ny=data[j+4],nz=data[j+5];
        e.pos.push(x,y,weapon?-z:z);e.normal.push(nx,ny,weapon?-nz:nz);
        const u=Math.abs(ny)>.6?x*.21:Math.abs(nx)>.55?z*.21:x*.21;
        const v=Math.abs(ny)>.6?z*.21:y*.24;
        e.uv.push(u,v);
      }
    }
    const meshes=[];
    for(const [id,e] of sets){
      const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(e.pos,3));
      geo.setAttribute('normal',new THREE.Float32BufferAttribute(e.normal,3));
      geo.setAttribute('uv',new THREE.Float32BufferAttribute(e.uv,2));geo.computeBoundingSphere();
      const material=matFor(id);
      if(!dynamic&&!weapon){
        material.side=THREE.FrontSide;
        district.shadeGeometry(geo,material,id);
      }
      const mesh=new THREE.Mesh(geo,material);
      mesh.castShadow=!dynamic&&!weapon&&![0,17,19,20,24,25].includes(id);
      mesh.receiveShadow=!weapon;meshes.push(mesh);
    }
    return meshes;
  }
  const architecture=grouped(bridge.geometry());
  for(const mesh of architecture){
    scene.add(mesh);
    mesh.userData.full=mesh.material;
    mesh.userData.simple=new THREE.MeshLambertMaterial({
      vertexColors:true,side:THREE.FrontSide,aoMap:mesh.material.aoMap,aoMapIntensity:.86
    });
  }
  function setArchitectureQuality(light){
    for(const mesh of architecture){
      const {full,simple}=mesh.userData;
      if(light){
        simple.color.copy(full.color);simple.emissive.copy(full.emissive);
        simple.emissiveIntensity=full.emissiveIntensity;simple.map=full.map;
      }
      mesh.material=light?simple:full;
    }
  }
  const actorGroup=new THREE.Group();scene.add(actorGroup);
  const gunGroup=new THREE.Group();gunScene.add(gunGroup);


  // A small range of high-contrast world details authored as original procedural art.
  const signTex=(label,sub,color)=>{
    const c=document.createElement('canvas');c.width=512;c.height=128;const x=c.getContext('2d');
    x.fillStyle='#1a2427';x.fillRect(0,0,512,128);x.fillStyle=color;x.fillRect(0,0,10,128);x.fillRect(0,0,512,5);
    x.strokeStyle='#7c837b';x.lineWidth=2;x.strokeRect(11,7,490,114);
    x.font='bold 42px Arial';x.fillStyle='#edf7f7';x.fillText(label,26,63);
    x.font='bold 18px Arial';x.fillStyle='#a8ccd9';x.fillText(sub,28,100);
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
  };
  const signs=[
    {label:'BLUE BASE',sub:'NORTH DEPLOYMENT',color:'#39bef2',pos:[0,3.55,-81.65],yaw:0},
    {label:'RED BASE',sub:'SOUTH DEPLOYMENT',color:'#f3744f',pos:[0,3.55,81.65],yaw:Math.PI},
    {label:'NORTH CHECKPOINT',sub:'SECURE CORRIDOR · BLUE APPROACH',color:'#c9bd9e',pos:[0,4.6,-53.42],yaw:Math.PI},
    {label:'ARMORY & STORES',sub:'INDOOR COMBAT · UNIT 09',color:'#c7ad80',pos:[0,4.6,-29.88],yaw:Math.PI},
    {label:'TACTICAL COMMAND',sub:'CONTROL ROOM · UNIT 10',color:'#d7b95e',pos:[0,4.5,-7.88],yaw:Math.PI},
    {label:'MAINTENANCE',sub:'SERVICE WORKSHOP · UNIT 11',color:'#a9bea4',pos:[0,4.6,14.12],yaw:Math.PI},
    {label:'SOUTH CHECKPOINT',sub:'SECURE CORRIDOR · RED APPROACH',color:'#c9bd9e',pos:[0,4.6,37.10],yaw:Math.PI},
  ];
  // Distinct readable signs on the eight buildings (the same signs on both
  // north- and south-facing entrances so players can orient while flanking).
  const buildingNames=[
    ['FREIGHT DEPOT','UNIT 01 · CARGO', '#e3a654'],
    ['COMMS CENTER','UNIT 02 · SIGNALS', '#56b7d8'],
    ['VEHICLE GARAGE','UNIT 03 · MOTORPOOL','#deae59'],
    ['FIELD CLINIC','UNIT 04 · MEDICAL','#50d7c4'],
    ['OPS OFFICES','UNIT 05 · SECURITY','#6da2d2'],
    ['NIGHT MARKET','UNIT 06 · STOREFRONT','#e6a25f'],
    ['BARRACKS','UNIT 07 · LIVING QUARTERS','#91ad79'],
    ['POWER STATION','UNIT 08 · GENERATORS','#e3bd65']
  ];
  let buildingId=0;
  for(const z of [-35,-12,12,35])for(const x of [-24,24]){
    const [label,sub,color]=buildingNames[buildingId++];
    signs.push({label,sub,color,pos:[x,4.52,z-9.15],yaw:Math.PI});
    signs.push({label,sub,color,pos:[x,4.52,z+9.15],yaw:0});
  }
  for(const sign of signs){
    const tex=signTex(sign.label,sign.sub,sign.color);const m=new THREE.MeshBasicMaterial({map:tex,side:THREE.FrontSide,fog:true});
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(3.9,.98),m);
    mesh.position.set(...sign.pos);mesh.rotation.y=sign.yaw;scene.add(mesh);
  }
  // Architectural cues for the five additional enterable interiors.
  // Rounded ductwork, fluorescent strips and true panes add environmental detail.
  const roofMetal=new THREE.MeshStandardMaterial({color:0x53636a,roughness:.51,metalness:.52});
  const fluorescent=new THREE.MeshBasicMaterial({color:0xd7e9d7});
  const glazing=new THREE.MeshPhysicalMaterial({color:0x96c0bf,transparent:true,
      opacity:.15,metalness:.16,roughness:.19,depthWrite:false,side:THREE.DoubleSide});
  const firstFixture=scene.children.length;
  const sectorZ=[-45,-22,0,22,45];
  const sectorLight=new THREE.BoxGeometry(2.3,.11,.33);
  const ductGeo=new THREE.CylinderGeometry(.15,.15,5.1,10);
  const windowGeo=new THREE.PlaneGeometry(1.83,1.47);
  sectorZ.forEach((z,i)=>{
    for(const x of [-7.3,0,7.3]){
      const fixture=new THREE.Mesh(sectorLight,fluorescent);
      fixture.position.set(x,5.20+(i%2)*.65,z+1.25);
      scene.add(fixture);
      const housing=new THREE.Mesh(new THREE.BoxGeometry(2.52,.17,.49),roofMetal);
      housing.position.set(x,5.31+(i%2)*.65,z+1.25);scene.add(housing);
    }
    for(const side of [-1,1]){
      const pipe=new THREE.Mesh(ductGeo,roofMetal);
      pipe.rotation.x=Math.PI/2;
      pipe.position.set(side*9.75,5.33+(i%2)*.65,z);scene.add(pipe);

      const sideSign=signTex(i%2?'RESTRICTED':'TACTICAL ACCESS',
        i%2?'AUTHORIZED PERSONNEL':'SECURE SECTION',i%2?'#e1b97b':'#aed3cb');
      const plaque=new THREE.Mesh(new THREE.PlaneGeometry(2.5,.63),
        new THREE.MeshBasicMaterial({map:sideSign,side:THREE.DoubleSide,fog:false}));
      plaque.position.set(side*11.86,3.90,z);
      plaque.rotation.y=Math.PI/2;scene.add(plaque);
    }
  });

  // Curved ducts, ventilation fans and power hardware break up box silhouettes
  // in the enhanced GPU renderer. All are decorative above walking height.
  const ductMetal=new THREE.MeshStandardMaterial({color:0x56666d,metalness:.72,roughness:.42});
  const darkIron=new THREE.MeshStandardMaterial({color:0x26353f,metalness:.56,roughness:.48});
  const rotorMat=new THREE.MeshStandardMaterial({color:0x9ca6a5,metalness:.56,roughness:.47});
  let roofIndex=0;
  for(const z of [-35,-12,12,35])for(const x of [-24,24]){
    const h=[5.6,5.3,5.8,5.4,5.45,5.15,5.4,5.9][roofIndex],
          sign=roofIndex%2?-1:1;
    const fan=new THREE.Mesh(new THREE.CylinderGeometry(.77,.77,.22,24),darkIron);
    fan.position.set(x+sign*5.65,h+1.13,z-3.5);scene.add(fan);
    const grate=new THREE.Mesh(new THREE.TorusGeometry(.58,.045,8,28),rotorMat);
    grate.position.set(x+sign*5.65,h+1.28,z-3.5);grate.rotation.x=-Math.PI/2;scene.add(grate);
    for(let j=0;j<4;j++){
      const blade=new THREE.Mesh(new THREE.BoxGeometry(.95,.06,.15),rotorMat);
      blade.position.set(x+sign*5.65,h+1.28,z-3.5);
      blade.rotation.y=j*Math.PI/4;scene.add(blade);
    }
    const tubing=new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,3.7,10),ductMetal);
    tubing.position.set(x-sign*5.7,h+1.96,z+3.8);scene.add(tubing);
    const cap=new THREE.Mesh(new THREE.CylinderGeometry(.46,.25,.14,16),darkIron);
    cap.position.set(x-sign*5.7,h+3.84,z+3.8);scene.add(cap);
    roofIndex++;
  }

  // Identical static props share one draw per shape and finish.
  const fixtures=new Map();
  for(const mesh of scene.children.slice(firstFixture)){
    if(!mesh.isMesh||mesh.material.map)continue;
    const key=mesh.material.uuid+mesh.geometry.type+JSON.stringify(mesh.geometry.parameters);
    if(!fixtures.has(key))fixtures.set(key,[]);
    fixtures.get(key).push(mesh);
  }
  for(const parts of fixtures.values()){
    if(parts.length<2)continue;
    const first=parts[0];
    const batch=new THREE.InstancedMesh(first.geometry,first.material,parts.length);
    parts.forEach((item,index)=>{
      item.updateMatrix();batch.setMatrixAt(index,item.matrix);scene.remove(item);
      if(item.geometry!==first.geometry)item.geometry.dispose();
    });
    scene.add(batch);
  }
  fixtures.clear();
  const botHelmets=[];
  const helmetMat=new THREE.MeshStandardMaterial({color:0x314753,roughness:.56,metalness:.14});
  const visorMat=new THREE.MeshStandardMaterial({color:0x131e2b,roughness:.21,metalness:.28});
  for(let i=0;i<10;i++){
    const root=new THREE.Group();const h=new THREE.Mesh(new THREE.SphereGeometry(.32,12,8),helmetMat);h.scale.set(1.15,.80,1);h.position.y=1.8;root.add(h);
    const visor=new THREE.Mesh(new THREE.BoxGeometry(.45,.14,.10),visorMat);visor.position.set(0,1.77,.28);root.add(visor);
    root.visible=false;scene.add(root);botHelmets.push(root);
  }
  // Procedural distance dust. Fully independent of gameplay / hit detection.
  const dustGeo=new THREE.BufferGeometry();const dustPos=[];
  const rng=randomSeed(2026);
  for(let i=0;i<370;i++)dustPos.push((rng()-.5)*99,.3+rng()*7,(rng()-.5)*158);
  dustGeo.setAttribute('position',new THREE.Float32BufferAttribute(dustPos,3));
  const dust=new THREE.Points(dustGeo,new THREE.PointsMaterial({color:0xfbe2ac,map:effects.maps.glow,size:.135,transparent:true,opacity:.39,depthWrite:false}));scene.add(dust);


  // Only permanent architecture casts into the cached light map. Actors
  // receive sunlight and use independent moving contact shadows.
  const permanentCasters=new Set();
  scene.traverse(o=>{if(o.castShadow)permanentCasters.add(o);});
  // Higher-detail muzzle and sight for the existing first-person weapon meshes.
  const gunAccents=new THREE.Group();gunScene.add(gunAccents);
  const accentMetal=new THREE.MeshStandardMaterial({color:0x242e38,metalness:.82,roughness:.25});
  const accentRubber=new THREE.MeshStandardMaterial({color:0x10151a,metalness:.18,roughness:.82});
  const accentLens=new THREE.MeshStandardMaterial({color:0x1c8f9d,emissive:0x17616b,emissiveIntensity:.24,metalness:.42,roughness:.14});
  function gunPart(w,h,d,x,y,z,mat){
    const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    o.position.set(x,y,z);gunAccents.add(o);return o;
  }
  gunPart(.21,.12,.39,.40,-.18,-.72,accentMetal);
  gunPart(.28,.15,.31,.40,-.18,-.91,accentRubber);
  gunPart(.055,.035,.55,.40,-.04,-1.00,accentMetal);
  gunPart(.05,.05,.08,.40,-.01,-1.38,accentLens);
  gunPart(.08,.18,.22,.53,-.35,-.83,accentRubber);
  const muzzleGlow=new THREE.PointLight(0xffb55d,0,2.3,2);muzzleGlow.position.set(.4,-.24,-1.57);gunScene.add(muzzleGlow);
  // Soldier silhouettes gain rounded helmets, armor plates, pouches and team patches.
  const armorBlue=new THREE.MeshStandardMaterial({color:0x2c6a90,metalness:.18,roughness:.72});
  const armorRed=new THREE.MeshStandardMaterial({color:0xa54837,metalness:.15,roughness:.76});
  const armorDark=new THREE.MeshStandardMaterial({color:0x2a3239,metalness:.19,roughness:.79});
  const teamPatches=[];
  for(const root of botHelmets){
    const plate=(w,h,d,x,y,z,mat)=>{
      const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);m.castShadow=true;root.add(m);return m;
    };
    plate(.59,.43,.16,0,1.20,.27,armorDark);
    plate(.44,.52,.20,0,1.23,-.31,armorDark);
    for(const k of [-1,1]){
      plate(.22,.17,.31,k*.52,1.37,.04,armorDark);
      plate(.17,.22,.15,k*.20,.53,.16,armorDark);
      plate(.20,.31,.17,k*.37,1.03,.30,armorDark);
    }
    plate(.36,.11,.24,0,1.83,.12,armorDark);
    plate(.42,.10,.08,0,1.75,.36,accentLens);
    teamPatches.push(plate(.46,.15,.045,0,1.27,.38,armorBlue));
  }

  const floorSurfaceAt=bridge.floorHeight;
  // v3.5: anatomically proportioned tactical operators — original procedural assets.
  // Full models are GPU-only. The original block soldiers remain a safe renderer fallback.
  function createOperatorSystem(){
    const sphereG=new THREE.SphereGeometry(1,14,11);
    const cylinderG=new THREE.CylinderGeometry(1,1,1,10);
    const boxG=new THREE.BoxGeometry(1,1,1);
    const skin=new THREE.MeshStandardMaterial({color:0xcaa585,roughness:.88});
    const helmet=new THREE.MeshStandardMaterial({color:0x555b51,roughness:.84});
    const gear=new THREE.MeshStandardMaterial({color:0x343c39,roughness:.82,metalness:.08});
    const plates=new THREE.MeshStandardMaterial({color:0x8a8170,roughness:.85});
    const dark=new THREE.MeshStandardMaterial({color:0x1a2429,roughness:.62,metalness:.28});
    const glass=new THREE.MeshStandardMaterial({color:0x233c45,roughness:.18,metalness:.34});
    const boots=new THREE.MeshStandardMaterial({color:0x1b201e,roughness:.94});
    const steel=new THREE.MeshStandardMaterial({color:0x212a2b,roughness:.42,metalness:.65});
    const wood=new THREE.MeshStandardMaterial({color:0x79412d,roughness:.66});
    const allied=new THREE.MeshStandardMaterial({color:0x2589ad,roughness:.65});
    const enemy=new THREE.MeshStandardMaterial({color:0xc65045,roughness:.65});
    function camo(colors,seed){
      let v=seed>>>0;const rnd=()=>{v=(v*1664525+1013904223)>>>0;return v/4294967295;};
      const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');
      x.fillStyle=colors[0];x.fillRect(0,0,256,256);
      for(let i=0;i<190;i++){
        const xx=rnd()*272-8,yy=rnd()*272-8,r=3+rnd()*27;
        x.fillStyle=colors[1+Math.floor(rnd()*(colors.length-1))];x.beginPath();x.moveTo(xx-r,yy);
        for(let j=0;j<7;j++){const a=j*Math.PI*2/7,sz=r*(.5+rnd()*.65);x.lineTo(xx+Math.cos(a)*sz,yy+Math.sin(a)*sz*.65);}
        x.closePath();x.fill();
      }
      for(let i=0;i<1000;i++){x.fillStyle=rnd()>.5?'#ffffff08':'#00000008';x.fillRect(rnd()*256,rnd()*256,2+rnd()*3,2+rnd()*3);}
      const tex=new THREE.CanvasTexture(c);tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;return tex;
    }
    // Distinct, bright team-color combat shirts; neutral camouflage stays on trousers.
    const uniforms=[
      new THREE.MeshStandardMaterial({color:0xffffff,map:camo(['#455766','#374b5b','#506778','#304457','#52616b'],305),roughness:.94}),
      new THREE.MeshStandardMaterial({color:0xffffff,map:camo(['#574b4c','#4b3b41','#614c4d','#483c40','#704b51'],607),roughness:.94})
    ];
    const trousers=new THREE.MeshStandardMaterial({color:0xffffff,map:camo(['#81887b','#536158','#9a9888','#505c54','#777969'],919),roughness:.98});
    const sphere=(parent,p,sz,mat)=>{
      const m=new THREE.Mesh(sphereG,mat);m.position.set(...p);m.scale.set(...sz);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
    };
    const cube=(parent,p,sz,mat)=>{
      const m=new THREE.Mesh(boxG,mat);m.position.set(...p);m.scale.set(...sz);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
    };
    function link(parent,a,b,r,mat){
      const from=new THREE.Vector3(...a),to=new THREE.Vector3(...b),dif=to.clone().sub(from);
      const mesh=new THREE.Mesh(cylinderG,mat);
      mesh.position.copy(from).add(to).multiplyScalar(.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dif.clone().normalize());
      mesh.scale.set(r,dif.length(),r);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
    }
    function build(){
      const root=new THREE.Group(),torso=new THREE.Group();root.visible=false;root.add(torso);scene.add(root);
      const shirtPieces=[];
      const garment=(parent,p,sz,isShirt=false)=>{
        const o=sphere(parent,p,sz,isShirt?uniforms[1]:trousers);
        if(isShirt)shirtPieces.push(o);
        return o;
      };
      // Tapered neck, jacket, waist and recognizable human face.
      garment(torso,[0,1.30,0],[.282,.342,.177],true);
      garment(torso,[0,1.03,0],[.211,.177,.144],true);
      sphere(torso,[0,.94,0],[.238,.139,.150],gear);
      sphere(torso,[0,1.552,0],[.073,.095,.077],skin);
      // Taller anatomical face, defined cheekbones, jaw, brow, nose and lips.
      sphere(torso,[0,1.724,.016],[.144,.173,.134],skin);
      sphere(torso,[0,1.645,.084],[.100,.077,.080],skin);
      for(const side of [-1,1]){
        sphere(torso,[side*.093,1.695,.107],[.049,.049,.047],skin);
        sphere(torso,[side*.077,1.774,.124],[.055,.016,.015],helmet);
      }
      sphere(torso,[0,1.695,.162],[.032,.062,.042],skin);
      sphere(torso,[0,1.654,.168],[.038,.017,.027],skin);
      cube(torso,[0,1.635,.155],[.082,.011,.013],gear);
      sphere(torso,[0,1.649,.139],[.104,.066,.024],helmet);
      for(const side of [-1,1]){
        sphere(torso,[side*.064,1.743,.145],[.056,.037,.023],glass);
        sphere(torso,[side*.15,1.727,.015],[.031,.054,.048],dark);
      }
      cube(torso,[0,1.741,.156],[.133,.017,.029],gear);
      // Fabric cap, hard ear cups, brim, short microphone.
      sphere(torso,[0,1.853,-.008],[.171,.106,.168],helmet);
      sphere(torso,[0,1.810,-.103],[.159,.065,.080],gear);
      cube(torso,[0,1.809,.171],[.315,.018,.170],helmet);
      for(const side of [-1,1])cube(torso,[side*.177,1.738,.01],[.057,.139,.091],dark);
      link(torso,[.176,1.729,.01],[.129,1.614,.124],.011,steel);
      sphere(torso,[.128,1.616,.129],[.023,.018,.020],dark);
      // Layered tactical carrier and MOLLE pouches.
      sphere(torso,[0,1.319,.174],[.258,.296,.083],gear);
      sphere(torso,[0,1.310,-.173],[.236,.272,.084],gear);
      for(const side of [-1,1]){
        cube(torso,[side*.191,1.476,.109],[.062,.192,.064],plates);
        cube(torso,[side*.241,1.295,.130],[.080,.323,.095],plates);
        cube(torso,[side*.235,1.040,.052],[.081,.139,.123],gear);
      }
      for(const y of [1.40,1.32,1.245])for(const x of [-.15,-.05,.05,.15])cube(torso,[x,y,.253],[.069,.018,.018],plates);
      for(const x of [-.155,0,.155]){
        cube(torso,[x,1.169,.275],[.112,.182,.101],plates);
        cube(torso,[x,1.225,.33],[.093,.028,.018],gear);
      }
      cube(torso,[-.303,1.264,.035],[.093,.236,.135],dark);
      cube(torso,[.295,1.230,.028],[.082,.169,.121],gear);
      cube(torso,[0,.968,.149],[.434,.075,.075],gear);
      cube(torso,[0,.968,.194],[.113,.070,.038],plates);
      // Team identification is a patch on neutral armor, not a full-color uniform.
      const teamTrims=[];
      for(const side of [-1,1]){
        teamTrims.push(cube(torso,[side*.316,1.431,.045],[.012,.075,.126],allied));
        cube(torso,[side*.313,1.350,.047],[.013,.024,.118],gear);
      }
      const patch=cube(torso,[.246,1.386,.211],[.079,.040,.024],enemy);
      // Jointed legs have moving hips and knees, shaped cloth and knee protection.
      const legs=[];
      for(const side of [-1,1]){
        const hip=new THREE.Group();hip.position.set(side*.145,.924,0);root.add(hip);
        garment(hip,[0,-.204,.014],[.127,.227,.124]);
        const knee=new THREE.Group();knee.position.set(0,-.396,.016);hip.add(knee);
        sphere(knee,[0,0,.025],[.114,.093,.125],plates);
        garment(knee,[0,-.179,-.008],[.102,.204,.113]);
        sphere(knee,[0,-.342,.02],[.115,.10,.129],boots);
        const foot=sphere(knee,[0,-.419,.095],[.132,.068,.207],boots);
        cube(knee,[0,-.420,.227],[.210,.028,.028],gear);
        legs.push({hip,knee,foot});
      }
      // Anatomically separate shoulders, elbows, hands and forearms.
      const arms=[];
      for(const side of [-1,1]){
        const shoulder=new THREE.Group();shoulder.position.set(side*.305,1.496,0);torso.add(shoulder);
        garment(shoulder,[side*.020,-.026,0],[.124,.117,.116],true);
        shirtPieces.push(link(shoulder,[0,-.06,.004],[side*.076,-.298,.138],.093,uniforms[1]));
        sphere(shoulder,[side*.078,-.302,.140],[.090,.088,.084],plates);
        const elbow=new THREE.Group();elbow.position.set(side*.078,-.30,.144);shoulder.add(elbow);
        shirtPieces.push(link(elbow,[0,0,0],[-side*.138,-.078,.209],.076,uniforms[1]));
        sphere(elbow,[-side*.137,-.074,.211],[.081,.077,.075],boots);
        arms.push({shoulder,elbow});
      }
      // Recognizable tactical rifle: stock, receiver, rails, curved magazine and barrel.
      const gun=new THREE.Group();gun.position.set(.022,1.238,.273);gun.rotation.set(0,-.14,-.08);torso.add(gun);
      cube(gun,[0,0,.139],[.21,.145,.413],steel);
      cube(gun,[0,.015,.468],[.147,.125,.430],gear);
      const barrel=cube(gun,[0,.014,.828],[.048,.048,.465],steel);
      cube(gun,[0,.014,1.077],[.07,.068,.127],dark);
      cube(gun,[0,-.063,-.183],[.200,.173,.326],wood);
      cube(gun,[0,-.233,.066],[.133,.326,.157],steel);
      cube(gun,[.01,-.253,.091],[.101,.268,.130],plates);
      cube(gun,[0,.113,.143],[.102,.044,.412],dark);
      cube(gun,[0,.162,.14],[.151,.071,.171],steel);
      cube(gun,[0,.174,.18],[.093,.049,.080],glass);
      cube(gun,[0,-.050,.568],[.205,.093,.266],wood);
      cube(gun,[0,-.10,-.333],[.254,.241,.096],dark);
      // Short-lived firearm muzzle flash highlights automatic and burst fire.
      // It is a visual-only effect: shot timing/damage remain owned by the game.
      const gunFlash=new THREE.Mesh(new THREE.OctahedronGeometry(.16,0),
        new THREE.MeshBasicMaterial({color:0xffd585,transparent:true,opacity:.86,depthWrite:false}));
      gunFlash.position.set(0,1.255,1.66);torso.add(gunFlash);
      gunFlash.visible=false;
      // Bot-equipment silhouettes adapt to the current AI weapon.
      const pistol=new THREE.Group();pistol.position.set(.08,1.21,.30);torso.add(pistol);
      cube(pistol,[0,0,.20],[.16,.13,.36],steel);
      cube(pistol,[0,.11,.19],[.17,.035,.37],dark);
      cube(pistol,[0,-.17,.08],[.12,.30,.14],gear);
      cube(pistol,[0,.02,.44],[.05,.04,.18],steel);
      pistol.visible=false;
      const energyCannon=new THREE.Group();energyCannon.position.set(.018,1.22,.30);torso.add(energyCannon);
      cube(energyCannon,[0,0,.34],[.31,.26,.75],steel);
      cube(energyCannon,[0,0,.82],[.22,.21,.52],gear);
      const energyTrim=new THREE.MeshBasicMaterial({color:0x4cdbef});
      for(const side of [-1,1]){
        cube(energyCannon,[side*.20,.03,.82],[.08,.27,.77],steel);
        cube(energyCannon,[side*.22,.10,.80],[.045,.12,.55],energyTrim);
      }
      cube(energyCannon,[0,.02,1.23],[.23,.23,.27],glass);
      cube(energyCannon,[0,-.20,.26],[.14,.24,.16],gear);
      energyCannon.visible=false;
      const saber=new THREE.Group();saber.position.set(.25,1.12,.42);torso.add(saber);
      const saberLight=new THREE.MeshBasicMaterial({color:0x64faff});
      cube(saber,[0,0,.18],[.12,.12,.47],steel);
      cube(saber,[0,0,.45],[.17,.16,.09],dark);
      cube(saber,[0,0,1.02],[.088,.095,1.16],saberLight);
      saber.visible=false;
      for(const side of [-1,1])sphere(torso,[side*.206,1.086,.437],[.082,.071,.089],boots);
      // Police-style AEGIS raised shield for AI bots, colored viewplate and reinforced frame.
      const shield=new THREE.Group();shield.position.set(0,1.14,.53);torso.add(shield);
      const shieldArmor=new THREE.MeshStandardMaterial({color:0x2b3b44,metalness:.45,roughness:.5});
      const shieldGlass=new THREE.MeshPhysicalMaterial({color:0x70b9cc,metalness:.12,roughness:.22,transparent:true,opacity:.39,depthWrite:false,side:THREE.DoubleSide});
      cube(shield,[0,-.16,.04],[.76,.75,.09],shieldArmor);
      cube(shield,[0,.36,.04],[.76,.18,.1],shieldArmor);
      cube(shield,[-.36,.06,.02],[.07,1.1,.11],steel);
      cube(shield,[.36,.06,.02],[.07,1.1,.11],steel);
      cube(shield,[0,.155,.08],[.64,.31,.022],shieldGlass);
      cube(shield,[0,-.55,.04],[.76,.07,.13],steel);
      shield.visible=false;
      // Six accessory sets share the same humanoid rig and match the player's weapon.
      const roles=Array.from({length:6},()=>new THREE.Group());
      for(const group of roles){torso.add(group);group.visible=false;}
      for(const side of [-1,1]){
        cube(roles[0],[side*.275,1.17,.22],[.11,.14,.07],plates);
        cube(roles[1],[side*.32,1.26,.01],[.075,.12,.16],gear);
        cube(roles[2],[side*.254,1.13,.21],[.06,.17,.055],dark);
        cube(roles[3],[side*.30,1.42,.07],[.17,.20,.24],plates);
        cube(roles[4],[side*.28,1.20,.12],[.12,.15,.12],gear);
        cube(roles[5],[side*.235,1.03,.07],[.06,.09,.10],steel);
      }
      const cyanGlow=new THREE.MeshBasicMaterial({color:0x39bcdf});
      for(const side of [-1,1])cube(roles[4],[side*.325,1.26,.21],[.035,.08,.045],cyanGlow);
      cube(roles[2],[0,1.46,-.16],[.48,.14,.09],helmet);
      cube(roles[3],[0,1.29,-.21],[.46,.34,.09],gear);
      const shadow=new THREE.Mesh(new THREE.CircleGeometry(.36,20),new THREE.MeshBasicMaterial({color:0x151714,transparent:true,opacity:.15,depthWrite:false}));
      shadow.position.y=.012;shadow.rotation.x=-Math.PI/2;root.add(shadow);
      // Distance-aware accessory details: keep silhouettes but suppress tiny parts far away.
      const smallDetails=[];
      root.traverse(m=>{
        if(!m.isMesh)return;
        const maxDim=Math.max(m.scale.x,m.scale.y,m.scale.z);
        if(maxDim<.17&&m!==patch){smallDetails.push(m);m.castShadow=false;}
      });
      return {root,torso,shirtPieces,legs,arms,patch,teamTrims,roles,smallDetails,material:null,shield,shieldArmor,shieldGlass,gun,pistol,energyCannon,saber,shadow,gunFlash};
    }
    const units=Array.from({length:10},build);
    let currentCount=0;
    return {
      update(bots,viewpoint,nowSec){
        currentCount=Math.min(units.length,bots.length);
        for(let i=0;i<units.length;i++){
          const u=units[i],b=bots[i];u.root.visible=!!b;if(!b)continue;
          // Feet will be placed against world floor after the walking pose is evaluated.
          u.root.position.set(b.x,0,b.z);
          // Models face local +Z; gameplay forward is (+sin(yaw), +cos(yaw)).
          // Inverting yaw made the visible shield face the opposite lateral direction.
          u.root.rotation.y=b.yaw;
          u.shield.visible=b.weapon===7&&b.shieldHP>0;
          const role=b.weapon===1?1:b.weapon===2||b.weapon===5?2:
            b.weapon===7?3:b.weapon===6?4:b.weapon===8?5:0;
          for(let k=0;k<u.roles.length;k++)u.roles[k].visible=k===role;
          if(b.shieldMax&&b.shieldHP>0){
            const ratio=Math.max(0,Math.min(1,b.shieldHP/b.shieldMax));
            const tint=ratio>.66?0x2b3b44:ratio>.33?0x685b40:0x9a4935;
            const glassTint=ratio>.33?0x70b9cc:0xd68d68;
            u.shieldArmor.color.setHex(tint);
            u.shieldGlass.color.setHex(glassTint);
            u.shieldGlass.opacity=ratio>.33?.39:.23;
          }
          u.pistol.visible=b.weapon===4;
          u.energyCannon.visible=b.weapon===6;
          u.saber.visible=b.weapon===8;
          if(u.saber.visible)u.saber.rotation.y=Math.sin(nowSec*9)*.15;
          u.gun.visible=![4,6,7,8].includes(b.weapon);
          u.gunFlash.visible=!b.downed&&![6,7,8].includes(b.weapon)&&
             Number.isFinite(b.lastFiredAt)&&nowSec-b.lastFiredAt>=0&&nowSec-b.lastFiredAt<.115;
          u.gunFlash.position.z=b.weapon===4?.78:b.weapon===5?2.05:b.weapon===2?1.89:
            b.weapon===1?1.40:1.65;
          const gunScale=b.weapon===1?[.92,.95,.73]:b.weapon===2?[1,1,1.28]:
            b.weapon===3?[1.16,1.12,.9]:b.weapon===5?[1,1,1.55]:[1,1,1];
          u.gun.scale.set(...gunScale);
          const far=viewpoint&&((b.x-viewpoint.x)**2+(b.z-viewpoint.z)**2)>19*19;
          for(const item of u.smallDetails)item.visible=!far;
          const shirt=b.team===0?uniforms[0]:uniforms[1];
          if(u.material!==shirt){
            u.shirtPieces.forEach(m=>m.material=shirt);
            u.patch.material=b.team===0?allied:enemy;
            for(const strip of u.teamTrims)strip.material=b.team===0?allied:enemy;
            u.material=shirt;
          }
          // Death animation: all body parts, armor and held weapon topple together.
          // No walking, targeting or combat occurs because dead bots are display-only.
          if(b.downed){
            const fall=Math.min(1,Math.max(0,b.fall||0)),side=b.fallSide||1;
            u.root.rotation.x=side*1.43*fall;
            u.root.rotation.z=side*.10*fall;
            u.root.position.y=floorSurfaceAt(b.x,b.z)+.025+.11*fall;
            u.shadow.visible=false;
            u.torso.rotation.set(0,0,0);
            for(const leg of u.legs){leg.hip.rotation.x=.10*fall;leg.knee.rotation.x=.22*fall;}
            for(const arm of u.arms){arm.shoulder.rotation.x=.20*fall;arm.elbow.rotation.x=.30*fall;}
            continue;
          }
          // Re-enable an upright skeleton when this pooled mesh is reused on respawn.
          u.root.rotation.x=0;u.root.rotation.z=0;u.shadow.visible=true;
          const gait=Math.sin(b.walk+b.phase),wave=Math.cos(b.walk+b.phase);
          for(let k=0;k<2;k++){
            const sign=k===0?1:-1;
            u.legs[k].hip.rotation.x=sign*gait*.40;
            u.legs[k].knee.rotation.x=Math.max(0,-sign*gait)*.40;
            u.arms[k].shoulder.rotation.x=sign*gait*.045;
            u.arms[k].elbow.rotation.x=.02+Math.max(0,-sign*gait)*.02;
          }
          u.torso.rotation.z=gait*.014;
          u.torso.rotation.x=.014+Math.abs(wave)*.015;
          // Height-correct each animated boot against its real walkable floor.
          u.root.updateMatrixWorld(true);
          let requiredLift=-Infinity;
          for(const leg of u.legs){
            const m=leg.foot.matrixWorld.elements;
            const footBottom=m[13]-Math.hypot(m[1],m[5],m[9]);
            const footX=m[12],footZ=m[14];
            requiredLift=Math.max(requiredLift,floorSurfaceAt(footX,footZ)+.027-footBottom);
          }
          // The temple sits at 0.6m: a 0.32m clamped correction sank legs into stone.
          u.root.position.y=Math.max(-.03,Math.min(1.55,requiredLift))+(b.airHeight||0);
        }
      },
      createPreview(){
        const u=build();
        scene.remove(u.root);
        u.root.visible=true;u.shadow.visible=false;
        for(const detail of u.smallDetails)detail.visible=true;
        return {
          root:u.root,
          update(weapon,team,time,rotation){
            const shirt=team===0?uniforms[0]:uniforms[1];
            for(const mesh of u.shirtPieces)mesh.material=shirt;
            u.patch.material=team===0?allied:enemy;
            for(const strip of u.teamTrims)strip.material=team===0?allied:enemy;
            const role=weapon===1?1:weapon===2||weapon===5?2:
              weapon===7?3:weapon===6?4:weapon===8?5:0;
            for(let k=0;k<u.roles.length;k++)u.roles[k].visible=k===role;
            u.pistol.visible=weapon===4;
            u.energyCannon.visible=weapon===6;
            u.saber.visible=weapon===8;
            u.shield.visible=weapon===7;
            u.gun.visible=![4,6,7,8].includes(weapon);
            u.gunFlash.visible=false;
            const sc=weapon===1?[.92,.95,.73]:weapon===2?[1,1,1.28]:
               weapon===3?[1.16,1.12,.9]:weapon===5?[1,1,1.55]:[1,1,1];
            u.gun.scale.set(...sc);
            u.root.rotation.y=rotation;
            u.root.position.set(0,.14+Math.sin(time*1.6)*.006,0);
            u.torso.rotation.set(.022+Math.sin(time*1.65)*.009,0,Math.sin(time*.9)*.01);
            for(const leg of u.legs){leg.hip.rotation.x=0;leg.knee.rotation.x=.02;}
            for(const arm of u.arms){arm.shoulder.rotation.x=.04;arm.elbow.rotation.x=0;}
            if(weapon===8)u.saber.rotation.y=Math.sin(time*3)*.11;
          }
        };
      },
      get count(){return currentCount;}
    };
  }
  let humanoidSystem=null;
  try{humanoidSystem=createOperatorSystem();}
  catch(err){console.warn('STRIKEZONE: humanoid model failed, using existing soldier graphics.',err);humanoidSystem=null;}


// Reuse the SAME procedural tactical operator meshes in the hangar preview
  // and gameplay. The separate transparent preview canvas renders only on the menu.
  let lobbyPreview=null;
  try{
    const lobbyCanvas=document.getElementById('szOperatorCanvas');
    if(lobbyCanvas&&humanoidSystem){
      const previewScene=new THREE.Scene();
      const previewRig=humanoidSystem.createPreview();
      previewScene.add(previewRig.root);
      previewScene.add(new THREE.HemisphereLight(0xcde3f7,0x825938,1.68));
      const keyLight=new THREE.DirectionalLight(0xcfe8ff,3.48);
      keyLight.position.set(-2.8,4.5,5);previewScene.add(keyLight);
      const rimLight=new THREE.DirectionalLight(0xffb165,6.04);
      rimLight.position.set(3,3,-2.5);previewScene.add(rimLight);
      const previewCam=new THREE.PerspectiveCamera(35,1,.1,20);
      previewCam.position.set(0,1.17,3.72);
      previewCam.lookAt(0,1.04,0);
      const previewRenderer=new THREE.WebGLRenderer({
        canvas:lobbyCanvas,alpha:true,antialias:true,powerPreference:'low-power'});
      previewRenderer.setPixelRatio(Math.min(1.4,window.devicePixelRatio||1));
      previewRenderer.setClearColor(0x000000,0);
      previewRenderer.outputColorSpace=THREE.SRGBColorSpace;
      previewRenderer.toneMapping=THREE.ACESFilmicToneMapping;
      previewRenderer.toneMappingExposure=1.37;
      let selected=Number(document.getElementById('loadoutSelect')?.value||0),selectedTeam=0;
      let angle=.32,orbit=.32,dragging=false,lastDrag=0,paintedAt=0,w=0,h=0;
      let importedPreview=null,previewFramed=false;
      function fitFullSoldier(){
        if(!importedPreview)return;
        const bbox=importedPreview.bodyBounds?.();
        if(!bbox||bbox.isEmpty())return;
        const size=bbox.getSize(new THREE.Vector3());
        const center=bbox.getCenter(new THREE.Vector3());
        if(!Number.isFinite(size.y)||size.y<.4||size.y>4)
          throw new Error('Invalid live preview bounds: '+size.y);
        const tanHalf=Math.tan(THREE.MathUtils.degToRad(previewCam.fov)*.5);
        // Fit both height and width of the actual animated body; account for
        // the preview's real aspect ratio rather than a hard-coded zoom.
        const distance=Math.max(2.76,
          size.y/(2*tanHalf)*1.19,
          Math.min(size.x,size.y*.54)/(2*tanHalf*previewCam.aspect)*1.04);
        const lookY=center.y-.045;
        previewCam.position.set(center.x,lookY+.045,center.z+distance);
        previewCam.lookAt(center.x,lookY,center.z);
        previewCam.updateProjectionMatrix();
        previewFramed=true;
      }
      const fallback=document.getElementById('szPreviewFallback');
      // Do not show the old toy-like procedural model while the bundled
      // real skinned asset loads. Be explicit about progress/failure.
      previewRig.root.visible=false;
      if(fallback){
        fallback.setAttribute('aria-hidden','false');
        fallback.style.display='flex';
        const txt=fallback.querySelector('span:last-child');
        if(txt)txt.textContent='LOADING 3D HUMAN OPERATOR...';
      }
      lobbyCanvas.addEventListener('pointerdown',event=>{
        dragging=true;lastDrag=event.clientX;
        lobbyCanvas.setPointerCapture?.(event.pointerId);
      });
      lobbyCanvas.addEventListener('pointermove',event=>{
        if(!dragging)return;orbit=angle+=(event.clientX-lastDrag)*.008;lastDrag=event.clientX;
      });
      for(const ev of ['pointerup','pointercancel','lostpointercapture'])
        lobbyCanvas.addEventListener(ev,()=>dragging=false);
      window.addEventListener('strike-zone-lobby-loadout',event=>{
        if(Number.isInteger(event.detail?.weapon))selected=event.detail.weapon;
      });
      window.addEventListener('strike-zone-lobby-team',event=>{
        selectedTeam=event.detail?.team===1?1:0;
      });
      lobbyPreview={
        installModel(unit){
          if(!unit?.root)return;
          importedPreview=unit;
          previewFramed=false;
          previewRig.root.visible=false;
          previewScene.add(unit.root);
          unit.root.visible=true;
          const fallback=document.getElementById('szPreviewFallback');
          if(fallback)fallback.style.display='none';
        },
        paint(stamp,active){
        if(!active||stamp-paintedAt<35)return;
        const step=Math.min(.065,Math.max(.001,(stamp-paintedAt)*.001));
        paintedAt=stamp;
        const box=lobbyCanvas.getBoundingClientRect();
        const width=Math.round(box.width),height=Math.round(box.height);
        if(width<32||height<32)return;
        if(w!==width||h!==height){
          w=width;h=height;previewRenderer.setSize(w,h,false);
          previewCam.aspect=w/h;previewCam.updateProjectionMatrix();
          previewFramed=false;
        }
        if(!dragging)angle=orbit+Math.sin(stamp*.00034)*.065;
        if(district.sky.material.map&&scene.environment&&!previewScene.environment)
          previewScene.environment=scene.environment;
        if(importedPreview){
          try{
            importedPreview.sync({weapon:selected,team:selectedTeam},step,stamp*.001,angle);
            if(!previewFramed)fitFullSoldier();
          }catch(error){
            console.warn('STRIKEZONE: live preview fit failed; falling back safely.',error);
            importedPreview.root?.parent?.remove(importedPreview.root);
            importedPreview=null;previewRig.root.visible=false;previewFramed=false;
            if(fallback){
              fallback.style.display='flex';
              const txt=fallback.querySelector('span:last-child');
              if(txt)txt.textContent='3D SOLDIER COULD NOT RENDER · TRY HIGH GRAPHICS';
            }
          }
        }
        previewRenderer.render(previewScene,previewCam);
      }};
    }
  }catch(error){
    console.warn('STRIKEZONE: operator preview unavailable; existing FPS renderer unaffected.',error);
    lobbyPreview=null;
    const fb=document.getElementById('szPreviewFallback');
    if(fb){fb.style.display='flex';fb.querySelector('span:last-child').textContent='ENABLE WEBGL2 FOR HUMAN OPERATOR PREVIEW';}
  }

  // v3.43: A rigged armored human replaces the toy-like procedural body
  // in the menu AND matches. Asset/model failures leave the old FPS playable.
  // Keep loading async: don't freeze gameplay or wait before showing the lobby.
  let detailedHumans=null;
  import('./meridian-check-tactical-soldier.js?v=4.0.1-test3')
    .then(module=>module.loadTacticalSoldiers(THREE,scene))
    .then(system=>{
      // Validate the animated mesh and its bounds BEFORE activating it in
      // gameplay. A broken animation should never take down the whole FPS.
      const preview=system.createPreview();
      preview.sync({weapon:0,team:0},.04,0,.34);
      const box=preview.bodyBounds?.();
      if(!box||box.isEmpty()||box.getSize(new THREE.Vector3()).y>3.0)
        throw new Error('Rigged model failed validation after animation');
      lobbyPreview?.installModel(preview);
      detailedHumans=system;
      console.info('STRIKEZONE v3.46: LOCAL skinned human asset validated and loaded');
    })
    .catch(error=>{
      console.warn('STRIKEZONE: local 3D soldier failed; game remains playable.',error);
      const info=document.getElementById('szPreviewFallback');
      if(info){
        info.style.display='flex';
        info.setAttribute('aria-hidden','false');
        const txt=info.querySelector('span:last-child');
        if(txt)txt.textContent='3D SOLDIER UNAVAILABLE · CHECK BROWSER GRAPHICS';
      }
      // Preserve classic graphics only in matches for compatibility. Never
      // silently present the old blocky preview as the finished soldier.
    });

  // v3.26 — Procedural boss and two classes of zombies, rendered with the
  // same perspective and world lighting as the tactical soldiers.
  const flesh=new THREE.MeshStandardMaterial({color:0x768b6b,roughness:.95});
  const sprintFlesh=new THREE.MeshStandardMaterial({color:0xb2944d,roughness:.94});
  const undeadCloth=new THREE.MeshStandardMaterial({color:0x414d44,roughness:.94});
  const monsterArmor=new THREE.MeshStandardMaterial({color:0x392b4b,roughness:.76,metalness:.24});
  const monsterBone=new THREE.MeshStandardMaterial({color:0xddd6c0,roughness:.88});
  const monsterGlow=new THREE.MeshBasicMaterial({color:0xff4569});
  const monsterEye=new THREE.MeshBasicMaterial({color:0xff3b35});
  const unitBox=new THREE.BoxGeometry(1,1,1);
  const unitSphere=new THREE.SphereGeometry(1,10,8);
  const unitHorn=new THREE.ConeGeometry(1,1,7);
  function buildMonsterUnit(big=false){
    const root=new THREE.Group();scene.add(root);
    const body=new THREE.Group();root.add(body);
    const add=(geo,mat,x,y,z,sx,sy,sz,parent=body)=>{
      const mesh=new THREE.Mesh(geo,mat);
      mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);
      mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
    };
    const arms=[],legs=[];
    if(big){
      add(unitBox,monsterArmor,0,2.30,0,2.18,2.35,1.52);
      add(unitSphere,monsterArmor,0,3.83,.08,1.01,.83,.88);
      add(unitBox,monsterBone,0,2.32,.86,1.28,.48,.19);
      for(const sign of [-1,1]){
        add(unitBox,monsterArmor,sign*1.34,2.91,0,.92,.72,.95);
        const arm=new THREE.Group();arm.position.set(sign*1.45,2.66,0);body.add(arm);
        add(unitBox,monsterArmor,sign*.10,-.69,.22,.70,1.63,.75,arm);
        add(unitBox,monsterBone,sign*.14,-1.46,.32,.80,.48,.75,arm);
        arms.push(arm);
        const leg=new THREE.Group();leg.position.set(sign*.66,1.35,0);body.add(leg);
        add(unitBox,monsterArmor,0,-.60,.05,.80,1.28,.86,leg);legs.push(leg);
        const horn=add(unitHorn,monsterBone,sign*.62,4.79,.02,.34,.98,.37);
        horn.rotation.z=-sign*.25;
        add(unitSphere,monsterGlow,sign*.39,3.92,.79,.17,.14,.1);
      }
      add(unitSphere,monsterGlow,0,2.3,1.00,.40,.22,.19);
    }else{
      add(unitBox,undeadCloth,0,1.15,0,.65,.84,.43);
      add(unitSphere,flesh,0,1.76,.07,.26,.32,.26);
      add(unitBox,monsterEye,-.11,1.80,.305,.095,.07,.05);
      add(unitBox,monsterEye,.11,1.80,.305,.095,.07,.05);
      for(const sign of [-1,1]){
        const arm=new THREE.Group();arm.position.set(sign*.40,1.45,.02);body.add(arm);
        add(unitBox,flesh,sign*.08,-.43,.21,.18,.90,.18,arm);
        arms.push(arm);
        const leg=new THREE.Group();leg.position.set(sign*.16,.73,0);body.add(leg);
        add(unitBox,undeadCloth,0,-.35,.025,.23,.82,.24,leg);legs.push(leg);
      }
    }
    root.visible=false;
    return {root,body,arms,legs,big};
  }
  const bossVisual=buildMonsterUnit(true);
  const zombieVisuals=Array.from({length:48},()=>buildMonsterUnit(false));
  const bossRing=new THREE.Mesh(
    new THREE.RingGeometry(5.1,6.8,48),
    new THREE.MeshBasicMaterial({color:0xff5d8d,transparent:true,opacity:.20,
      depthWrite:false,side:THREE.DoubleSide}));
  bossRing.rotation.x=-Math.PI/2;bossRing.visible=false;scene.add(bossRing);
  function updateMonsterVisuals(){
    const items=bridge.monsterData?.()||[];
    bossVisual.root.visible=false;
    for(const u of zombieVisuals)u.root.visible=false;
    let count=0;let activeBoss=null;
    for(const m of items){
      const u=m.boss?bossVisual:zombieVisuals[count++];
      if(!u||(!m.boss&&!visibleActor(m)))continue;
      u.root.visible=true;u.root.position.set(m.x,floorSurfaceAt(m.x,m.z),m.z);
      u.root.rotation.y=m.yaw;
      if(m.boss){activeBoss=m;u.body.rotation.y=Math.sin(m.phase*1.6)*.04;}
      else{
        const agile=!!m.agile;
        const skin=agile?sprintFlesh:flesh;
        for(const arm of u.arms)for(const part of arm.children)part.material=skin;
        u.root.scale.setScalar(agile?.88:1);
        u.body.rotation.x=agile?.30:.12;
      }
      for(let k=0;k<u.arms.length;k++){
        u.arms[k].rotation.x=m.boss?-.30+Math.sin(m.phase*3+k)*.25:
          -.85+Math.sin(m.phase*1.4+k*Math.PI)*.42;
        u.legs[k].rotation.x=Math.sin(m.phase*1.7+k*Math.PI)*(m.boss?.12:.22);
      }
    }
    const attack=bridge.monsterAttack?.();
    bossRing.visible=!!(activeBoss&&attack&&attack.until>attack.now);
    if(bossRing.visible){
      bossRing.position.set(activeBoss.x,.06,activeBoss.z);
      bossRing.material.opacity=.10+.22*(attack.until-attack.now)/.52;
    }
  }

  // v3.34: Shield Power spherical barrier. A semi-transparent shell plus
  // bright latitude/meridian rings ensures teammates AND opponents can see it
  // clearly at a distance, including the local player in first-person view.
  // Geometry is pooled: no allocations during gameplay or ability activation.
  const POWER_BUBBLE_MAX=12;
  const powerBubbleSphereGeo=new THREE.SphereGeometry(1.83,22,16);
  const powerBubbleWireGeo=new THREE.SphereGeometry(1.89,12,9);
  const powerBubbleRingGeo=new THREE.TorusGeometry(1.83,.035,6,64);
  function createPowerBubble(){
    const group=new THREE.Group();scene.add(group);
    const shellMat=new THREE.MeshBasicMaterial({color:0x52f3ff,transparent:true,
      opacity:.17,depthWrite:false,side:THREE.DoubleSide,
      blending:THREE.AdditiveBlending});
    const wireMat=new THREE.MeshBasicMaterial({color:0xc4fdff,transparent:true,
      opacity:.27,depthWrite:false,wireframe:true,blending:THREE.AdditiveBlending});
    const ringMat=new THREE.MeshBasicMaterial({color:0x8efaff,transparent:true,
      opacity:.84,depthWrite:false,blending:THREE.AdditiveBlending});
    const shell=new THREE.Mesh(powerBubbleSphereGeo,shellMat);
    const wire=new THREE.Mesh(powerBubbleWireGeo,wireMat);
    shell.renderOrder=9;wire.renderOrder=10;group.add(shell,wire);
    const rings=[];
    for(let i=0;i<3;i++){
      const ring=new THREE.Mesh(powerBubbleRingGeo,ringMat);
      if(i===1)ring.rotation.x=Math.PI*.5;
      if(i===2)ring.rotation.y=Math.PI*.5;
      ring.renderOrder=11;group.add(ring);rings.push(ring);
    }
    group.visible=false;
    return {group,shell,wire,rings,shellMat,wireMat,ringMat};
  }
  const powerBubbles=Array.from({length:POWER_BUBBLE_MAX},createPowerBubble);
  function updatePowerBubbles(time){
    const active=bridge.powerData?.()||[];
    for(let i=0;i<powerBubbles.length;i++){
      const u=powerBubbles[i],a=active[i];
      u.group.visible=!!a;if(!a)continue;
      const ground=floorSurfaceAt(a.x,a.z);
      u.group.position.set(a.x,ground+(a.airHeight||0)+1.34,a.z);
      u.group.scale.setScalar(1+.022*Math.sin(time*11+i));
      u.wire.rotation.y=time*.38;
      u.rings[0].rotation.z=time*.22;
      u.rings[1].rotation.y=time*.18;
      u.rings[2].rotation.x=time*.15;
      const red=a.team===1;
      const outer=red?0xff91da:0x66edff;
      const core=red?0xffd7ec:0xc7ffff;
      u.shellMat.color.setHex(outer);
      u.wireMat.color.setHex(core);
      u.ringMat.color.setHex(red?0xffa5d5:0x97fbff);
      u.shellMat.opacity=a.self?.12:.20;
    }
  }

  // STRIKEZONE v3.29 — volumetric boss lightning. WebGL lineWidth stays
  // one pixel on many GPUs, so use THREE.InstancedMesh cylinder segments
  // with wide cyan cores and an additive violet halo. Geometry is pooled.
  const ELECTRIC_SEGMENTS=18,ELECTRIC_ARCS=22;
  const electricSegmentGeo=new THREE.CylinderGeometry(1,1,1,7,1);
  const electricY=new THREE.Vector3(0,1,0);
  const electricA=new THREE.Vector3(),electricB=new THREE.Vector3();
  const electricDelta=new THREE.Vector3(),electricMid=new THREE.Vector3();
  const electricDummy=new THREE.Object3D();
  const electricLayers=[
   {radius:.53,mat:new THREE.MeshBasicMaterial({color:0x693cff,transparent:true,
     opacity:.32,blending:THREE.AdditiveBlending,depthWrite:false})},
   {radius:.30,mat:new THREE.MeshBasicMaterial({color:0x28dcff,transparent:true,
     opacity:.88,blending:THREE.AdditiveBlending,depthWrite:false})},
   {radius:.12,mat:new THREE.MeshBasicMaterial({color:0xffffff,
     transparent:true,opacity:1,depthWrite:false})}
  ];
  for(const layer of electricLayers){
   layer.mesh=new THREE.InstancedMesh(electricSegmentGeo,layer.mat,
      ELECTRIC_ARCS*ELECTRIC_SEGMENTS);
   layer.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
   layer.mesh.count=0;layer.mesh.frustumCulled=false;
   layer.mesh.renderOrder=11;scene.add(layer.mesh);
  }
  const stormRing=new THREE.Mesh(new THREE.RingGeometry(4.5,6.5,64),
    new THREE.MeshBasicMaterial({color:0x5dceff,transparent:true,opacity:.48,
      side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));
  stormRing.rotation.x=-Math.PI/2;stormRing.visible=false;scene.add(stormRing);
  const chargeOrb=new THREE.Mesh(new THREE.SphereGeometry(.95,14,10),
    new THREE.MeshBasicMaterial({color:0x9afaff,transparent:true,opacity:.60,
       depthWrite:false,blending:THREE.AdditiveBlending}));
  chargeOrb.visible=false;scene.add(chargeOrb);
  const stormLight=new THREE.PointLight(0x7edbff,0,24,2);scene.add(stormLight);
  function updateLightningVisuals(time,attack){
    const bolts=bridge.lightningData?.()||[];
    let count=0;
    for(let i=0;i<bolts.length&&count<ELECTRIC_ARCS*ELECTRIC_SEGMENTS;i++){
      const bolt=bolts[i],age=time-bolt.t;
      if(age<0||age>bolt.ttl)continue;
      const dx=bolt.X-bolt.x,dy=bolt.Y-bolt.y,dz=bolt.Z-bolt.z;
      const horiz=Math.max(.02,Math.hypot(dx,dz));
      const nx=-dz/horiz,nz=dx/horiz;
      let fromX=bolt.x,fromY=bolt.y,fromZ=bolt.z;
      const remaining=Math.max(.15,1-age/bolt.ttl);
      for(let j=1;j<=ELECTRIC_SEGMENTS;j++){
        const t=j/ELECTRIC_SEGMENTS,taper=Math.sin(Math.PI*t);
        const wobble=Math.sin(bolt.seed+j*10.73+Math.floor(time*29)*2.17)*.87*taper;
        const vertical=Math.sin(bolt.seed+j*9.41+Math.floor(time*31))*.40*taper;
        const toX=bolt.x+dx*t+nx*wobble;
        const toY=bolt.y+dy*t+vertical;
        const toZ=bolt.z+dz*t+nz*wobble;
        electricA.set(fromX,fromY,fromZ);
        electricB.set(toX,toY,toZ);
        electricDelta.subVectors(electricB,electricA);
        const length=Math.max(.02,electricDelta.length());
        electricMid.addVectors(electricA,electricB).multiplyScalar(.5);
        electricDummy.position.copy(electricMid);
        electricDummy.quaternion.setFromUnitVectors(electricY,electricDelta.normalize());
        for(const layer of electricLayers){
          const taperWidth=(bolt.chain?.85:1)*(.48+.52*remaining);
          electricDummy.scale.set(layer.radius*taperWidth,length,layer.radius*taperWidth);
          electricDummy.updateMatrix();
          layer.mesh.setMatrixAt(count,electricDummy.matrix);
        }
        count++;fromX=toX;fromY=toY;fromZ=toZ;
      }
    }
    for(const layer of electricLayers){
      layer.mesh.count=count;
      if(count>0)layer.mesh.instanceMatrix.needsUpdate=true;
    }
    const charging=!!(attack?.lightningUntil>attack?.now);
    const b=charging?(bridge.monsterData?.()||[]).find(m=>m.boss):null;
    stormRing.visible=charging&&!!b;chargeOrb.visible=charging&&!!b;
    if(stormRing.visible){
      const pulse=1+.14*Math.sin(time*19);
      stormRing.position.set(b.x,.10,b.z);stormRing.scale.setScalar(pulse);
      chargeOrb.position.set(b.x,3.8,b.z);
      chargeOrb.scale.setScalar(1.2+.3*Math.sin(time*21));
      stormLight.position.set(b.x,3.8,b.z);
      stormLight.intensity=6.2+2*Math.sin(time*20);
    }else if(count>0){
      const p=bolts[0];
      stormLight.position.set(p.X,p.Y,p.Z);stormLight.intensity=4.6;
    }else stormLight.intensity=0;
  }

  // v3.12 pooled glowing energy orbs and expanding radial shockwave rings.
  const energyCoreMat=new THREE.MeshBasicMaterial({color:0xceffff,toneMapped:false});
  const energyHaloMat=new THREE.MeshBasicMaterial({color:0x28bedd,transparent:true,opacity:.24,depthWrite:false});
  const energyCoreGeom=new THREE.SphereGeometry(.153,14,12);
  const energyHaloGeom=new THREE.SphereGeometry(.254,12,9);
  const energyOrbs=[];
  for(let i=0;i<6;i++){
    const group=new THREE.Group(),core=new THREE.Mesh(energyCoreGeom,energyCoreMat);
    const halo=new THREE.Mesh(energyHaloGeom,energyHaloMat);
    const bloom=new THREE.Sprite(new THREE.SpriteMaterial({map:effects.maps.glow,transparent:true,
      blending:THREE.AdditiveBlending,depthWrite:false,color:0x35d9ff,toneMapped:false}));
    bloom.scale.set(2.2,2.2,1);group.add(halo,core,bloom);group.visible=false;scene.add(group);energyOrbs.push(group);
  }

  const energyLight=new THREE.PointLight(0x5edaff,0,7,2);scene.add(energyLight);
  // Stable ammo pickup mesh pool avoids allocations as 48 zombies respawn.
  const ammoBaseMat=new THREE.MeshStandardMaterial({color:0x1b626e,roughness:.40,metalness:.55});
  const ammoHighlightMat=new THREE.MeshBasicMaterial({color:0x7deeff});
  const ammoFastMat=new THREE.MeshBasicMaterial({color:0xffcc67});
  const ammoBodyGeo=new THREE.BoxGeometry(.55,.32,.40);
  const ammoStripeGeo=new THREE.BoxGeometry(.31,.07,.43);
  const ammoPickupMeshes=[];
  for(let i=0;i<70;i++){
   const crate=new THREE.Group();
   const caseMesh=new THREE.Mesh(ammoBodyGeo,ammoBaseMat);
   const stripeMesh=new THREE.Mesh(ammoStripeGeo,ammoHighlightMat);
   stripeMesh.position.y=.18;crate.add(caseMesh,stripeMesh);
   crate.userData.stripe=stripeMesh;crate.visible=false;scene.add(crate);
   ammoPickupMeshes.push(crate);
  }
  function updateAmmoVisuals(nowSec){
   const packs=bridge.ammoData?.()||[];
   for(let i=0;i<ammoPickupMeshes.length;i++){
    const u=ammoPickupMeshes[i],p=packs[i];
    u.visible=!!p;if(!p)continue;
    u.position.set(p.x,p.y+Math.sin(nowSec*3+p.id)*.065,p.z);
    u.rotation.y=nowSec*.8+p.id;
    u.userData.stripe.material=p.agile?ammoFastMat:ammoHighlightMat;
   }
  }
  function renderEnergyFX(){
    const fx=bridge.energyFX?.()||{shots:[],waves:[]};
    for(let i=0;i<energyOrbs.length;i++){
      const p=fx.shots[i],group=energyOrbs[i];group.visible=!!p;
      if(p){group.position.set(p.x,p.y,p.z);group.scale.setScalar(1+.12*Math.sin(performance.now()*.016+i));}
    }
    const orb=fx.shots[0];
    if(orb){energyLight.position.set(orb.x,orb.y,orb.z);energyLight.intensity=5.5;}
    else energyLight.intensity=0;
  }

  // Pooled tracer meshes avoid creating GPU buffers for each hit.
  const tracerPool=[];
  const tracerGeom=new THREE.CylinderGeometry(.012,.0018,1,5);
  const tracerFriendly=new THREE.MeshBasicMaterial({color:0xffedc2,toneMapped:false});
  const tracerEnemy=new THREE.MeshBasicMaterial({color:0xff9968,toneMapped:false});
  const upAxis=new THREE.Vector3(0,1,0);
  for(let i=0;i<14;i++){
    const m=new THREE.Mesh(tracerGeom,tracerFriendly);m.visible=false;m.frustumCulled=false;scene.add(m);tracerPool.push(m);
  }

  // Six detailed first-person PBR guns. If their module fails to load, the original
  // lightweight gun meshes remain available as the fallback.
  let realisticWeapons=null;
  try{
    const module=await import('./meridian-check-weapon-rig.js?v=4.0.1-test3');
    realisticWeapons=module.createWeaponRig(THREE,gunScene,effects.maps);
    if(realisticWeapons.weaponCount!==9)throw new Error('Incomplete weapon set');
  }catch(error){
    console.warn('STRIKEZONE: detailed weapon assets unavailable; using safe original gun meshes.',error);
    realisticWeapons?.dispose?.();
    realisticWeapons=null;
  }
  let quality=bridge.quality||'high',sizeW=0,sizeH=0,shadowSize=0,activeActors=[],activeGun=[];
  let lastActors=-1,lastGun=-1,started=false;
  const cleanup=(meshes)=>{for(const m of meshes){m.parent?.remove(m);m.geometry.dispose();}};
  let targetDpr=1,scale=1,cost=16,samples=0,economy=false,overload=0,constrained=false;
  const bounds=new THREE.Sphere(new THREE.Vector3(),1.85);
  const clipVolume=new THREE.Frustum(),viewProjection=new THREE.Matrix4();
  function visibleActor(a){
    const eye=camera.position,dx=a.x-eye.x,dz=a.z-eye.z;
    const r2=dx*dx+dz*dz;
    if(r2<16)return true;
    const y=floorSurfaceAt(a.x,a.z)+(a.airHeight||0);
    bounds.center.set(a.x,y+1,a.z);
    if(!clipVolume.intersectsSphere(bounds))return false;
    if(!economy||r2<625||a.downed)return true;
    // Cull only distant rigs fully behind geometry. Test the silhouette
    // as well as its center so a shoulder in a doorway is still rendered.
    const s=.68/Math.sqrt(r2),xx=s*dz,zz=-s*dx;
    for(const h of [1.08,1.98,.12]){
      if(bridge.clear(eye,a.x,y+h,a.z)||
         bridge.clear(eye,a.x+xx,y+h,a.z+zz)||
         bridge.clear(eye,a.x-xx,y+h,a.z-zz))return true;
    }
    return false;
  }
  function resizeTarget(){
    const budget=constrained?380000:quality==='performance'?860000:quality==='ultra'?3440000:2090000;
    const cap=Math.sqrt(budget/Math.max(1,innerWidth*innerHeight));
    const full=Math.min(targetDpr,cap);
    const ratio=constrained?Math.min(full,.75):Math.max(Math.min(full,.53),full*scale);
    renderer.setPixelRatio(ratio);
    sizeW=0;sizeH=0;
    updateStatus('MERIDIAN 3D · '+quality.toUpperCase()+' · '+ratio.toFixed(2)+'× · '+
     (renderer.shadowMap.enabled?shadowSize+' PX SUN SHADOWS':'CONTACT SHADOWS'));
  }
  function setQuality(profile){
    quality=profile;
    targetDpr=profile==='performance'?.82:profile==='ultra'?1.48:Math.min(1.25,devicePixelRatio||1);
    economy=profile==='performance';
    setArchitectureQuality(economy);
    const desired=profile==='ultra'?3072:2048;
    renderer.shadowMap.enabled=profile!=='performance';
    if(shadowSize!==desired){
      shadowSize=Math.min(desired,renderer.capabilities.maxTextureSize);
      sun.shadow.mapSize.set(shadowSize,shadowSize);
      sun.shadow.map?.dispose();sun.shadow.map=null;
    }
    renderer.shadowMap.needsUpdate=true;
    scale=1;cost=16;samples=0;overload=0;constrained=false;resizeTarget();
    updateTag('ENHANCED WEBGL2 · '+profile.toUpperCase()+' QUALITY');
  }
  window.addEventListener('resize',resizeTarget);
  // Slow changes and hysteresis prevent resolution pumping during a blast.
  function tune(ms){
    if(ms<=0||document.hidden)return;
    cost=.86*cost+.14*Math.min(132,ms);
    samples++;
    // Fall back quickly for sustained sub-12 FPS. Preserve the selected
    // preset in storage, and restore its shadows once there is headroom.
    overload=ms>81?overload+1:Math.max(0,overload-2);
    if(!constrained&&overload>=11){
      constrained=economy=true;
      renderer.shadowMap.enabled=false;setArchitectureQuality(true);
      samples=0;resizeTarget();return;
    }
    if(constrained){
      if(cost<19&&samples>=150){
        constrained=false;overload=0;samples=0;
        renderer.shadowMap.enabled=quality!=='performance';
        renderer.shadowMap.needsUpdate=true;
        scale=.65;resizeTarget();
      }
      return;
    }
    const minimum=quality==='ultra'?.46:.59;
    let next=scale;
    if(cost>55&&samples>=9)next=Math.max(minimum,scale*.72);
    else if(cost>29&&samples>=32)next=Math.max(minimum,scale-.095);
    else if(cost<19&&samples>=110)next=Math.min(1,scale+.055);
    if(next!==scale){scale=next;samples=0;cost=24;resizeTarget();}
    else if(cost>54&&scale===minimum&&!economy&&samples>=14){
      economy=true;setArchitectureQuality(true);
    }else if(cost<19&&scale>.82&&economy&&quality!=='performance'){
      economy=false;setArchitectureQuality(false);
    }
  }
  setQuality(quality);
  window.addEventListener('strike-zone-graphics',e=>setQuality(e.detail?.profile||'high'));
  let previous=performance.now(),wasPaused=false;
  const camTarget=new THREE.Vector3();
  function loop(stamp){
    if(!renderer.domElement.isConnected){window.__strike3DActive=false;return;}
    try {
      const ms=stamp-previous;previous=stamp;
      const s=bridge.state();
      if(!s.running){
        wasPaused=false;
        lobbyPreview?.paint(stamp,!document.getElementById('mainMenu')?.classList.contains('hidden'));
        requestAnimationFrame(loop);return;
      }
      if(s.paused&&wasPaused&&sizeW&&sizeH){requestAnimationFrame(loop);return;}
      wasPaused=s.paused;const dt=s.paused?0:Math.min(.06,Math.max(0,ms/1000));
      if(!s.paused)tune(ms);
      if(economy)setArchitectureQuality(true);
      const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight);
      if(sizeW!==w||sizeH!==h){sizeW=w;sizeH=h;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();gunCam.aspect=w/h;gunCam.updateProjectionMatrix();}
      const x=s.x,y=s.y+(s.crouch?.98:1.72)-s.landBob,z=s.z;
      camera.position.set(x,y,z);
      camTarget.set(x+Math.sin(s.yaw)*Math.cos(s.pitch),y+Math.sin(s.pitch),z+Math.cos(s.yaw)*Math.cos(s.pitch));
      camera.lookAt(camTarget);
      const aimFov=s.scopeFov??(s.ads&&s.running?53:78);if(camera.fov!==aimFov){camera.fov=aimFov;camera.updateProjectionMatrix();}
      district.sky.position.copy(camera.position);
      camera.updateMatrixWorld();
      viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      clipVolume.setFromProjectionMatrix(viewProjection);
      const actors=bridge.botData();
      district.ground(actors,bridge.monsterData());
      effects.update(dt,camera.position,quality);
      dust.position.y=Math.sin(s.nowSec*.35)*.13;
      const elapsed=stamp*.001;
      // New anatomical soldier rigs replace the cube-based enemies only on WebGL2.
      if(elapsed-lastActors>.046){cleanup(activeActors);activeActors=humanoidSystem?[]:grouped(bridge.actorGeometry(),{dynamic:true});for(const m of activeActors)actorGroup.add(m);lastActors=elapsed;
        const b=actors;for(let i=0;i<botHelmets.length;i++){const g=botHelmets[i],bot=b[i];g.visible=!humanoidSystem&&!!bot;if(!humanoidSystem&&bot){
          const fall=bot.downed?Math.max(0,Math.min(1,bot.fall||0)):0;
          g.position.set(bot.x,floorSurfaceAt(bot.x,bot.z)+.12*fall+(bot.downed?0:(bot.airHeight||0)),bot.z);
          g.rotation.set((bot.fallSide||1)*1.43*fall,bot.yaw,0);
          teamPatches[i].material=bot.team===0?armorBlue:armorRed;
        }}}
      if(detailedHumans){
        try{
          // Keep array slots stable as rigs enter/leave the camera volume.
          detailedHumans.update(actors.map(a=>visibleActor(a)?a:null),dt,s.nowSec,floorSurfaceAt);
          humanoidSystem?.update([],camera.position,s.nowSec);
        }catch(error){
          console.warn('STRIKEZONE: character rig failed; original graphics restored.',error);
          detailedHumans.hide();detailedHumans=null;
          humanoidSystem?.update(actors,camera.position,s.nowSec);
        }
      }else if(humanoidSystem)humanoidSystem.update(actors,camera.position,s.nowSec);
      updateMonsterVisuals();updateAmmoVisuals(s.nowSec);
      updatePowerBubbles(s.nowSec);
      updateLightningVisuals(s.nowSec,bridge.monsterAttack?.());renderEnergyFX();
      if(!realisticWeapons&&elapsed-lastGun>.035){cleanup(activeGun);activeGun=grouped(bridge.weaponGeometry(),{weapon:true,dynamic:true});for(const m of activeGun)gunGroup.add(m);lastGun=elapsed;}
      const traces=bridge.tracerData();
      for(let i=0;i<tracerPool.length;i++){
        const o=tracerPool[i],t=traces[i];
        o.visible=!!t;if(!t)continue;
        const delta=new THREE.Vector3(t.X-t.x,t.Y-t.y,t.Z-t.z);
        const length=delta.length();if(length<.002){o.visible=false;continue;}
        const age=1-Math.min(1,t.ttl/.10);
        const dist=Math.min(length,length*(.17+1.18*age));
        const line=Math.min(2.6,dist*.58)*(1-age*.82);
        const u=(dist-line*.5)/length;
        o.position.set(t.x+delta.x*u,t.y+delta.y*u,t.z+delta.z*u);
        o.scale.y=line;o.material=t.friendly?tracerFriendly:tracerEnemy;
        o.quaternion.setFromUnitVectors(upAxis,delta.normalize());
      }
      const playerVisible=s.running&&s.alive;const scoped=!!(s.precisionScoped??s.sniperScoped);
      gunAccents.visible=!realisticWeapons&&playerVisible&&!scoped&&s.weapon<4;
      gunAccents.position.y=s.recoil*.09;
      muzzleGlow.color.setHex(s.weapon===6?0x68dfff:0xffad57);
      muzzleGlow.intensity=playerVisible&&!scoped&&s.flash>.01&&s.weapon<7?Math.min(7,s.flash*52):0;
      gunGroup.visible=playerVisible&&!realisticWeapons&&!scoped;
      if(realisticWeapons)realisticWeapons.update(s);
      if(renderer.shadowMap.enabled&&renderer.shadowMap.needsUpdate)
        scene.traverse(o=>{if(o.isMesh&&o.castShadow&&!permanentCasters.has(o))o.castShadow=false;});
      renderer.autoClear=false;renderer.clear(true,true,true);renderer.render(scene,camera);

      if(playerVisible&&!scoped){renderer.clearDepth();renderer.render(gunScene,gunCam);}

      requestAnimationFrame(loop);
    }catch(error){window.__strike3DActive=false;console.warn('STRIKEZONE: GPU renderer runtime exception; reverting to classic rendering.',error);
      renderer.domElement.remove();renderer.dispose();updateStatus('CLASSIC WEBGL · GRAPHICS FALLBACK');updateTag('CLASSIC WEBGL · SAFE MODE');}
  }
  window.__strike3DActive=true;
  requestAnimationFrame(loop);
}