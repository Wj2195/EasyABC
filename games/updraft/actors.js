import {T,V,scene,camera,Batch,U,texture,canvas,mix,damp,clamp,turn,max,min,abs,sin,cos,tau,glow} from './engine.js'
import {aura as bodyAura} from './energy.js'
import {heroes} from './heroes.js'
const vec=V(), white=0xffffff,navy=0x1c2c40,graphite=0x28292b,silver=0xbfc4c8
const boyMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:.04})
export async function makeBoy(index=0){
 const hero=heroes[index]||heroes[0]
 const response=await fetch('media/'+hero.file+'.bin')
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
 let hands=[bones.lh,bones.rh],aura=hands.map(h=>{let x=glow(hero.color,.61,.68,h);x.position.y=-.066;return x})
 const energy=bodyAura(root,index)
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
   if(p.seated){
    root.rotation.set(0,-p.face,0)
    root.position.copy(p.pos)
    bones.body.rotation.set(-.08,0,.018*sin(t*3));bones.head.rotation.set(.018,.29*sin(t*.74),0)
    for(let l of ['l','r']){
      bones[l+'t'].rotation.set(1.48,0,l==='l'?-.15:.15)
      bones[l+'k'].rotation.x=-1.44;bones[l+'f'].rotation.x=-.16
      bones[l+'s'].rotation.set(.14,0,l==='l'?-.18:.18);bones[l+'e'].rotation.set(1.31,0,0)
    }
    for(let x of aura)x.visible=false
   }
   energy(p,t)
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
export function mesh(b){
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
 // Close-up heads, accessories and articulated clothing share the crowd's instanced draws.
 for(let j=0;j<4;j++){
  const skin=[0xcc8b66,0x88513d,0xf3bf9c,0xc58761][j],hair=[0x211d1b,0x2b201c,0x75442e,0x111922][j]
  b=new Batch()
  form(b,skin,[[1.37,.062,.07],[1.48,.061,.07],[1.495,.052,.072]],10)
  form(b,skin,[[1.429,.041,.042,-.057],[1.461,.076,.087,-.035],[1.511,.094,.118,-.013],[1.565,.103,.133,-.007],[1.638,.102,.122],[1.691,.083,.105],[1.709,.025,.05]],16,.88)
  for(let s of [-1,1]){
    bean(b,skin,s*.104,1.554,.001,.017,.036,.021,7)
    bean(b,0xe7d6c8,s*.043,1.564,-.132,.021,.008,.007,8)
    bean(b,0x251d1a,s*.044,1.564,-.139,.008,.009,.0031,8)
    b.pipe([s*.018,1.583,-.141],[s*.071,1.589,-.118],.006,hair,0,6,.003)
  }
  form(b,skin,[[1.511,.014,.012,-.135],[1.522,.018,.024,-.142],[1.566,.009,.01,-.134]],7)
  bean(b,0x884c40,0,1.49,-.128,.028,.0058,.006,8)
  bean(b,hair,0,1.643,.019,.116,.097,.131,14)
  bean(b,hair,0,1.56,.087,.093,.103,.064,10)
  if(j===2){
    for(let s of [-1,1])bean(b,hair,s*.096,1.543,.04,.034,.155,.077,9)
    bean(b,hair,0,1.49,.134,.115,.2,.061,9)
    bean(b,hair,.019,1.67,-.047,.093,.06,.106,10)
  }else if(j===3){
    form(b,navy,[[1.62,.124,.137],[1.69,.137,.139],[1.732,.073,.095],[1.736,0,0]],14)
    bean(b,0x111b2d,0,1.636,-.128,.121,.015,.103)
    b.box(0,1.656,-.142,.041,.043,.018,0xe6be66)
  }else{
    for(let k=0;k<8;k++)bean(b,hair,(k-3.5)*.025,1.645+.03*sin(k*.5),-.083+.009*abs(k-3),.031,.041+.022*cos(k),.059,6)
    if(j===1)bean(b,hair,0,1.449,-.07,.066,.026,.043,9)
  }
  pool('nearFace'+j,mesh(b),60)
 }
 b=new Batch()
 for(let a of [-1,1]){
  b.box(.049*a,1.55,-.148,.076,.044,.009,0x223349)
  b.pipe([.088*a,1.578,-.142],[.111*a,1.569,.017],.004,graphite)
 }
 b.box(0,1.569,-.15,.032,.006,.01,graphite);pool('glasses',mesh(b),48)
 b=new Batch()
 form(b,0x2d3034,[[.812,.178,.124],[.868,.18,.133]],11)
 b.box(0,.821,-.134,.076,.041,.012,silver)
 b.pipe([0,.872,-.124],[0,1.327,-.139],.006,0xadb3b1)
 for(let s of [-1,1]){
   b.pipe([.074*s,1.422,-.078],[0,1.322,-.144],.019,0xe1ded5,0,5,.009)
   b.box(.109*s,1.157,-.127,.086,.073,.019,0x424754)
   b.box(.109*s,1.226,-.14,.089,.016,.017,silver)
 }
 pool('jacket',mesh(b),80)
 b=new Batch()
 form(b,0x30343d,[[.98,.1,.074,.145],[1.03,.16,.104,.173],[1.302,.154,.103,.162],[1.36,.116,.082,.136]],10)
 b.box(0,1.035,.276,.197,.114,.037,0x566071)
 for(let s of [-1,1]){
   b.pipe([s*.167,1.38,.073],[s*.164,1.394,-.087],.026,0x30343d)
   b.pipe([s*.164,1.394,-.087],[s*.14,1.166,-.118],.023,0x373e46)
   b.pipe([s*.14,1.166,-.118],[s*.163,1.035,.021],.019,0x272d33)
 }
 pool('rucksack',mesh(b),48)
 // Twin cowlings, shoulder harness, vented centre pack and lit exhausts.
 b=new Batch()
 b.box(0,.97,.207,.35,.46,.196,0x282e37)
 for(let i=0;i<4;i++)b.box(0,1.07+i*.062,.316,.22,.028,.035,0x888e97)
 for(let s of [-1,1]){
   const x=s*.253,z=.25
   b.pipe([.12*s,1.27,z],[.148*s,1.432,-.062],.038,0x232a39)
   b.pipe([.148*s,1.432,-.062],[.135*s,1.11,-.132],.031,0x242d37)
   b.pipe([x,.933,z],[x,1.451,z],.115,0x414959,0,12)
   b.pipe([x,1.451,z],[x,1.534,z],.113,0xb4bdc4,0,12,.024)
   b.pipe([x,.926,z],[x,.817,z],.085,0x151e2d,0,12,.121)
   for(let h of [.84,.96,1.35])b.pipe([x,h,z],[x,h+.049,z],.119,h>1?0xe2492d:0xd3d5d6,0,12)
   b.pipe([x,1.07,z],[x,1.265,z],.12,0xa4311f,0,12)
 }
 pool('jetpack',mesh(b),6)
 b=new Batch();form(b,white,[[-.429,.068,.072],[-.39,.077,.078],[-.17,.094,.112],[-.06,.097,.108],[.048,.085,.093]],9);pool('thigh',mesh(b),160)
 b=new Batch();form(b,white,[[-.39,.057,.063],[-.35,.072,.068],[-.128,.081,.083,.016],[-.048,.076,.078],[.043,.069,.072]],9);pool('calf',mesh(b),160)
 b=new Batch();form(b,0x242932,[[-.053,.066,.134,-.043],[-.034,.074,.133,-.05],[.017,.068,.117,-.041],[.059,.054,.058,.008]],10,.67)
 form(b,0xcfc9c1,[[-.068,.07,.133,-.049],[-.045,.071,.134,-.049]],10,.6)
 b.box(0,.017,-.083,.059,.015,.036,0x767b81);pool('shoe',mesh(b),160)
 b=new Batch();form(b,white,[[-.32,.059,.066],[-.278,.069,.071],[-.102,.084,.082],[.026,.075,.083],[.061,.046,.049],[.069,.01,.012]],9);pool('upperArm',mesh(b),160)
 b=new Batch();form(b,white,[[-.307,.045,.043],[-.23,.055,.057],[-.099,.067,.068],[.031,.057,.061]],9)
 form(b,0x535761,[[-.31,.049,.047],[-.27,.053,.055]],9);pool('forearm',mesh(b),160)

 pool('lamp',new T.SphereGeometry(1,6,4),700,new T.MeshBasicMaterial())
}
export function shadow(x,y,z,size=1.72,w=size,rot=0){stamp('shade',x,y,z,0,rot,0,white,w,1,size)}
export function person(o,t){
 let {pos,face=0,step=0,move=0,shirt=0x458ba0,skin=0,pants=0x222c3b,height=1,attack=0}=o
 const close=!!(o.held||o.thrown||camera.position.distanceToSquared(pos)<34*34)
 let down=!!o.down,air=o.held||o.thrown,jet=o.thrust&&!air&&!down
 if(air||down){move=0;attack=0}
 if(jet)move=0
 let spin=down?1.52:air?o.spin||0:o.stun>0?.23:0
 frame.position.copy(pos)
 frame.position.y+=down?.18:air?.83*(1-cos(spin)):abs(sin(step))*.04*move+.004*sin(t*2.6+(o.id||0))
 frame.scale.setScalar(height)
 frame.rotation.set(spin,-face+.042*sin(step)*move,air?sin(4*t)*.17:jet?.12*sin(1.17*t+o.home.z):0,'YXZ');frame.updateMatrix()
 let add=(id,x,y,z,c,r=0,rz=0)=>stamp(id,x,y,z,r,0,rz,c,1,1,1,true)
 add('torso',0,0,0,shirt);add((close?'nearFace':'head')+skin,0,0,0,white)
 if(close){
  if(o.id%4===0||o.role==='police')add('glasses',0,0,0,white)
  if(o.id%3!==1||o.kind!=='person')add('jacket',0,0,0,white)
  if(!o.jetpack&&(o.id%3===1||o.role==='criminal'))add('rucksack',0,0,0,white)
 }
 if(o.jetpack)add('jetpack',0,0,0,white)
 if(jet)for(let s of [-1,1]){
   let len=.36+.062*sin(t*29+s*2)
   stamp('lamp',s*.253,.829-len,.265,-.07,0,0,0xff803c,.077,len,.077,true)
   stamp('lamp',s*.253,.69,.25,0,0,0,0xffedbc,.093,.162,.089,true)
   stamp('lamp',s*.253,1.32,.248,0,0,0,0x87f4ff,.123,.026,.123,true)
 }
 if(o.role==='police')add('badge',0,0,0,white)
 for(let s of [-1,1]){
    let a=sin(step)*.56*s*move,arm=-.8*a+.075+(s===1?attack*1.48:0)
    if(air){a=.33+s*.42*sin(t*5);arm=1.14+.49*sin(t*8+s)}
    if(jet){a=.11+s*.24+.04*sin(t*3);arm+=.25}
    if(down){a=.045;arm=.04}
    if(close){
      const bend=down?.06:air?.57:jet?.74+s*.19:.065+max(0,s*cos(step))*.87*move
      const thigh=a+bend*.49,calf=thigh-bend
      let knee=.871-.413*cos(thigh),kz=-.413*sin(thigh)
      add('thigh',s*.094,.871,0,pants,thigh)
      add('calf',s*.094,knee,kz,pants,calf)
      add('shoe',s*.094,knee-.39*cos(calf),kz-.39*sin(calf),white,calf*.42)
      const elbow=arm+(down?.12:air?.61:.19+.4*move)*(1-attack)
      let x=s*.25,y=1.352-.308*cos(arm),z=-.308*sin(arm)
      add('upperArm',s*.216,1.352,0,shirt,arm,s*(air?.6:.112))
      if(air)x+=s*.105
      add('forearm',x,y,z,shirt,elbow)
      add('hand',x,y-.346*cos(elbow),z-.346*sin(elbow),[0xfff6ed,0xa6887c,0xfff5ed,0xead4bf][skin],elbow)
    }else{
      add('trouser',s*.092,.866*(1-cos(a)),-.863*sin(a),pants,a)
      let y=1.365-.636*cos(arm),z=-.636*sin(arm)
      add('sleeve',s*.28,y,z,shirt,arm,s*.107)
      add('hand',s*.266,y-.044,z,white)
    }
 }
 if(!air&&pos.y<.5)shadow(pos.x,pos.y+.037,pos.z,down?2.56:1.38,.89,-face)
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
