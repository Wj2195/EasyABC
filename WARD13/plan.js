// Single source of truth for the ward, the floor plan and walkable space.
// Coordinates are metres. North is -Z. The basement has its own connections.
export const clamp=(a,l=0,h=1)=>Math.min(h,Math.max(l,a))
export const damp=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt))
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export const point=(x,z)=>({x,z})
export function rng(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)}
export const rooms=[
 ['RADIOLOGY','OBSERVATION','RECEPTION','WARD 13','ISOLATION','SECURITY','DISPENSARY','TREATMENT'],
 ['COLD STORE','RECORDS','LAUNDRY','MAINTENANCE','MORGUE','PATHOLOGY','SUPPLIES','GENERATOR']
]
export function plan(level){
 const walls=[],doors=[],solids=[],props=[],items=[],lights=[],spaces=[],low=!!level
 const solid=(x,z,w,d,high=true)=>{const b={x,z,w,d,high};solids.push(b);return b}
 const wall=(x,z,w,d,outer=false)=>walls.push(Object.assign(solid(x,z,w,d),{outer}))
 const light=(x,z,type,energy=1)=>lights.push({x,z,type,energy})
 const prop=(type,x,z,w,d,rot=0,high=false,push=false,hide=false)=>{
   let across=Math.round(rot*2/Math.PI)%2
   const b=solid(x,z,across?d:w,across?w:d,high)
   Object.assign(b,{type,rot,push,hide,id:'p'+props.length})
   props.push(b);return b
 }
 const item=(kind,name,x,y,z,rot=0)=>items.push({kind,name,x,y,z,rot,id:level+'-'+items.length})
 const bed=(x,z,a=0)=>prop('bed',x,z,1.03,2.13,a,false,false,true)
 const cart=(x,z,a=0)=>prop('cart',x,z,.84,.5,a,false,true,true)
 const chair=(x,z,a=0)=>prop('chair',x,z,.69,1,a,false,true)
 const desk=(x,z,a=0)=>prop('desk',x,z,2.45,.82,a)
 const locker=(x,z,a=0)=>prop('locker',x,z,1.27,.56,a,true,false,true)
 const shelf=(x,z,a=0)=>prop('shelf',x,z,2.8,.53,a,true)
 const screen=(x,z,a=0)=>prop('curtain',x,z,2,.12,a,true)
 const iv=(x,z)=>prop('iv',x,z,.33,.33)
 const p=Math.PI
 wall(0,-16.6,20.4,.2,true);wall(0,16.6,20.4,.2,true)
 for(const side of [-1,1]){
   wall(10.1*side,0,.2,33,true)
   for(let j=0;j<4;j++){
     const mid=-12.375+j*8.25, index=(side===1?4:0)+j
     const entry=mid+[.2,.55,-.55,0,-.3,-.7,.2,-.45][index]
     const space={side,x:6*side,z:mid,name:rooms[level][index],entry,index}
     spaces.push(space)
     const a=mid-4.125,b=mid+4.125
     for(const [from,to] of [[a,entry-1.07],[entry+1.07,b]])wall(2.22*side,(from+to)/2,.18,to-from)
     doors.push({x:side*2.22,z:entry,side,index,name:space.name})
     if(j<3){
       // Bypasses let the player circle through a pair of adjacent rooms.
       if((j===1)!==low){
         wall(4.7*side,b,5,.18);wall(9.55*side,b,.9,.18)
         doors.push({x:8.15*side,z:b,side:0,index,name:''})
       }else wall(6.1*side,b,7.8,.18)
     }
     const objective=low?index===1||index===7:index===2||index===5
     light(6.6*side,mid,objective?'gold':(index%3===1?'red':'blue'),objective?1.15:.77)
     if(!low)light(9.8*side,mid+1.7,'rain',.85)
   }
 }
 for(const [i,z] of [-14.7,-9.1,-3.4,2.2,7.7,13.2].entries()){
   light(0,z,(low?[0,2,3,5]:[0,3]).includes(i)?'red':i===2?'bad':'blue',low?.8:1.04)
 }
 if(!low){
   bed(-1.47,10.6);iv(-.81,9.56);cart(1.35,13.08,-.12)
   item('memory','Examine wristband',1.3,1.026,13.1,-.2)
   chair(1.57,7.28,-.35);cart(-1.75,.95,p/2);bed(1.48,-1.72,p)
   chair(-1.6,-7.52,.5);cart(1.71,-10,p/2);iv(1.04,-2.54)
   // West rooms
   desk(-7,-14.6);bed(-5,-10.05,-p/2);locker(-9.51,-13.24,p/2)
   item('note','Read radiologist’s report',-6.58,.905,-14.51)
   bed(-6.1,-6.56,-p/2);bed(-6.1,-1.49,-p/2);iv(-5,-5.9);screen(-7.4,-5.08)
   cart(-3.25,-1.3);item('med','Take first aid',-3.25,1.045,-1.3)
   desk(-6.76,3.57,p/2);chair(-8.1,4,1.1)
   locker(-9.54,6,p/2);shelf(-5.3,7.77,p)
   item('map','Take hospital plan',-6.57,.909,3.74,p/2)
   bed(-7.62,14.46,p/2);bed(-7.62,10,p/2);screen(-6.22,11.37);iv(-6.5,9.3)
   locker(-4.15,16,p);cart(-4.26,9.18);item('battery','Take battery',-4.26,1.05,9.18)
   // East rooms
   locker(6,-15.98);bed(6.71,-10.44,p/2);chair(8.95,-14,.2)
   cart(3.49,-14.93);item('bottle','Take glass bottle',3.49,1.04,-14.93)
   desk(6.37,-4.82,-p/2);chair(7.29,-5,-1.4);locker(8.92,-7.77);shelf(9.6,-4.8,-p/2)
   item('card','Take security card',6.18,.907,-4.69,-p/2)
   shelf(7,7.87,p);shelf(9.58,4,-p/2);locker(3.6,.41)
   cart(5.1,4.2);item('flare','Take distress flare',5.1,1.04,4.2)
   bed(6.9,14.02);iv(7.55,13.12);desk(6.67,9.48);screen(5.68,13.87,p/2)
   item('note','Read discharge sheet',6.98,.907,9.6)
   item('exit','Open ambulance shutters',0,1.26,16.24,p)
 }else{
   cart(-1.63,-10.59,p/2);chair(1.6,-7.15,-.5);bed(-1.51,.07,p);iv(-.88,-.82)
   cart(1.68,6.8,p/2);chair(-1.63,9.6,.25);bed(-1.5,14.8)
   for(const s of [-1,1]){
     for(let k=-1;k<=1;k++)prop('morgue',9.46*s,-12.3+k*1.54,1.48,.93,-p/2*s,true)
     bed(5.41*s,-13.52);cart(7.36*s,-10);locker(3.9*s,-15.99)
     item(s>0?'note':'battery',s>0?'Read the mortuary ledger':'Take battery',7.36*s,1.034,-10)
   }
   shelf(-5.12,-7.65);shelf(-9.56,-4.3,p/2);shelf(-5.1,-.46,p)
   desk(-7,-3.7,p/2);item('fuse','Take ceramic fuse',-6.79,.935,-3.48,p/2)
   bed(6,-4.59);screen(7.46,-4.68,p/2);locker(9.56,-5.45,-p/2)
   cart(3.64,-1.02);item('med','Take first aid',3.64,1.045,-1.02)
   for(const s of [-1,1]){
     shelf(s*9.57,4.3,-s*p/2);locker(s*7,7.74,p);shelf(s*5,1.04);cart(s*6,5.25)
     item(s<0?'bottle':'flare',s<0?'Take glass bottle':'Take distress flare',s*6,1.04,5.25)
   }
   locker(-5.22,9);desk(-6.06,13.03,p/2);shelf(-8.2,16,p)
   prop('generator',7.15,12.02,3.5,1.4,-p/2,true);locker(3.52,16,p);shelf(8.58,16,p)
   item('power','Open generator panel',6.39,1.42,12.02,-p/2)
 }
 item('stairs',low?'Return to ground floor':'Enter basement',0,1.3,-16.24)
 // End portals use the same interaction as the room doors. Preserve the
 // original pickup IDs, including stairs, for previously saved games.
 if(low)item('battery','Take spare battery',.67,1.039,16.48)
 doors.push({x:0,z:-16.384,type:'stairs',name:'Stairwell'},
   {x:0,z:16.384,type:low?'store':'exit',name:low?'Staff supplies':'Ambulance bay',shutter:true})
 // Navigation planning may include a closed door. Physical movement and
 // line of sight always use the real panels, including during the slide.
 const nav={solids:solids.slice()}
 for(const [i,o] of doors.entries()){
   o.id=level+'d'+i;o.half=o.type?1.36:o.side?.975:.95
   o.w=o.side?.126:o.half*2;o.d=o.side?o.half*2:.126
   o.parts=(o.shutter?[0]:[-1,1]).map(sign=>{
     const b=solid(o.x,o.z,o.w,o.d)
     b.door=o.id;b.sign=sign;return b
   })
   o.open=false;slide(o,0)
 }
 return {level,walls,doors,solids,props,items,lights,spaces,nav}
}
// Both rendering and collision consume the same eased opening fraction.
export function slide(o,amount){
 o.amount=clamp(amount)
 const t=o.gap=o.amount*o.amount*(3-2*o.amount)
 for(const b of o.parts){
   if(o.shutter){b.retracted=t>.77;continue}
   const len=o.half*(1-t),delta=b.sign*(o.half-len*.5)
   b.retracted=t===1
   if(o.side){b.z=o.z+delta;b.d=len+.003}
   else {b.x=o.x+delta;b.w=len+.003}
 }
}
export function overlaps(a,b,r=0){
 return Math.abs(a.x-b.x)<(a.w+b.w)*.5+r && Math.abs(a.z-b.z)<(a.d+b.d)*.5+r
}
export function blocked(level,x,z,r=.285,ignore){
 if(Math.abs(x)>10-r||Math.abs(z)>16.5-r)return true
 for(const b of level.solids){
   if(b===ignore||b.retracted||(b.door&&b.door===ignore?.id))continue
   const dx=Math.max(0,Math.abs(x-b.x)-b.w*.5)
   if(dx>=r)continue
   const dz=Math.max(0,Math.abs(z-b.z)-b.d*.5)
   if(dx*dx+dz*dz<r*r)return true
 }
 return false
}
// Segment vs expanded boxes. Sight ignores waist-high furniture, navigation doesn't.
export function clear(level,a,b,r=0,ignore=null){
 const dx=b.x-a.x,dz=b.z-a.z
 for(const o of level.solids){
   if(o===ignore||o.retracted||(o.door&&o.door===ignore?.id)||(!o.high&&!r))continue
   let x=o.x-a.x,z=o.z-a.z,w=o.w*.5+r,h=o.d*.5+r
   if(Math.abs(x-dx*.5)>w+Math.abs(dx)*.5||Math.abs(z-dz*.5)>h+Math.abs(dz)*.5)continue
   const u=x/(dx||1e-9),v=z/(dz||1e-9),du=w/Math.abs(dx||1e-9),dv=h/Math.abs(dz||1e-9)
   if(Math.max(u-du,v-dv,0)<Math.min(u+du,v+dv,1))return false
 }
 return true
}
// Flood outward on a 40 cm grid. Cache when furniture is still. Smooth the
// route by taking the furthest reachable point, stopping short of corners.
export function path(level,a,b){
 const w=51,h=83,size=w*h,at=n=>point(n%w*.4-10,Math.floor(n/w)*.4-16.4)
 if(clear(level,a,b,.235)&&!blocked(level,b.x,b.z,.235))return [point(b.x,b.z)]
 if(!level.walk){
   const t=level.walk=new Uint8Array(size)
   for(let n=0;n<size;n++){const p=at(n);t[n]=!blocked(level,p.x,p.z,.267)}
 }
 const walk=level.walk,queue=new Int16Array(size),prev=new Int16Array(size)
 prev.fill(-1)
 let start=Math.round((a.z+16.4)/.4)*w+Math.round((a.x+10)/.4),i=0,end=0,best=start,score=Infinity
 if(!walk[start]){
   for(const d of [1,-1,w,-w,w+1,w-1,1-w,-1-w])if(walk[start+d]){start+=d;break}
 }
 queue[end++]=start;prev[start]=start
 while(i<end){
   const n=queue[i++],q=at(n),s=(q.x-b.x)**2+(q.z-b.z)**2
   if(s<score){score=s;best=n;if(score<.081)break}
   for(const k of [1,-1,w,-w])if(walk[n+k]&&prev[n+k]===-1){prev[n+k]=n;queue[end++]=n+k}
 }
 let points=[]
 for(let n=best;n!==start;n=prev[n])points.push(at(n))
 let from=a,route=[]
 while(points.length){
   let k=points.findIndex(p=>clear(level,from,p,.229))
   if(k<0)k=points.length-1
   from=points[k];route.push(from);points.length=k
 }
 return route
}
export function zone(l,p){
 return Math.abs(p.x)<2.29?(l.level?'SERVICE HALL':'CENTRAL HALL'):l.spaces[clamp(Math.floor((p.z+16.5)/8.25),0,3)+(p.x>0?4:0)].name
}
