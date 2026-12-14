/* STRIKEZONE v3.43: rigged, skinned tactical soldier.
   Source: three.js example Soldier.glb — Vanguard by T. Choonyung/Mixamo.
   Loaded as a game asset; skeleton animation is part of the playable game.
   If the remote sample cannot load the existing procedural FPS rigs remain available.
*/
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.1/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'https://cdn.jsdelivr.net/npm/three@0.160.1/examples/jsm/utils/SkeletonUtils.js';

// v3.46: the complete 2.1MB skinned GLB is bundled on our OWN GitHub Pages.
// No public-CDN 3D model dependency remains; animation, skin, and textures
// are all inside assets/soldier.glb.
const MODEL_URLS=['./assets/soldier.glb'];
const LIMIT=10;
function poseClass(id){return id===1?'raptor':id===2||id===5?'ranger':id===7?'aegis':id===6?'nova':id===8?'blade':'vanguard';}
export async function loadTacticalSoldiers(THREE,scene){
 const loader=new GLTFLoader();
 // Prefer the stable local path anchored to this module rather than whichever
 // URL the visitor used (including ?utm_source and cache-busting).
 const modelAddress=new URL('./assets/soldier.glb',import.meta.url).href;
 let asset=null,lastError=null;
 for(const url of [modelAddress]){
  try{asset=await loader.loadAsync(url);if(asset?.scene)break;}
  catch(error){lastError=error;console.warn('STRIKEZONE soldier mirror unavailable:',url,error);}
 }
 if(!asset?.scene)throw new Error('Rigged soldier failed to load: '+(lastError?.message||'asset missing'));
 // Avoid half-loaded/corrupt cached content being displayed as a giant boot.
 if(!asset.animations?.length)throw new Error('Bundled soldier is missing animations');
 const clips=Object.fromEntries(asset.animations.map(a=>[a.name.toLowerCase(),a]));
 // Bounds from the static imported scene are NOT reliable for Mixamo skinning.
 // We fit each animated rig after its first Idle pose instead.
 const TARGET_HEIGHT=1.83;
 const initialBounds=new THREE.Box3().setFromObject(asset.scene,true);
 if(initialBounds.isEmpty())throw new Error('Imported soldier has no visible geometry');
 const TEAM=[0x49c5ff,0xff6655];
 const finishes=[0x858b83,0x637484,0x888969,0x8d7858,0x806e63,0x9f9a83,0x7293a4,0x757f89,0x887169];
 const materialSteel=new THREE.MeshStandardMaterial({color:0x252d32,roughness:.54,metalness:.64});
 const materialGrip=new THREE.MeshStandardMaterial({color:0x111a20,roughness:.83});
 const materialTan=new THREE.MeshStandardMaterial({color:0x887b65,roughness:.82,metalness:.10});
 const cyan=new THREE.MeshBasicMaterial({color:0x48deff});
 const red=new THREE.MeshBasicMaterial({color:0xf56c75});
 const cubeGeo=new THREE.BoxGeometry(1,1,1);
 const cylGeo=new THREE.CylinderGeometry(1,1,1,10);
 function cube(host,mat,x,y,z,w,h,d){
  const o=new THREE.Mesh(cubeGeo,mat);
  o.position.set(x,y,z);o.scale.set(w,h,d);o.castShadow=true;
  host.add(o);return o;
 }
 function cylinder(host,mat,x,y,z,r,length){
  const o=new THREE.Mesh(cylGeo,mat);o.position.set(x,y,z);
  o.scale.set(r,length,r);o.rotation.x=Math.PI/2;o.castShadow=true;
  host.add(o);return o;
 }
 function equipWeapon(root,weapon){
  const gun=new THREE.Group();root.add(gun);
  const role=poseClass(weapon);
  const isShield=weapon===7,isSaber=weapon===8,isEnergy=weapon===6,isSidearm=weapon===4;
  // Compact silhouette in front of the vest, rather than a giant cuboid face-covering gun.
  gun.position.set(isShield?.02:-.03,isShield?1.20:1.27,.30);
  gun.rotation.set(0,-.17,-.19);
  if(isShield){
   cube(gun,materialGrip,0,0,.11,.67,.88,.095);
   cube(gun,materialSteel,0,.32,.17,.69,.15,.12);
   cube(gun,materialSteel,-.30,.03,.18,.09,.77,.12);
   cube(gun,materialSteel,.30,.03,.18,.09,.77,.12);
   cube(gun,new THREE.MeshStandardMaterial({color:0x5e98ab,roughness:.27,metalness:.35}),0,.18,.22,.48,.23,.026);
   return gun;
  }
  if(isSaber){
   gun.position.set(.20,1.14,.34);gun.rotation.x=-.1;
   cube(gun,materialSteel,0,0,.13,.12,.12,.31);
   cube(gun,cyan,0,0,.75,.075,.075,1.02);
   return gun;
  }
  const receiver=isEnergy?.26:isSidearm?.13:.19;
  const length=weapon===5?.82:weapon===2?.68:weapon===1?.41:isSidearm?.27:isEnergy?.55:.52;
  cube(gun,materialSteel,0,0,.18,receiver,.15,length);
  cube(gun,materialGrip,0,.081,.15,receiver*.84,.035,length*.7);
  if(!isSidearm){
   cube(gun,materialTan,0,-.05,-.22,.15,.13,.31);
   cube(gun,materialGrip,0,-.18,.11,.11,.29,.12);
   cube(gun,materialSteel,0,-.13,.01,.10,.24,.13);
  }else cube(gun,materialGrip,0,-.16,.11,.09,.22,.11);
  cylinder(gun,materialSteel,0,.005,length*.79+.21,isSidearm?.025:.036,length*.75);
  cube(gun,materialSteel,0,.14,.03,.095,.09,.14);
  if(role==='ranger'){
   cube(gun,materialGrip,0,.20,.08,.12,.10,.28);
   cylinder(gun,materialSteel,0,.20,.37,.045,.20);
  }
  if(role==='nova'){
   cube(gun,materialGrip,0,.035,.45,.30,.22,.58);
   for(const side of [-1,1])cube(gun,cyan,side*.13,.06,.48,.025,.08,.48);
  }
  return gun;
 }
 // Use ORIGINAL geometry bounds with a single matrixWorld transform. Three's
 // Box3.setFromObject(..., true) traverses SkinnedMesh vertices with skinning
 // already applied, then applies the parent transform again: for this model
 // the resulting height changes QUADRATICALLY with scale (0.005 -> 670m).
 // Plain geometry boxes are stable, linear, and adequate for camera framing.
 function geometryWorldBounds(group){
  group.updateWorldMatrix(true,true);
  const b=new THREE.Box3().makeEmpty();
  group.traverse(mesh=>{
   if(!mesh.isMesh||!mesh.geometry?.attributes?.position)return;
   if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
   const local=mesh.geometry.boundingBox;
   if(!local||local.isEmpty())return;
   b.union(local.clone().applyMatrix4(mesh.matrixWorld));
  });
  return b;
 }
 function makeUnit(preview=false){
  const container=new THREE.Group();
  const figure=new THREE.Group();container.add(figure);
  const rig=cloneSkeleton(asset.scene);
  // Preserve the imported GLB scene's native transform. Overwriting rig.scale
  // is why boots became enormous while world-sized weapon props floated.
  const normalizedBody=new THREE.Group();
  normalizedBody.add(rig);
  figure.add(normalizedBody);
  let calibrated=false;
  function calibrateAnimatedBody(){
   if(calibrated)return;
   // Measure actual skinned vertices AFTER AnimationMixer applies the idle pose.
   // Computing the bounding box at load time caused only enormous boots to appear.
   normalizedBody.position.set(0,0,0);
   normalizedBody.rotation.set(0,0,0);
   normalizedBody.scale.set(1,1,1);
   container.position.set(0,0,0);
   container.rotation.set(0,0,0);
   figure.rotation.set(0,0,0);
   rig.updateWorldMatrix(true,true);
   // Soldier.glb comes from a Mixamo export with a very small native unit
   // scale. Values below 0.1 are valid and were incorrectly rejected on
   // desktop AND phones even though the skinned character loaded correctly.
   const posedBox=geometryWorldBounds(normalizedBody);
   const size=posedBox.getSize(new THREE.Vector3());
   if(posedBox.isEmpty()||!Number.isFinite(size.y)||size.y<1e-6)
     throw new Error('Rig geometry has no valid bounds: '+size.y);
   console.info('STRIKEZONE geometry-world soldier height',size.y,'normalizing to',TARGET_HEIGHT);
   const scale=TARGET_HEIGHT/size.y;
   const mid=posedBox.getCenter(new THREE.Vector3());
   normalizedBody.scale.setScalar(scale);
   // The +X/+Z offsets compensate for the following 180° rotation.
   normalizedBody.position.set(mid.x*scale,-posedBox.min.y*scale,mid.z*scale);
   normalizedBody.rotation.y=Math.PI;
   normalizedBody.updateWorldMatrix(true,true);
   const check=geometryWorldBounds(normalizedBody);
   const actualHeight=check.getSize(new THREE.Vector3()).y;
   if(!Number.isFinite(actualHeight)||Math.abs(actualHeight-TARGET_HEIGHT)>.16)
     throw new Error('Animated soldier normalization failed: '+actualHeight);
   calibrated=true;
  }
  const bodyColors=[];
  rig.traverse(object=>{
   if(!object.isMesh)return;
   object.castShadow=true;object.receiveShadow=true;
   if(object.material){
    const mats=Array.isArray(object.material)?object.material:[object.material];
    const unique=mats.map(mat=>mat.clone());
    object.material=Array.isArray(object.material)?unique:unique[0];
    bodyColors.push(...unique.filter(x=>x?.color));
   }
  });
  // Real armor geometry & proportions come from the rigged model. Only team
  // patches and weapon props are procedural: they never replace the human mesh.
  const patches=[];
  for(const side of [-1,1]){
   const patch=cube(figure,new THREE.MeshStandardMaterial({color:TEAM[0],roughness:.70}),side*.25,1.48,.03,.098,.087,.227);
   patch.rotation.z=side*.12;patch.visible=!preview;patches.push(patch);
  }
  const weaponHost=new THREE.Group();figure.add(weaponHost);
  const skins=new Map();
  // Do not show uncalibrated block weapons in the close-up operator preview:
  // the imported human silhouette should be visible without floating props.
  weaponHost.visible=!preview;
  const muzzle=new THREE.Mesh(new THREE.OctahedronGeometry(.09,0),
   new THREE.MeshBasicMaterial({color:0xffdb7e,transparent:true,opacity:.88}));
  muzzle.position.set(0,1.28,1.13);figure.add(muzzle);muzzle.visible=false;
  let weapon=-1,team=-1;
  const mixer=new THREE.AnimationMixer(rig);
  const state={name:'',action:null};
  function changePose(name){
   if(name===state.name)return;
   const clip=clips[name]||clips.idle||asset.animations[0];
   if(!clip)return;
   const next=mixer.clipAction(clip);
   next.reset().fadeIn(.19).play();
   if(state.action&&state.action!==next)state.action.fadeOut(.19);
   state.action=next;state.name=name;
  }
  changePose('idle');
  let lastWalking=0,phase=0;
  return {
   root:container,
   bodyBounds(){
    if(!calibrated)return null;
    normalizedBody.updateWorldMatrix(true,true);
    return geometryWorldBounds(normalizedBody);
   },
   sync(actor,delta,previewTime,rotation){
    container.visible=!!actor;
    if(!actor)return;
    const w=actor.weapon??0,side=actor.team===1?1:0;
    if(team!==side||weapon!==w){
     for(const m of bodyColors){
      m.color.setHex(finishes[w]||finishes[0]);
      if(!preview)m.color.lerp(new THREE.Color(side?0xef6141:0x408ccc),.26);
      m.roughness=.65;m.metalness=.19;m.envMapIntensity=.52;
     }
     for(const patch of patches)patch.material.color.setHex(TEAM[side]);
     team=side;
    }
    if(weapon!==w){
     weaponHost.clear();
     if(!preview){
      if(!skins.has(w)){
       const host=new THREE.Group();
       equipWeapon(host,w);skins.set(w,host);
      }
      weaponHost.add(skins.get(w));
     }
     weapon=w;
    }
    const move=preview?0:Math.abs((actor.walk??0)-lastWalking);
    lastWalking=actor.walk??0;
    const walking=!preview&&move>.04&&!actor.downed;
    changePose(walking?(move>.23?'run':'walk'):'idle');
    // Only advance animation clocks when visible, cap to avoid giant jumps.
    mixer.update(Math.min(.07,Math.max(.001,delta)));
    calibrateAnimatedBody();
    if(preview){
     container.position.set(0,0,0);
     container.rotation.y=rotation;
     figure.rotation.set(0,Math.sin(previewTime*.68)*.012,0);
     muzzle.visible=false;
    }else{
     container.position.set(actor.x,floorY(actor),actor.z);
     container.rotation.y=actor.yaw||0;
     figure.rotation.set(0,0,0);
     if(actor.downed){
      figure.rotation.x=Math.min(1,Math.max(0,actor.fall||0))*1.38;
     }
     muzzle.visible=!actor.downed&&Number.isFinite(actor.lastFiredAt)&&
       previewTime-actor.lastFiredAt<.085&&previewTime>=actor.lastFiredAt&&
       ![7,8].includes(w);
    }
   }
  };
 }
 function floorY(actor){
  // Host will supply world elevation. Terrain correction occurs in update().
  return (actor.airHeight||0)+(actor.floor||0);
 }
 const units=Array.from({length:LIMIT},()=>makeUnit());
 for(const unit of units){scene.add(unit.root);unit.root.visible=false;}
 return {
  loaded:true,
  update(actors,dt,clock,floorHeight){
   const length=Math.min(LIMIT,actors.length);
   for(let i=0;i<units.length;i++){
    const soldier=units[i],actor=actors[i];
    if(i>=length||!actor){soldier.root.visible=false;continue;}
    // Keep ground level consistent with the existing physics map's floors.
    actor.floor=floorHeight(actor.x,actor.z);
    soldier.sync(actor,dt,clock,0);
   }
  },
  createPreview(){
   return makeUnit(true);
  },
  hide(){
   for(const unit of units)unit.root.visible=false;
  }
 };
}
