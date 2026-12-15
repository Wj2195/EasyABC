import * as T from './vendor/three.module.min.js'
import {rng,clear} from './plan.js?v=4.5'
import {field} from './film.js?v=4.5'
const {PI:p,sin,cos}=Math, side=p/2, F=0x485457, bone=0xbcb69f, mint=0x55776f, rust=0x6d3828, steel=0x899698, iron=0x273638, black=0x141b1b, red=0x8c2921
const cube=new T.BoxGeometry(),quad=new T.PlaneGeometry(),rod=new T.CylinderGeometry(1,1,1,10),ring=new T.TorusGeometry(1,.084,5,27)
const xyz=(x,y,z)=>new T.Vector3(x,y,z)
const up=xyz(0,1,0),scratch=new T.Vector3(),normal=new T.Matrix3(),q=new T.Quaternion(),euler=new T.Euler(),matrix=new T.Matrix4()
// Fold the architectural meshes into static batches, not thousands of draws.
export class Batch{
 constructor(){this.p=[];this.n=[];this.u=[];this.i=[];this.c=[];this.matrix=new T.Matrix4()}
 place(x,y,z,ry,fn){
   const m=this.matrix;this.matrix=m.clone().multiply(new T.Matrix4().makeRotationY(ry).setPosition(x,y,z))
   fn();this.matrix=m
 }
 put(g,x,y,z,w,h,d,c,k=0,ry=0,rx=0,rz=0,tile=-1){
   const {position,uv,normal:ns}=g.attributes
   if(ry?.isQuaternion)q.copy(ry);else q.setFromEuler(euler.set(rx,ry,rz,'YXZ'))
   matrix.compose(xyz(x,y,z),q,xyz(w,h,d)).premultiply(this.matrix)
   normal.getNormalMatrix(matrix)
   let first=this.p.length/3
   const r=(c>>16&255)/255,gr=(c>>8&255)/255,b=(c&255)/255
   for(let j=0;j<position.count;j++){
     scratch.fromBufferAttribute(position,j).applyMatrix4(matrix);this.p.push(scratch.x,scratch.y,scratch.z)
     scratch.fromBufferAttribute(ns,j).applyNormalMatrix(normal);this.n.push(scratch.x,scratch.y,scratch.z)
     this.c.push(r,gr,b,k)
     const u=uv.getX(j),v=uv.getY(j)
     if(tile<0)this.u.push(u,v);else this.u.push((tile%4+.006+u*.988)/4,1-(Math.floor(tile/4)+.018+(1-v)*.964)/12)
   }
   if(g.index){for(const j of g.index.array)this.i.push(first+j)}
   else for(let j=0;j<position.count;j++)this.i.push(first+j)
 }
 box(...args){this.put(cube,...args)}
 sheet(x,y,z,w,h,color,k,ry=0,rx=0,rz=0,tile=-1){this.put(quad,x,y,z,w,h,1,color,k,ry,rx,rz,tile)}
 sign(i,x,y,z,w,h,ry=0,lit=false,rx=0){this.sheet(x,y,z,w,h,0xffffff,lit?6:5,ry,rx,0,i)}
 line(a,b,r,c,k=4){
   const start=xyz(...a),v=xyz(...b).sub(start),l=v.length()
   start.addScaledVector(v,.5);this.put(rod,start.x,start.y,start.z,r,l,r,c,k,new T.Quaternion().setFromUnitVectors(up,v.normalize()))
 }
 pipe(points,r,c,k=4){
   const curve=new T.CatmullRomCurve3(points.map(a=>xyz(...a)))
   this.put(new T.TubeGeometry(curve,points.length*4,r,6,false),0,0,0,1,1,1,c,k)
 }
 wheel(x,y,z,r,c=iron){
   this.put(ring,x,y,z,r,r,r,c,4,side)
   this.line([x-.046,y,z],[x+.046,y,z],r*.17,steel)
   if(r>.15)for(let j=0;j<9;j++)this.line([x,y+r*sin(j*.35),z+r*cos(j*.35)],[x,y-r*sin(j*.35),z-r*cos(j*.35)],.003,steel)
 }
 mesh(mat){
   const g=new T.BufferGeometry()
   for(const [id,a,s] of [['position',this.p,3],['normal',this.n,3],['uv',this.u,2],['surface',this.c,4]])g.setAttribute(id,new T.Float32BufferAttribute(a,s))
   g.setIndex(this.i);g.computeBoundingSphere()
   return new T.Mesh(g,mat)
 }
}
// A small, smoothly draped proxy for linen beyond close inspection range.
function linenLOD(){
 const out={}
 for(const name of ['pillow','sheet']){
   const pillow=name==='pillow',g=new T.PlaneGeometry(1,1,pillow?9:14,pillow?7:17),p=g.attributes.position
   for(let i=0;i<p.count;i++){
     const a=p.getX(i)*2,b=p.getY(i)*2
     if(pillow)p.setXYZ(i,a*.34,.79+.114*(1-a*a)*(1-b*b),-.688+b*.201)
     else p.setXYZ(i,.458*a+.02*b,.807+.035*sin(15*a+3*b)+.028*cos(7*b+a)+.046*Math.exp(-((b+a)**2)*3),.67*b+.311+.03*sin(a*5))
   }
   g.computeVertexNormals()
   out['bed:'+name]=g
 }
 return out
}
function furniture(o,shapes,rand){
 const b=new Batch(),box=b.box.bind(b),line=b.line.bind(b),pipe=b.pipe.bind(b)
 const sides=[-1,1]
 switch(o.type){
 case 'bed':
   for(const [name,c] of [['mattress',0x92886c],['sheet',0xbbbea9],['pillow',0xd5ccac]])b.put(shapes['bed:'+name],0,0,0,1,1,1,c,11)
   box(0,.579,0,.96,.076,2.03,mint,4)
   for(const s of sides){
     for(const t of sides){
       b.wheel(.415*t,.085,.897*s,.079)
       box(.415*t,.28,.897*s,.046,.407,.054,F,4)
       line([.415*t,.168,.82*s],[.415*t,.583,.82*s],.028,steel)
       line([.415*t,.2,.82*s],[.415*t,.54,-.26*s],.017,F)
     }
     line([-.43,.206,.875*s],[.43,.206,.875*s],.027,F)
     line([s*.425,.194,-.9],[s*.425,.194,.9],.021,steel)
     const h=s===1?.992:1.22
     pipe([[-.469,.53,s],[-.469,h-.05,s],[-.42,h,s],[.42,h,s],[.469,h-.05,s],[.469,.53,s]],.022,steel)
     for(let x=-3;x<4;x++)line([x*.109,.61,s],[x*.109,h,s],.011,mint)
     line([-.467,h-.085,s],[.467,h-.085,s],.016,mint)
     for(let y of [.733,.88])line([s*.48,y,-.845],[s*.48,y,.33],.012,steel)
     for(let z of [-.84,-.49,-.08,.32])line([s*.48,.58,z],[s*.48,.88,z],.012,steel)
   }
   b.sign(37,0,.799,1.027,.279,.087)
   break
 case 'cart':
   for(const s of sides)for(const t of sides){
     line([s*.375,.09,t*.219],[s*.375,1,t*.219],.019,steel)
     b.wheel(s*.375,.061,t*.219,.053)
   }
   for(const y of [.183,.558,.99]){
     box(0,y,0,.812,.035,.481,steel,4)
     for(const s of sides)box(s*.396,y+.03,0,.022,.082,.5,steel,4)
   }
   for(const s of sides)pipe([[s*.37,.93,-.21],[s*.37,1.1,-.18],[s*.37,1.1,.18],[s*.37,.93,.21]],.012,steel)
   for(let i=0;i<7;i++)b.put(rod,-.28+i*.088,.67,.086,.033,.18,.033,i%2?rust:bone,4)
   box(0,.278,0,.5,.13,.32,mint,4);b.sign(36,0,.279,.162,.29,.077)
   break
 case 'chair':
   for(const s of sides){
     b.wheel(s*.308,.31,-.14,.292,black);b.wheel(s*.23,.075,.28,.068,iron)
     pipe([[s*.249,.078,.285],[s*.249,.487,.274],[s*.249,.466,-.285],[s*.249,.967,-.39],[s*.249,.96,-.51]],.022,steel)
     line([s*.239,.32,-.185],[s*.239,.311,.25],.028,steel)
     line([s*.239,.41,.241],[s*.186,.132,.477],.018,F)
     box(s*.16,.12,.465,.232,.03,.132,F)
     box(s*.24,.673,-.01,.059,.045,.55,iron)
     line([s*.24,.67,.209],[s*.24,.468,.209],.016,F)
   }
   box(0,.466,-.016,.484,.055,.517,0x293332,12)
   box(0,.703,-.32,.491,.433,.056,0x25312e,12,0,-.19)
   break
 case 'iv':
   line([0,.1,0],[0,1.971,0],.015,steel);line([-.166,1.969,0],[.166,1.969,0],.015,steel)
   for(let i=0;i<5;i++)line([0,.115,0],[.18*sin(i*1.257),.029,.18*cos(i*1.257)],.011,iron)
   box(.094,1.766,0,.154,.247,.076,0x877154,12)
   box(.094,1.81,.04,.127,.062,.005,bone)
   pipe([[.094,1.655,0],[.091,1.297,0],[.24,.809,-.05],[.205,.47,-.16],[-.035,.366,-.211]],.005,bone)
   break
 case 'desk':
   box(0,.83,0,2.44,.104,.831,0x80664c,4)
   box(0,.417,.317,2.31,.749,.058,0x434d45,4)
   for(const s of sides){
     box(s*.85,.394,0,.56,.773,.742,0x44554f,4)
     for(let y of [.167,.394,.613]){
       box(s*.85,y,.378,.522,.207,.031,mint,4);box(s*.85,y+.048,.41,.191,.02,.041,steel,4)
     }
   }
   box(-.727,1.149,-.086,.53,.46,.423,0x9e9a82,4)
   box(-.726,1.166,.134,.466,.355,.04,iron,4)
   b.sign(26,-.727,1.169,.156,.412,.26,0,true)
   box(-.715,.911,.262,.503,.047,.173,0x333531,4)
   for(let j=0;j<13;j++)box(-.94+j*.038,.938,.264,.033,.019,.144,0x696557)
   for(let i=0;i<4;i++)box(.799,.89+i*.026,.022,.398,.024,.319,i%2?bone:0x8b7143,0,.03+i*.066)
   break
 case 'locker':
   box(0,1.045,0,1.258,2.09,.541,iron,4)
   for(let i=-1;i<=1;i++){
     const x=i*.412
     box(x,1.054,.279,.401,2.037,.048,mint,4)
     for(let j=0;j<6;j++)for(const y of [.159,1.727])box(x,y+j*.039,.306,.237,.012,.012,black)
     box(x+.13,1.018,.332,.041,.164,.043,steel,4);box(x,1.578,.306,.147,.07,.012,bone)
   }
   break
 case 'shelf':
   for(const s of sides)for(const t of sides)box(1.349*s,1.069,.226*t,.053,2.138,.049,F,4)
   for(let i=0;i<5;i++){
     let y=.124+i*.445
     box(0,y,0,2.77,.039,.51,steel,4)
     for(let j=0;j<8;j++){
       if(rand()<.16)continue
       let x=-1.138+j*.322,h=.257+.125*rand()
       box(x,y+h*.5+.023,.027,.305,h,.367,rand()<.7?0x8f7853:0x6c786b)
       box(x,y+h+.014,.014,.315,.061,.402,0x67553b)
       box(x,y+.18,.215,.187,.066,.012,bone);box(x,y+.182,.223,.1,.023,.007,black)
     }
   }
   break
 case 'curtain':
   for(const s of sides){
     line([s,.082,0],[s,2.15,0],.019,steel)
     line([s,.082,-.23],[s,.082,.23],.021,steel);b.wheel(s,.059,-.234,.054);b.wheel(s,.059,.234,.054)
   }
   line([-1,2.146,0],[1,2.146,0],.016,steel)
   for(let j=0;j<41;j++)b.sheet(-.979+j*.049,1.213+.015*cos(j*.32),.042*sin(j*1.4),.077,1.782,0x849e90,12,-.77*cos(j*1.4))
   break
 case 'morgue':
   box(0,1.431,0,1.486,2.858,.903,iron,4)
   for(let j=0;j<4;j++){
     const y=.429+j*.674
     box(0,y,.463,1.397,.64,.089,0x697170,4);box(.251,y,.544,.349,.063,.072,iron,4)
     b.sign(24,-.301,y+.185,.511,.327,.116)
   }
   break
 case 'generator':
   box(0,.188,0,3.411,.324,1.34,iron,4)
   box(0,1.028,0,3.282,1.503,1.256,0x9d681e,4)
   box(0,1.343,.666,.951,.79,.124,iron,4)
   for(let j=-1;j<=1;j++){box(j*.239,1.251,.767,.121,.235,.118,red,4);box(j*.239,1.49,.772,.065,.048,.05,0xff5729,7)}
   for(const s of sides){
     for(let j=0;j<18;j++)box(1.036*s,.46+j*.068,.64,.915,.044,.032,black,4)
     pipe([[s*1.226,1.717,0],[s*1.226,2.375,0],[s*1.228,2.52,-.21],[s*1.227,2.52,-3]],.108,F)
   }
   b.sign(22,0,1.894,.23,.91,.205,0,true);b.sign(44,0,1.609,.735,.617,.128)
 }
 return b
}
function architecture(level,b,rand){
 const box=b.box.bind(b),line=b.line.bind(b)
 const low=level.level,sides=[-1,1]
 box(0,3.333,0,20.04,.134,33.04,0x9f9e92,3)
 for(const o of level.walls){
   const {x,z,w,d}=o
   if(o.outer&&w>20){
     // The two end walls have real openings instead of a painted-on door.
     for(const a of sides)box(a*5.78,1.634,z,8.84,3.271,d,low?0x939183:0xc1bba7,1)
     box(0,2.92,z,2.75,.71,d,0x94988c,1)
     continue
   }
   box(x,1.634,z,w,3.271,d,low?0x939183:0xc1bba7,1)
   const along=w>d
   for(const [y,h,thick,c] of [[.092,.179,.074,iron],[.919,.118,.132,0x574b3e],[1.347,.039,.044,0x35473e],[3.195,.108,.081,F]]){
     box(x,y,z,w+(along?0:thick),h,d+(along?thick:0),c,4)
   }
   const length=Math.max(w,d)
   if(length>2&&!o.outer&&Math.abs(x)<3)for(let t=-length*.5+.45;t<length*.5;t+=1.21)
     box(x,.876,z+t,.347,.059,.047,iron,4)
 }
 for(const {x,z,side:s,name,index,type} of level.doors){
   if(type)continue
   b.place(x,0,z,s?-s*side:0,()=>{
     box(0,2.873,0,2.154,.795,.185,0xb8b4a5,1)
     for(const a of sides){
       box(a*1.026,1.236,0,.113,2.52,.282,0x384641,4)
       box(a*1.084,1.23,.148,.034,2.44,.036,steel,4)
     }
     box(0,2.45,0,2.238,.145,.283,iron,4)
     if(name){
       const id=8*low+index
       box(0,2.722,.151,1.81,.387,.108,F,4);b.sign(id,0,2.722,.21,1.79,.373,0,true)
       for(let i=0;i<3;i++)b.sheet(1.33+i*.07,1.397+.176*i,.109+i*.003,.22,.31,0xd3cbb4,5,0,0,(rand()-.5)*.35,24)
     }
   })
 }
 // Services and leaking valves installed down both sides of the corridor.
 for(const s of sides){
   for(let j=0;j<(low?5:3);j++){
     const x=s*(1.902-.128*j),y=3.024+.081*(j%2)
     line([x,y,-16.5],[x,y,16.5],j===0?.084:.041,j===1?rust:steel)
     for(let z=-15;z<16;z+=2.71)line([x,y,z],[x,y,z+.094],j===0?.107:.057,F)
   }
   for(let z=-15.74;z<16;z+=2.71){
     box(1.724*s,2.904,z,.752,.037,.059,F,4);line([1.426*s,2.899,z],[1.426*s,3.294,z],.011,iron)
   }
   for(let z of [-14.73,-9.15,-1.52,1.3,6.47,9.27,15.25]){
     if(level.doors.some(o=>o.side===s&&Math.abs(o.z-z)<1.38))continue
     b.place(2.082*s,0,z,-side*s,()=>{
       box(0,1.747,0,.374,.564,.187,0x5d6256,4)
       b.sign(43,0,1.789,.097,.317,.112);line([0,2,0],[0,3,0],.02,F)
       box(0,1.6,.098,.064,.067,.02,red,4)
     })
   }
   for(const z of [-12.375,-4.125,4.125,12.375]){
     b.place(9.843*s,0,z+1.7,-s*side,()=>{
       if(!low){
         box(0,1.933,0,3.302,2.099,.144,iron,4)
         b.sheet(0,1.94,.085,3.16,1.934,0x81bbd5,8)
         for(let j=-2;j<3;j++)box(j*.546,1.935,.102,.035,2,.054,F,4)
         for(let j=-2;j<3;j++)box(0,1.937+j*.36,.106,3.203,.031,.05,F,4)
         box(0,.907,.164,3.389,.103,.315,bone)
       }else{
         for(let j=0;j<3;j++)line([-2.89,2.53+.19*j,.022],[2.009,2.53+.19*j,.022],.077,j===2?rust:F)
       }
     })
   }
 }
 for(const z of [10.16,5.75,-1.65,-8.25,-12.9]){
   for(let i=0;i<3;i++)b.pipe([[-1.84,3.095,z],[-1.33,2.51+rand()*.36,z-.23],[-.58,2.46+rand()*.47,z+.2],[.45,2.917,z+.18],[1.86,3.061,z+.34]],.009+rand()*.006,i===1?rust:black)
 }
 for(const l of level.lights){
   const {x,z,type}=l;if(type==='rain')continue
   const isRed=type==='red'
   const c=isRed?0xff2812:type==='gold'?0xffcc84:0xd2faff
   box(x,3.197,z,1.628,.091,.553,iron,4)
   box(x,3.132,z,1.485,.048,.432,steel,4)
   for(const s of sides){
     line([x-.657,3.058,z+s*.098],[x+.657,3.058,z+s*.098],.028,c,7)
     box(x+s*.705,3.071,z,.074,.116,.393,F,4)
   }
   for(let i=-4;i<=4;i++)box(x+i*.141,3.018,z,.009,.015,.399,F,4)
 }
 // Heavy fire doors and an ambulance shutter
 for(const s of sides){
   b.place(0,0,s*16.384,s===1?p:0,()=>{
     for(const t of sides){
       box(t*1.42,1.302,0,.127,2.651,.306,iron,4)
       // Short returns conceal the sliding fire doors inside their pockets.
       box(t*2.122,1.277,0,1.34,2.555,.258,F,4)
     }
     box(0,2.615,0,2.931,.187,.46,F,4)
     b.sign(s>0?(low?21:18):(low?17:16),0,2.659,.233,2.512,.382,0,true)
     box(1.571,1.358,.178,.171,.269,.127,iron,4)
     box(1.571,1.422,.245,.105,.045,.012,0xff4513,7)
     // Short recesses give the open doors a real depth cue.
     box(0,-.062,-.393,2.8,.119,.85,F,4)
     box(0,3.11,-2,2.91,.14,4,F,3)
     for(const t of sides)box(t*1.467,1,-2,.18,5.43,4.2,0x69817d,1)
     box(0,1,-4,3,5.52,.22,0x465658,1)
     if(s<0){
       const rise=low?.17:-.17
       for(let j=0;j<11;j++){
         box(0,rise*j-.102,-.94-.281*j,2.82,.2,.286,F,4)
         box(0,rise*j,-.811-.281*j,2.78,.014,.031,bone,4)
       }
       for(const t of sides){
         line([1.252*t,.95,-.7],[1.252*t,.95+rise*10,-3.54],.038,steel)
         for(const j of [0,5,10])line([1.252*t,j*rise,-.79-.28*j],[1.252*t,.95+j*rise,-.79-.28*j],.021,steel)
       }
       box(0,2.745,-2.1,1.17,.075,.08,0xe0f8f4,7)
       b.sign(low?34:35,0,low?2.37:.36,-3.88,1.69,.51,0,true)
     }else if(low){
       box(0,.5,-.54,2.53,.97,.89,iron,4)
       box(0,1,-.523,2.64,.076,1.02,steel,4)
       for(const y of [1.32,1.81,2.3]){
         box(0,y,-1.17,2.6,.065,.81,F,4)
         for(let i=-3;i<4;i++)box(i*.34,y+.18,-1.14,.303,.264,.46,i%2?bone:mint,0)
       }
       box(0,2.57,-.36,1.46,.05,.053,0xd1ede2,7)
     }else{
       box(0,-.057,-2,2.79,.1,3.92,0x435556,2)
       b.sheet(0,1.47,-3.74,2.83,3.08,0x6c96ae,8)
       for(const t of sides){
         box(1.02*t,.55,-2.34,.12,1.1,.12,iron,4)
         box(1.02*t,.86,-2.34,.129,.137,.129,0xecaa52,7)
       }
     }
   })
 }
 for(const [z,i,j] of low?[[-7,34,32],[7,34,33]]:[[8.26,29,31],[-.56,30,31],[-9.77,28,31]]){
   for(const s of sides)line([.859*s,3.27,z],[.859*s,2.795,z],.01,F)
   box(0,2.626,z,1.98,.411,.088,iron,4)
   b.sign(i,0,2.629,z+.048,1.95,.388,0,true)
   b.sign(j,0,2.629,z-.048,1.95,.388,p,true)
 }
 // Missing acoustic panels, collapsed grid strips and hanging conduit
 for(const [x,z] of [[.915,9.455],[-.305,5.185],[.305,-1.525],[-.915,-7.015],[.305,-11.895],[5.795,3.355],[-4.575,-5.185]]){
   box(x,3.249,z,.605,.022,.605,0x090e0d)
   box(x+.14,3.149,z,.342,.031,.576,0x666557,4,0,0,.57)
   for(let j=0;j<4;j++)b.pipe([[x-.17,3.23,z+.216],[x-.135,2.79,z+.206],[x+rand()*.16-.17,2.61-rand()*.52,z+rand()*.216],[x+.096,2.67,z-.19],[x+.032,3.23,z-.23]],.005+rand()*.004,j%2?black:F)
 }
 for(let i=0;i<23;i++){
   const z=rand()*31-15.5,x=(rand()-.5)*3.8
   b.sheet(x,.003+i*.00001,z,.28+rand()*.91,.33+rand()*1.34,i%3?0x392720:0x471b17,16,rand()*3,-side)
 }
 for(const s of sides)for(const z of (s<0?[9.74,-1.42,14.49]:[-8.68,6.78,-15.072])){
   if(level.doors.some(o=>o.side===s&&Math.abs(o.z-z)<1.59))continue
   b.sheet(s*2.125,1.18,z,.38+rand()*.55,1.37,0x41150f,16,-s*side)
 }
 for(let j=0;j<257;j++){
   const x=(rand()-.5)*(j<159?4:19.6),z=(rand()-.5)*32.81
   if(j%3===0)b.sheet(x,.004+rand()*.004,z,.176+rand()*.093,.29,bone,5,rand()*6,-side,0,24)
   else box(x,.007,z,.024+rand()*.067,.013,.029+rand()*.129,rand()>.52?F:0x8d8574,0,rand()*6)
 }
 for(let j=0;j<7;j++){
   const z=rand()*28-14
   b.pipe([[-2.07,.025,z],[-1.28,.021,z+.178],[-1.11,.021,z-.22],[-1.51,.023,z-.87],[-.532,.019,z-.774],[.201,.021,z+.62],[1.61,.021,z+.43],[2.096,.042,z+.916]],.016,black)
 }
}
function pickup(o){
 const b=new Batch()
 if(o.kind==='memory'){
   b.box(0,.002,0,.405,.014,.086,bone,13)
   b.sign(46,0,.011,0,.273,.081,0,true,-side)
   for(let i=0;i<3;i++)b.box(-.184+.022*i,.012,0,.009,.005,.01,iron)
 }else if(['card','map','note'].includes(o.kind)){
   const w=o.kind==='card'?.228:.389,d=o.kind==='card'?.145:.316
   b.box(0,.001,0,w,.011,d,0xf5c36b,13)
   b.sign(o.kind==='card'?25:24,0,.008,0,w*.956,d*.91,0,true,-side)
   if(o.kind==='map')for(let j=-1;j<=1;j++)b.box(j*.104,.012,0,.012,.005,.26,red)
 }else if(o.kind==='fuse'||o.kind==='flare'){
   b.line([-.157,.03,0],[.157,.03,0],.048,o.kind==='flare'?red:bone,13)
   for(let s of [-1,1])b.line([s*.106,.03,0],[s*.184,.03,0],.052,0xec9638,4)
 }else if(o.kind==='med'){
   b.box(0,.058,0,.32,.144,.223,red,13);b.sign(36,0,.131,0,.281,.114,0,true,-side)
 }else if(o.kind==='battery'){
   for(let s of [-1,1]){
     b.line([s*.05,.01,0],[s*.05,.174,0],.043,0xb67721,13)
     b.line([s*.05,.175,0],[s*.05,.187,0],.017,steel)
   }
 }else if(o.kind==='bottle'){
   b.line([0,0,0],[0,.174,0],.061,mint,13);b.line([0,.174,0],[0,.281,0],.023,0x799780,4)
 }
 return b
}
export function dress(level,lens){
 const scene=new T.Scene(),rand=rng(845+level.level),mat=lens.mat,art=lens.art
 const tiles=new Batch();tiles.sheet(0,0,0,20.4,33.42,bone,2,0,-side)
 const floor=tiles.mesh(mat);scene.add(floor)
 const statics=new Batch();architecture(level,statics,rand);scene.add(statics.mesh(mat))
 const panels=[]
 for(const o of level.doors){
   const rot=o.side?-o.side*side:0
   for(const part of o.parts){
     const leaf=new Batch(),a=part.sign*(o.side||1),w=o.half
     if(o.shutter){
       for(let i=0;i<28;i++)leaf.box(0,.049+i*.091,0,2.71,.088,.109,i%2?F:0x414d4b,4)
       leaf.sign(level.level?20:19,0,1.531,-.062,1.324,.321,p,true)
     }else{
       const h=o.type?2.519:2.367
       leaf.box(0,h/2+.006,0,w-.004,h,.069,o.type?mint:level.level?0x415154:0x42615b,4)
       leaf.box(-a*(w/2-.015),h/2,0,.03,h,.078,iron,4)
       // Frosted observation windows, riveted kick plates and recessed pulls.
       leaf.box(0,1.724,0,.456,.688,.084,black,4)
       leaf.box(0,1.724,0,.388,.618,.087,0x657b7c,4)
       for(let j=-2;j<=2;j++)leaf.box(.066*j,1.724,0,.006,.613,.09,F,4)
       leaf.box(0,.267,0,w-.07,.397,.084,steel,4)
       leaf.box(0,1.053,0,w-.065,.151,.081,F,4)
       for(const t of [-1,1]){
         const x=-a*(w*.5-.129)
         leaf.box(x,1.089,t*.047,.124,.327,.017,iron,4)
         leaf.box(x,1.089,t*.071,.026,.275,.025,steel,4)
         for(const y of [.961,1.217])leaf.box(x,y,t*.061,.041,.033,.038,steel,4)
         if(o.type)leaf.box(0,1.052,t*.057,w-.14,.066,.034,steel,4)
       }
     }
     const m=leaf.mesh(mat);m.rotation.y=rot;scene.add(m);panels.push({m,o,part})
   }
 }
 function syncPanels(){
   for(const {m,o,part} of panels){
     const off=part.sign*o.half*(.5+o.gap)
     m.visible=o.gap<1
     m.position.set(o.x+(o.side?0:off),o.shutter?2.63*o.gap:0,o.z+(o.side?off:0))
   }
 }
 syncPanels()
 const moving=new Map(),objects=new Map(),shade=new Batch(),roomProps=[]
 const partitions={solids:level.walls},beds=[],simpler={...art.shapes,...linenLOD()}
 const inSight=(s,o)=>{
   if(Math.abs(o.x-s.x)<2.18&&Math.abs(o.z-s.z)<3.1)return true
   for(const x of [o.x,o.x-o.w*.59,o.x+o.w*.59]){
     for(const z of [o.z,o.z-o.d*.59,o.z+o.d*.59]){
       if(clear(partitions,s,{x,z}))return true
     }
   }
   return false
 }
 for(const o of level.props){
   const m=furniture(o,art.shapes,rand).mesh(mat)
   m.position.set(o.x,0,o.z);m.rotation.y=o.rot;scene.add(m)
   if(o.type==='bed'){
     const coarse=furniture(o,simpler,rand).mesh(mat).geometry
     beds.push({m,original:m.geometry,coarse,o})
   }
   if(o.push)moving.set(o.id,m)
   if(Math.abs(o.x)>3.1)roomProps.push([m,o])
 }
 for(const o of level.items){
   if(['stairs','power','exit'].includes(o.kind))continue
   const m=pickup(o).mesh(mat);m.position.set(o.x,o.y,o.z);m.rotation.y=o.rot
   objects.set(o.id,m);scene.add(m)
 }
 shade.sheet(0,.013,0,1.16,.888,black,15,0,-side)
 const foot=shade.mesh(lens.shadowMat);scene.add(foot)
 const projectile=pickup({kind:'bottle'}).mesh(mat);scene.add(projectile);projectile.visible=false
 const lightmap=field(level);lens.u.lux.value=lightmap
 const grit=new T.BufferGeometry(),dust=[]
 for(let i=0;i<950;i++)dust.push((rand()-.5)*19,rand()*3.23,(rand()-.5)*32.9)
 grit.setAttribute('position',new T.Float32BufferAttribute(dust,3))
 const motes=new T.Points(grit,new T.PointsMaterial({color:0xc9ddda,size:.012,transparent:true,opacity:.24,depthWrite:false}))
 scene.add(motes)
 return {scene,floor,foot,projectile,panels,
   sync(s,level){
     syncPanels()
     // Test the centre, edge midpoints and corners against masonry only.
     // Both planar reflection and direct view share the camera's XZ position.
     for(const [m,o] of roomProps)m.visible=inSight(s,o)
     for(const bed of beds){
       const {m,o,coarse,original}=bed
       const d=(s.x-o.x)**2+(s.z-o.z)**2
       m.geometry=lens.lite||d>81?coarse:original
     }
     motes.position.set(sin(s.seconds*.17)*.24,cos(s.seconds*.29)*.138,sin(s.seconds*.321)*.19)
     for(const o of level.props)if(o.push)moving.get(o.id).position.set(o.x,0,o.z)
     for(const o of level.items){
       const m=objects.get(o.id);if(!m)continue
       m.visible=!s.taken.includes(o.id)&&!(o.kind==='memory'&&s.memory)&&!(o.kind==='map'&&s.map)&&!(o.kind==='card'&&s.card)&&!(o.kind==='fuse'&&s.fuse)
       m.position.set(o.x,o.y,o.z)
     }
   },
   dispose(){
     for(const {m,original,coarse} of beds){
       m.geometry=original;coarse.dispose()
     }
     lightmap.dispose();motes.material.dispose();scene.traverse(o=>o.geometry?.dispose())
   }}
}
