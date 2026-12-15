// Host owns the ward and runs the same movement and interaction rules for
// each patient. Guests send controls, never a claimed position or inventory.
import {Run,fresh} from './hauntings.js?v=5.0'
import {blocked,clamp,dist,damp,clear,slide,point} from './plan.js?v=4.5'
import {label} from './room.js?v=5.0'
const shared=['memory','map','card','fuse','power','moved','taken','records','opened','seconds','floor','captures','hp']
const pose=['x','z','yaw','pitch','battery','stamina','light','items']
const body=['eye','breath','wind','exhausted','step','speed','dx','dz','hold','crouch','run','flare','caught','grace','torch']
const ai=['x','z','angle','state','phase','speed','look']
const pick=(o,keys)=>Object.fromEntries(keys.map(k=>[k,o[k]]))
const xy=o=>point(o.x,o.z)
const round=x=>Math.round(x*1000)/1000
const allowed=['light','hide','use','flare','bottle','battery','med','restart']
const within=(p)=>Number.isFinite(p?.x)&&Number.isFinite(p?.z)&&Math.abs(p.x)<=10&&Math.abs(p.z)<=16.5
const token=r=>{
 const o=r.target
 if(!o)return ''
 if(o.kind==='door')return o.door.id+Number(o.door.open)
 return o.id||o.object?.id||o.kind
}
function apply(r,k,expected){
 if(r.caught||!allowed.includes(k))return
 if(k==='use'){
   if(expected!==token(r)){r.tell('The object changed. Try again.');return}
   r.interact()
 }else if(k==='light')r.flashlight()
 else if(k==='hide')r.hide()
 else if(k==='restart')r.restart()
 else r.use(k)
}
function spawn(r,slot,center){
 const s=r.s
 const x=center.x,z=center.z
 const offsets=[[0,0],[-.85,0],[.84,.32],[-.35,.94],[.3,-.86],[0,0]]
 for(const [dx,dz] of offsets.slice(slot-1)){
   if(!blocked(r.l,x+dx,z+dz,.31)&&clear(r.l,center,{x:x+dx,z:z+dz})){
     s.x=x+dx;s.z=z+dz;break
   }
 }
 r.dx=r.dz=0;r.step=0;r.grace=6;r.ghost=null;r.caught=0;r.hidden=null;r.hold=false;r.bottle=null
 r.arrival=.68;r.life=(r.life||0)+1
}
const motion=(r,cmd)=>{
 const [seq,dt,x,z,yaw,pitch,mask]=cmd
 r.s.yaw=yaw;r.s.pitch=clamp(pitch,-1.41,1.41)
 if(dt<=0||r.caught)return
 const i={x:clamp(x,-1,1),z:clamp(z,-1,1),run:mask&1,crouch:mask&2,hold:mask&4}
 const count=Math.ceil(dt*60)
 for(let j=0;j<count;j++)r.move(dt/count,i)
}
function atmosphere(r,dt){
 const s=r.s,e=r.hunter,d=dist(s,e),visible=clear(r.l,s,e)
 r.threat=damp(r.threat,clamp((1-d/12)*(visible?1:.36)+(e.state==='chase'?.26:0)),4,dt)
 r.startleCooldown-=dt;r.warning=(r.warning||0)-dt
 if(!visible||d>7.2)r.wasClose=false
 if(visible&&d<4.85&&!r.wasClose&&r.warning<=0&&r.startleCooldown<=0&&r.grace<=0&&!r.flare&&!r.caught){
   r.wasClose=true;r.warning=9;r.startleCooldown=2.3
   r.sound('approach',.81,e,s.floor?.83:.98);r.emit('caption','[A low wail draws close]')
 }
 r.haunted(dt)
}
function snapshotPlayer(r){
 return {id:r.id,life:r.life,ack:r.ack,pose:pick(r.s,pose),body:pick(r,body),
   hide:r.hidden?.id||'',bottle:r.bottle&&{...r.bottle}}
}
export class Hospital{
 constructor(room,run,emit){
   this.room=room;this.run=run;this.emit=emit;this.ready=true
   this.events=[];this.seq=0;this.epoch=1;this.result='';this.players=new Map()
   this.add(room.me,run);this.syncMembers()
 }
 add(member,r){
   const {id,slot}=member
   if(!r){
     const s=fresh(this.room.mode)
     Object.assign(s,pick(this.run.s,shared),{yaw:this.run.s.yaw})
     r=new Run(s,()=>{});r.l=this.run.l;r.hunter=this.run.hunter
     spawn(r,slot,this.run.s)
   }
   Object.assign(r,{id,slot,life:1,ack:0,allowance:.55})
   r.teamCross=o=>this.cross(o)
   this.players.set(id,r)
   r.emit=(kind,...a)=>this.notify(r,kind,a)
 }
 syncMembers(){
   for(const m of this.room.members)if(!this.players.has(m.id))this.add(m)
   for(const id of this.players.keys())if(!this.room.members.some(p=>p.id===id))this.players.delete(id)
   this.list=[...this.players.values()]
   for(const r of this.list)r.team=this.list
 }
 // Location-specific cues stay local. Network events carry only the small
 // pieces needed by the other clients, never a reference to an entire Run.
 notify(r,kind,a){
   const mine=r===this.run
   if(kind==='save'||kind==='lost'||kind==='won')return
   if(kind==='level'){if(mine)this.emit('level',r.l);return}
   if(kind==='sound'){
     const [cue,gain=.55,where,rate=1,pan=0]=a
     if(['approach','startle'].includes(cue)){if(mine)this.emit(kind,...a);return}
     if(cue==='step0'||cue==='step1'){
       if(mine)this.emit(kind,...a)
       return
     }
     const location=where?xy(where):xy(r.s)
     if(mine)this.emit(kind,...a)
     else if(dist(this.run.s,location)<10)this.emit(kind,cue,gain*.78,location,rate)
     if(this.list.length>1)this.events.push({kind,id:r.id,args:[cue,gain,location,rate,pan],spatial:!!where})
     return
   }
   if(mine)this.emit(kind,...a)
   else if(['record','breaker','message','caught','caption'].includes(kind))
     this.events.push({kind,id:r.id,args:kind==='record'?[a[0].id]:a})
 }
 share(r){
   const data=pick(r.s,shared)
   for(const other of this.players.values())if(other!==r)Object.assign(other.s,data)
 }
 action(k,r=this.run,expected=token(r)){
   if(this.result)return
   apply(r,k,expected);this.share(r)
 }
 input(id,batch){
   const r=this.players.get(id)
   if(!r||r===this.run||this.result||batch?.epoch!==this.epoch||batch.life!==r.life||!Array.isArray(batch.frames))return
   for(const cmd of batch.frames.slice(0,88)){
     if(!Array.isArray(cmd)||cmd.length<7||cmd.length>9||!cmd.slice(0,7).every(Number.isFinite))continue
     const [seq,dt,x,z,yaw,pitch,mask,k,target]=cmd
     if(!Number.isSafeInteger(seq)||seq<=r.ack||dt<0||dt>.1||Math.abs(yaw)>1e6||Math.abs(pitch)>2)continue
     r.ack=seq
     if(r.caught||dt>r.allowance+.035)continue
     r.allowance-=dt
     motion(r,cmd)
     if(k)this.action(k,r,target)
     if(r.cross())break
   }
 }
 cross(o){
   const r=this.run,s=r.s
   if(this.result)return false
   if(o.type==='exit'&&s.power){this.finish('won');return true}
   if(o.type!=='stairs'||!s.card)return false
   this.epoch++;this.events=[]
   s.floor=1-s.floor;s.opened=s.opened.filter(id=>id!==o.id)
   this.share(r)
   for(const p of this.list){
     Object.assign(p.s,{x:0,z:-14.52,yaw:Math.PI,pitch:-.087})
     p.load(s.floor)
     p.l=r.l;p.hunter=r.hunter;p.allowance=.5
     spawn(p,p.slot,{x:0,z:-14.52})
   }
   this.emit('sound','close',.45)
   this.emit('message',s.floor?'Team arrived in the basement.':'Team returned to the ground floor.')
   return true
 }
 finish(result){
   if(this.result)return
   this.result=result
   this.run.s.won=result==='won'
   this.emit('teamEnd',result)
 }
 // Select one target for the shared hunter. A nearby flare also protects
 // other players. A hidden player cannot draw pursuit through a closed door.
 focus(){
   const e=this.run.hunter
   let best=Infinity,chosen=this.run
   for(const r of this.list){
     const d=dist(r.s,e),visible=clear(r.l,r.s,e)
     const hidden=r.hidden&&d>(r.hold?.42:1.46)
     const score=d+(visible?0:100)+(hidden||r.grace>0?40:0)-(visible&&r.flare>0&&d<8.4?80:0)
     if(score<best){chosen=r;best=score}
   }
   return chosen
 }
 update(dt,i){
   if(this.result)return
   const r=this.run,s=r.s
   s.seconds+=dt
   for(const a of this.list){
     a.allowance=Math.min(.7,a.allowance+dt)
     a.s.seconds=s.seconds;a.arrival=Math.max(0,a.arrival-dt)
     a.flare=Math.max(0,a.flare-dt);a.grace=Math.max(0,a.grace-dt)
   }
   r.doors(dt)
   this.share(r)
   if(!r.caught){r.move(dt,i);if(r.cross())return}
   const hit=this.list.find(a=>a.caught>0)
   if(hit){
     hit.caught=Math.max(0,hit.caught-dt)
     if(!hit.caught){
       s.hp=Math.max(0,s.hp-Math.ceil(hit.tuning.damage/(1+.25*(this.list.length-1))))
       s.captures++;this.share(r)
       if(!s.hp){this.finish('lost');return}
       const name=label(this.room.members.find(p=>p.id===hit.id))
       spawn(hit,hit.slot,{x:0,z:r.hunter.z>0?-13.72:14.35})
       hit.s.stamina=91;hit.s.yaw=hit.s.z<0?Math.PI:0;hit.s.pitch=-.1
       hit.beamYaw=hit.s.yaw;hit.beamPitch=hit.s.pitch
       for(const a of this.list)a.tell(name+' was caught. Team health '+s.hp,3)
     }
   }else{
     const a=this.focus()
     a.hunt(dt);this.share(a)
   }
   atmosphere(r,dt)
 }
 state(){
   const s=this.run.s
   return {seq:++this.seq,epoch:this.epoch,world:pick(s,shared),hunter:pick(this.run.hunter,ai),
     doors:this.run.l.doors.map(o=>round(o.amount)),players:this.list.map(snapshotPlayer),
     events:this.events.splice(0).slice(-36),result:this.result}
 }
 views(){return this.list.filter(r=>r!==this.run).map(snapshotPlayer)}
}
const itemKeys=['med','battery','bottle','flare']
function validFrame(v){
 const w=v?.world
 if(!w||!Number.isSafeInteger(v.seq)||!Number.isSafeInteger(v.epoch)||![0,1].includes(w.floor)||
    ![w.hp,w.seconds,w.captures].every(Number.isFinite)||!['','won','lost'].includes(v.result)||
    !['taken','opened','records'].every(k=>Array.isArray(w[k])&&w[k].length<100&&w[k].every(id=>typeof id==='string'&&id.length<10))||
    !w.moved||typeof w.moved!=='object'||Object.values(w.moved).some(p=>!within(p))||
    !Array.isArray(v.players)||!v.players.length||v.players.length>4||!within(v.hunter)||
    ![v.hunter.angle,v.hunter.phase,v.hunter.speed,v.hunter.look].every(Number.isFinite)||
    !Array.isArray(v.doors)||v.doors.length!==(w.floor?14:12)||!v.doors.every(Number.isFinite)||!Array.isArray(v.events))return false
 return v.players.every(p=>within(p?.pose)&&p.body&&Number.isInteger(p.ack)&&Number.isInteger(p.life)&&
   [p.pose.yaw,p.pose.pitch,p.pose.battery,p.pose.stamina,p.body.eye,p.body.dx,p.body.dz,p.body.step,p.body.speed,p.body.caught,p.body.flare,p.body.grace,p.body.breath,p.body.torch].every(Number.isFinite)&&
   itemKeys.every(k=>Number.isInteger(p.pose.items?.[k])&&p.pose.items[k]>=0&&p.pose.items[k]<=5)&&
   (!p.bottle||within(p.bottle)&&Number.isFinite(p.bottle.y)&&Number.isFinite(p.bottle.t)))
}
const angle=(a,b,k,dt)=>damp(a,a+Math.atan2(Math.sin(b-a),Math.cos(b-a)),k,dt)
export class Visitor{
 constructor(room,run,emit){
   this.room=room;this.run=run;this.emit=emit;this.ready=false;this.epoch=0;this.seq=0;this.counter=0
   this.pending=[];this.people=[];this.result='';this.last=0
   // Only the host evaluates noises and decides what the hunter does.
   run.noise=()=>{}
   run.emit=(kind,...a)=>{if(!this.replay)emit(kind,...a)}
 }
 queue(dt,i,k){
   const r=this.run,s=r.s
   const cmd=[++this.counter,dt,round(i.x||0),round(i.z||0),round(s.yaw),round(s.pitch),
     (i.run?1:0)|(i.crouch?2:0)|(i.hold?4:0)]
   if(k)cmd.push(k,k==='use'?token(r):'')
   if(this.pending.length>=85)this.pending.shift()
   this.pending.push(cmd)
   return cmd
 }
 action(k){
   if(!this.ready||this.result||this.run.caught||!allowed.includes(k))return
   this.queue(0,{},k);this.room.lastInput=0
 }
 commands(){
   if(!this.pending.length||this.result)return null
   return {epoch:this.epoch,life:this.life,frames:this.pending.slice()}
 }
 state(v){
   if(this.result||!validFrame(v)||v.seq<=this.seq)return
   const me=v.players.find(p=>p.id===this.room.id)
   if(!me)return
   const first=!this.ready,level=first||this.epoch!==v.epoch,reset=level||me.life!==this.life
   const r=this.run,s=r.s,oldCaught=r.caught
   this.seq=v.seq;this.last=this.room.now();this.epoch=v.epoch;this.life=me.life
   this.people=v.players.filter(p=>p!==me&&this.room.members.some(m=>m.id===p.id))
   this.pending=reset?[]:this.pending.filter(c=>c[0]>me.ack)
   Object.assign(s,pick(v.world,shared))
   const current=[s.yaw,s.pitch,r.beamYaw,r.beamPitch]
   Object.assign(s,pick(me.pose,pose))
   if(level){
     r.load(s.floor)
     this.emit('message',first?'You joined the ward.':s.floor?'Team arrived in the basement.':'Team returned to the ground floor.')
   }
   if(reset){
     r.arrival=.64;r.ghost=null;r.beamYaw=s.yaw;r.beamPitch=s.pitch
   }
   for(const [j,o] of r.l.doors.entries()){
     o.open=s.opened.includes(o.id)
     slide(o,v.doors[j])
   }
   if(!level)for(const o of r.l.props){
     const pos=s.moved[s.floor+o.id]
     if(o.push&&pos&&(o.x!==pos.x||o.z!==pos.z))r.moveProp(o,pos.x,pos.z,false)
   }
   this.aim=pick(v.hunter,ai)
   if(reset||dist(r.hunter,v.hunter)>3||me.body.caught)Object.assign(r.hunter,this.aim)
   r.hunter.state=v.hunter.state
   Object.assign(r,pick(me.body,body))
   r.hidden=r.l.props.find(o=>o.id===me.hide)||null
   r.bottle=me.bottle&&{...me.bottle}
   if(r.caught&&!oldCaught){r.ghost=null;this.emit('caught')}
   // Reapply only the inputs newer than this authoritative snapshot. Never
   // replay an interaction, sound, or pickup while reconciling movement.
   if(!reset){
     this.replay=true
     for(const cmd of this.pending)motion(r,cmd)
     this.replay=false
     ;[s.yaw,s.pitch,r.beamYaw,r.beamPitch]=current
   }
   this.ready=true
   if(!v.result)for(const e of v.events.slice(-36)){
     if(!e||!Array.isArray(e.args))continue
     if(e.kind==='sound'){
       const [cue,gain,at,speed,pan]=e.args
       if(typeof cue!=='string'||!within(at)||![gain,speed,pan].every(Number.isFinite))continue
       const own=e.id===this.room.id
       if(own||dist(s,at)<10)this.emit('sound',cue,clamp(gain,0,1.15)*(own?1:.78),own&&!e.spatial?null:at,clamp(speed,.45,1.8),clamp(pan,-1,1))
     }else if(e.id===this.room.id){
       if(e.kind==='record'){
         const note=r.l.items.find(o=>o.kind==='note'&&o.id===e.args[0])
         if(note)this.emit('record',note)
       }else if(e.kind==='breaker')this.emit('breaker')
       else if((e.kind==='message'||e.kind==='caption')&&typeof e.args[0]==='string')this.emit(e.kind,e.args[0].slice(0,160))
     }
   }
   if(v.result){
     this.result=v.result;s.won=v.result==='won';this.emit('teamEnd',v.result)
   }
 }
 update(dt,i){
   if(!this.ready||this.result)return
   const r=this.run,s=r.s,e=r.hunter
   r.arrival=Math.max(0,r.arrival-dt);s.seconds+=dt
   for(const o of r.l.doors)if(o.amount!==Number(o.open))slide(o,o.amount+(o.open?dt:-dt)/(o.shutter?1.26:.57))
   for(const k of ['x','z','phase','speed','look'])e[k]=damp(e[k],this.aim[k],16,dt)
   e.angle=angle(e.angle,this.aim.angle,15,dt)
   if(!r.caught&&this.room.now()-this.last<2200){
     motion(r,this.queue(dt,i))
     atmosphere(r,dt)
   }
 }
 views(){return this.people}
}
