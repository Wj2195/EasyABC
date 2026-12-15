import {T, V, scene, camera, U, Batch, STEP as L,N,EDGE as E,mapSize, tau, sin,cos,abs,clamp,min,max,floor,hypot,rng,texture,canvas} from './engine.js'
export const city=new T.Group(),blocks=[],buildings=[],parks=[],trees=[],lots=[],props=[],lamps=[],stops=[],cabSpots=[]
scene.add(city)
const rand=rng(739116),pick=a=>a[floor(rand()*a.length)]
export const places=[
 {id:'bank',name:'Meridian Bank',title:'Bank',action:'Open account',x:32,z:32,c:0x1f6565,sign:0,letter:'B',about:'Keep cash safe between rescues.'},
 {id:'shop',name:'Daylight Market',title:'Convenience store',action:'Shop',x:-32,z:32,c:0xaf4120,sign:1,letter:'S',about:'Buy a meal to restore your hunger bar.'},
 {id:'rest',name:'Cloud Nine',title:'Rest room',action:'Rest',x:32,z:138,c:0x695477,sign:2,letter:'Z',about:'Sleep here to restore health, rest, XP and stamina.'},
 {id:'fuel',name:'Volt Station',title:'Petrol station',action:'Visit',x:-32,z:138,c:0xbe7228,sign:3,letter:'P',about:'Pick up a taxi shift or get a drink.'}
]
const boards=[['MERIDIAN','BANK', '#103746','#77f5d7'],['daylight','MARKET','#e95b28','#fff6bb'],['CLOUD   NINE','REST   ROOMS','#322346','#efa2ff'],['VOLT','FUEL   +   GO','#fab433','#182434'],
['AEROTECH','A E R O S P A C E','#193344','#70e8ed'],['ORBIT','REC  CLUB','#df5941','#ffc29a'],['8 : 08','FM    /    RADIO','#142330','#fde8b8'],['SOBA','N O O D L E S','#b83532','#f1d9b3'],['JUNO','A T E L I E R','#202127','#fbdfcb'],['PORT','COFFEE','#174942','#f2bd68'],['PIXEL','ARCADE','#393157','#a8ddea'],['CENTRAL','UTROPOLIS','#214059','#afd1ea'],['NORTH','FINANCIAL','#222932','#e0c9a9'],['LUMEN','STUDIOS','#304289','#f5b997'],['TAXI','CITY CABS','#f5b22b','#191c22'],['UTROPOLIS','POLICE','#1a3054','#a1d7f2']]
function atlas(){
 let ctx=canvas(2048,1024)
 boards.forEach(([a,b,c,d],i)=>{
   let x=(i%4)*512,y=floor(i/4)*256
   ctx.fillStyle=c;ctx.fillRect(x,y,512,256);ctx.fillStyle=d;ctx.textAlign='center'
   ctx.font='bold 78px Arial';ctx.fillText(a,x+256,y+137,445)
   ctx.font='bold 36px Arial';ctx.fillText(b,x+256,y+196,434)
   ctx.fillRect(x+220,y+43,72,6)
 });U.atlas.value=texture(ctx)
}
export function sign(B,x,y,z,w,h,id,side=1,zFacing=true){
 let u=(id%4)/4,t=1-(1+floor(id/4))/4
 let p=(a,b)=>zFacing?[x+side*a,y+b,z]:[x,y+b,z-side*a]
 B.quad(p(-w/2,0),p(w/2,0),p(w/2,h),p(-w/2,h),0xffffff,11,u+.246,t+.244,u+.004,t+.005)
}
export function obstacle(x,z,w,d,h,extra={}){
 const b={x,z,w,d,h,a:x-w/2,b:x+w/2,c:z-d/2,e:z+d/2,...extra}
 buildings.push(b);return b
}
export function solidAt(x,z,rad=0){
 for(const b of buildings)if(x>b.a-rad&&x<b.b+rad&&z>b.c-rad&&z<b.e+rad)return b
}
export function trace(from,to,pad=.1){
 const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z
 let near=1,hit
 for(let b of buildings){
   if(max(from.x,to.x)<b.a-pad||min(from.x,to.x)>b.b+pad||max(from.z,to.z)<b.c-pad||min(from.z,to.z)>b.e+pad||min(from.y,to.y)>b.h+pad)continue
   let ax=(b.a-pad-from.x)/(dx||1e-8),bx=(b.b+pad-from.x)/(dx||1e-8)
   let az=(b.c-pad-from.z)/(dz||1e-8),bz=(b.e+pad-from.z)/(dz||1e-8)
   let ay=(-1-from.y)/(dy||1e-8),by=(b.h+pad-from.y)/(dy||1e-8)
   let entry=max(min(ax,bx),min(az,bz),min(ay,by),0)
   if(entry<near&&entry<=min(max(ax,bx),max(az,bz),max(ay,by))){near=entry;hit=b}
 }
 return {t:near,hit}
}
export function district(p){
 return abs(p.x)>544||abs(p.z)>544?'Harbourfront':p.z<-274?p.x>0?'Glass District':'The Heights':p.x<-230?'West End':p.x>260?'Eastbridge':p.z>273?'South Gardens':'Central'
}
const facades=[[0x7191a1,0x425e74,0x668691,0x537682,0x5a645f,0x908d8a],[0x998576,0x848184,0xb8ac96,0x8f807b,0xabc1c0],[0x788790,0x618ca4,0x515965,0x9da3a6],[0xb89e8b,0x988677,0xc3977a,0x878e9a,0xafb0af]]
const lit=[0x94efff,0xffc477,0xfd764c,0xff6656,0xaddfff]
function tower(B,D,x,z,w,d,h,s,f,scale,p){
 let k=h>95?pick([1,1,3]):1+floor(rand()*4)
 let col=p?p.c:pick(facades[k-1]),trim=pick([0x444951,0x293744,0x948c81,0x626466,0xb9b6ae])
 let width=2+rand()*1.27,glow=pick(lit),hv=3.0+rand()*.9
 let front=z+f*d/2,side=x+s*w/2
 let g=p?5.9:4.3
 B.box(x,.02,z,w,g,d,0x374856,5,2.48,3.6)
 B.box(x,g-.28,z,w+.47,.65,d+.47,col)
 D.box(x,.02,z,w+.11,.62,d+.11,trim)
 let base=g+.35
 let step= h>70&&rand()<.55,mid=step?h*(.6+rand()*.24):h
 B.box(x,base,z,w,mid-base,d,col,k,width,hv,0x565c63)
 if(step){
  B.box(x,mid,z,w-4,h-mid,d-4,col,k,width,hv,trim)
  B.box(x,mid-.3,z,w+.22,.37,d+.22,trim)
 }
 // Transoms, setback mullions and floor plates break long uniform facades.
 if(h>28 && rand()<.53)for(let i=0;i<=3;i++){
  let xx=x+(i/3-.5)*(w-.85)
  B.box(xx,g,z,.58,mid-g+.34,d+.49,trim)
 }
 if(h>51&&rand()<.49)for(let y=base+14;y<mid-3;y+=16.5)B.box(x,y,z,w+.4,.75,d+.4,trim)
 let rw=step?w-4:w,rd=step?d-4:d
 B.box(x,h-.31,z,rw+.3,.41,rd+.3,trim)
 B.box(x,h+.1,z,rw-1,.12,rd-1,0x49515a)
 if(h>100){
   B.box(x,h-1.6,z,rw+.16,.36,rd+.16,glow,10)
   let height=2+rand()*8
   B.box(x,h+.2,z,rw*.55,height,rd*.5,trim,3)
   if(rand()<.66){
     B.pipe([x,h+height,z],[x,h+height+17,z],.47,0x665f5c,0,7,.11)
     B.box(x,h+height+17,z,.46,.59,.46,0xff4831,10)
   }
 }else{
   B.box(x+w*.14,h+.22,z-d*.17,w*.32,2.27,d*.21,0x777876)
   for(let i=0;i<3;i++)B.box(x-w*.26,h+.22,z-d*.3+3*i,3.8,1.29,2.2,0x919697)
 }
 for(let a=-1;a<=1;a+=2){
  D.box(x+a*(w/2-.56),.01,z,.92,g,d+.39,trim)
  D.box(x,.01,z+a*(d/2-.54),w+.33,g,.92,trim)
 }
 let id=p?p.sign:4+floor(rand()*10)
 if(p||rand()<.77){
    sign(D,x,2.68,front+f*.48,p?11:8,p?2.89:1.78,id,f)
    sign(D,side+s*.48,2.77,z,8,1.68,id,s,false)
    D.box(x,2.57,front+f*.84,w*.77,.14,1.99,p?col:trim,0,2,3,trim,true)
    D.box(x,2.53,front+f*1.85,w*.75,.08,.075,p?0x5fffe2:0xffd188,10)
 }
 if(rand()<.28&&h>39){
    sign(B,x,mid-10,front+f*.4,w*.73,7,id,f)
    sign(B,side+s*.4,h*.23,z,d*.69,7,id,s,false)
 }
 if(p){
  p.door=V(x,.08,front+f*1.98);p.signDir=f
  D.box(x,.02,front+f*.14,4.3,2.6,.3,0x12232c)
  for(let i of [-1,1]){
   D.box(x+.86*i,.03,front+f*.32,1.61,2.5,.16,0x729799,5)
   D.box(x+2.17*i,.03,front+f*.31,.094,2.52,.26,0x73fff5,10)
   D.box(x+.21*i,.8,front+f*.49,.059,.62,.05,0xe1e3df)
  }
  D.box(x,.05,p.door.z,4.4,.076,1.84,0x253a42)
  D.box(x,.13,p.door.z+f*.92,4.3,.023,.046,0x6bfde6,10)
 }
 let b=obstacle(x,z,w,d,h+.23,{place:p,levels:Math.round(h/hv),k,col,trim,mid,rw,rd,front,f,side,s,base,hv})
 b.id=buildings.length-1;b.top=b.h;b.fall=b.burn=0;b.strength=b.hp=Math.round(295+1.85*h)
 if(p)p.building=b
 return b
}
const treeColors=[0x365b45,0x425e3d,0x547243,0x7e833f,0x526e46,0x55784d,0x507456,0xa37536,0xab6532]
function plant(D,x,z,h=5){
 trees.push({x,z,h,c:pick(treeColors)})
 D.pipe([x,.12,z],[x,h*.73,z],h*.04,0x56443b,0,6,h*.021)
 D.pipe([x,h*.42,z],[x+h*.21,h*.68,z-.15],h*.027,0x5e4838,0,5,.04)
}
function forest(){
 const g=new T.IcosahedronGeometry(1,1),pos=g.attributes.position
 let seed=rng(123),colors=[]
 for(let i=0;i<pos.count;i++){
   let x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),q=1+.13*sin(x*21+y*43+z*29),lum=.74+.23*y+seed()*.22
   pos.setXYZ(i,x*q,y*q,z*q);colors.push(lum,lum,lum)
 }
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 let mat=new T.MeshLambertMaterial({vertexColors:true})
 let m=new T.InstancedMesh(g,mat,trees.length*3),idx=0,a=new T.Object3D()
 for(let {x,z,h,c} of trees){
   for(let j=0;j<3;j++){
    a.position.set(x+(j-1)*h*.181,h*(j==1?.883:.713),z+(j==2?-.096:.067)*h)
    a.rotation.y=rand()*tau;a.scale.set(.264*h,h*(j==1?.353:.26),.281*h);a.updateMatrix()
    m.setMatrixAt(idx,a.matrix);m.setColorAt(idx++,new T.Color(c))
   }
 }
 m.frustumCulled=false
 let transforms=m.instanceMatrix.array.slice(),tones=m.instanceColor.array.slice(),lastX=-2000,lastZ=-2000
 city.add(m)
 updateForest=(p)=>{
   if(hypot(lastX-p.x,lastZ-p.z)<32)return
   lastX=p.x;lastZ=p.z
   let count=0
   trees.forEach((tree,i)=>{
    let d=(tree.x-p.x)**2+(tree.z-p.z)**2
    if(d>340**2)return
    let offset=i*3+(d<154**2?0:1),n=d<154**2?3:1
    m.instanceMatrix.array.set(transforms.subarray(offset*16,(offset+n)*16),count*16)
    m.instanceColor.array.set(tones.subarray(offset*3,(offset+n)*3),count*3)
    count+=n
   })
   m.count=count;m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true
 }
}
let updateForest=()=>{}
function street(D,x,z,s,across){
 let l=across?x:x+s*2.15,m=across?z+s*2.15:z
 D.pipe([x,0,z],[x,6.65,z],.106,0x313b46,0,5,.064)
 D.pipe([x,6.57,z],[l,7.14,m],.063,0x313b46,0,5)
 D.box(l,7.06,m,across?.44:1.14,.14,across?1.14:.44,0x414851,0,2,2,0x434549,true)
 D.box(l,7.017,m,across?.36:.97,.066,across?.97:.36,0xffdda9,10,2,2,0xffdfa9,true)
 lamps.push([l,6.97,m])
}
function green(B,D,x,z){
 parks.push({x,z})
 B.box(x,.15,z,L-27,.03,L-27,0x527846,8)
 for(let i of [-1,1]){
   B.box(x+.001,.19,z+i*19,L-27,0,3.87,0xc2b29d,7)
   B.box(x+i*19,.195,z,3.87,0,L-27,0xc2b29d,7)
 }
 B.box(x,.18,z,29,.53,23,0xb9bab3)
 B.box(x,.715,z,27.6,0,21.6,0x31828d,12)
 B.box(x,.71,z,5.6,.51,5.6,0x737879)
 for(let j=0;j<3;j++) B.pipe([x+3*j-3,1,z],[x+3-3*j,8+j*2,z+j-1],.68,0x93b9ba,0,6,.16)
 for(let a=0;a<24;a++){
  let dx=rand()*69-34.5,dz=(rand()*10+24)*(a%2?1:-1)
  plant(D,x+dx,z+dz,4.5+rand()*5.8)
 }
 for(let i of [-1,1])for(let j of [-1,1]){D.box(x+i*14,.19,z+j*16,3.32,.49,.72,0x905e43);D.box(x+i*14,.65,z+j*15.71,3.32,.51,.12,0x996446)}
}
function landmarks(){
 let B=new Batch()
 B.box(0,-5.5,0,E*2+34,5.5,E*2+34,0x6f7777)
 B.box(0,-2.9,0,4600,0,4600,0x20516a,12)
 B.box(0,.025,0,2*E+19,0,2*E+19,0x444952,6)
 // Long-span bridge across the harbour on the eastern approach.
 for(let axis=0;axis<2;axis++){
   const p=(x,y,z)=>axis?[z,y,-x]:[x,y,z]
   const box=(x,y,z,w,h,d,c,k=0)=>B.box(...p(x,y,z),axis?d:w,h,axis?w:d,c,k)
   box(1120,-.92,0,731,1,16,0x444a57)
   for(let s of [-1,1]){
    box(1120,.08,s*7.84,732,.87,.31,0x879597)
    for(let x of [918,1266]){
     box(x,-3,s*8,7,118,3.4,0xb7b9ad)
     for(let i=-8;i<=8;i++){
      B.pipe(p(x,.0+112-abs(i)*5.3,8*s),p(x+i*18,.9,s*7.78),.182,0xd5d0be,0,4)
     }
     box(x,102,0,5,4,18,0xa2a9ad);box(x,113,8*s,2,.75,2,0xff5442,10)
    }
   }
 }
 for(let i=0;i<150;i++){
   let a=i*tau/150,r=1730+rand()*376,h=48+rand()*276+sin(a*9)*41
   B.pipe([r*sin(a),-7,r*cos(a)],[r*sin(a)+80,h,r*cos(a)],160+rand()*190,0x435c67,0,7,26+rand()*38)
 }
 B.mesh(city)
}
export function makeCity(){
 atlas();landmarks()
 for(let i=-N;i<N;i++)for(let j=-N;j<N;j++){
   let x=(i+.5)*L,z=(j+.5)*L,B=new Batch(),D=new Batch(),dist=hypot(x*.93,z+122)
   let hub=abs(x)<106&&z>0&&z<212
   B.box(x,0,z,L-18.8,.15,L-18.8,0x9d9e9b,7)
   if(!hub&&(rand()<.091||i==0&&j==-1||i==-1&&j==2||i==-1&&j==-2)) green(B,D,x,z)
   else for(let s of [-1,1])for(let f of [-1,1]){
     let bx=x+21*s,bz=z+21*f
     let p=places.find(p=>p.x==bx&&p.z==bz)
     let maxH=(Math.exp(-dist/325)*226+14)*(i>=1&&i<=2&&j>0?.62:1)
     let h=11+(rand()**1.73)*maxH, w=26+rand()*8,d=25+rand()*9
     if(hub)h*=.55
     if(i==-1&&j==-2&&s==1&&f==1)h=227
     if(i==1&&j==-3&&s==1&&f==-1)h=265
     if(p){w=30;d=27;h=p.id=='bank'?43:p.id=='rest'?26:9.5}
     let lo=B.p.length,ld=D.p.length
     if(p?.id=='fuel'){
       bz+=7;d=13
       B.box(bx,4.75,bz-22,26,.78,11,0xf2a738,0,2,3,0xc6c3bc,true)
       for(let a of [-1,1]){
        B.box(bx+8*a,.14,bz-22,.55,4.63,.55,0x809097)
        B.box(bx+8*a,.16,bz-22,2.19,1.77,1.48,0xde6021)
        B.box(bx+8*a,1.05,bz-22,2.22,.49,1.52,0x202937)
       }
     }
     const building=tower(B,D,bx,bz,w,d,h,s,f,dist,p)
     building.ranges=[[lo,B.p.length],[ld,D.p.length]]
     building.block=blocks.length
     lots.push([bx,bz])
   }
   for(let s of [-1,1]){
     for(let u of [-28,0,28]){
      if(!hub||u!=0)plant(D,x+41*s,z+u,4+rand()*3)
      if(!hub||u!=0)plant(D,x+u,z+41*s,4+rand()*3)
     }
     // Each street corner carries a working traffic head above the near lanes.
     for(let axis of [0,1]){
       let x0=x+s*L/2,z0=z+s*(axis?-1:1)*L/2
       let ox=x0-10.61*s,oz=z0+(axis?10.61:-10.61)*s
       let dx=x0-(axis?4.91:10.69)*s,dz=z0+(axis?10.69:-4.91)*s
       D.pipe([ox,.15,oz],[ox,5.66,oz],.106,0x39414b,0,6,.077)
       D.pipe([ox,5.55,oz],[dx,5.55,dz],.073,0x39414b,0,6)
       D.box(dx,4.41,dz,axis?.48:.29,1.17,axis?.29:.48,0x191f24)
       D.box(ox,3.68,oz,.44,.72,.44,0x253741)
     }
     street(D,x+42*s,z+16,s,false);street(D,x+42*s,z-23,s,false)
     street(D,x-16,z+42*s,s,true);street(D,x+23,z+42*s,s,true)
     D.box(x+s*40,.16,z+12,1.14,1.17,.85,0x325261)
     D.box(x+s*40,1.32,z+12,1.18,.06,.9,0x162534)
     D.box(x+s*40,.16,z-9,.61,.48,2.6,0x6a5543)
     D.box(x+s*39.73,.61,z-9,.12,.58,2.6,0x8b6751)
     if(rand()<.72||hub)props.push(V(x+42.28*s,.69,z-16))
     if(rand()<.42||hub)props.push(V(x+8,.69,z+42.28*s))
   }
   const mesh=B.mesh(city),detail=D.mesh(city)
   blocks.push({x,z,mesh,detail});detail.visible=false
 }
 forest()
 for(let i=-N;i<N;i++)for(let j=-N;j<N;j++){
  let x=i*L,z=j*L
  for(let a of [-1,1]){
    let p=V(x+7.32*a,.04,z+L*.5)
    stops.push(p)
    if((i+j)%3==0&&a==1)cabSpots.push(p.clone())
  }
 }
 cabSpots.unshift(V(-7.48,.04,129),V(7.55,.04,23))
 darken(true)
}
let lastAz=5,shadowTex
export function darken(first=false){
 let s=U.sun.value,az=Math.atan2(s.x,max(.18,s.y))
 if(!first&&abs(az-lastAz)<.092)return
 lastAz=az
 let size=2048,fac=size/mapSize,c=canvas(size)
 c.fillStyle='white';c.fillRect(0,0,size,size);c.translate(size/2,size/2);c.scale(fac,fac)
 c.fillStyle='#50ffff'
 let vx=-s.x/max(s.y,.39),vz=-s.z/max(s.y,.39)
 for(let {a,b,c:z,e,h,x,w,d} of buildings){
   let dx=vx*h,dz=vz*h
   for(let [p,q,r,t] of [[a,z,b,z],[b,z,b,e],[b,e,a,e],[a,e,a,z]]){
     c.beginPath();c.moveTo(p,q);c.lineTo(r,t);c.lineTo(r+dx,t+dz);c.lineTo(p+dx,q+dz);c.closePath();c.fill()
   }
 }
 c.globalCompositeOperation='multiply'
 for(let b of buildings)for(let k=1;k<=5;k++){
   c.fillStyle='rgb(255,'+(218+5*k)+',255)'
   let r=k*k*.22;c.fillRect(b.a-r,b.c-r,b.w+2*r,b.d+2*r)
 }
 c.fillStyle='#89c9ff'
 for(let {x,z,h} of trees){
   c.beginPath();c.ellipse(x+vx*h*.57,z+vz*h*.57,h*.46,h*.4,.4,0,tau);c.fill()
 }
 if(shadowTex){shadowTex.image=c.canvas;shadowTex.needsUpdate=true}else {shadowTex=texture(c);U.shadow.value=shadowTex}
}
export function visibility(p,range,indoors){
 city.visible=!indoors
 if(indoors)return
 updateForest(p)
 updateArchitecture(p,range)
 for(let b of blocks){
  let d=hypot(p.x-b.x,p.z-b.z)
  b.mesh.visible=d<range*1.5
  b.detail.visible=d<min(272,range*.33)&&p.y<170
 }
 darken()
}

