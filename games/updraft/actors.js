import {T,V,scene,Batch,U,texture,canvas,mix,damp,clamp,turn,max,min,abs,sin,cos,tau,glow} from './engine.js'
const vec=V(), white=0xffffff
const boyMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:.04})
export async function makeBoy(){
 const response=await fetch('media/kai.bin')
 if(!response.ok)throw Error('Missing character model')
 const data=new DataView(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
 let i=0,word=()=>{i+=2;return data.getUint16(i-2,true)},v=()=>{i+=2;return data.getInt16(i-2,true)/16000}
 let root=new T.Group(),bones={},pivots={}
 scene.add(root)
 for(let id of ['body','head','ls','le','lh','lt','lk','lf','rs','re','rh','rt','rk','rf']){
   const count=word(),len=word(),pivot=V(v(),v(),v())
   let g=new T.BufferGeometry(),pos=[],norm=[],col=[],c=new T.Color()
   for(let j=0;j<count;j++){
    pos.push(v(),v(),v());for(let k=0;k<3;k++)norm.push(data.getInt8(i++)/126)
    c.setRGB(data.getUint8(i++)/255,data.getUint8(i++)/255,data.getUint8(i++)/255,T.SRGBColorSpace);col.push(c.r,c.g,c.b)
   }
   g.setIndex(Array.from({length:len},word))
   for(let [k,a] of Object.entries({position:pos,normal:norm,color:col}))g.setAttribute(k,new T.Float32BufferAttribute(a,3))
   let node=bones[id]=new T.Mesh(g,boyMat),s=id[0]
   let parent=id==='head'?'body':({s:'body',e:s+'s',h:s+'e',k:s+'t',f:s+'k'})[id[1]]
   pivots[id]=pivot;node.position.copy(pivot)
   if(parent)node.position.sub(pivots[parent])
   ;(bones[parent]||root).add(node)
 }
 let hands=[bones.lh,bones.rh],aura=hands.map(h=>{let x=glow(0x34fff6,.61,.68,h);x.position.y=-.066;return x})
 let phase=0,bank=0
 return {root,hands,update(p,dt,t){
   const fly=p.fly||!p.grounded,speed=Math.hypot(p.vel.x,p.vel.z)
   let run=clamp(speed/6.5),stride=clamp(speed/2.5),fast=fly?clamp(speed/32):0
   let charge=p.charge||0,guard=p.guard,held=p.held,kind=p.action,attack=p.swing>0?sin(Math.PI*clamp(1-p.swing/p.duration)**.72):0
   phase+=dt*(3.8+speed*1.35);if(!fly&&speed<.08)stride=0
   root.position.copy(p.pos)
   root.position.y+=fly?.057*sin(t*2.4):-.025+.04*abs(sin(phase))*stride+.004*sin(t*3)
   let aim=guard||held||charge>0||attack>.12||fly
   root.rotation.y=turn(root.rotation.y,aim?-p.yaw:-p.face,14,dt)
   bank=damp(bank,clamp(p.strafe,-1,1)*fast,4,dt)
   const tilt=fly?-.11-fast*(1.04+clamp(p.pitch*.6,-.6,.49)):-.17*run
   bones.body.rotation.set(tilt*(1-attack*.68),attack*(p.hand?-.42:.42),-.55*bank+.022*sin(t*2.4),'YXZ')
   bones.head.rotation.set(-tilt*.72-.07+sin(t*2.4)*.028,fly?bank*.44:.15*sin(t*1.5),0)
   for(let j=0;j<2;j++){
    let s=j?'r':'l',signe=j?1:-1,sw=sin(phase)*signe*stride
    const punch=p.hand==j?attack:0
    let arm=fly?-.14-.23*fast+sin(t*2.7+j)*.09:-sw*.63-.14
    let spread=fly?.49-.13*fast+.079*sin(2.8*t+j):.137
    let elbow=fly?.21:.23+run*.86
    if(charge>0){arm=mix(arm,.63-tilt,charge);elbow=mix(elbow,1.18,charge);spread=mix(spread,.12,charge)}
    if(guard){arm=1.-tilt;spread=.24;elbow=1.06}
    if(held&&j==0){arm=1.31-tilt-p.pitch;elbow=.24;spread=.16}
    if(kind==='uppercut')arm-=attack*.34
    arm=mix(arm,1.48-p.pitch-tilt*.29,punch);elbow=mix(elbow,.12,punch)
    bones[s+'s'].rotation.set(arm,0,signe*mix(spread,.09,punch),'ZXY')
    bones[s+'e'].rotation.set(elbow,0,-signe*(guard?.56:.064))
    bones[s+'h'].rotation.set(.1+punch*.32,0,signe*.09)
    bones[s+'t'].rotation.set(fly?tilt*.75+(j?.13:-.11)+.09*sin(t*2.3+j):sw*(.53+.32*run)+.1*stride,0,signe*(fly?.14:.028))
    bones[s+'k'].rotation.x=fly?-.18-fast*.21-(j?.27:.01):-.09*stride-max(0,cos(phase)*signe)*stride*(.58+run*.63)
    bones[s+'f'].rotation.x=fly?-.57-.37*fast:-.15*sw-.37*max(0,cos(phase)*signe)*stride
    aura[j].visible=!!(fly||held||guard||punch||charge)
    aura[j].material.opacity=.59+.14*sin(8*t+2*j)+punch*.5
    aura[j].scale.setScalar(.53+.19*fast+punch*.61+(held?.36:0)+charge*(1.04+.087*sin(t*22)))
   }
   root.updateMatrixWorld()
 }}
}
// Draw all animated citizens and vehicles in batches, with one transform per moving part.
const sets={},frame=new T.Object3D(),temp=new T.Object3D(),ink=new T.Color(),solid=new T.MeshLambertMaterial({vertexColors:true})
const shadowPlane=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)
function pool(name,geo,capacity=240,mat=solid){
 let mesh=new T.InstancedMesh(geo,mat,capacity)
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;mesh.count=0;scene.add(mesh);sets[name]=mesh
}
function stamp(name,x,y,z,rx=0,ry=0,rz=0,color=white,sx=1,sy=1,sz=1,relative=false){
 let m=sets[name],i=m.count
 if(i>=m.instanceMatrix.count)return
 temp.position.set(x,y,z);temp.rotation.set(rx,ry,rz,'YXZ');temp.scale.set(sx,sy,sz);temp.updateMatrix()
 if(relative)temp.matrix.premultiply(frame.matrix)
 m.setMatrixAt(i,temp.matrix);m.setColorAt(i,ink.setHex(color));m.count++
}
export function beginActors(){for(let m of Object.values(sets))m.count=0}
export function endActors(){
 for(let m of Object.values(sets)){
  m.visible=m.count>0
  if(m.visible){m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true}
 }
}
function mesh(b){
 let g=new T.BufferGeometry()
 g.setIndex(b.index);g.setAttribute('position',new T.Float32BufferAttribute(b.p,3))
 g.setAttribute('normal',new T.Float32BufferAttribute(b.n,3))
 let a=[]
 for(let i=0;i<b.c.length;i+=3){
  ink.setRGB(b.c[i]/255,b.c[i+1]/255,b.c[i+2]/255,T.SRGBColorSpace);a.push(ink.r,ink.g,ink.b)
 }
 g.setAttribute('color',new T.Float32BufferAttribute(a,3));return g
}
function form(b,c,rows,n=10,sq=.8){
 let prev
 for(let [y,w,d,z=0,x=0] of rows){
   let pts=[]
   for(let i=0;i<n;i++){
     let a=tau*i/n,k=v=>Math.sign(v)*Math.pow(abs(v),sq)
     pts.push([x+w*k(cos(a)),y,z+d*k(sin(a))])
   }
   if(prev)for(let i=0;i<n;i++){let j=(i+1)%n;b.quad(prev[i],pts[i],pts[j],prev[j],c)}
   prev=pts
 }
}
function bean(b,c,x,y,z,w,h,d,n=10){
 form(b,c,[-1,-.74,-.24,.39,.78,1].map(f=>[y+h*f,w*Math.sqrt(1-f*f),d*Math.sqrt(1-f*f),z,x]),n,1)
}
export function setupActors(){
 const ctx=canvas(64),g=ctx.createRadialGradient(32,32,0,32,32,32)
 for(let [st,a] of [[0,.81],[.54,.52],[1,0]])g.addColorStop(st,'rgba(0,0,0,'+a+')')
 ctx.fillStyle=g;ctx.fillRect(0,0,64,64)
 pool('shade',shadowPlane,530,new T.MeshBasicMaterial({map:texture(ctx),transparent:true,opacity:.83,depthWrite:false}))
 let b=new Batch()
 form(b,white,[[.78,.17,.122],[.94,.168,.126],[1.09,.152,.111],[1.32,.218,.136],[1.4,.195,.116],[1.443,.064,.062]])
 pool('torso',mesh(b))
 b=new Batch();form(b,white,[[0,.008,.01],[.06,.047,.052],[.28,.07,.066],[.52,.087,.073],[.644,.071,.079],[.695,.025,.018]],7)
 pool('sleeve',mesh(b),460)
 b=new Batch();form(b,white,[[.027,.059,.078],[.11,.061,.059],[.39,.071,.082],[.49,.077,.074],[.83,.091,.116],[.891,.089,.11]],8)
 form(b,0x515661,[[.006,.067,.129,-.05],[.056,.069,.128,-.05],[.118,.063,.072]],8)
 pool('trouser',mesh(b),460)
 for(let variant=0;variant<4;variant++){
  b=new Batch()
  let skin=[0xcd8b65,0x784435,0xf4be9b,0xbd825a][variant],hair=[0x161619,0x301e1a,0x6c4830,0x161e2a][variant]
  bean(b,skin,0,1.437,0,.065,.089,.069,6)
  bean(b,skin,0,1.57,-.012,.11,.144,.124)
  bean(b,hair,0,1.64,.009,.12,.103,.134)
  bean(b,hair,0,1.577,.055,.108,.109,.078)
  if(variant==2)bean(b,hair,0,1.51,.125,.125,.203,.081)
  if(variant==3){b.box(0,1.653,-.11,.227,.024,.18,0x141b28);b.box(0,1.676,-.116,.049,.045,.022,0xfcc357)}
  else for(let a of [-1,1])b.box(.041*a,1.576,-.129,.028,.012,.019,0x251b1a)
  pool('head'+variant,mesh(b))
 }
 b=new Batch()
 b.box(0,.95,-.124,.093,.41,.05,0x181f25);b.box(0,1.25,-.15,.31,.056,.025,0xa4b4bc);b.box(0,1.26,.127,.32,.078,.022,0xb2bcc6)
 b.box(0,.864,0,.375,.08,.282,0x15171a)
 pool('badge',mesh(b),32)
 b=new Batch();bean(b,0xc28261,0,0,0,.043,.082,.052,6);pool('hand',mesh(b),460)
 b=new Batch();b.box(0,-.46,0,.91,.92,.91,0x946342,0,1,1,0xaa805b,true)
 for(let i of [-.33,.33]){b.box(i,-.47,0,.087,.951,.942,0x423e37);b.box(0,i,0,.948,.09,.952,0x594b37)}
 b.box(0,-.08,.459,.28,.17,.015,0xe8dbbf)
 pool('crate',mesh(b),340)
 for(let variant=0;variant<2;variant++){
   b=new Batch()
   let back=variant?.78:.49
   form(b,0x222830,[[.15,.84,2.04],[.239,.904,2.105],[.276,.925,2.114]],16,.4)
   form(b,0xf3f1ef,[[.247,.927,2.099],[.46,.938,2.17],[.69,.921,2.14],[.793,.899,2.03],[.88,.839,1.55,.22],[.894,.81,1.44,.21]],16,.38)
   form(b,white,[[.816,.851,1.395,.22],[1.41,.663,.56+back,back-.16],[1.462,.581,.456+back,back-.16],[1.47,0,0,.41]],16,.46)
   pool('body'+variant,mesh(b),370)
   b=new Batch()
   form(b,0x1b3141,[[.89,.856,1.449,.21],[1.375,.7,.621+back,back-.16]],16,.46)
   for(let s of [-1,1]){
     b.box(s*.855,.861,.394,.04,.378,.072,0x1c252e)
     b.box(s*.949,.93,-.743,.157,.112,.222,0x24303b)
     for(let z of [-1.36,1.34]){
       let x=s*.895
       b.pipe([x-.12,.34,z],[x+.12,.34,z],.346,0x15191d,0,12)
       for(let [k,r,c] of [[.124,.346,0x171b20],[.128,.23,0x8a8b90],[.133,.159,0x353a42],[.137,.067,0xafadac]]){
         b.pipe([x+s*k,.34,z],[x+s*(k+.001),.34,z],r,c,0,12,0)
       }
     }
     b.box(s*.634,.542,-2.142,.46,.139,.046,0xcee2e7)
     b.box(s*.614,.585,2.143,.47,.149,.044,0xee3122)
     for(let z of [-.24,.79])b.box(s*.936,.689,z,.035,.042,.202,0xaeb1b6)
   }
   b.box(0,.354,-2.164,.887,.175,.033,0x1d2228)
   b.box(0,.36,2.176,.465,.165,.012,0xc5c4af)
   pool('parts'+variant,mesh(b),370)
 }
 b=new Batch();b.box(0,1.48,0,.71,.217,.29,0xf8b626)
 for(let z of [-.15,.15])for(let i=-2;i<=2;i++)b.box(i*.127,1.531,z,.073,.08,.014,0x18191c)
 for(let side of [-1,1])b.box(side*.93,.512,0,.024,.146,1.74,0x242633)
 pool('taxi',mesh(b),140)
 b=new Batch();b.box(0,1.47,0,1.11,.08,.24,0x212629);b.box(-.292,1.54,0,.455,.13,.229,0xe43a29);b.box(.292,1.54,0,.455,.13,.229,0x1f5ee7)
 for(let a of [-1,1])b.box(a*.93,.384,0,.029,.364,1.75,0x1a253d)
 pool('patrol',mesh(b),32)
 pool('lamp',new T.SphereGeometry(1,6,4),700,new T.MeshBasicMaterial())
}
export function shadow(x,y,z,size=1.72,w=size,rot=0){stamp('shade',x,y,z,0,rot,0,white,w,1,size)}
export function person(o,t){
 let {pos,face=0,step=0,move=0,shirt=0x458ba0,skin=0,pants=0x222c3b,height=1,attack=0}=o
 frame.position.copy(pos);frame.position.y+=abs(sin(step))*.045*move
 frame.scale.setScalar(height);frame.rotation.set(0,-face,0);frame.updateMatrix()
 let add=(id,x,y,z,c,r=0,rz=0)=>stamp(id,x,y,z,r,0,rz,c,1,1,1,true)
 add('torso',0,0,0,shirt);add('head'+skin,0,0,0,white)
 if(o.role==='police')add('badge',0,0,0,white)
 for(let s of [-1,1]){
    let a=sin(step)*.56*s*move,arm=-.8*a-.077+(s==1?-attack*1.48:0)
    add('trouser',s*.092,.866*(1-cos(a)),-.863*sin(a),pants,a)
    let y=1.365-.636*cos(arm),z=-.636*sin(arm)
    add('sleeve',s*.28,y,z,shirt,arm,s*.107)
    add('hand',s*.266,y-.044,z,white)
 }
 shadow(pos.x,pos.y+.037,pos.z,1.38,.89)
}
export function car(o,t,near=true){
 let p=o.pos,y=-o.face,j=o.variant||0
 frame.position.copy(p);frame.rotation.set(o.spin||0,y,.0,'YXZ');frame.scale.setScalar(1);frame.updateMatrix()
 let item=(n,c=white)=>stamp(n,0,0,0,0,0,0,c,1,1,1,true)
 item('body'+j,o.color);item('parts'+j)
 if(o.type==='taxi'||o.type==='patrol')item(o.type)
 if(o.type==='patrol')stamp('lamp',.29*Math.sign(sin(t*12)),1.65,0,0,0,0,sin(t*12)>0?0x65b8ff:0xff371f,.27,.118,.134,true)
 if(near){
   if(p.y<.5)shadow(p.x,.078,p.z,6.4,3.52,y)
   for(let s of [-1,1]){
    stamp('lamp',s*.634,.626,-2.168,0,0,0,0xfff1cf,.21,.059,.062,true)
    stamp('lamp',s*.622,.66,2.153,0,0,0,o.brake?0xff5032:0xac2715,.216,.047,.06,true)
   }
 }
}
export function crate(o){
 let p=o.pos;stamp('crate',p.x,p.y,p.z,o.spin||0,o.face||0)
 if(p.y<1)shadow(p.x,.19,p.z,1.89)
}
export function light(x,y,z,color,size=.22){stamp('lamp',x,y,z,0,0,0,color,size,size*.74,size)}
