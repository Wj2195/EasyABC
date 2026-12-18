import {updatePrisons} from './bastion.js'
import {heroes} from './heroes.js'
import {stepBalls,clearBalls} from './orbs.js'
import {aimAt,eye} from './paths.js'
import {clearPowers,controlled,dropHero,updatePowers,concealed,unmask} from './abilities.js'
import {account,queueSave} from './account.js'
import {stars,starSeconds,coolWanted} from './law.js'
import {createFleet,nearestAir,flightOffer,board,leaveAir,tickFleet} from './aviation.js'
import {tickStructures,saveStructures,resetStructures,loadStructures} from './structures.js'
import {cancelCharge} from './controls.js'
import {T,V,scene,camera,U,EDGE,nearest,mix,damp,turn,max,min,hypot,abs,cos,sin,floor,clamp} from './engine.js'
import {trace,solidAt,places,district} from './city.js'
import {sfx,mixSound} from './sound.js'
import {heldPeer,resetObject,startIncident,startEvent,action,join,tickStory,clearStory,tickIndoor,forward,ghostSite,enemies} from './story.js'
import {traffic,taxiHere,horizontal,takeCab,leaveCab,driving,neighbour,talk} from './life.js'
import {indoorCollision,showRoom,welcome,leaveInterior,updateTenants} from './interiors.js'
import {ring,burst} from './fx.js'
const saveID='easyabc.updraft.1'
export const when=h=>h<5.8?'Night':h<11.7?'Morning':h<16?'Noon':h<19.2?'Evening':'Night'
export const clock=h=>('0'+floor(h)).slice(-2)+':'+('0'+floor((h%1)*60)).slice(-2)
export function record(){if(account.id)return account.save;try{let s=JSON.parse(localStorage.getItem(saveID));return s?.version===1?s:null}catch{return null}}
export function startingState(settings,notify,open,read=true){
 let data=read&&record()
 resetStructures()
 let g={settings,soloHero:0,fleet:createFleet(),seat:null,note:notify,open,room:null,drive:null,ride:null,waypoint:null,event:null,incident:null,ghost:null,pursuit:[],fling:[],
   shake:0,damage:0,reticle:0,t:0,cool:0,invul:4,heat:0,clearIn:starSeconds,lastHit:-4,honk:0,trafficNoise:0,noise:0,
   nextRare:105,nextWeather:116,nextPursuit:0,ghostCooldown:-1,ghostUntil:0,whisper:0,vandal:0,nextRing:0,nextScuffle:0,nextCrime:0,
   hour:17.24,day:1,weather:'Clear',weatherLock:false,cash:42,bank:0,morale:0,fares:0,cases:0,saves:0,lastSave:0,lookTime:0,
   p:{max:{hp:100,xp:100,stamina:100},pos:V(0,139,228),vel:V(),fly:true,grounded:false,guard:false,deflect:0,xp:100,stamina:100,restUntil:0,sleep:91,hp:100,yaw:.163,face:.163,pitch:.244,
      strafe:0,zoom:1,held:null,swing:0,duration:.3,hand:0,action:''},
   pay(amount,rep,label){
     let award=amount>=300?60:amount>=80?35:20
     g.p.xp=min(g.p.max.xp,g.p.xp+award)
     sfx('pay');notify(label+'   /   +$'+amount+'   /   '+(rep>0?'+':'')+rep+' rep   /   +'+award+' XP',5);g.save()
   },
   snapshot(){
     // Battle positions, KOs and temporary stats stay in the room.
     if(g.campaign)return {...g.campaign,cash:g.cash}
     let p=g.p,position=g.room?g.room.door:p.pos
     const state={version:1,x:position.x,y:position.y,z:position.z,yaw:p.yaw,pitch:p.pitch,fly:!!g.seat||p.fly,hp:p.hp,sleep:p.sleep,xp:p.xp,stamina:p.stamina,structures:saveStructures()}
     for(let k of ['soloHero','cash','bank','morale','cases','fares','saves','hour','day','weather','heat','clearIn'])state[k]=g[k]
     for(let stat of ['hp','xp','stamina'])state[stat]=min(100,state[stat])
     return state
   },
   save(){
     if(g.purchasing)return false
     const state=g.snapshot()
     if(account.id){g.lastSave=g.t;return queueSave(state)}
     try{localStorage.setItem(saveID,JSON.stringify(state));g.lastSave=g.t;return true}catch{return false}
   }}
 if(data){
   let p=g.p
   for(let k of ['soloHero','cash','bank','morale','cases','fares','saves','hour','day','weather','heat','clearIn'])if(data[k]!==undefined)g[k]=data[k]
   if(!Number.isInteger(g.soloHero)||g.soloHero<0||g.soloHero>=heroes.length)g.soloHero=0
   g.heat=stars(g) // Convert fractional heat in older saves to its displayed star count.
   g.clearIn=clamp(Number(g.clearIn)||starSeconds,.01,starSeconds)
   loadStructures(g,data.structures)
   for(let k of ['yaw','pitch','fly','hp','sleep','stamina','xp'])if(data[k]!==undefined)p[k]=data[k]
   p.pos.set(data.x,max(.17,data.y),data.z)
   p.face=p.yaw;p.grounded=!p.fly
   if(p.hp<=0)p.hp=85
 }
 g.hero=g.soloHero
 startIncident(g,!data)
 return g
}
export function changeWeather(g,w){
 g.weatherLock=w!=='Auto'
 if(w==='Auto')g.nextWeather=g.t+38
 else g.weather=w
}
export function battleSpawn(g){
 const a=g.hero*2*Math.PI/heroes.length,x=24*sin(a),z=24*cos(a)
 travel(g,V(x,0,z),Math.atan2(-x,z),136)
 const p=g.p
 g.liftedUntil=0;p.pitch=0;p.hp=p.max.hp;p.xp=p.max.xp;p.stamina=p.max.stamina;p.restUntil=0
 p.drained=p.exhausted=false;g.damage=g.cool=g.shake=0
}
export function startBattle(g){
 g.campaign=g.snapshot()
 resetStructures()
 g.event=g.ghost=g.incident=g.waypoint=null;g.heat=0
 g.p.sleep=100
 battleSpawn(g)
}
export function marker(g){
 if(g.party?.battle){
   let p=g.p.pos,o=enemies(g).filter(r=>!concealed(r,g.t)&&!trace(eye(g.p),aimAt(r),.02).hit).sort((a,b)=>a.pos.distanceToSquared(p)-b.pos.distanceToSquared(p))[0]
   if(o)return {label:o.id,pos:o.pos,color:'#ff936c'}
   return
 }
 if(g.seat)return
 if(g.room)return {label:'Exit',pos:V(0,1.1,7.3),color:'#91fbe8'}
 if(g.drive)return {label:g.ride.onboard?'Drop off':'Passenger',pos:g.ride.dest,color:'#ffd46a'}
 if(g.waypoint)return {...g.waypoint,color:'#62f9df'}
 if(g.event){
   let obj=g.event.targets.filter(o=>o.hp>0).sort((a,b)=>a.pos.distanceTo(g.p.pos)-b.pos.distanceTo(g.p.pos))[0]
   if(obj)return {label:obj.name||(g.event.type==='meteor'?'Meteor':'Alien'),pos:obj.pos,color:'#ffac5e'}
 }
 if(g.incident)return {pos:g.incident.pos,label:g.incident.title,color:'#ffb476'}
}
function release(g){
 cancelCharge(g);clearBalls(g);g.sight=null;g.aimRange=null;g.lifting=null;clearPowers(g.p);dropHero(g,g.p);g.p.toss=null
 let p=g.p
 g.revealUntil=0;g.spotted=0
 for(const b of g.bots||[]){
   if(b.target===p){b.target=null;b.think=0}
   if(b.memory?.who===p){b.memory=null;b.route=null}
   if(b.holding===p)b.holding=null
 }
 if(p.held){resetObject(p.held);p.held=null}
 p.guard=false;p.deflect=0;p.swing=0;p.vel.set(0,0,0)
}
export function travel(g,dest,yaw=0,height=0){
 if(g.seat)leaveAir(g,true)
 g.airFocus=null
 if(g.drive)leaveCab(g)
 if(g.room){leaveInterior(g);g.room=null}
 let p=g.p;release(g)
 p.pos.copy(dest);p.pos.y=height||.174;p.yaw=p.face=yaw;p.pitch=height?.29:.115;p.fly=!!height;p.grounded=!p.fly;g.invul=3.5;g.waypoint=null
 g.pursuit=[];sfx('lift')
}
export function route(g,id,warp){
 if(g.party?.battle)return
 let a=places.find(x=>x.id===id),cab=taxiHere(g.p.pos),dest,label,yaw=0,height=0,at
 if(id==='plane'||id==='heli'){
  let o=nearestAir(g,id)
  if(!o){g.note('Aircraft out of service');return}
  if(!warp){g.waypoint={air:o,pos:o.pos,label:o.name,color:'#9bddff'};g.note('Tracking '+o.name.toLowerCase());return}
  if(g.seat)leaveAir(g,true)
  release(g);g.pursuit=[];g.airFocus=null;g.invul=3.5;board(g,o);return
 }
 if(a){dest=a.door;label=a.name;yaw=Math.PI;at=dest.clone().add(V(0,0,-3.18))}
 else if(id==='taxi'){dest=cab.pos;label='Taxi';at=dest.clone().add(V(2.3,0,0));yaw=-Math.PI/2}
 else if(id==='crime'&&g.incident){dest=g.incident.pos;label=g.incident.title;at=dest.clone().add(V(-1,0,dest.z>700?-17:17));height=6.5;yaw=dest.z>700?Math.PI:0}
 else if(id==='ghost'){dest=ghostSite;label='Park spirit';at=dest.clone().add(V(0,0,7))}
 else if(id==='event'&&g.event?.invasion){
   let e=g.event
   dest=e.gate.position;label='Sky rift'
   at=V(e.x,0,e.z+64);height=clamp(dest.y-54,62,220)
   if(e.age>4){
     const nearest=e.targets.filter(o=>o.hp>0).sort((a,b)=>a.pos.distanceToSquared(g.p.pos)-b.pos.distanceToSquared(g.p.pos))[0]
     if(nearest){at.z=clamp(nearest.pos.z+32,e.z-85,e.z+85);height=clamp(nearest.pos.y+6,25,320)}
   }
 }
 else if(id==='event'&&g.event){dest=g.event.targets.find(o=>o.hp>0)?.pos;label='Emergency';if(!dest)return;at=dest.clone().add(V(0,0,41));height=dest.y+7;if(solidAt(at.x,at.z)?.h>height-2)at.x=nearest(at.x)}
 else return
 if(warp&&id==='event'&&g.event?.invasion){
   travel(g,at,yaw,height);align(g)
   if(g.event.age<1)g.p.pitch=-.44
   g.note('Sky rift  ·  '+(g.touch?'Tap the mission':'Press T')+' to face an alien',3)
   return
 }
 if(warp){travel(g,at,yaw,height);if(id==='crime'||id==='event')align(g);g.note(label+'   /   '+(a?'Use the entrance':id==='taxi'?'Start a shift':id==='crime'?'Pick a side':'Arrived'))}
 else{g.waypoint={pos:dest,label};g.note('Waypoint   /   '+label)}
}
export function align(g){
 let m=marker(g)
 if(!m)return
 let to=m.pos
 if(!g.drive&&!g.waypoint&&!g.room&&(g.event||g.incident?.side)){
  let best=Infinity
  for(let o of enemies(g)){
   if(g.event&&!o.model||concealed(o,g.t))continue
   let d=g.p.pos.distanceTo(o.pos)
   if(d<best&&!trace(g.p.pos.clone().add(V(0,1,0)),o.pos.clone().add(V(0,1,0))).hit){to=aimAt(o).sub(V(0,1.05,0));best=d}
  }
 }
 let v=to.clone().sub(g.p.pos)
 g.aimRange=clamp(v.length(),3,240)
 g.p.yaw=Math.atan2(v.x,-v.z);g.p.pitch=clamp(Math.atan2(-v.y,hypot(v.x,v.z)),-1.17,1.18);g.lookTime=g.t
}
export function context(g){
 if(g.party?.battle)return
 let p=g.p
 if(g.room)return p.pos.z>5.5&&abs(p.pos.x)<3.8?{label:'Exit to street',id:'exit'}:{label:({rest:'Rest for 8 hours',shop:'Buy food',fuel:'Fuel station services',bank:'Use bank'})[g.room.id],id:'service'}
 if(g.seat)return {id:'disembark',label:'Leave '+g.seat.name.toLowerCase()}
 let aircraft=flightOffer(g)
 if(aircraft)return {id:'board',o:aircraft,label:'Ride '+aircraft.name.toLowerCase()}
 if(g.drive)return {id:'leave',label:'End taxi shift'}
 let a=places.find(a=>p.pos.distanceTo(a.door)<5.4)
 if(a?.closed)return {id:'closed',a,label:'Closed for repairs'}
 if(a)return {id:'enter',label:'Enter '+a.name,a}
 let cab=taxiHere(p.pos,5)
 if(cab)return {id:'cab',label:'Drive taxi',cab}
 if(!p.fly&&p.grounded&&p.vel.length()<2){let npc=neighbour(p.pos);if(npc)return {id:'talk',label:'Talk to '+npc.name,npc}}
}
export function interact(g){
 if(g.p.captor||g.p.toss)return
 if(g.party?.battle)return align(g)
 let c=context(g)
 if(!c){g.note('Get close to a marked door or parked taxi');return}
 let p=g.p
 if(c.id==='disembark')return leaveAir(g)
 if(c.id==='board'){
   if(p.held!==c.o)release(g)
   return board(g,c.o)
 }
 if(c.id==='closed')return g.note('Rebuilding   /   '+Math.ceil(c.a.building.repair)+' seconds')
 if(c.id==='talk')return talk(g,c.npc)
 if(c.id==='leave')return leaveCab(g)
 if(c.id==='cab'){release(g);g.waypoint=null;takeCab(g,c.cab);return}
 if(c.id==='service')return g.open('service')
 if(c.id==='exit'){
   let dest=g.room.door.clone().add(V(0,0,-1.14))
   travel(g,dest);sfx('door');return
 }
 release(g);g.room=c.a;g.waypoint=null;showRoom(c.a);welcome(g)
 p.pos.set(0,.031,4.69);p.fly=false;p.grounded=true;p.yaw=p.face=0;p.pitch=.109
 sfx('door');g.note(c.a.name+'   /   Use the counter or walk to the exit')
}
export function service(g,op){
 let p=g.p
 if(op==='exit'){let q=g.room.door.clone().add(V(0,0,-1.96));travel(g,q);sfx('door');return true}
 if(op==='taxi'){let q=places[3].door.clone();travel(g,q);takeCab(g,taxiHere(q));return true}
 if(op==='sleep'){
  g.hour+=8;if(g.hour>=24){g.day++;g.hour-=24}
  p.sleep=100;p.hp=p.max.hp;p.xp=p.max.xp;p.stamina=p.max.stamina;g.heat=0;g.pursuit=[];g.note('Well rested   /   '+clock(g.hour))
 }else if(op==='deposit'){
  if(!g.cash)return false
  let a=min(50,g.cash);g.bank+=a;g.cash-=a;g.note('Deposited $'+a)
 }else if(op==='withdraw'){
  if(!g.bank)return false
  let a=min(50,g.bank);g.cash+=a;g.bank-=a;g.note('Withdrew $'+a)
 }else{
  let [cost,energy,rest,health]={meal:[12,45,4,25],snack:[4,20,0,5],drink:[5,15,35,8],water:[0,8,0,0]}[op]
  if(cost>g.cash)return false
  p.stamina=min(p.max.stamina,p.stamina+energy);p.sleep=min(100,p.sleep+rest);p.hp=min(p.max.hp,p.hp+health);g.cash-=cost;g.note('Health '+Math.ceil(p.hp)+'   /   Stamina '+Math.ceil(p.stamina))
 }
 sfx('pay');g.save();return true
}
export function fly(g){
 if(g.seat)return leaveAir(g)
 const p=g.p
 if(g.room||g.drive||p.hp<=0||p.captor||p.toss||p.prisonUntil>g.t)return
 p.fly=!p.fly;p.grounded=false
 if(p.fly){p.vel.y=max(p.vel.y,7.5);p.pos.y+=.29;ring(p.pos,V(0,1),3.89);sfx('lift')}
 else{p.vel.y=min(-3,p.vel.y);g.note('Descending   /   Tap Fly to hover',2)}
}
function move(g,dt,x,z,k){
 const p=g.p,pos=p.pos,launch=k.rise,down=k.down
 if(g.seat)return
 let boost=k.boost
 let run=boost?7.76:3.85
 if(g.room){
   let f=V(sin(p.yaw)*z+cos(p.yaw)*x,0,-cos(p.yaw)*z+sin(p.yaw)*x).multiplyScalar(3.12)
   p.vel.lerp(f,1-Math.exp(-15*dt))
   if(f.length()>.2)p.face=Math.atan2(f.x,-f.z)
   let X=pos.x+p.vel.x*dt,Z=pos.z+p.vel.z*dt
   if(!indoorCollision(X,pos.z))pos.x=X
   if(!indoorCollision(pos.x,Z))pos.z=Z
   return
 }
 if(g.drive)return driving(g,dt,x,z,boost,launch||down)
 if(launch&&!p.fly)fly(g)
 const demand=boost&&(abs(x)+abs(z)>.05||(p.fly&&(launch||down)))
 if(p.stamina>=30)p.exhausted=false
 if(demand&&p.stamina<=.32&&!p.exhausted){
   p.exhausted=true;g.note('Catch your breath   /   Boost resumes at 30 stamina',1.8)
 }
 if(p.exhausted)boost=false
 if(demand&&boost){
   p.stamina=max(0,p.stamina-dt*(p.fly?12:6))
   p.restUntil=g.t+.69
 }
 let strength=(p.sleep<16?.64:1)*(p.surgeUntil>g.t?1.53:1)
 let speed=(p.fly?(boost?63:24):run)*strength*(p.guard?.56:1)
 let climb=(launch?1:0)-(down?1:0)
 let d=V(sin(p.yaw)*z+cos(p.yaw)*x,0,-cos(p.yaw)*z+sin(p.yaw)*x)
 if(d.lengthSq()>1)d.normalize()
 if(p.fly&&boost&&climb===0){d.multiplyScalar(cos(p.pitch));d.y=-sin(p.pitch)*z}
 let desired=d.multiplyScalar(speed)
 if(p.fly&&climb)desired.y=climb*(boost?42:16)*strength
 if(!p.fly&&d.length()>.01)p.face=Math.atan2(d.x,-d.z)
 p.strafe=x
 let smoothing=p.fly?5.45:13
 p.vel.x=damp(p.vel.x,desired.x,smoothing,dt);p.vel.z=damp(p.vel.z,desired.z,smoothing,dt)
 p.vel.y=p.fly?damp(p.vel.y,desired.y,6.6,dt):max(-44,p.vel.y-dt*31.5)
 
 let X=pos.x+dt*p.vel.x,Z=pos.z+dt*p.vel.z
 function can(x,z){let b=solidAt(x,z,.39);return !b||b.fall===1||pos.y>=b.h-.023}
 if(can(X,pos.z))pos.x=X
 else p.vel.x=0
 if(can(pos.x,Z))pos.z=Z
 else p.vel.z=0
 let edge=EDGE+10
 if(max(abs(pos.x),abs(pos.z))>edge&&g.t>(g.border||0)){g.border=g.t+4;g.note('Harbour boundary   /   Turn back to the city')}
 pos.x=clamp(pos.x,-edge,edge);pos.z=clamp(pos.z,-edge,edge)
 let b=solidAt(pos.x,pos.z,.39)
 let ground=b?.fall===1?.18+1.7*clamp(1.12-1.86*hypot((pos.x-b.x)/b.w,(pos.z-b.z)/b.d)):b?b.h:min(abs(pos.x-nearest(pos.x)),abs(pos.z-nearest(pos.z)))<9.4?.052:.171
 pos.y=min(351,pos.y+dt*p.vel.y)
 if(pos.y<=ground+.005){
   if(!p.grounded&&p.vel.y< -4){
    sfx('drop',min(1,abs(p.vel.y)*.085));ring(V(pos.x,ground+.14,pos.z),V(0,1),min(5,abs(p.vel.y)*.175),0xbee5ed)
    if(p.vel.y< -24)g.shake=.176
   }
   p.vel.y=0;pos.y=ground;p.fly=false;p.grounded=true
 }else p.grounded=false
}
export function tick(g,dt,k){
 let p=g.p
 for(let name of ['damage','reticle','invul','cool','noise'])g[name]=max(0,g[name]-dt)
 p.deflect=max(0,p.deflect-dt);p.swing=max(0,p.swing-dt)
 g.t+=dt;g.hour+=dt/60
 coolWanted(g,dt)
 if(g.blastTrail&&g.t-g.blastTrail.born>=g.blastTrail.life)g.blastTrail=null
 if(g.hour>=24){g.hour-=24;g.day++}
 if(!g.weatherLock&&g.t>g.nextWeather){
   let w=['Clear','Clear','Rain','Thunderstorm','Snow'].filter(w=>w!==g.weather)
   g.weather=w[floor(Math.random()*w.length)];g.nextWeather=g.t+85+Math.random()*105;g.note('Weather   /   '+g.weather)
 }
 g.shake=damp(g.shake,0,7,dt)
 updatePowers(g,p);updatePrisons(g)
 if(g.party?.battle&&p.hp<=0){
   stepBalls(g,dt)
   if(p.swing||p.guard||g.charge||p.vel.lengthSq())release(g)
   return
 }
 let guarding=p.guard
 if(!k.shield)p.drained=false
 if(p.xp<=3)p.drained=true
 p.guard=!!(!(p.prisonUntil>g.t)&&k.shield&&!g.drive&&!g.seat&&!p.drained)
 if(!guarding&&p.guard)sfx('guard')
 if(p.guard||g.charge)unmask(p)
 if(g.t>p.restUntil)p.stamina=min(p.max.stamina,p.stamina+dt*(p.sleep<18?8:17))
 p.xp=clamp(p.xp+dt*((p.guard?-10:0)+(p.held?(p.held.kind==='aircraft'?-8:-4.2):0)+(!p.guard&&!p.held&&g.cool<=.09?13:0)),0,p.max.xp)
 if(g.party?.battle){
   if(guarding!==p.guard)g.party.guardChanged()
   heldPeer(g)
   if(!controlled(g,p,dt))move(g,dt,k.x||0,k.z||0,k)
   stepBalls(g,dt)
   if(k.jab&&!g.charge)action(g,'jab')
   return
 }
 if(!g.room){
   p.sleep=max(0,p.sleep-dt*(.083+(p.fly?.042:0)))
   if(p.sleep<1)p.hp=max(min(16,p.hp),p.hp-dt*.67)
   else if(g.t-g.lastHit>9&&p.sleep>12)p.hp=min(p.max.hp,p.hp+dt*1.75)
   if(p.sleep<16&&g.t>(g.warn||0)){g.warn=g.t+35;g.note('Tired   /   Rest at Cloud Nine')}
 }
 if(!controlled(g,p,dt))move(g,dt,k.x||0,k.z||0,k)
 if(g.room){
   updateTenants(g,dt);tickIndoor(g,dt);stepBalls(g,dt)
   if(k.jab&&!g.charge)action(g,'jab')
 }else{
   tickFleet(g,dt);tickStructures(g,dt)
   traffic(g,dt)
   if(k.jab&&!g.charge)action(g,'jab')
   tickStory(g,dt);stepBalls(g,dt)
   if(g.waypoint&&g.waypoint.pos.distanceTo(p.pos)<5.5)g.waypoint=null
   if(p.hp<=0){
    let loss=min(g.cash,30)
    clearStory(g,false);g.event=g.ghost=g.incident=null;g.nextRare=g.t+220;g.nextCrime=g.t+24;g.fling=[]
    g.heat=0;g.cash-=loss;p.hp=86;p.sleep=max(p.sleep,42)
    travel(g,places[2].door.clone().add(V(0,0,-2)))
    g.note('Recovered at Cloud Nine   /   −$'+loss+' medical fee',6);g.save()
   }
 }
 if(g.t-g.lastSave>=14)g.save()
}
export function follow(g,dt){
 let p=g.p,spd=p.vel.length(),focus=(g.seat?.pos||p.pos).clone(),dir=forward(p)
 focus.y+=g.seat?.78:g.drive?1.51:g.room?1.31:p.fly?1.27:1.39
 let span=(g.seat?(g.seat.plane?22.6:13.6):g.drive?7.7:g.room?3.17:p.fly?4.42+min(2.55,spd*.041):3.47)*p.zoom
 if(camera.aspect<1)span*=1.23
 let goal=focus.clone().addScaledVector(dir,-span)
 const fighting=g.party?.battle||g.event||g.pursuit.length||g.incident&&p.pos.distanceTo(g.incident.pos)<74
 let offset=g.drive||g.seat?0:g.room?.29:fighting?1.17:p.fly?.62:.68
 let strafe=g.shoulder=damp(g.shoulder??offset,offset,8,dt)
 goal.addScaledVector(V(cos(p.yaw),0,sin(p.yaw)),strafe)
 goal.y=max(.42,goal.y)
 if(!g.room){
   let c=trace(focus,goal,.23)
   if(c.hit)goal.lerp(focus,min(1,1-c.t+.018))
 }else{
   goal.x=clamp(goal.x,-6.8,6.8);goal.z=clamp(goal.z,-7.35,7.35);goal.y=clamp(goal.y,.52,4.46)
 }
 camera.position.copy(goal)
 if(g.settings.shake&&g.shake>.01)camera.position.addScaledVector(V(Math.random()-.5,Math.random()-.5,Math.random()-.5),g.shake)
 camera.lookAt(g.seat?focus:g.drive?focus.clone().addScaledVector(dir,span*1.54):eye(p).addScaledVector(dir,g.room?5:g.aimRange||45))
 camera.rotateZ(g.drive?0:-p.strafe*.028*clamp(spd/26))
 camera.fov=damp(camera.fov,(camera.aspect<1?68:57)+clamp(spd/61)*13,5,dt)
 camera.updateProjectionMatrix();camera.updateMatrixWorld()
 g.sight={at:p.pos.clone(),room:g.room,pitch:p.pitch,yaw:p.yaw,origin:camera.position.clone(),dir:camera.getWorldDirection(V())}
 mixSound(dt,g,spd,g.room?1e3:g.pursuit.length?12:g.incident?p.pos.distanceTo(g.incident.pos):1000)
}