// Near detail is keyed by building, independent of the two batched city meshes.
const nearby=new Set()
function architecture(b){
 let B=new Batch(),{x,z,w,d,f,front,s,side,rw,rd,base,mid,hv,trim,k,top:h}=b
 let steel=0x495562,rim=0xacb7b8,iron=0x242e38
 // Parapets and rooftop plant with fan grilles, pipework and conduit.
 for(let a of [-1,1]){
   B.box(x,h,z+a*(rd*.5-.23),rw,.53,.26,steel)
   B.box(x+a*(rw*.5-.23),h,z,.26,.53,rd-.56,steel)
 }
 for(let i=0;i<3;i++){
  let u=x-rw*.326,v=z+rd*.26+(i-1)*2.1
  B.box(u,h,v,2.86,.92,1.89,rim)
  B.pipe([u,h+.915,v],[u,h+.98,v],.72,iron,0,10,0)
  for(let j=-2;j<=2;j++)B.box(u,h+.974,v+j*.21,1.42,.053,.058,steel)
  B.box(u+1.58,h+.15,v,.32,.17,1.9,steel)
 }
 B.box(x,h+.09,z+rd*.38,rw*.61,.24,.3,0x8597a0)
 // Storefront bays with individual kick plates, lit transoms and awning supports.
 for(let i=-3;i<=3;i++){
  let u=x+i*(w-2)/6,v=z+i*(d-2)/6
  if(abs(i)>0){
   B.box(u,.21,front+f*.19,.105,base-.54,.19,iron)
   B.box(side+s*.19,.21,v,.19,base-.54,.105,iron)
  }
  if(i&&abs(i)<3){
   B.box(u,2.08,front+f*.32,.066,.62,.73,steel)
   B.box(u,2.51,front+f*.99,.08,.081,1.27,rim)
  }
 }
 if(!b.place){
   for(let a of [-1,1]){
    B.box(x+.81*a,.19,front+f*.13,1.58,2.36,.2,0x162c38)
    B.box(x+.81*a,.35,front+f*.25,1.43,2.06,.09,0x537784,5)
    B.box(x+.14*a,.93,front+f*.33,.062,.64,.11,rim)
   }
 }
 let floors=Math.max(1,Math.round((mid-base)/hv)),rise=(mid-base)/floors
 if(k===2||k===4){
  // Balconies are in groups rather than an uninterrupted texture.
  for(let floor=1;floor<floors&&floor<=12;floor++){
   let y=base+floor*rise
   for(let a of [-1,1]){
    let u=x+a*w*.274,v=front+f*1.24
    B.box(u,y-.18,front+f*.6,6.8,.22,1.49,0xacaaa3)
    B.box(u,y+.04,v,6.75,.74,.092,0x577381)
    B.box(u,y+.86,v,6.79,.077,.094,steel)
    for(let offset of [-3.32,0,3.32])B.box(u+offset,y,v,.073,.87,.104,rim)
   }
  }
 }else{
  for(let i=1;i<9;i++)B.box(x+w*(i/9-.5),base,front+f*.11,.114,mid-base,.24,rim)
  for(let i=1;i<min(floors,24);i++){
   let y=base+i*rise
   B.box(x,y,front+f*.09,w,.107,.28,steel)
   B.box(side+s*.09,y,z,.28,.107,d,steel)
  }
 }
 return B.mesh(city)
}
function updateArchitecture(p,range){
 const limit=range<500?62:range>1000?145:101
 for(let b of nearby){
  let d=hypot(p.x-b.x,p.z-b.z,max(0,p.y-b.top))
  b.decor.visible=d<limit&&!b.flattening
  if(d>limit+46||b.flattening){b.decor.removeFromParent();b.decor.geometry.dispose();b.decor=null;nearby.delete(b)}
 }
 let found=[]
 for(let b of buildings){
   if(b.decor||b.flattening||abs(p.x-b.x)>limit||abs(p.z-b.z)>limit)continue
   let d=hypot(p.x-b.x,p.z-b.z,max(0,p.y-b.top))
   if(d<limit)found.push([b,d])
 }
 for(let [b] of found.sort((a,b)=>a[1]-b[1]).slice(0,3)){
   b.decor=architecture(b);nearby.add(b)
 }
}
