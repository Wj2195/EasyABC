import cues from './cues.js'
import {dist,clamp,clear} from './plan.js'
const archive=fetch('./media/echo.mp3').then(r=>r.ok?r.arrayBuffer():null).catch(()=>null)
const set=(param,value,ctx,delay=.08)=>param.setTargetAtTime(value,ctx.currentTime,delay)
export class Sound{
 constructor(settings){
   this.settings=settings;this.loops={};this.alive=new Set();this.audible=false
   this.beat=0;this.drip=4
 }
 unlock(){
   try{
     if(this.ctx){this.ctx.resume().catch(()=>{});return}
     const c=this.ctx=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'})
     c.resume().catch(()=>{})
     const main=this.main=c.createGain(),limit=c.createDynamicsCompressor()
     limit.threshold.value=-12;limit.knee.value=8;limit.ratio.value=6;limit.attack.value=.005;limit.release.value=.26
     main.connect(limit).connect(c.destination);main.gain.value=0
     const impulse=c.createBuffer(2,Math.floor(c.sampleRate*1.86),c.sampleRate)
     for(let j=0;j<2;j++){
       const a=impulse.getChannelData(j)
       for(let i=0;i<a.length;i++){
         const t=i/c.sampleRate
         a[i]=t>.019?(Math.random()-.5)*Math.exp(-t*3.35):0
       }
       for(const [n,g] of [[.038,.89],[.072,.51],[.136,.34]])a[Math.floor((n+j*.002)*c.sampleRate)]=g
     }
     this.reverb=c.createConvolver();this.reverb.buffer=impulse
     const tail=c.createGain();tail.gain.value=.53;this.reverb.connect(tail).connect(main)
     archive.then(data=>{if(!data)throw Error('sound bank');return c.decodeAudioData(data)}).then(buffer=>{
       this.buffer=buffer
       for(const [name,pan] of [['rain',-.56],['rain2',.56],['fan',.18],['dread',0],['motor',0]])this.loops[name]=this.play(name==='rain2'?'rain':name,0,null,name==='rain2'?.957:1,pan,true)
       for(const [name,args] of this.pending||[])this.play(name,...args)
       this.pending=[]
     }).catch(()=>{this.failed=true})
   }catch(e){this.failed=true}
 }
 enable(active){
   this.audible=active
   if(this.main)set(this.main.gain,active?this.settings.volume/100:0,this.ctx,.039)
 }
 silence(){
   this.enable(false)
   for(const n of this.alive)try{n.stop()}catch{}
   this.alive.clear();this.pending=[]
 }
 bind(s,l){this.s=s;this.level=l}
 space(o){
   if(!o||!this.s)return [1,0,false]
   const s=this.s,d=dist(s,o)
   const pan=((o.x-s.x)*Math.cos(s.yaw)-(o.z-s.z)*Math.sin(s.yaw))/Math.max(.3,d)
   const muffled=!clear(this.level,s,o)
   return [(muffled?.32:1)/(1+Math.max(0,d-1)*.176),clamp(pan,-.94,.94),muffled]
 }
 play(name,gain=.55,o=null,rate=1,manualPan=0,loop=false){
   if(!this.buffer){
     if(this.ctx&&!this.failed&&this.audible){this.pending??=[];if(this.pending.length<5)this.pending.push([name,[gain,o,rate,manualPan]])}
     return
   }
   const c=this.ctx,[offset,length]=cues[name],src=c.createBufferSource(),f=c.createBiquadFilter(),bus=c.createGain(),pan=c.createStereoPanner()
   const [vol,dir,wall]=this.space(o)
   f.type='lowpass';f.frequency.value=wall?660:14500
   src.buffer=this.buffer;src.playbackRate.value=rate
   bus.gain.value=vol*gain;pan.pan.value=o?dir:manualPan
   src.connect(f).connect(bus).connect(pan);pan.connect(this.main);pan.connect(this.reverb)
   src.onended=()=>{this.alive.delete(src);src.disconnect();f.disconnect();bus.disconnect();pan.disconnect()}
   if(loop){src.loopStart=offset;src.loopEnd=offset+length;src.loop=true;src.start(0,offset)}
   else{src.start(0,offset,length);this.alive.add(src)}
   return {bus,pan,f,src}
 }
 mix(dt,tension,hidden,hold,run,step){
   const c=this.ctx,s=this.s
   if(!c||!this.buffer)return
   const {rain,rain2,fan,dread,motor}=this.loops
   const storm=s.floor?.02:.124+Math.abs(s.x)*.013
   set(rain.bus.gain,storm,c);set(rain2.bus.gain,storm,c)
   set(fan.bus.gain,s.floor?.143:.079,c)
   set(fan.f.frequency,hidden?311:6800,c)
   set(dread.bus.gain,.027+tension*.244,c)
   set(dread.src.playbackRate,.81+tension*.37,c)
   const [gain,pan,wall]=this.space({x:6.3,z:12})
   set(motor.bus.gain,s.power?(s.floor?.52*gain:.061):0,c)
   set(motor.pan.pan,s.floor?pan:0,c);set(motor.f.frequency,wall?326:7000,c)
   this.beat-=dt;this.drip-=dt;this.breath=(this.breath||0)-dt
   const stress=Math.max(tension,(100-s.stamina)/100)
   if(this.beat<=0&&stress>.18){this.play('heart',.16+.45*stress,null,1+.17*stress);this.beat=1.135-.69*stress}
   if(this.breath<=0&&!hold){
     this.play('air',.08+.23*stress+.13*hidden,null,(s.sex==='male'?.81:1.03)*(1+.63*stress),.06)
     this.breath=3.77-stress*2.14
   }
   if(this.drip<=0){this.play('drip',.31,{x:s.x+(Math.random()-.5)*9,z:s.z-4});this.drip=4+Math.random()*9}
 }
}
