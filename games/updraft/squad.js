import {imprison,ricochet,prisonFX} from './bastion.js'
import {key,request,token} from './account.js'
import {sfx} from './sound.js'
import {heroes} from './heroes.js'
import {V,clamp} from './engine.js'
import {car} from './actors.js'
import {trace} from './city.js'
import {launchBall,fan} from './orbs.js'
import {eye,sweep} from './paths.js'
import {catchHero,dropHero,extraFX,concealed} from './abilities.js'
import {lockFX,specialFX} from './fx.js'
const topic=peer=>'realtime:updraft16-'+peer
const round=n=>Math.round(n*100)/100
const xyz=p=>p.toArray().map(round)
const places=['','bank','rest','shop','fuel']
const now=()=>performance.now()
export function pose(g,seq,shot){
 const p=g.p
 // Keep the same 19/27-number wire format. Swing times are always under
 // one second. Higher bits carry the current transient animation state.
 const state=p.captor?2:p.mistUntil>g.t?4:p.surgeUntil>g.t?6:0
 return [seq,...xyz(p.pos),...xyz(p.vel),round(p.yaw),round(p.face),round(p.pitch),
   +p.fly,+!!p.grounded,+!!p.guard,round(p.charge||0),round(p.hp),
   places.indexOf(g.room?.id||''),+!!g.drive,+!!g.seat,state+round(p.swing||0),...shot]
}
export function validPose(q){
 return Array.isArray(q)&&(q.length===19||q.length===27)&&Number.isSafeInteger(q[0])&&q[0]>=0&&
   q.slice(1).every(n=>Number.isFinite(n)&&Math.abs(n)<1e5)&&
   q.slice(1,4).every(n=>Math.abs(n)<=1400)&&q.slice(4,7).every(n=>Math.abs(n)<350)&&
   q[18]>=0&&q[18]<7&&q[14]>=0&&q[14]<=150&&q[15]>=0&&q[15]<places.length&&
   (q.length===19||q.slice(20,26).every(n=>Math.abs(n)<1600))
}
// A player writes to one private channel. Every other member subscribes
// read-only. Reconnects get a fresh snapshot from the room's database lease.
class Relay{
 constructor(party){
   this.party=party;this.ref=0;this.joins=new Map();this.retry=0;this.connect()
 }
 async connect(){
   if(this.closed||!globalThis.WebSocket)return
   let jwt
   try{jwt=await token()}catch{return this.retryLater()}
   if(this.closed)return
   this.jwt=jwt
   let ws=this.ws=new WebSocket('wss://rygtjnzccemtpkjellgs.supabase.co/realtime/v1/websocket?apikey='+key+'&vsn=1.0.0')
   let limit=setTimeout(()=>ws.close(),10000)
   ws.onopen=()=>{
     clearTimeout(limit);this.watch()
     this.heart=setInterval(async()=>{
       if(this.owed)return ws.close()
       this.owed=this.push('phoenix','heartbeat',{})
       try{
         const next=await token()
         if(next!==this.jwt&&ws===this.ws){
           this.jwt=next
           for(const t of this.joins.keys())this.push(t,'access_token',{access_token:next})
         }
       }catch{ws.close()}
     },20000)
   }
   ws.onmessage=e=>{
    if(this.closed||ws!==this.ws||typeof e.data!=='string'||e.data.length>4096)return
    let m
    try{m=JSON.parse(e.data)}catch{return}
    if(m?.topic==='phoenix'){if(m.ref===this.owed)this.owed=null;return}
    let ch=this.joins.get(m?.topic)
    if(!ch)return
    if(m.event==='phx_reply'&&m.ref===ch.ref){
      if(m.payload?.status==='ok'){ch.ready=true;this.retry=0}
      else this.joins.delete(m.topic)
    }else if(m.event==='phx_error'||m.event==='phx_close')this.joins.delete(m.topic)
    else if(ch.ready&&m.event==='broadcast'){
      const event=m.payload?.event,payload=m.payload?.payload
      if(event==='pose')this.party.receive(ch.peer,payload?.q,true)
      else if(event==='check'||event==='verdict')this.party.contact(ch.peer,event,payload)
      else if(event==='prison'&&this.party.avatar.get(ch.peer)?.hero===4)this.party.next=0
    }
   }
   ws.onerror=()=>ws.close()
   ws.onclose=()=>{clearTimeout(limit);clearInterval(this.heart);this.joins.clear();this.owed=null;this.retryLater()}
 }
 retryLater(){
   if(!this.closed)this.reconnect=setTimeout(()=>this.connect(),Math.min(15000,1200*2**this.retry++))
 }
 push(t,event,payload,join=false){
   if(this.ws?.readyState!==1)return
   const ref=String(++this.ref),join_ref=join?ref:this.joins.get(t)?.ref||null
   this.ws.send(JSON.stringify({topic:t,event,payload,ref,join_ref}))
   return ref
 }
 watch(){
   if(this.ws?.readyState!==1)return
   let keep=new Set()
   for(let {peer} of this.party.data.members){
     const t=topic(peer);keep.add(t)
     if(this.joins.has(t))continue
     const ref=this.push(t,'phx_join',{config:{broadcast:{ack:false,self:false},presence:{enabled:false,key:''},postgres_changes:[],private:true},access_token:this.jwt},true)
     this.joins.set(t,{ref,peer})
   }
   for(let t of this.joins.keys())if(!keep.has(t)){this.push(t,'phx_leave',{});this.joins.delete(t)}
 }
 get ready(){return this.joins.get(topic(this.party.peer))?.ready}
 message(event,payload){
   if(this.ready)this.push(topic(this.party.peer),'broadcast',{type:'broadcast',event,payload})
 }
 send(q){
   if(this.ready&&this.ws.bufferedAmount<20000)this.push(topic(this.party.peer),'broadcast',{type:'broadcast',event:'pose',payload:{q}})
 }
 close(){this.closed=true;clearInterval(this.heart);clearTimeout(this.reconnect);this.ws?.close()}
}
export class Squad{
 constructor(data,change){
   this.peer=data.peer;this.change=change;this.avatar=new Map();this.seq=0;this.shot=[];this.casts=0;this.checks=new Map();this.contactId=0
   this.read(data);this.relay=new Relay(this)
   this.next=now()+1000
   this.timer=setInterval(()=>this.poll(),210)
 }
 get battle(){return this.data.mode==='battle'}
 get respawn(){return Math.max(0,(this.mine.respawn||0)-(now()-this.received)/1000)}
 get safe(){return Math.max(0,(this.mine.safe||0)-(now()-this.received)/1000)}
 get board(){return this.data.members.filter(m=>m.playing).sort((a,b)=>b.kos-a.kos||a.outs-b.outs)}
 get mine(){return this.data.members.find(m=>m.peer===this.peer)}
 get age(){return this.data.age+(now()-this.received)/1000}
 get code(){return this.data.code}
 get playing(){return this.data.members.filter(m=>m.playing).length}
 get status(){
   if(this.gone)return 'Room closed'
   if(now()-this.received>8500)return 'Reconnecting…'
   return this.code+' · '+this.playing+'/4'
 }
 get slow(){
   return !this.relay?.ready||this.data.members.some(m=>m.playing&&m.peer!==this.peer&&now()-(this.avatar.get(m.peer)?.lastWS||-9000)>1800)
 }
 read(data){
   if(this.closed||data.stamp<this.data?.stamp)return
   const before=this.data&&this.mine
   this.data=data;this.received=now()
   if(this.g&&this.mine){
     const g=this.g,p=g.p,m=this.mine
     if(m.caps)[p.max.hp,p.max.xp,p.max.stamina]=m.caps
     if(this.battle){
       if(m.hp>0&&(before.hp<=0||m.outs>before.outs)){
         this.respawnHero(g);this.next=0
         g.note('Back in flight  ·  3s protection',2)
       }else if(m.hp<before.hp){
         g.damage=.46;g.shake=.21;sfx('hit')
         if(!m.hp)g.note('Knocked out by '+m.by,2.4)
       }
       p.hp=m.hp
       if(m.hp>0&&m.prison>0)imprison(g,p,m.prison,true)
       if(m.reflect>0)p.reflectUntil=g.t+m.reflect
     }
   }
   for(let [id,o] of this.avatar)if(!data.members.find(m=>m.peer===id&&m.hero===o.hero))this.avatar.delete(id)
   for(let m of data.members)if(m.peer!==this.peer&&m.playing&&m.pose)this.receive(m.peer,m.pose,false)
   if(this.g&&this.battle)for(const m of data.members){
     const o=this.avatar.get(m.peer)
     if(!o)continue
     if(m.prison>0)imprison(this.g,o,m.prison,true)
     if(m.reflect>0)o.reflectUntil=this.g.t+m.reflect
   }
   this.relay?.watch()
   this.change(this)
 }
 async call(op,body={},keepalive=false){
   let r=await request(op,{peer:this.peer,...body},keepalive)
   if(r.gone){
     this.gone=true;this.stop();this.change(this)
     throw Error('Room expired. Create or join another room.')
   }
   if(!this.closed)this.read(r)
   return r
 }
 async poll(){
   if(this.pending||this.closed||now()<this.next)return
   this.pending=true;this.next=Infinity
   try{
    await this.call('sync',this.g?{pose:this.pack()}:{});this.failures=0
   }catch{
    this.failures=(this.failures||0)+1
    if(this.failures===3)this.change(this)
   }finally{
    if(this.next!==0||this.failures){
      const interval=!this.g?1800:this.slow&&this.playing>1?420:this.battle&&this.playing>1?620:3200
      this.next=now()+(this.failures?2300:interval)
    }
    this.pending=false
   }
 }
 pack(){
   return pose(this.g,++this.seq,now()-this.shotAt<1550?this.shot:[])
 }
 attach(g,models,respawnHero){
   this.respawnHero=respawnHero
   this.g=g;this.models=models;this.wins=this.mine.wins;this.last=0;this.next=0;g.party=this
   g.nextRare=Infinity
   for(const model of models)model.root.visible=false
 }
 cast(a,b,strength){
   this.shot=[++this.casts,...xyz(a),...xyz(b),round(strength)]
   this.shotAt=now();this.relay.send(this.pack());this.next=0
 }
 guardChanged(){
   if(this.closed||!this.g)return
   this.next=0
   this.relay.send(this.pack())
   this.poll()
 }
 // A grip is addressed to one hero and is rechecked at the victim's
 // live position. A shield breaks it without waiting for a server round trip.
 liftFrom(o,from,to,code){
   const g=this.g,p=g.p
   if(!this.battle||o.hero!==0||!o.hp||!p.hp||p.guard||p.reflectUntil>g.t||o.prisonUntil>g.t||this.safe>0)return
   if(code===(g.hero===4?-14:-6-g.hero)&&p.captor===o&&to.distanceTo(from)<21&&from.distanceTo(eye(p))<15){
     dropHero(g,p,to.clone().sub(from));this.guardChanged();return
   }
   if(code!==(g.hero===4?-13:-2-g.hero)||g.t<(o.liftReady||0))return
   if(from.distanceTo(o.pos)>39||from.distanceTo(to)>47.2||from.distanceTo(eye(p))>51||trace(from,to,.015).hit)return
   if(catchHero(g,p,o)){o.liftReady=g.t+7.5;this.guardChanged()}
 }
 // On a live connection let the defender confirm that their local body
 // still occupies the impact segment. A delayed pose alone cannot force a hit.
 contact(peer,event,data){
   if(!this.battle||!this.g||this.closed||data?.to!==this.peer||!Number.isSafeInteger(data.id))return
   const o=this.avatar.get(peer)
   if(!o)return
   if(event==='verdict'){
     const check=this.checks.get(data.id)
     if(check?.peer===peer)check.done(data.hit===true)
     return
   }
   const q=data.line
   if(!Array.isArray(q)||q.length!==7||!q.every(n=>Number.isFinite(n)&&Math.abs(n)<1600))return
   const p=this.g.p,a=V(...q.slice(0,3)),b=V(...q.slice(3,6)),r=q[6]
   const ok=!!(p.hp>0&&o.hp>0&&this.safe<=0&&
     (r===16?eye(p).distanceTo(a)<=16&&!trace(a,eye(p),.01).hit:
     r>=0&&r<=1.1&&a.distanceTo(b)<5&&sweep(a,b,[p],r)))
   this.relay.message('verdict',{id:data.id,to:peer,hit:ok})
 }
 confirmHit(o,impact){
   const id=++this.contactId,a=impact.end.clone()
   const b=impact.zone?a.clone():a.clone().addScaledVector(impact.dir,3.1)
   if(!impact.zone)a.addScaledVector(impact.dir,-.65)
   const r=impact.zone?16:impact.radius
   return new Promise(resolve=>{
     const done=ok=>{clearTimeout(timer);this.checks.delete(id);resolve(ok)}
     const timer=setTimeout(()=>{
       // Older clients and interrupted connections fall back to the most
       // recent pose. Never accept a frozen or disconnected target.
       const ok=now()-o.at<1000&&o.visible&&
          (impact.zone?eye(o).distanceTo(a)<=16:!!sweep(a,b,[o],r))
       done(ok)
     },340)
     this.checks.set(id,{peer:o.peer,done})
     this.relay.message('check',{id,to:o.peer,line:[...xyz(a),...xyz(b),r]})
   })
 }
 async strike(o,kind,strength,impact){
   if(!this.battle||this.closed||this.g.p.hp<=0)return
   const direct=kind==='air'||kind==='jab'||kind==='uppercut'
   const eligible=v=>v?.peer&&this.avatar.get(v.peer)===v&&v.hp>0&&now()-v.at<=2300
   if(o&&!eligible(o))return
   const pose=this.pack(),outs=this.mine.outs
   // Only a travelling shot or a melee swing needs a second collision
   // check. A rejected contact must not become a phantom explosion.
   if(direct&&o&&impact&&this.relay.ready&&now()-o.lastWS<1400&&!await this.confirmHit(o,impact))return
   if(this.closed||!this.g.p.hp||outs!==this.mine.outs||o&&!eligible(o))return
   const nearby=(impact?.nearby||[]).filter(eligible).map(v=>v.peer)
   if(!o&&!nearby.length)return
   const center=impact?.end?xyz(impact.end):undefined
   try{
     const r=await this.call('strike',{target:o?.peer,kind,strength:round(strength),pose,nearby,center})
     if(this.closed)return
     if(kind==='extra'&&this.g.hero===4&&!r.mirror)this.g.p.reflectUntil=this.g.t+(this.mine.reflect||0)
     const info=[]
     if(r.trapped){
       this.relay.message('prison',{})
       info.push('Steel prison  ·  '+o.id+'  ·  3s')
     }
     if(r.hit>0){
       this.g.reticle=.26
       const who=r.count>1?r.count+' hits':this.avatar.get(r.first)?.id||o?.id||'Splash'
       info.push(who+'  −'+r.hit+' HP'+(r.kos?'  ·  '+r.kos+' KO':''))
     }
     if(r.reflected>0){
       const source=this.avatar.get(r.by)||o
       if(source)ricochet(this.g,source,this.g.p,r.reflected)
       info.push('Reflected  −'+r.reflected+' HP')
     }
     if(info.length)this.g.note(info.join('  /  '),r.ko?2:1.2)
     else if(r.hit===0)this.g.note('Protected',.85)
   }catch{if(!this.closed)this.g.note('Battle connection interrupted',1.3)}
 }
 async mirror(){
   try{
     const response=await this.call('mirror',{pose:this.pack()})
     if(!response.mirror&&!this.closed){
       this.g.p.reflectUntil=this.g.t+(this.mine.reflect||0)
       this.g.note('Reflect recharging',1.1)
     }
   }catch{if(!this.closed){this.g.p.reflectUntil=0;this.g.note('Reflect unavailable  ·  Reconnecting',1.4)}}
 }
 async trapAlien(target){
   try{
     const r=await this.call('trap_alien',{wave:this.data.wave,target,pose:this.pack()})
     if(!this.closed&&r.trapped)this.relay.message('prison',{})
     if(!this.closed)this.g.note(r.trapped?'Steel prison  ·  4s':'Prison unavailable',1.1)
   }catch{if(!this.closed)this.g.note('Reconnecting to squad…',1)}
 }
 hit(target,damage,nearby=[]){
   if(this.gone)return
   this.call('hit',{wave:this.data.wave,target,damage:Math.round(damage),nearby,pose:this.pack()})
    .catch(()=>this.g.note('Reconnecting to squad…',1))
 }
 receive(peer,q,live){
   if(!validPose(q))return
   let m=this.data.members.find(m=>m.peer===peer&&m.playing)
   if(!m||peer===this.peer)return
   let o=this.avatar.get(peer)
   if(!o){
     o={id:m.id,peer,hero:m.hero,seq:-1,pos:V(q[1],q[2],q[3]),to:V(),vel:V(),strafe:0,hand:1,action:'air',duration:.54,shot:0}
     this.avatar.set(peer,o)
   }
   if(!live)o.safeUntil=now()+1000*(m.safe||0)
   o.maxHp=m.caps?.[0]||100
   if(this.battle){o.hp=m.hp;if(!o.hp)o.visible=false}
   if(live)o.lastWS=now()
   if(q[0]<=o.seq)return
   o.seq=q[0];o.at=now();o.to.set(q[1],q[2],q[3]);o.vel.set(q[4],q[5],q[6])
   Object.assign(o,{yaw:q[7],face:q[8],pitch:q[9],fly:!!q[10],grounded:!!q[11],guard:!!q[12],charge:clamp(q[13]),hp:this.battle?m.hp:q[14],room:places[q[15]],car:!!q[16],seated:!!q[17],swing:clamp(q[18]%2),carried:q[18]>=2&&q[18]<3})
   const t=this.g?.t||0
   o.mistUntil=o.hero===3&&q[18]>=4&&q[18]<5?t+1:0
   o.surgeUntil=o.hero===2&&q[18]>=6?t+1:0
   if(q.length===27&&q[19]>o.shot){
     o.shot=q[19];o.fx=q.slice(20);this.next=0
   }
 }
 frame(dt){
   const g=this.g
   if(this.closed)return
   if(now()-this.last>=(this.battle?95:134)&&this.playing>1){this.relay.send(this.pack());this.last=now()}
   for(let i=0;i<this.models.length;i++)if(i!==g.hero)this.models[i].root.visible=false
   for(let o of this.avatar.values()){
     if(o.hero===g.hero)continue
     const model=this.models[o.hero],d=o.pos.distanceTo(o.to)
     const lead=clamp((now()-o.at)/1000,0,.16)
     const next=o.to.clone().addScaledVector(o.vel,lead)
     if(o.prisonUntil>g.t)o.vel.setScalar(0)
     else if(d>16)o.pos.copy(next)
     else o.pos.lerp(next,1-Math.exp(-dt*15))
     o.visible=(!this.battle||o.hp>0)&&o.room===(g.room?.id||'')&&now()-o.at<16000
     if(!o.visible)continue
     if(o.car)car({pos:o.pos,face:o.face,type:'taxi',color:0xffb735},g.t)
     else if(!concealed(o,g.t)){model.root.visible=true;model.update(o,dt,g.t)}
     if(o.fx){
       let [x,y,z,a,b,c,f]=o.fx;o.fx=null
       if(o.pos.distanceTo(g.p.pos)<320){
         const palm=V(x,y,z),end=V(a,b,c)
         const dir=end.clone().sub(palm),range=dir.length()
         if(range>245)continue
         if(f===-1&&o.hero!==4)specialFX(o.hero,palm,end,.32)
         else if(f===-10){
           extraFX(o.hero,palm,end,.26)
           if(o.hero===4&&!this.battle)o.reflectUntil=g.t+5
         }
         else if(f===-16||f===-17){
           lockFX(o.hero,f===-17,palm,end,.34)
           if(f===-17&&o.hero!==1)extraFX(o.hero,palm,palm,.2)
           if(f===-16&&o.hero===3)specialFX(3,palm,palm,.2)
         }else if(f<=-2&&f>=-9||f===-13||f===-14){
           if(f===-13||f>=-5)lockFX(0,false,palm,end,.23)
           this.liftFrom(o,palm,end,f)
         }
         else if(f===-15&&o.hero===4)prisonFX(palm,end,.22)
         else if(f>=0||f===-11&&o.hero===1||f===-12&&o.hero===0){
            const grip=f===-12,volley=f===-11
            const actors=this.battle?()=>[g.p,...this.avatar.values()]:()=>g.event?.targets||[]
            for(const angle of volley?fan:[0]){
              const heading=dir.clone().normalize().applyAxisAngle(V(0,1,0),angle)
              launchBall(g,o.hero,{palm,end,dir:heading,owner:o,range,grip,
                strength:grip?.18:volley?.26:clamp(f),speed:grip?74:undefined,radius:grip?.44:undefined},null,actors,angle?.05:.3)
            }
         }
       }
     }
   }
 }
 stop(){
   clearInterval(this.timer);this.closed=true;this.relay?.close()
   if(this.models)for(let [i,b] of this.models.entries())if(i!==this.g.hero)b.root.visible=false
   for(const check of this.checks.values())check.done(false)
   this.avatar.clear()
 }
 async leave(){
   this.stop()
   try{await request('leave',{peer:this.peer},true)}catch{}
 }
}

