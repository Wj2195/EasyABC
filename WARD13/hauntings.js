import {plan,point,clear,blocked,clamp,damp,dist,overlaps,path,slide} from './plan.js?v=4.5'

const {sin,cos,hypot,abs,PI}=Math
const itemList={battery:'Spare cell',med:'First aid',bottle:'Glass bottle',flare:'Flare'}
const forward=(s,d=1,a=0)=>point(s.x-sin(s.yaw+a)*d,s.z-cos(s.yaw+a)*d)
const facing=(s,o)=>(-(o.x-s.x)*sin(s.yaw)-(o.z-s.z)*cos(s.yaw))/Math.max(.001,dist(s,o))
export const modes=['Story','Survival','Nightmare']
const difficulty={
 Story:{range:5.4,chase:1.55,pace:.72,hear:.66,damage:19,charge:.093},
 Survival:{range:8.5,chase:2.32,pace:.93,hear:1,damage:35,charge:.169},
 Nightmare:{range:11,chase:3.04,pace:1.12,hear:1.3,damage:54,charge:.24}
}
export function fresh(mode='Survival',sex='female'){
 return {version:4,sex,difficulty:mode,x:0,z:14.48,yaw:0,pitch:-.096,floor:0,hp:100,stamina:100,battery:100,light:true,
   memory:false,map:false,card:false,fuse:false,power:false,items:{med:1,battery:1,flare:mode==='Story'?3:mode==='Survival'?2:1,bottle:2},seconds:0,captures:0,taken:[],records:[],moved:{},opened:[],won:false}
}
// Import progress only. Never restore a stale chase or a v3 world position.
export function restore(raw){
 if(!raw||typeof raw!=='object'||raw.won||!modes.includes(raw.difficulty))return null
 const s=fresh(raw.difficulty,raw.sex==='male'?'male':'female')
 for(const k of ['memory','map','card','fuse','power','light'])if(typeof raw[k]==='boolean')s[k]=raw[k]
 for(const k of ['hp','stamina','battery','seconds','captures'])if(Number.isFinite(raw[k]))s[k]=clamp(k==='captures'?Math.floor(raw[k]):raw[k],k==='hp'?1:0,k==='seconds'||k==='captures'?1e8:100)
 for(const k of Object.keys(s.items))if(Number.isInteger(raw.items?.[k]))s.items[k]=clamp(raw.items[k],0,5)
 s.floor=raw.floor===1?1:0
 if(s.floor){s.card=true;s.z=-14.36;s.yaw=PI}
 if(s.fuse||s.power)s.card=true
 if(s.power)s.fuse=true
 if(s.card)s.map=true
 if(s.map)s.memory=true
 if(raw.version===4){
   for(const k of ['x','z','yaw','pitch'])if(Number.isFinite(raw[k]))s[k]=raw[k]
   if(abs(s.x)>10||abs(s.z)>16.5){s.x=0;s.z=s.floor?-14.36:14.48}
   s.pitch=clamp(s.pitch,-1.38,1.38);s.yaw%=PI*2
   for(const k of ['taken','records'])if(Array.isArray(raw[k]))s[k]=[...new Set(raw[k].filter(a=>typeof a==='string'&&/^[01]-\d{1,2}$/.test(a)))]
   if(Array.isArray(raw.opened))s.opened=[...new Set(raw.opened.filter(id=>typeof id==='string'&&/^[01]d(1[0-3]|[0-9])$/.test(id)))]
   if(raw.moved&&typeof raw.moved==='object')s.moved=raw.moved
 }
 return s
}
export function goal(s){
 const pick=(kind,text)=>({kind,text})
 if(!s.memory)return pick('memory','Inspect the wristband on the cart')
 if(!s.map)return pick('map','Find the floor plan in Reception')
 if(!s.card)return pick('card','Collect the access card in Security')
 if(!s.floor&&!s.power)return pick('stairs','Take the north stairs to the basement')
 if(!s.fuse)return pick('fuse','Search Records for a ceramic fuse')
 if(!s.power)return pick('power','Restart the generator in the east wing')
 if(s.floor)return pick('stairs','Return to the ground floor')
 return pick('exit','Escape through the south ambulance bay')
}
export class Run{
 constructor(s,emit){
   this.s=s;this.emit=emit;this.hauntCount=0;this.storm=11;this.flash=0;this.flick=1
   this.caught=0;this.arrival=0;this.flare=0;this.sinceSave=0
   this.load(s.floor)
 }
 get tuning(){return difficulty[this.s.difficulty]}
 get danger(){return this.hunter.state==='chase'||this.caught>0}
 get safe(){return !this.danger&&this.s.hp>0&&!this.s.won}
 sound(...args){this.emit('sound',...args)}
 tell(...args){this.emit('message',...args)}
 load(n){
   const s=this.s,l=this.l=plan(n)
   this.flare=0
   for(const o of l.doors){
     if(s.opened.includes(o.id)&&!(o.type==='stairs'&&!s.card||o.type==='exit'&&!s.power)){
       o.open=true;slide(o,1)
     }
   }
   for(const o of l.props)if(o.push){
     const v=s.moved[n+o.id]
     if(v&&Number.isFinite(v.x)&&Number.isFinite(v.z))this.moveProp(o,v.x,v.z,false)
   }
   // A save made in a doorway before doors existed stays playable.
   for(const o of l.doors)if(!o.type&&overlaps(o,{...s,w:.58,d:.58})&&!o.open){
     o.open=true;slide(o,1);s.opened.push(o.id)
   }
   if(blocked(l,s.x,s.z)){s.x=0;s.z=n?-14.36:14.48}
   this.hidden=null;this.hold=false;this.breath=100;this.grace=6
   this.exhausted=false;this.dx=this.dz=0;this.eye=1.59;this.crouch=false
   this.step=0;this.speed=0;this.sway=0;this.bottle=null
   this.ghost=null;this.haunt=n?4.4:3.2;this.threat=0
   this.lookYaw=s.yaw;this.lookPitch=s.pitch;this.turn=0;this.stride=0;this.halfView=.81
   // Fixed places beside jambs, near room corners and at the ends of halls.
   this.corners=[]
   for(const side of [-1,1]){
     for(const z of [-15.79,15.79])this.corners.push(point(side*1.54,z))
     for(const room of l.spaces.filter(r=>r.side===side)){
       for(const a of [-1,1]){
         for(const x of [2.92,9.21])this.corners.push(point(side*x,room.z+a*3.39))
         for(const x of [1.55,2.96])this.corners.push(point(side*x,room.entry+a*1.48))
       }
     }
   }
   // An initial patrol in the hall leaves every room shut at spawn.
   let x=0,z=s.z<0?12.9:-12.9
   // After capture let the player leave the previous ambush. The hunter
   // returns via a side room and has to get through its actual door.
   if(s.captures){
     const wing=l.spaces.filter(r=>(r.z<0)===(s.z<0)&&abs(r.z)>10)
     const room=wing[s.captures%2]
     const origin=[6.75,7.78,4.82,8.76].map(a=>point(a*room.side,room.entry))
       .find(q=>!blocked(l,q.x,q.z,.29)&&dist(s,q)>5.5)
     if(origin){x=origin.x;z=origin.z}
   }
   this.hunter={x,z,angle:n?-1.3:1.23,state:'patrol',target:null,
     time:0,cool:0,wait:1.5,route:[],repath:0,phase:0,speed:0,nextStep:.5,suspicion:0,look:0,patrol:(s.captures*2)%7}
   this.startleCooldown=0
   this.beamYaw=s.yaw;this.beamPitch=s.pitch;this.torch=+s.light
   this.emit('level',l)
 }
 get target(){
   const s=this.s
   if(this.hidden)return {name:'Leave hiding place',kind:'show'}
   let target=null,best=Infinity
   for(const o of this.l.items){
     if(o.kind==='stairs'||o.kind==='exit'||s.taken.includes(o.id)||(['memory','map','card','fuse','power'].includes(o.kind)&&s[o.kind]))continue
     const d=dist(s,o),f=facing(s,o)
     if(d>2.23||f<.36&&d>.65||!clear(this.l,s,o,0,o.kind==='power'?this.l.props.find(b=>b.type==='generator'):null))continue
     const score=d+(1-f)*1.1
     if(score<best){best=score;target=o}
   }
   for(const o of this.l.doors){
     // Intersect the look direction with the opening, so either leaf works.
     const axis=o.side?'x':'z',cross=o.side?'z':'x'
     const nx=-sin(s.yaw),nz=-cos(s.yaw),normal=o.side?nx:nz
     const gap=o[axis]-s[axis],travel=gap/normal
     if(abs(gap)>2.38||abs(normal)<.22||travel<0||travel>2.65)continue
     const along=clamp(s[cross]+(o.side?nz:nx)*travel-o[cross],-o.half+.04,o.half-.04)
     const q=point(o.x,o.z);q[cross]+=along
     const f=facing(s,q),d=dist(s,q)
     if(f<.78||d>2.48||!clear(this.l,s,q,0,o))continue
     const score=d+(1-f)*2.2+.08
     if(score>=best)continue
     const label=o.shutter?'shutter':o.type?'stair door':'door'
     target={kind:'door',door:o,name:(o.open?'Close ':'Open ')+label}
     best=score
   }
   if(target)return target
   for(const o of this.l.props){
     if(!o.push&&!o.hide)continue
     const d=dist(s,o),f=facing(s,o)
     if(d>1.16+Math.max(o.w,o.d)*.5||f<.61||!clear(this.l,s,o,0,o))continue
     if(d<best){best=d;target={kind:'object',object:o,name:o.push?'Push '+(o.type==='chair'?'wheelchair':'cart'):'Hide by '+o.type}}
   }
   return target
 }
 moveProp(o,x,z,check=true){
   const trial={...o,x,z}
   if(abs(x)+o.w/2>9.93||abs(z)+o.d/2>16.41||this.l.solids.some(b=>!b.retracted&&b!==o&&overlaps(b,trial,.025)))return false
   if(check&&this.team?.some(r=>r!==this&&overlaps({...r.s,w:.57,d:.57},trial)))return false
   if(check&&overlaps({...this.hunter,w:.48,d:.48},trial))return false
   for(const i of this.l.items)if(abs(i.x-o.x)<o.w*.54&&abs(i.z-o.z)<o.d*.58&&i.y>1&&i.y<1.1){i.x+=x-o.x;i.z+=z-o.z}
   o.x=x;o.z=z;this.l.walk=this.l.nav.walk=null
   if(check)this.s.moved[this.s.floor+o.id]={x,z}
   return true
 }
 occupied(o){
   return this.team?.some(r=>r!==this&&overlaps(o,{...r.s,w:.61,d:.61}))||overlaps(o,{...this.s,w:.61,d:.61})||overlaps(o,{...this.hunter,w:.49,d:.49})||
     this.l.props.some(b=>b.push&&overlaps(b,o,.017))
 }
 toggle(o,byHunter=false){
   const s=this.s
   if(o.open&&this.occupied(o)){this.tell('Clear the doorway first.');return}
   if(!o.open&&(o.type==='stairs'&&!s.card||o.type==='exit'&&!s.power)){
     this.sound('latch',.5);this.tell(o.type==='stairs'?'Locked. The card is in Security.':'Shutters offline. Restore basement power.');return
   }
   o.open=!o.open
   s.opened=s.opened.filter(id=>id!==o.id)
   if(o.open)s.opened.push(o.id)
   const soundAt=point(o.x,o.z)
   // Put the sound source on this side of the panel to avoid self-muffling.
   const axis=o.side?'x':'z'
   soundAt[axis]+=.11*Math.sign(s[axis]-o[axis])
   this.sound(o.shutter?'shutter':o.open?'open':'close',.64,soundAt,.96+Math.random()*.08)
   if(!byHunter)this.noise(soundAt,o.shutter?10:6)
   if(o.open&&(o.type==='stairs'||o.type==='exit'))this.tell(o.type==='exit'?'Walk through the shutter to escape.':'Walk through to '+(s.floor?'return upstairs.':'go downstairs.'))
 }
 doors(dt){
   for(const o of this.l.doors){
     if(o.amount===Number(o.open))continue
     // Reopen during a close if someone steps into the aperture.
     if(!o.open&&this.occupied(o))this.toggle(o,true)
     slide(o,o.amount+(o.open?dt:-dt)/(o.shutter?1.26:.57))
     this.l.walk=null
   }
 }
 cross(){
   const s=this.s
   if(abs(s.x)>1.04||abs(s.z)<16.025||s.z*this.dz<=0)return false
   const o=this.l.doors.find(o=>o.type===(s.z<0?'stairs':'exit'))
   if(!o?.open||o.amount<1)return false
   if(this.teamCross)return this.teamCross(o)
   if(o.type==='exit'){
     if(!s.power)return false
     s.won=true;this.emit('won');return true
   }
   if(!s.card)return false
   s.opened=s.opened.filter(id=>id!==o.id)
   s.floor=1-s.floor;s.x=0;s.z=-14.52;s.yaw=PI;s.pitch=-.087
   this.sound('close',.46);this.load(s.floor);this.arrival=.83
   this.tell(s.floor?'B1   /   Service hall':'G   /   Central hall')
   this.emit('save');return true
 }
 interact(){
   if(this.caught)return
   const s=this.s,o=this.target
   if(!o){this.tell('Move closer and face the object.');return}
   const k=o.kind
   if(k==='show'){this.hide();return}
   if(k==='object'){
     const b=o.object
     if(!b.push){this.hide(b);return}
     const q=forward(s,.655)
     if(this.moveProp(b,b.x+q.x-s.x,b.z+q.z-s.z)){
       this.sound('cart',.63,b);this.noise(b,9)
     }else this.tell('The wheels are jammed.')
     return
   }
   if(k==='door'){this.toggle(o.door);return}
   if(k==='power'){
     if(!s.fuse){this.tell('The fuse holder is empty. Check Records.');return}
     this.emit('breaker');return
   }
   if(k==='note'){
     if(!s.records.includes(o.id))s.records.push(o.id)
     this.sound('paper');this.emit('record',o);this.emit('save');return
   }
   if(k in itemList){
     if(s.items[k]>=5){this.tell('No space for another '+itemList[k].toLowerCase()+'.');return}
     s.items[k]++;this.tell(itemList[k]+' collected');this.sound('click')
   }else{
     const need={map:'memory',card:'map',fuse:'card'}[k]
     if(need&&!s[need]){this.tell(goal(s).text);return}
     s[k]=true
     if(k==='memory'){this.sound('paper');this.tell('Patient 013   /   Admitted 12:13 a.m.',4)}
     if(k==='map'){this.sound('paper');this.tell('Both floor plans recovered. Open your map to locate Security.',4)}
     if(k==='card'){this.sound('pulse');this.tell('Access granted   /   Basement B1');this.noise(o,10);this.haunt=2.4}
     if(k==='fuse'){this.sound('latch');this.tell('Ceramic fuse collected');this.noise(o,11)}
   }
   s.taken.push(o.id);this.emit('save')
 }
 restart(){
   if(!this.s.fuse||this.s.power||!this.s.floor||this.target?.kind!=='power')return
   this.s.power=true;this.sound('slam');this.noise(this.s,29);this.haunt=3
   this.tell('Emergency power restored. Get back to the stairs.',4);this.emit('save')
 }
 hide(chosen=null){
   if(this.hidden){
     this.hidden=null;this.hold=false;this.sound('paper',.26)
     return
   }
   const s=this.s
   const spot=chosen||this.l.props.filter(o=>o.hide&&dist(o,s)<1.08+Math.max(o.w,o.d)*.5&&clear(this.l,s,o,0,o)).sort((a,b)=>dist(a,s)-dist(b,s))[0]
   if(!spot){this.tell('Get close to a locker, bed or cart.');return}
   this.hidden=spot;this.dx=this.dz=0;this.sound('paper',.29)
   this.tell('Hidden   /   Hold your breath when footsteps approach.',3)
 }
 use(k){
   const s=this.s
   if(!s.items[k]){this.tell('None left.');return false}
   if(k==='med'){
     if(s.hp>=100){this.tell('Already at full health.');return false}
     s.hp=clamp(s.hp+48,0,100);this.sound('paper');this.tell('Wounds dressed')
   }else if(k==='battery'){
     if(s.battery>=99){this.tell('Your light is fully charged.');return false}
     s.battery=clamp(s.battery+72,0,100);s.light=true;this.sound('click');this.tell('Battery replaced')
   }else if(k==='flare'){
     if(this.flare>0)return false
     this.flare=9;this.ghost=null;this.sound('flare');this.tell('Flare lit   /   Nine seconds of cover')
   }else if(k==='bottle'){
     if(this.bottle)return false
     this.bottle={x:s.x,y:this.eye-.16,z:s.z,v:7.8*cos(s.pitch),vy:2.53+5*sin(s.pitch),a:s.yaw,t:0}
     this.sound('paper',.17)
   }else return false
   s.items[k]--;return true
 }
 flashlight(){
   if(this.hidden){this.tell('Leave cover to switch on your light.');return}
   if(this.s.battery<=0){this.tell('Replace the battery in your bag.');return}
   this.s.light=!this.s.light;this.sound('click',.52,null,this.s.light?1:.82)
 }
 noise(o,r){
   const e=this.hunter
   if(e.state==='chase'||e.state==='flee'||this.grace>3&&r<10)return
   if(dist(o,e)>r*this.tuning.hear*(clear(this.l,o,e)?1:.67))return
   e.target=point(o.x,o.z);e.state='search';e.time=7.5;e.repath=0;e.wait=0
 }
 move(dt,i){
   const s=this.s
   let x=i.x||0,z=i.z||0,m=Math.max(1,hypot(x,z))
   const crouch=this.crouch=!!i.crouch||!!this.hidden
   if(s.stamina>27)this.exhausted=false
   const run=this.run=!crouch&&i.run&&!this.exhausted&&hypot(x,z)>.15
   let speed=(this.hidden?0:crouch?1.18:run?4.18:2.25)/m
   const old=point(s.x,s.z)
   this.dx=damp(this.dx,(x*cos(s.yaw)+z*sin(s.yaw))*speed,15,dt)
   this.dz=damp(this.dz,(z*cos(s.yaw)-x*sin(s.yaw))*speed,15,dt)
   const times=Math.ceil(4.5*dt/.09),d=dt/times
   for(let j=0;j<times;j++){
     if(!blocked(this.l,s.x+this.dx*d,s.z))s.x+=this.dx*d
     if(!blocked(this.l,s.x,s.z+this.dz*d))s.z+=this.dz*d
   }
   const distance=dist(s,old);this.speed=distance/dt
   this.sway=damp(this.sway,clamp(this.speed/1.7),9,dt)
   this.step+=distance/(run?.89:crouch?.56:.714)
   if(Math.floor(this.step)!==Math.floor(this.step-distance/(run?.89:crouch?.56:.714))){
     this.sound('step'+(Math.floor(this.step)%2),run?.64:crouch?.139:.369,null,.926+Math.random()*.13,(this.step%2<1?-.1:.1))
     this.noise(s,run?12:crouch?.79:3.9)
   }
   s.stamina=clamp(s.stamina+dt*(run&&this.speed>.6?-17.7:crouch?15:10),0,100)
   if(s.stamina<.01)this.exhausted=true
   const h=this.hidden?(this.hidden.type==='bed'?.54:.754):crouch?.995:1.605
   this.eye=damp(this.eye,h,9.23,dt)
   this.hold=!!this.hidden&&!!i.hold&&this.breath>0&&!this.wind
   this.breath=clamp(this.breath+dt*(this.hold?-15.6:11),0,100)
   if(this.breath===0&&!this.wind){this.wind=true;this.noise(s,6)}
   if(this.breath>45)this.wind=false
   if(s.light&&!this.hidden){
     s.battery=Math.max(0,s.battery-dt*this.tuning.charge)
     if(s.battery===0){s.light=false;this.tell('Flashlight depleted. Check your bag.')}
   }
   this.torch=damp(this.torch,s.light&&!this.hidden?1:0,27,dt)
   this.beamYaw=damp(this.beamYaw,s.yaw,13,dt);this.beamPitch=damp(this.beamPitch,s.pitch,14,dt)
   const b=this.bottle
   if(b){
     b.t+=dt;b.y+=b.vy*dt;b.vy-=dt*9.81
     const a=b.x-sin(b.a)*b.v*dt,v=b.z-cos(b.a)*b.v*dt
     if(b.y<=.08||b.y>3.18||!clear(this.l,b,{x:a,z:v})||b.y<1.14&&blocked(this.l,a,v,.08)){
       this.sound('break',1.12,b);this.noise(b,24);this.bottle=null;this.tell('Glass shatters',1.1)
     }else {b.x=a;b.z=v}
   }
 }
 hunt(dt){
   const s=this.s,e=this.hunter,d=dist(e,s),dif=this.tuning
   this.startleCooldown-=dt
   const angle=Math.atan2(s.x-e.x,s.z-e.z),delta=Math.atan2(sin(angle-e.angle),cos(angle-e.angle))
   const lit=this.torch>.5,visible=clear(this.l,s,e)
   if(!visible||d>7.2)e.close=false
   if(!this.team&&!e.close&&visible&&d<4.85&&e.cool<=0&&this.startleCooldown<=0&&this.grace<=0&&!this.flare){
     e.close=true;e.cool=9;this.startleCooldown=2.3
     this.sound('approach',.81,e,s.floor?.83:.98)
     this.emit('caption','[A low wail draws close]')
   }
   let sight=dif.range*(lit?1.2:.78)*(this.crouch?.65:1)
   const hiding=!!this.hidden&&(d>(this.hold?.42:1.46)||!visible)
   const sees=this.grace<=0&&visible&&!hiding&&d<sight&&(abs(delta)<1.29||d<2.29||e.state==='chase'||lit&&facing(s,e)>.87)
   e.look=sees?delta:.38*sin(s.seconds*1.39)
   e.time-=dt;e.repath-=dt;e.wait-=dt;e.cool-=dt
   e.suspicion=clamp(e.suspicion+dt*(sees?(d<2.2?5:2.8):-1.3))
   if(this.flare>0&&d<8.4&&visible){
     if(e.state!=='flee'){
       const side=e.x>s.x?1:-1
       const wing=this.l.spaces.filter(o=>o.side===side).sort((a,b)=>dist(a,e)-dist(b,e))[0]
       e.target=point(wing.x*.799,wing.entry);e.repath=0
     }
     e.state='flee';e.time=1.5;e.wait=0
   }else if(sees&&e.suspicion>.66){
     if(e.state!=='chase'){
       e.repath=0
     }
     e.state='chase';e.time=3.4;e.target=point(s.x,s.z);e.wait=0
   }else if(e.time<=0&&e.state!=='patrol'){
     if(e.state==='chase'){e.state='search';e.time=3.46;e.wait=.49}
     else {e.target=null;e.state='patrol';e.repath=0}
   }
   if(e.state==='patrol'&&(!e.target||dist(e,e.target)<.52)){
     const route=s.floor?[[0,11],[0,4.2],[0,-12.65],[0,1],[0,13]]:[[0,-12],[0,4],[0,.1],[0,12.9],[0,2],[0,-7.2]]
     e.target=point(...route[e.patrol++%route.length]);e.repath=0;e.wait=Math.max(e.wait,.69)
   }
   if(e.repath<=0){
     e.route=path(this.l.nav,e,e.target);e.repath=e.state==='chase'?.23:1.14
     if(!e.route.length&&e.state==='patrol')e.target=null
   }
   while(e.route.length&&dist(e,e.route[0])<.099)e.route.shift()
   const p=e.route[0],rate=e.state==='chase'?dif.chase:e.state==='flee'?2.61:dif.pace*(e.state==='search'?1.5:1)
   let travelled=0
   if(p&&e.wait<=0){
     let aim=Math.atan2(p.x-e.x,p.z-e.z)
     e.angle+=Math.atan2(sin(aim-e.angle),cos(aim-e.angle))*(1-Math.exp(-dt*8.4))
     const step=Math.min(rate*dt,dist(e,p))
     const x=e.x+sin(aim)*step,z=e.z+cos(aim)*step
     if(!blocked(this.l,x,z,.212)){e.atDoor=null;e.x=x;e.z=z;travelled=step}
     else {
       const door=this.l.doors.find(o=>!o.type&&overlaps(o,{x,z,w:.43,d:.43}))
       if(door){
         // Hunters must stop and unlatch the actual door. No phasing through.
         if(!door.open){
           if(e.atDoor!==door){e.atDoor=door;e.unlatch=1.28}
           e.unlatch-=dt
           if(e.unlatch<=0){this.toggle(door,true);e.atDoor=null}
         }
       }else {e.repath=0;if(e.state==='patrol')e.target=null}
     }
   }else if(e.state==='search')e.angle+=dt*1.69
   e.speed=damp(e.speed,travelled/dt,9,dt)
   e.phase+=travelled*PI/.684;e.nextStep-=travelled
   if(e.nextStep<0){
     if(d<7.8&&visible)this.sound('step'+(2+Math.abs(Math.floor(e.phase/PI)%2)),.89,e,s.floor?.726:.924)
     e.nextStep=.684
   }
   const danger=clamp((1-d/12)*(visible?1:.36)+(e.state==='chase'?.26:0))
   this.threat=damp(this.threat,danger,4,dt)
   if(d<(s.difficulty==='Story'?.72:.86)&&visible&&this.grace<=0&&!hiding&&!this.flare&&e.state!=='flee'){
     this.caught=1.68;this.hidden=null;this.ghost=null;this.sound('caught',.98);this.emit('caught')
   }
 }
 haunted(dt){
   const s=this.s,dy=s.yaw-this.lookYaw,dp=s.pitch-this.lookPitch
   this.lookYaw=s.yaw;this.lookPitch=s.pitch
   this.haunt-=dt;this.storm-=dt;this.flash=Math.max(0,this.flash-dt*2.85)
   if(this.storm<0){this.flash=s.floor?0:.91;this.storm=13+Math.random()*21}
   this.flick=sin(s.seconds*3.24)>.87?.14+.84*abs(sin(s.seconds*27)):.99
   if(this.ghost){
     const g=this.ghost
     g.age+=dt
     if(g.age>=g.duration||this.danger||this.hidden||dist(s,g)<.98||!clear(this.l,s,g))this.ghost=null
     return
   }
   if(this.haunt>0||this.danger||this.flare||this.hidden||this.startleCooldown>0||dist(s,this.hunter)<5.75)return
   // A cooldown only arms the scare. Standing still can never trigger one.
   this.turn+=Math.hypot(dy,dp*.66);this.stride+=this.speed*dt
   if(this.turn<.125&&this.stride<1.26)return
   const turning=this.turn>=.125
   this.turn=this.stride=0
   if(s.pitch>.38||s.pitch<-.85)return
   let place,best=Infinity
   const consider=(q,penalty)=>{
     const d=dist(s,q)
     if(d<1.84||d>5.6||dist(q,this.hunter)<2.6)return
     const rel=Math.atan2(s.x-q.x,s.z-q.z)-s.yaw
     const offset=Math.atan2(sin(rel),cos(rel))/this.halfView
     if(abs(offset)>.86||blocked(this.l,q.x,q.z,.322)||!clear(this.l,s,q,.08))return
     const score=penalty+abs(abs(offset)-.59)+abs(d-3.47)*.17+(turning&&offset*dy<0?.42:0)+Math.random()*.19
     if(score<best){place=q;best=score}
   }
   for(const q of this.corners)consider(q,0)
   // Narrow phone views may miss every architectural corner.
   if(!place)for(const a of [-.68,.68,-.32,.32])for(const d of [3.45,2.42,4.45])consider(forward(s,d,a*this.halfView),.5)
   if(!place)return
   this.ghost={...place,angle:Math.atan2(s.x-place.x,s.z-place.z),age:0,opacity:1,
     duration:.62+Math.random()*.24,kind:this.hauntCount++%3}
   this.sound('startle',.76,place,.9+Math.random()*.17)
   this.emit('caption','[A sharp cry nearby]')
   this.startleCooldown=1.25;this.haunt=13+Math.random()*17
 }
 update(dt,input){
   const s=this.s
   if(s.won||s.hp<=0)return
   if(this.caught>0){
     this.caught-=dt
     if(this.caught<=0){
       this.caught=0;s.hp=Math.max(0,s.hp-this.tuning.damage);s.captures++
       if(s.hp<=0){this.emit('lost');return}
       s.x=0;s.z=s.floor?(s.power?8.88:-14.29):(s.power?-8.89:14.48);s.yaw=s.floor!==Number(s.power)?PI:0;s.pitch=-.12;s.stamina=91
       this.load(s.floor);this.arrival=.87;this.tell('You came to in the hall. Use first aid if you have it.',4)
     }
     return
   }
   this.arrival=Math.max(0,this.arrival-dt)
   this.flare=Math.max(0,this.flare-dt);this.grace=Math.max(0,this.grace-dt)
   s.seconds+=dt;this.sinceSave+=dt
   this.doors(dt);this.move(dt,input)
   if(this.cross())return
   this.hunt(dt);this.haunted(dt)
   if(this.sinceSave>52&&this.safe&&!this.hidden){this.emit('save');this.sinceSave=0}
 }
}
