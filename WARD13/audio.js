import cues from './cues.js?v=4.5'
import {dist,clamp,clear} from './plan.js?v=4.5'
const archive=fetch('./media/echo.mp3?v=4.5').then(r=>r.ok?r.arrayBuffer():null).catch(()=>null)
const set=(param,value,ctx,delay=.08)=>param.setTargetAtTime(value,ctx.currentTime,delay)
export class Sound{
 constructor(settings){
   this.settings=settings;this.alive=new Set();this.audible=false
   this.drip=2.6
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
     const tail=c.createGain();tail.gain.value=.31;this.reverb.connect(tail).connect(main)
     archive.then(data=>{if(!data)throw Error('sound bank');return c.decodeAudioData(data)}).then(buffer=>{
       this.buffer=buffer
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
 bind(s,l){this.s=s;this.level=l;this.drip=2.6}
 space(o){
   if(!o||!this.s)return [1,0,false]
   const s=this.s,d=dist(s,o)
   const pan=((o.x-s.x)*Math.cos(s.yaw)-(o.z-s.z)*Math.sin(s.yaw))/Math.max(.3,d)
   const muffled=!clear(this.level,s,o)
   return [(muffled?.32:1)/(1+Math.max(0,d-1)*.176),clamp(pan,-.94,.94),muffled]
 }
 play(name,gain=.55,o=null,rate=1,manualPan=0){
   if(!cues[name]||!this.audible)return
   if(!this.buffer){
     if(this.ctx&&!this.failed){this.pending??=[];if(this.pending.length<5)this.pending.push([name,[gain,o,rate,manualPan]])}
     return
   }
   const c=this.ctx,[offset,length]=cues[name],src=c.createBufferSource(),f=c.createBiquadFilter(),bus=c.createGain(),pan=c.createStereoPanner()
   const [vol,dir,wall]=this.space(o)
   f.type='lowpass';f.frequency.value=wall?660:14500
   src.buffer=this.buffer;src.playbackRate.value=rate
   bus.gain.value=vol*gain;pan.pan.value=o?dir:manualPan
   src.connect(f).connect(bus).connect(pan);pan.connect(this.main);pan.connect(this.reverb)
   src.onended=()=>{this.alive.delete(src);src.disconnect();f.disconnect();bus.disconnect();pan.disconnect()}
   src.start(0,offset,length);this.alive.add(src)
 }
 mix(dt,scare){
   const s=this.s
   if(!this.audible||!this.buffer||!s||scare)return
   this.drip-=dt
   if(this.drip>0)return
   // Drips come from fixed pipe runs. No continuous ambience or voice loops.
   const side=Math.abs(s.x)<2.3?(Math.random()<.5?-1:1):Math.sign(s.x)
   const x=(Math.abs(s.x)<2.3?1.72:7.14)*side
   const z=clamp(Math.round(s.z/5.5)*5.5+side*.98,-15.6,15.6)
   this.play('drip',.19+Math.random()*.08,{x,z},.81+Math.random()*.39)
   this.drip=5.8+Math.random()*9.4
 }
}
