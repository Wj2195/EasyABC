// Web Audio synthesis. No remote samples or autoplay.
let turbine,rotors,fire,ac,master,bed,rush,rain,engine,motor,buffer,siren,signal,ambience
let lastMusic=-20,phrase=0,step=0
const r=Math.random
const vol=(v,t=.045)=>master?.gain.setTargetAtTime(v,ac.currentTime,t)
const bus=(dest,v)=>{let n=ac.createGain();n.gain.value=v;n.connect(dest);return n}
function osc(dest,type,f){
 let n=ac.createOscillator();n.type=type;n.frequency.value=f;n.connect(dest);return n
}
function hiss(dest,type,f,q=1){
 let s=ac.createBufferSource(),filter=ac.createBiquadFilter()
 filter.type=type;filter.frequency.value=f;filter.Q.value=q;s.buffer=buffer;s.loop=true;s.connect(filter);filter.connect(dest);s.start(0,r()*2);return {s,filter}
}
export function soundOn(volume){
 try{
  if(!ac){
   ac=new (window.AudioContext||window.webkitAudioContext)()
   let limit=ac.createDynamicsCompressor();limit.threshold.value=-12;limit.knee.value=12;limit.ratio.value=8;limit.connect(ac.destination)
   master=bus(limit,.001)
   buffer=ac.createBuffer(1,ac.sampleRate*4,ac.sampleRate)
   let a=buffer.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=r()*2-1
   bed=bus(master,0);rush=bus(master,0);rain=bus(master,0);engine=bus(master,0);siren=bus(master,0);ambience=bus(master,0)
   turbine=bus(master,0);rotors=bus(master,0);fire=bus(master,0)
   hiss(turbine,'lowpass',557,.92);hiss(rotors,'bandpass',128,1.3);hiss(fire,'bandpass',646,.49)
   for(let f of [93,126,285])osc(turbine,'sine',f).start()
   osc(rotors,'triangle',58).start()
   hiss(bed,'lowpass',366,.64);hiss(bed,'bandpass',142,1.7);hiss(rush,'bandpass',503,.7);hiss(rush,'lowpass',182,.5);hiss(rain,'lowpass',1450,.48)
   motor=osc(engine,'triangle',64);motor.start()
   signal=osc(siren,'sine',618);signal.start()
   for(let f of [48.99,73.42,110.06,146.86])osc(ambience,'sine',f).start()
  }
  ac.resume().catch(()=>{});vol(volume)
 }catch{}
}
export function quiet(){vol(0,.055)}
export function volume(v){vol(v)}
function tone(f,end,d,v,type='sine',delay=0,attack=.012){
 const t=ac.currentTime+delay,n=bus(master,0),o=osc(n,type,f)
 n.gain.setValueAtTime(0,t);n.gain.linearRampToValueAtTime(v,t+attack);n.gain.exponentialRampToValueAtTime(.0001,t+d)
 o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(end,t+d)
 o.start(t);o.stop(t+d+.1);o.onended=()=>n.disconnect()
}
function noise(f,end,d,v,delay=0,q=.86){
 let t=ac.currentTime+delay,n=bus(master,0),{s,filter}=hiss(n,'bandpass',f,q)
 n.gain.setValueAtTime(0,t);n.gain.linearRampToValueAtTime(v,t+.009);n.gain.exponentialRampToValueAtTime(.0001,t+d)
 filter.frequency.setValueAtTime(f,t);filter.frequency.exponentialRampToValueAtTime(end,t+d);s.stop(t+d+.1);s.onended=()=>n.disconnect()
}
export function sfx(key,k=1){
 if(!ac)return
 switch(key){
  case 'click':tone(570,820,.095,.053);tone(1290,1070,.18,.016,'sine',.045);break
  case 'lift':noise(340,2410,.8,.41);tone(84,730,.73,.14);tone(231,947,.81,.04,'triangle',.05);break
  case 'charge':tone(132,475,.8,.059,'sine',0,.26);tone(265,952,.78,.028,'sine',0,.24);break
  case 'ready':tone(741,992,.16,.066);tone(1100,1322,.28,.044,'sine',.05);break
  case 'surge':tone(134,28,1.09,.58);tone(640,70,.59,.16,'triangle');noise(2212,56,.97,.83);noise(290,58,1.2,.7,.16);break
  case 'detonate':tone(126,33,.44,.31*k);noise(1760,88,.46,.45*k);noise(345,52,.68,.41*k,.045);break
  case 'fireball':noise(770,83,.89,.77*k);tone(130,42,.63,.38*k);noise(3500,710,.71,.15*k,.13);break
  case 'arc':for(let i=0;i<4;i++){noise(4800,860,.098,.45*k,i*.067);tone(1045,67,.112,.104*k,'sawtooth',i*.06)}break
  case 'water':noise(580,4700,.52,.37*k);noise(2500,370,.64,.48*k,.09);for(let i=0;i<5;i++)tone(245+i*66,800+i*95,.077,.038*k,'sine',i*.053);break
  case 'disc':tone(345,94,.33,.19*k,'triangle');tone(1650,780,.38,.08*k);noise(2600,670,.25,.23*k);break
  case 'lock':for(let j=0;j<3;j++){tone(318+j*128,180,.27,.16*k,'triangle',j*.062);noise(3900,570,.17,.25*k,j*.062)}break
  case 'mirror':for(let j=0;j<3;j++)tone(420+j*225,980+j*115,.62,.075*k,'sine',.05*j);break
  case 'rift':tone(113,37,2.8,.22*k,'triangle',0,.5);tone(65,51,3.6,.33*k,'sine',0,.7);noise(135,660,2.1,.26*k);break
  case 'laser':tone(1160,121,.29,.125*k,'triangle');noise(3100,480,.18,.13*k);break
  case 'rocket':noise(250,1370,.68,.24*k);tone(103,268,.56,.11*k,'triangle');break
  case 'air':noise(2300,98,.51,.64*k);tone(182,41,.38,.39*k);tone(629,124,.24,.069*k,'triangle');noise(790,61,.61,.18*k,.12);break
  case 'jab':noise(760,126,.2,.32);tone(138,69,.19,.19);break
  case 'thud':tone(154,48,.26,.28*k);noise(1533,200,.246,.23*k);break
  case 'heavy':tone(105,29,1.21,.71*k);noise(660,63,1.32,.89*k);noise(3500,420,.73,.33*k,.04);for(let i=0;i<9;i++)noise(r()*2800+1500,110,.24,.14*k,.076+r()*.55);break
  case 'guard':tone(221,743,.51,.117);tone(612,1244,.82,.045);noise(2400,1560,.39,.19);break
  case 'block':tone(1855,470,.22,.087);tone(188,525,.45,.16);noise(1450,244,.52,.21);break
  case 'collapse':noise(338,39,3.62,.94);tone(114,28,2.65,.51);for(let j=0;j<7;j++)noise(830+j*137,84,.88,.32,.31*j);break
  case 'fracture':noise(3282,171,.61,.38*k);tone(158,48,.32,.21*k);for(let i=0;i<5;i++)tone(3000+r()*2660,2234,.18,.024*k,'sine',i*.041);break
  case 'drop':noise(462,86,.32,.35*k);tone(100,31,.34,.24*k);break
  case 'step':noise(544+r()*180,99,.19,.18);noise(3800,640,.135,.041,.015);break
  case 'alarm':for(let i=0;i<3;i++){tone(364,284,.72,.1,'triangle',.46*i);tone(93,51,.89,.23,'sine',.46*i)}break
  case 'thunder':noise(391,44,4.8,.24);noise(2100,233,.57,.065);for(let j=0;j<5;j++){let t=j*.41;noise(150,49,2.6,.17/(1+j*.21),t);tone(53+r()*30,29,1.29,.055,t?'triangle':'sine',t,.068)}break
  case 'ghost':tone(229,108,3,.114,'sine',0,.46);tone(460,224,3.7,.064,'sine',0,.65);noise(1200,589,2.9,.11,0,6);break
  case 'hit':tone(79,42,.39,.24,'triangle');noise(1800,200,.27,.28);break
  case 'horn':for(let f of [328,413])tone(f,f-12,.39,.038*k,'triangle');break
  case 'pay':for(let [i,f] of [493,740,987].entries())tone(f,f,.64,.075,'sine',.107*i);break
  case 'door':noise(360,125,1,.31);tone(1760,1710,.53,.042);tone(1320,1310,.65,.047,'sine',.118);break
  case 'radio':noise(2800,1600,.36,.071);tone(811,817,.19,.051);tone(633,621,.2,.051,'sine',.155);break
 }
}
export function mixSound(dt,g,speed,dist){
 if(!ac)return
 let p=g.p,t=ac.currentTime,lev=(n,v,lag=.23)=>n.gain.setTargetAtTime(v,t,lag)
 let outdoor=!g.room
 lev(turbine,outdoor?(g.jetLevel||0)*.068:0)
 lev(rotors,outdoor?(g.rotorLevel||0)*(.072+.05*Math.sin(t*66)) :0,.014)
 lev(fire,outdoor?(g.fireLevel||0)*(.16+.033*Math.sin(23*t)):0,.073)
 lev(bed,outdoor?.105:.013);lev(rush,outdoor&&p.fly?(.019+.0046*speed)*(/Rain|Thunder/.test(g.weather)?.44:1):0,.48)
 const drizzle=.023+.0025*Math.sin(t*.43)+.0015*Math.sin(t*.79)
 lev(rain,/Rain|Thunder/.test(g.weather)?drizzle*(outdoor?1:.21):0,.86)
 lev(siren,Math.max(0,1-dist/85)*.032)
 signal.frequency.setTargetAtTime(610+Math.sin(g.t*4.5)*158,t,.04)
 lev(engine,g.drive?.108:outdoor?.018*g.trafficNoise:0)
 motor.frequency.setTargetAtTime(g.drive?54+speed*3.2:102+Math.sin(g.t*2)*17,t,.17)
 if(!p.fly&&p.grounded&&!g.seat&&!g.drive&&speed>.65){
  step-=dt;if(step<=0){sfx('step');step=1.2/Math.max(3,speed)+.05}
 }else step=0
 let music=g.settings.music
 lev(ambience,music?.014:0,.69)
 if(music&&t-lastMusic>7.4){
  lastMusic=t
  const chord=[[146.83,220,329.63,440],[130.81,196,293.66,392],[110,164.81,261.63,329.63],[98,146.83,220,293.66]][phrase++%4]
  chord.forEach((f,i)=>{
    tone(f,f*.999,9,.024,'sine',.07*i,1.74)
    tone(f*2,f*2,3.2,.016,'sine',i*1.32+.28,.08)
  })
 }
}
