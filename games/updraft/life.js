import {V,camera,STEP as L,N,EDGE as E,nearest,rng,tau,min,max,clamp,abs,hypot,cos,sin,damp,floor} from './engine.js'
import {solidAt,props,cabSpots,stops,places,trees} from './city.js'
import {car,crate,person,light,shadow} from './actors.js'
import {sfx} from './sound.js'
import {ring,burst} from './fx.js'
const rand=rng(54353),choose=a=>a[floor(rand()*a.length)],colors=[0xd1d1ce,0xe2dddd,0x424756,0x2e3f53,0x1e2c31,0x394b5d,0x943632,0xc0b6a7,0x226b79,0x696f6b,0x7e8a91]
const fashion=[0xc2b7a2,0x325068,0x3b6d6c,0x943e27,0x5e6572,0xc78339,0x753e55,0xd3cebe,0x292936,0x895b45]
export const horizontal=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const carColor=(type)=>type==='patrol'?0xd1d6dd:type==='taxi'?0xfcac18:choose(colors)
export const vehicles=[],people=[],items=[],cabs=[]
export function initLife(){
 for(let axis of [0,1])for(let i=-N;i<=N;i++)for(let dir of [-1,1])for(let lane of [0,1]){
  let limit=lane?7:10
  for(let k=0;k<limit;k++){
    let type=rand()<.069?'taxi':rand()<.038?'patrol':'normal'
    let along=-E+(k+.26+rand()*.49)*2*E/limit
    let street=i*L+(lane?5.24:1.81)*dir*(axis?-1:1)
    let o={kind:'car',type,along,axis,dir,street,lane,speed:10,cruise:lane?9.4:13.8,pos:axis?V(street,.042,along):V(along,.042,street),face:axis?(dir==1?Math.PI:0):dir*Math.PI/2,color:carColor(type),variant:rand()<.32?1:0}
    vehicles.push(o);items.push(o)
  }
 }
 for(let pt of cabSpots){
  cabs.push({kind:'car',pos:pt,face:pt.x-nearest(pt.x)<0?Math.PI:0,type:'taxi',color:carColor('taxi'),parked:true})
 }
 for(let pos of props)items.push({pos,home:pos.clone(),face:rand()*.25,kind:'crate'})
 for(let i=0;i<264;i++){
  let o={role:'civilian',kind:'person',hp:100,down:0,impulse:V(),spin:0,name:['Ari','Farah','Ben','Rin','Hana','Zee','Luca','Jin','Emi','Jae','Noor','Sam'][i%12],id:i,phase:rand()*4,sign:rand()<.5?-1:1,pace:1+rand()*.92,step:rand()*9,pos:V(1e4,0,1e4),height:.88+rand()*.19,skin:floor(rand()*3),shirt:choose(fashion),pants:choose([0x2a3448,0x6d6553,0x3e363d,0x222736])}
  people.push(o)
 }
}
export function resetPed(o,p){
 o.hp=100;o.flee=0;o.pause=0;o.down=0;o.wound=0;o.stagger=0;o.stun=0;o.spin=0;o.impulse.set(0,0,0);o.returning=false;o.held=false;o.thrown=false
 let arc=rand()*tau,dist=30+rand()*111
 let x=clamp(p.x+sin(arc)*dist,-E+1,E-1),z=clamp(p.z+cos(arc)*dist,-E+1,E-1)
 o.x=(floor(x/L)+.5)*L;o.z=(floor(z/L)+.5)*L;o.r=38.7+rand()*1.71
 let dx=x-o.x,dz=z-o.z
 o.phase=abs(dx)>abs(dz)?dx>0?1.5+dz/(2*o.r):3.5-dz/(2*o.r):dz<0?.5+dx/(2*o.r):2.5-dx/(2*o.r)
 o.phase=(o.phase+4)%4
}
export function neighbour(p){
 let near=null,best=2.94
 for(let o of people){let d=o.pos.distanceTo(p);if(!o.held&&!o.thrown&&!o.down&&!o.flee&&d<best){near=o;best=d}}
 return near
}
export function talk(g,o){
 let line
 if(g.morale>=32)line=['You stopped that crew. My sister was at the bank. Thank you.','You still pay for lunch? I thought heroes ate for free.','I saw you up there. The whole block was cheering.'][o.id%3]
 else if(g.morale<=-21)line=['I don’t want trouble. Keep walking.','I saw what you did to those officers. Stay away.','They’re looking for the kid in the orange jacket.'][o.id%3]
 else line=['Someone floats near the Central Park pond after nine. Is that a friend of yours?','The yellow taxis pay on delivery. Stop inside the ring.','Bank your cash at Meridian. Hospital bills can empty your pockets.','Hold your shield when you see them closing in.','If you need a bed, Cloud Nine gives you eight hours for free.','The drivers can see you. Don’t jump in front of a taxi.','A hot meal at Daylight is only $12.','People saw lights over the harbour. Three of them, moving together.'][o.id%8]
 g.note(o.name+'   /   '+line,5.2);o.pause=g.t+5;sfx('click')
}
function stroll(o,dt,g){
 let p=g.p.pos
 if(o.held||o.thrown)return
 if(horizontal(p,o.pos)>175)resetPed(o,p)
 if(o.wound>0)o.wound-=dt
 if(o.pos.y>.19&&o.returning){
   let y=solidAt(o.pos.x,o.pos.z)?.h||.178
   if(o.pos.y>y+.01){o.pos.y=max(y,o.pos.y-dt*18);return}
 }
 if(o.down>0){
   o.down=max(0,o.down-dt);o.move=0
   if(!o.down){o.hp=100;o.flee=5;o.returning=true}
   return
 }
 if(o.stun>0){
   o.stun=max(0,o.stun-dt);o.move=0
   let q=o.pos.clone().addScaledVector(o.impulse,dt)
   if(!solidAt(q.x,q.z,.28))o.pos.copy(q)
   o.impulse.multiplyScalar(Math.exp(-7*dt));o.returning=true
   return
 }
 if(o.returning){
   if(o.pos.y>.19){
    let floor=solidAt(o.pos.x,o.pos.z)?.h||.178
    o.pos.y=max(floor,o.pos.y-9*dt)
    if(floor>1){if(horizontal(p,o.pos)>62)resetPed(o,p);return}
    return
   }
   // Rejoin the closest path at walking speed, including after being carried away.
   if(abs(o.pos.x-o.x)>50||abs(o.pos.z-o.z)>50){
     o.x=(Math.floor(o.pos.x/L)+.5)*L;o.z=(Math.floor(o.pos.z/L)+.5)*L
   }
   let x=o.pos.x-o.x,z=o.pos.z-o.z,r=o.r
   let dx=abs(x)>abs(z)?Math.sign(x||1)*r:clamp(x,-r,r)
   let dz=abs(x)<=abs(z)?Math.sign(z||1)*r:clamp(z,-r,r)
   let a=dx-x,b=dz-z,dist=hypot(a,b)
   if(dist>.17){
    o.face=Math.atan2(a,-b);o.move=.86;o.step+=dt*6.7
    o.pos.x+=a/dist*dt*2.72;o.pos.z+=b/dist*dt*2.72
    return
   }
   o.phase=(4+(abs(dx)>abs(dz)?dx>0?1.5+dz/(2*r):3.5-dz/(2*r):dz<0?.5+dx/(2*r):2.5-dx/(2*r)))%4
   o.returning=false
 }
 o.hp=min(100,o.hp+dt*.73)
 let frightened=(g.noise>0&&horizontal(o.pos,g.noiseAt)<24)||(g.heat>1&&p.y<4&&horizontal(o.pos,p)<10)
 if(frightened)o.flee=3.7
 if(o.flee>0)o.flee=max(0,o.flee-dt)
 if(!o.flee&&o.pause>g.t&&horizontal(o.pos,p)<6){
   o.move=0;o.face=Math.atan2(p.x-o.pos.x,o.pos.z-p.z);return
 }
 let speed=o.pace*(o.flee>0?2.37:1)
 o.phase=(o.phase+4+o.sign*dt*speed/(2*o.r))%4
 o.step+=dt*(speed*2.5+2.1);o.move=min(1,.39*speed+.1)
 let s=floor(o.phase),f=o.phase-s,a=[-1,1,1,-1],b=[-1,-1,1,1]
 let X=o.x+(a[s]*(1-f)+a[(s+1)%4]*f)*o.r,Z=o.z+(b[s]*(1-f)+b[(s+1)%4]*f)*o.r
 o.pos.set(X,.178,Z)
 o.face=(s+1)*Math.PI*.5+(o.sign==-1?Math.PI:0)
}
export function traffic(g,dt){
 const p=g.p.pos,rad=g.settings.graphics==='Low'?175:340
 let noise=0
 for(let o of vehicles){
  if(o.held||o.thrown)continue
  let cross=nearest(o.along),d=(cross-o.along)*o.dir
  let signal=(floor(g.t/8)+Math.round(o.street/L)+Math.round(cross/L))%2
  let leading=horizontal(p,o.pos),near=leading<120
  let stop=(abs(signal)==o.axis&&d>13.3&&d<18.2)
  if(near&&p.y<2.12){
    let d=(o.axis?p.z-o.pos.z:p.x-o.pos.x)*o.dir
    if(abs((o.axis?p.x:p.z)-o.street)<1.95&&d>0&&d<11){stop=true;if(d<6&&o.speed>6&&g.honk<0){sfx('horn',.66);g.honk=4}}
  }
  if(near){
   let a=g.incident
   if(a){
    let c=a.patrol.pos,forward=(o.axis?c.z-o.pos.z:c.x-o.pos.x)*o.dir
    if(abs((o.axis?c.x:c.z)-o.street)<2.32&&forward>0&&forward<10)stop=true
    for(let b of a.team)if(b.hp>0){
     let dd=(o.axis?b.pos.z-o.pos.z:b.pos.x-o.pos.x)*o.dir
     if(abs((o.axis?b.pos.x:b.pos.z)-o.street)<1.34&&dd>0&&dd<8.5)stop=true
    }
   }
   for(let b of vehicles){
    if(b.street!==o.street||b.axis!==o.axis||b.held||b.thrown||b===o)continue
    let dd=(b.along-o.along)*o.dir
    if(dd>0&&dd<7.4){stop=true;if(dd<5.28)o.speed=0;break}
   }
  }
  o.brake=stop
  o.speed=damp(o.speed,stop?0:o.cruise,stop?4:1.2,dt)
  o.along+=dt*o.dir*o.speed
  if(o.along>E+9)o.along=-E-9
  if(o.along<-E-9)o.along=E+9
  if(o.axis)o.pos.set(o.street,.04,o.along);else o.pos.set(o.along,.04,o.street)
  noise+=max(0,1-o.pos.distanceTo(p)/24)*o.speed*.085
 }
 g.honk-=dt;g.trafficNoise=min(noise,2.76)
 for(let o of people)stroll(o,dt,g)
}
function obstructs(o,g){
 if(g.drive===o||o.held||o.thrown)return false
 let c=camera.position,v=o.pos,p=g.p.pos
 if(min(c.y,p.y+1.12)>v.y+1.86||abs(c.x-v.x)>9||abs(c.z-v.z)>9)return false
 let a=cos(o.face),s=sin(o.face),d=p.clone().add(V(0,1.12,0)).sub(c)
 let dx=c.x-v.x,dz=c.z-v.z,lo=0,hi=.96
 for(let [u,w,r] of [[dx*a+dz*s,d.x*a+d.z*s,1.21],[dz*a-dx*s,d.z*a-d.x*s,2.43],[c.y-v.y-.85,d.y,.96]]){
   let t0=(-r-u)/(w||1e-8),t1=(r-u)/(w||1e-8)
   lo=max(lo,min(t0,t1));hi=min(hi,max(t0,t1))
   if(lo>hi)return false
 }
 return true
}
export function drawLife(g){
 let p=g.p.pos,t=g.t,R=g.settings.graphics==='Low'?185:341
 for(let o of items){
  if(o.hidden)continue
  let d=horizontal(p,o.pos)
  if(o.kind==='car'){if(d<R&&(!obstructs(o,g)||o.held||o.thrown))car(o,t,d<81)}
  else if(d<108)crate(o)
 }
 for(let cab of cabs)if(horizontal(cab.pos,p)<R&&!obstructs(cab,g))car(cab,t)
 for(let o of people)if(o.held||o.thrown||p.y<129&&horizontal(p,o.pos)<(R==185?66:108))person(o,t)
 if(p.y<80){
  let X=Math.round(p.x/L),Z=Math.round(p.z/L)
  for(let ix=max(-N,X-1);ix<=min(N,X+1);ix++)for(let iz=max(-N,Z-1);iz<=min(N,Z+1);iz++){
   let red=abs((floor(t/8)+ix+iz)%2)
   for(let a of [-1,1])for(let v of [0,1]){
    let stop=v===red,wait=!stop&&t%8>6.87,bulb=stop?0xff3926:wait?0xffb52d:0x65ffba
    light(ix*L+(v?4.91:10.48)*a,stop?5.21:wait?4.92:4.63,iz*L+(v?-10.48:4.91)*a,bulb,.158)
   }
  }
 }
 if(g.drive&&g.ride){
   let q=g.ride.dest
   for(let j=0;j<14;j++)light(q.x+3.4*sin(tau*j/14),.37+.23*sin(t*3),q.z+3.4*cos(tau*j/14),0xffce41,.176)
   if(!g.ride.onboard)person({pos:g.ride.rider,face:Math.PI/2,skin:2,shirt:0xf6cf45},t)
 }
}
export function taxiHere(p,limit=1e6){
 let pick=null
 for(let o of cabs){
   let d=o.pos.distanceTo(p);if(d<limit){limit=d;pick=o}
 }
 return pick
}
export function takeCab(g,cab){
 let p=g.p;g.drive=cab;g.room=null;p.vel.set(0,0,0);p.fly=false;p.grounded=true;p.pos.copy(cab.pos);p.face=cab.face;p.yaw=cab.face;p.pitch=.21
 cab.speed=0
 startRide(g)
}
function startRide(g){
 let p=g.p
 let coords=stops.filter(v=>horizontal(v,p.pos)<155&&horizontal(v,p.pos)>53)
 // Start with a straight run where the current street has a stop ahead.
 let ahead=coords.filter(v=>abs(v.x-p.pos.x)<1.5&&(p.pos.z-v.z)*cos(g.drive.face)>30)
 let dest=choose(ahead.length?ahead:coords.length?coords:stops).clone()
 let offset=Math.sign(dest.x-nearest(dest.x))
 g.ride={dest,rider:dest.clone().add(V(offset*3.6,.134,0)),onboard:false}
 sfx('radio');g.note('Taxi shift   /   Follow the yellow marker')
}
export function leaveCab(g){
 let car=g.drive
 if(!car)return
 let p=g.p
 g.drive=null;g.ride=null;car.speed=0;p.vel.set(0,0,0);p.grounded=true
 for(let s of [1,-1]){
   let v=car.pos.clone().add(V(cos(car.face)*2.1*s,0,sin(car.face)*2.1*s))
   if(!solidAt(v.x,v.z,.38)){p.pos.copy(v);break}
 }
 p.pos.y=.17;p.pitch=.17
 sfx('door');g.note('Taxi parked')
}
// Parallel traffic in the adjacent lane must not pin a parked taxi to the curb.
function blocksCab(car,next,v){
 if(v.held||v.thrown||abs(next.x-v.pos.x)>5||abs(next.z-v.pos.z)>5)return false
 let side=abs(sin(car.face-v.face)),along=abs(cos(car.face-v.face))
 let across=.94*(1+along)+2.13*side,front=2.13*(1+along)+.94*side
 const gap=pt=>max(abs((v.axis?pt.x:pt.z)-v.street)/across,abs((v.axis?pt.z:pt.x)-v.along)/front)
 let d=gap(next)
 return d<1&&d<gap(car.pos)
}
export function driving(g,dt,x,z,boost,stop){
 let p=g.p,o=g.drive,ride=g.ride
 let speed=o.speed
 speed=damp(speed,stop?0:z*(z<0?8:boost?32:21),stop?7:z?1.42:1.05,dt)
 o.face+=x*dt*clamp(speed/4,-1,1)*max(1.39,2.12-abs(speed)*.022)
 let pos=o.pos.clone().addScaledVector(V(sin(o.face),0,-cos(o.face)),speed*dt)
 const impact=solidAt(pos.x,pos.z,1.75)||max(abs(pos.x),abs(pos.z))>E+6||vehicles.some(v=>blocksCab(o,pos,v))
 if(impact){
  if(abs(speed)>5){sfx('thud',.83);g.shake=.21;burst(pos.clone().add(V(0,.6,0)),0xf4ac66,.64)}
  speed*=-.27
 }else o.pos.copy(pos)
 o.speed=speed;o.brake=stop;p.pos.copy(o.pos);p.face=o.face;p.vel.set(sin(o.face)*speed,0,-cos(o.face)*speed)
 if(g.t-g.lookTime>1.11)p.yaw+=Math.atan2(sin(o.face-p.yaw),cos(o.face-p.yaw))*(1-Math.exp(-5*dt))
 if(horizontal(p.pos,ride.dest)<8.8&&abs(speed)<5.7){
  if(!ride.onboard){
   ride.onboard=true
   let a=stops.filter(v=>horizontal(v,p.pos)>160&&horizontal(v,p.pos)<330)
   ride.dest=choose(a).clone();ride.fare=19+Math.round(horizontal(p.pos,ride.dest)*.088)
   sfx('door');g.note('Passenger aboard   /   Drop off for $'+ride.fare)
  }else{
   g.cash+=ride.fare;g.fares++;g.morale=clamp(g.morale+2,-100,100);g.pay(ride.fare,2,'Fare complete')
   startRide(g)
  }
 }
}
