import {software} from './software.js'
import {T,V,renderer,scene,camera,screen,setup,makeSky,lighting,U,clamp,abs,min,max,sin,cos,hypot} from './engine.js'
import {makeCity,places,visibility,solidAt,district} from './city.js'
import {initLife,drawLife,taxiHere} from './life.js'
import {beginActors,endActors,makeBoy,setupActors,shadow} from './actors.js'
import {updateFX,setupFX} from './fx.js'
import {occupants} from './interiors.js'
import {sfx,soundOn,quiet,volume} from './sound.js'
import {action,startEvent,join,ghostSite,clearStory} from './story.js'
import {record,startingState,interact,fly,align,route,changeWeather,service,follow,tick,clock,when} from './play.js'
import {$,icon,drawMap,makeMap,initHUD,paint,sizeHUD,notify} from './hud.js'

const defaults={volume:.6,music:true,look:1,graphics:'Auto',shake:true,flashes:!matchMedia('(prefers-reduced-motion: reduce)').matches}
let prefs='easyabc.updraft.prefs',cfg={...defaults}
try{Object.assign(cfg,JSON.parse(localStorage.getItem(prefs)||'{}'))}catch{}
let g,boy,running=false,busy=false,started=false,paused=false,screenName='',touch=matchMedia('(pointer:coarse)').matches
let held=new Set(),drag=null,stick=null,joystick={x:0,z:0},last=0,stamp=0,lastCheck=0,frames=0,ratio=1,selection,lockWasActive=false,lockWanted=true
const reduced=()=>cfg.graphics==='Low'||cfg.graphics==='Auto'&&ratio<=.76
function persist(){try{localStorage.setItem(prefs,JSON.stringify(cfg))}catch{}}
function updateCover(){
 let save=record()
 $('cta').textContent=save?'Continue':'Enter city'
 $('saveline').textContent=save?'Day '+save.day+'   /   $'+save.cash+'   /   Reputation '+save.morale:'Progress saves on this device'
 $('sound').innerHTML=icon(cfg.volume?'sound':'silent')
}
function resize(manual=false){
 if(!renderer)return
 if(manual===true)ratio=cfg.graphics==='Ultra'?min(devicePixelRatio,1.8):cfg.graphics==='Low'?.69:cfg.graphics==='High'?1:touch?.86:1
 let cap=Math.sqrt((cfg.graphics==='Ultra'?4600000:cfg.graphics==='Low'?990000:2400000)/(innerWidth*innerHeight))
 renderer.setPixelRatio(min(cap,ratio));renderer.setSize(innerWidth,innerHeight,false)
 camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();sizeHUD()
}
function lock(){
 if(touch||!lockWanted||!screen.requestPointerLock)return
 try{screen.requestPointerLock()?.catch(()=>{})}catch{}
}
function unlock(){
 if(document.pointerLockElement===screen)document.exitPointerLock?.()
}
function clear(){
 held.clear();drag=stick=null;joystick.x=joystick.z=0
 $('stick').firstElementChild.style.transform='none'
 document.querySelectorAll('#touchKeys button').forEach(b=>b.classList.remove('down'))
}
function resume(doLock=true){
 if(!running)return
 screenName='';$('menu').hidden=true;paused=false;clear();last=performance.now();lastCheck=last;frames=0
 soundOn(cfg.volume)
 if(doLock)lock()
 screen.focus({preventScroll:true})
}
function closePage(){
 if(!running){screenName='';$('menu').hidden=true;return}
 if(screenName==='pause'||screenName==='service'||screenName==='map')resume()
 else open('pause')
}
function fail(e){
 console.error(e);running=false;busy=false;unlock()
 $('cover').hidden=false;$('loading').hidden=true;$('hud').hidden=true
 let x=$('error');x.hidden=false
 x.textContent=/WebGL|context/.test(String(e))?'3D graphics could not start. Enable WebGL 2 and hardware acceleration, then reload.':'Couldn’t load Utropolis. Check your connection and reload.'
 let b=document.createElement('button');b.className='primary';b.textContent='Reload';b.onclick=()=>location.reload();x.appendChild(b)
}
const waitFrame=()=>new Promise(r=>requestAnimationFrame(r))
async function launch(fresh=false){
 if(busy)return
 busy=true;paused=false;screenName='';$('menu').hidden=true;$('loading').hidden=false
 soundOn(cfg.volume);sfx('lift');lock()
 try{
  if(!started){
   await waitFrame()
   setup(software);resize(true);makeSky();lighting(17.24,'Clear',2);let actor=makeBoy()
   $('loadtxt').textContent='Building Utropolis'
   await waitFrame();makeCity();makeMap()
   $('loadtxt').textContent='Bringing the city to life'
   await waitFrame();initLife();setupActors();setupFX()
   boy=await actor;started=true
  }
  if(g)clearStory(g)
  g=startingState(cfg,notify,open,!fresh);g.touch=touch
  if(fresh)g.save()
  $('hud').classList.toggle('touch',touch);$('touch').hidden=!touch
  if(touch)touchBar()
  clear()
  $('loadtxt').textContent='Taking flight'
  render(.016)
  await waitFrame()
  $('cover').hidden=true;$('loading').hidden=true;$('hud').hidden=false
  running=true;busy=false;last=lastCheck=performance.now();frames=0
  if(renderer.software)notify('Compatibility graphics   /   Enable WebGL 2 for full detail',4)
  else if(!touch&&!document.pointerLockElement)notify('Click to capture the mouse or drag to look around',4)
  else if(touch)notify('Drag to look. Tap the mission to face it.',5)
  else notify('T to face your objective   /   M for the map   /   P to pause',4)
  requestAnimationFrame(loop)
 }catch(e){fail(e)}
}
function keys(){
 let h=(...k)=>k.some(a=>held.has(a))
 return {x:clamp(joystick.x+h('KeyD','ArrowRight')-h('KeyA','ArrowLeft'),-1,1),z:clamp(joystick.z+h('KeyW','ArrowUp')-h('KeyS','ArrowDown'),-1,1),
  boost:h('ShiftLeft','ShiftRight'),rise:h('Space'),down:h('KeyC','ControlLeft','ControlRight'),air:h('mouse0','KeyJ'),shield:h('mouse2','KeyQ'),jab:h('KeyK')}
}
function render(dt){
 follow(g,dt);lighting(g.hour,g.weather,dt,!!g.room)
 visibility(g.p.pos,reduced()?485:cfg.graphics==='Ultra'?1150:806,!!g.room)
 beginActors()
 boy.root.visible=!g.drive&&camera.position.distanceTo(g.p.pos.clone().add(V(0,1.16,0)))>.93
 boy.update(g.p,dt,g.t)
 if(g.room)occupants(g)
 else{
  drawLife(g);drawStory(g)
  let p=g.p.pos,b=solidAt(p.x,p.z),y=b?b.h:.197
  if(!g.drive&&p.y-y<7)shadow(p.x,y+.019,p.z,1.52,1.05)
 }
 updateFX(dt,g,boy);endActors()
 renderer.render(scene,camera);paint(g)
}
import {drawStory} from './story.js'
function loop(now){
 if(!running)return
 if(!paused){
  let dt=clamp((now-last)*.001,.001,.096);last=now
  let k=keys(),steps=Math.ceil(dt/.029)
  for(let i=0;i<steps;i++)tick(g,dt/steps,k)
  render(dt)
  if(touch&&(Boolean(g.drive)!==driveBar))touchBar()
  frames++
  if(now-lastCheck>3400&&cfg.graphics==='Auto'){
    let fps=frames*1000/(now-lastCheck),v=ratio
    if(fps<34)ratio=max(.61,ratio-.13)
    else if(fps>54)ratio=min(1.06,ratio+.064)
    if(abs(v-ratio)>.01)resize()
    frames=0;lastCheck=now
  }
 }
 requestAnimationFrame(loop)
}
function press(code){
 if(code==='Escape'||code==='KeyP'){
   if(paused)closePage();else if(running)open('pause');else if(screenName)closePage()
   return
 }
 if(!running)return
 if(code==='KeyM'){
  if(screenName==='map')resume()
  else if(!g.room)open('map')
  return
 }
 if(paused)return
 switch(code){
  case 'KeyF':fly(g);break
  case 'KeyE':interact(g);break
  case 'KeyG':action(g,'lift');break
  case 'KeyR':action(g,'uppercut');break
  case 'KeyK':action(g,'jab');break
  case 'KeyJ':action(g,'air');break
  case 'KeyT':align(g);break
  case 'Digit1':join(g,'police');break
  case 'Digit2':join(g,'criminal');break
  case 'KeyH':open('controls');break
  case 'KeyV':lockWanted=!lockWanted;if(lockWanted)lock();else{lockWasActive=false;unlock();notify('Drag to look   /   V to capture the mouse')}break
 }
}
function look(dx,dy,coef){
 let p=g.p
 p.yaw+=clamp(dx,-210,210)*coef*cfg.look
 p.pitch=clamp(p.pitch+clamp(dy,-180,180)*coef*cfg.look,g.drive?-.19:-1.2,g.drive?.79:1.26)
 g.lookTime=g.t
}
addEventListener('keydown',e=>{
 if(e.metaKey||e.altKey||e.ctrlKey&&e.code!=='ControlLeft'&&e.code!=='ControlRight')return
 if(!running&&!screenName&&e.code==='Enter'&&!e.repeat&&!e.target.closest('button')){launch();return}
 if(e.target.closest('input,select')&&e.code!=='Escape')return
 if(running&&!paused&&['Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault()
 if(!e.repeat)press(e.code)
 if(running&&!paused)held.add(e.code)
})
addEventListener('keyup',e=>held.delete(e.code))
addEventListener('blur',()=>{clear();if(running&&!paused)open('pause')})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&running){g.save();open('pause')}})
addEventListener('pagehide',()=>{if(running)g.save()})
addEventListener('resize',resize)
document.addEventListener('pointerlockchange',()=>{
 let has=document.pointerLockElement===screen
 if(!has&&lockWasActive&&running&&!paused&&!busy)open('pause')
 lockWasActive=has
})
screen.addEventListener('webglcontextlost',e=>{e.preventDefault();if(running)g.save();fail(Error('WebGL context lost'))})
screen.addEventListener('contextmenu',e=>e.preventDefault())
screen.addEventListener('pointerdown',e=>{
 if(!running||paused)return
 if(e.pointerType==='touch'&&!touch){touch=g.touch=true;$('hud').classList.add('touch');$('touch').hidden=false;touchBar()}
 if(document.pointerLockElement===screen||e.button===2){
   held.add('mouse'+e.button)
   if(e.button===0)action(g,'air')
 }else{
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false}
   if(!touch&&lockWanted)lock()
   try{screen.setPointerCapture(e.pointerId)}catch{}
 }
})
document.addEventListener('mousemove',e=>{
 if(document.pointerLockElement===screen&&running&&!paused)look(e.movementX,e.movementY,.00234)
})
screen.addEventListener('pointermove',e=>{
 if(running&&!paused&&drag?.id===e.pointerId&&!document.pointerLockElement){
   let dx=e.clientX-drag.x,dy=e.clientY-drag.y
   if(abs(dx)+abs(dy)>1)drag.moved=true
   look(dx,dy,touch?.0066:.0044);drag.x=e.clientX;drag.y=e.clientY
 }
})
addEventListener('pointerup',e=>{
 held.delete('mouse'+e.button)
 if(drag?.id===e.pointerId){
  if(!drag.moved&&running&&!paused&&!touch&&!document.pointerLockElement)action(g,'air')
  drag=null
 }
})
screen.addEventListener('wheel',e=>{if(running&&!paused)g.p.zoom=clamp(g.p.zoom*Math.exp(.001*e.deltaY),.67,1.95)},{passive:true})
let driveBar=false
function touchBar(){
 driveBar=!!g.drive
 let actions=g.drive?[['ShiftLeft','Boost'],['Space','Brake'],['KeyT','Face']]:[['KeyF','Fly'],['Space','Up'],['KeyC','Down'],['KeyG','Lift'],['KeyJ','Blast'],['KeyQ','Shield'],['KeyK','Fight'],['KeyR','Punch'],['ShiftLeft','Boost']]
 let container=$('touchKeys');container.innerHTML=''
 for(let [code,name] of actions){
  let b=document.createElement('button');b.textContent=name;container.appendChild(b)
  b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);b.classList.add('down');press(code);held.add(code)}
  b.onlostpointercapture=b.onpointerup=b.onpointercancel=()=>{held.delete(code);b.classList.remove('down')}
 }
}
const stickMove=e=>{
 if(e.pointerId!==stick)return
 let b=$('stick').getBoundingClientRect(),x=(e.clientX-b.x)/b.width-.5,z=.5-(e.clientY-b.y)/b.height,f=max(.34,hypot(x,z))
 joystick.x=x/f;joystick.z=z/f
 $('stick').firstElementChild.style.transform='translate('+x/f*31+'px,'+(-z/f*31)+'px)'
}
$('stick').onpointerdown=e=>{stick=e.pointerId;$('stick').setPointerCapture(stick);stickMove(e)}
$('stick').onpointermove=stickMove
$('stick').onlostpointercapture=$('stick').onpointercancel=()=>{stick=null;joystick.x=joystick.z=0;$('stick').firstElementChild.style.transform='none'}
const button=(id,name,desc='',symbol='arrow')=>'<button class="option" data-action="'+id+'">'+icon(symbol)+name+'<span>'+desc+'</span></button>'
const plain=(id,name,on=false)=>'<button class="opt '+(on?'on':'')+'" data-action="'+id+'">'+name+'</button>'
const primary=(id,name)=>'<button class="primary" data-action="'+id+'">'+name+icon('arrow')+'</button>'
const row=(a,b)=>'<div class="row"><span>'+a+'</span>'+b+'</div>'
const info='At 16, Kai learns to move objects with his mind. In Utropolis a police call can turn into a getaway job. What you do changes who comes after you.'
function controls(){
 let a=[['Move','W A S D'],['Look / zoom','Mouse / wheel'],['Fly or land','F'],['Rise / descend','Space / C'],['Boost in view direction','Shift + W'],['Face objective','T'],['Taxi, doors and counters','E'],['Taxi brake','Space']]
 let b=[['Air blast','Click / J'],['Shield (hold)','Right click / Q'],['Lift / throw','G'],['Hand combat','K'],['Wall punch','R'],['Help police / crew','1 / 2'],['Map / pause','M / P'],['Free cursor','V']]
 let table=rows=>rows.map(([a,b])=>row(a,'<kbd>'+b+'</kbd>')).join('')
 return '<p>'+info+'</p>'+(touch?'<p>Move with the left stick. Drag the city view to turn and tap the mission panel to face your target. Hold Boost while moving. Tap the map to travel.</p>':'')+
 '<div class="cols"><div><h3>Movement</h3>'+table(a)+'</div><div><h3>Powers & choices</h3>'+table(b)+'</div></div>'+
 '<h3>First dispatch</h3><p>Face the orange marker, then boost toward it. Land nearby and pick a side. Police wear blue. The crew wears red. Hold Blast to repeat. A small ring shows which target is in range.</p>'+
 '<p>Look at a crate or passing car within 46 metres. Use Lift once to hold it and again to throw it. Focus recovers when you release your powers. A heavy punch near a wall leaves a crack and costs reputation.</p>'+
 '<p>Walk to a marked entrance or a parked taxi to interact. Inside, use the counter to buy food, sleep or bank your cash. Rest and hunger fall over time. If you collapse, you lose up to $30 from your wallet.</p>'+
 '<p class="muted">The game saves your location, time, money, reputation, needs and completed jobs in this browser. Unfinished trips and emergencies restart when you reload.</p>'+primary('close','Got it')
}
function settings(){
 let check=(id,title)=>row(title,'<input aria-label="'+title+'" data-setting="'+id+'" type="checkbox" '+(cfg[id]?'checked':'')+'>')
 return (renderer?.software?'<p>Compatibility graphics are active. Enable hardware acceleration and reload for full detail.</p>':'')+row('Graphics','<select aria-label="Graphics" data-setting="graphics">'+['Auto','Low','High','Ultra'].map(v=>'<option '+(v===cfg.graphics?'selected':'')+'>'+v+'</option>').join('')+'</select>')+
 row('Sound level','<input type="range" aria-label="Sound level" min="0" max="1" step=".05" value="'+cfg.volume+'" data-setting="volume">')+
 row('Look sensitivity','<input type="range" aria-label="Look sensitivity" min=".35" max="2" step=".05" value="'+cfg.look+'" data-setting="look">')+
 check('music','Ambient score')+check('shake','Camera shake')+check('flashes','Lightning flashes')+
 '<p class="muted">Auto adapts the resolution to your frame rate. Ultra increases detail and draw distance. Lower the graphics if movement feels slow.</p>'+
 (running?'<h3>City conditions</h3><p>Day '+g.day+'  ·  '+clock(g.hour)+'  ·  '+g.weather+(g.weatherLock?' (fixed)':' (automatic)')+'</p><div class="btns">'+['Morning','Noon','Evening','Night'].map(h=>plain('time-'+h,h,h===when(g.hour))).join('')+'</div><div class="btns">'+['Auto','Clear','Rain','Snow','Thunderstorm'].map(x=>plain('sky-'+x,x,g.weatherLock?g.weather===x:x==='Auto')).join('')+'</div>':'')+
 primary('close','Done')
}
function pause(){
 return '<p>Day '+g.day+'  /  '+clock(g.hour)+'  /  '+g.weather+'  /  '+(g.room?.name||district(g.p.pos))+'</p>'+
 primary('resume','Resume')+(g.room?button('service',g.room.name,'Services','home'):button('map','City map','M','map'))+
 button('controls','Controls','H','controls')+button('settings','Settings','Weather & graphics','settings')+button('title','Save & exit','Title screen','save')+
 '<p class="muted">'+g.cases+' cases closed &nbsp; · &nbsp; '+g.fares+' fares &nbsp; · &nbsp; '+g.saves+' emergencies stopped</p>'
}
function services(){
 let id=g.room.id
 return '<p>Wallet $'+g.cash+' &nbsp; · &nbsp; Bank $'+g.bank+' &nbsp; · &nbsp; Hunger '+Math.ceil(g.p.hunger)+'% &nbsp; · &nbsp; Rest '+Math.ceil(g.p.sleep)+'%</p><div id="feedback"></div>'+
 (id==='shop'?button('buy-meal','Hot meal','$12  ·  +81 hunger')+button('buy-snack','Snack','$4  ·  +29 hunger')+button('buy-water','Water','Free'):
 id==='rest'?button('buy-sleep','Sleep for 8 hours','Free  ·  Full health'):
 id==='fuel'?button('buy-drink','Energy drink','$5  ·  +35 rest')+button('buy-taxi','Start taxi shift','Paid work'):
 button('buy-deposit','Deposit cash','Up to $50')+button('buy-withdraw','Withdraw cash','Up to $50'))+
 button('buy-exit','Return to street','','home')+primary('resume','Stay inside')
}
function mapPage(){
 let a=g.incident,q=g.event,cab=taxiHere(g.p.pos)
 let list=[...(a?[['crime',a.title,a.pos]]:[]),['taxi','Taxi shift',cab.pos],...places.map(x=>[x.id,x.title,x.door])]
 if(g.ghost)list.push(['ghost','Park spirit',ghostSite])
 if(q&&q.targets.some(x=>x.hp>0))list.unshift(['event',q.type==='meteor'?'Meteor':'Alien craft',q.targets.find(x=>x.hp>0).pos])
 if(!list.some(a=>a[0]===selection))selection=list[0][0]
 let cur=list.find(k=>k[0]===selection)
 let html='<div id="mapWrap"><div><canvas id="cityMap" aria-label="Map of Utropolis" width="790" height="790"></canvas><p class="muted">White arrow · Kai &nbsp; / &nbsp; Orange · Dispatch &nbsp; / &nbsp; Mint · Services</p></div>'+
 '<div><div id="destinations">'+list.map(([id,name,pos])=>plain('dest-'+id,name+'<small>'+Math.round(g.p.pos.distanceTo(pos))+' m</small>',id===selection)).join('')+'</div>'+
 (g.drive?'<p>End your shift to use fast travel. Your fare is marked in yellow.</p>':'<div class="mapTools"><button class="plain" data-action="pin">Set waypoint</button><button class="plain on" id="travel" data-action="travel">Travel now '+icon('arrow')+'</button></div>')+
 (g.waypoint?'<div class="btns">'+plain('remove','Clear waypoint')+'</div>':'')+
 '<h3>Rare encounters</h3><p class="muted">Events occur during play. Start one now to try it.</p>'+
 (g.event?'<p>Emergency active. Finish it to start another.</p>':g.drive?'<p>Available after this trip.</p>':'<div class="btns">'+plain('event-meteor','Meteor')+plain('event-alien','Alien attack')+plain('event-ghost','Ghost')+'</div>')+'</div></div>'+primary('resume','Back to city')
 $('content').innerHTML=html;drawMap(g,true,g.drive?g.ride.dest:cur[2])
 $('cityMap').onclick=e=>{
  let r=e.target.getBoundingClientRect(),x=((e.clientX-r.x)/r.width-.5)*1670,z=((e.clientY-r.y)/r.height-.5)*1670
  let nearest=list.sort((a,b)=>hypot(a[2].x-x,a[2].z-z)-hypot(b[2].x-x,b[2].z-z))[0]
  selection=nearest[0];mapPage()
 }
}
function open(name){
 if(busy)return
 if(name==='map'&&g?.room)name='service'
 if(running){paused=true;unlock();clear();quiet()}
 screenName=name
 $('menu').hidden=false;$('panel').className=name==='controls'?'big':name==='map'?'mapview':''
 $('panel').scrollTop=0
 $('heading').textContent=({settings:'Settings',pause:'Paused',controls:'How to play',map:'Utropolis',service:g?.room?.name,new:'Start over?'})[name]
 $('overline').textContent=name==='map'?'City map':name==='service'?'City services':'Updraft'
 if(name==='map'){selection=g.event?'event':g.incident?'crime':'taxi';mapPage()}
 else $('content').innerHTML=name==='settings'?settings():name==='controls'?controls():name==='pause'?pause():name==='service'?services():'<p>Starting a new game replaces your local progress.</p>'+button('fresh','New game')+primary('close','Keep my save')
}
$('content').oninput=e=>{
 let t=e.target,k=t.dataset.setting
 if(!k)return
 cfg[k]=t.type==='checkbox'?t.checked:t.type==='range'?+t.value:t.value
 if(k==='graphics')resize(true)
 if(k==='volume'){soundOn(cfg.volume);sfx('click')}
 persist();updateCover()
}
$('content').onclick=e=>{
 let full=e.target.closest('button')?.dataset.action
 if(!full)return
 let [id,name]=full.split('-')
 if(id==='resume')resume()
 else if(id==='close')closePage()
 else if(id==='title'){
  if(!g.save()){ $('overline').textContent='Save blocked by browser';return }
  if(g.room)service(g,'exit')
  running=false;paused=false;screenName='';$('menu').hidden=true;$('hud').hidden=true;$('cover').hidden=false
  $('injury').style.opacity=0;updateCover();quiet()
 }else if(id==='fresh')launch(true)
 else if(id==='dest'){selection=name;mapPage()}
 else if(id==='travel'||id==='pin'){route(g,selection,id==='travel');resume()}
 else if(id==='remove'){g.waypoint=null;resume()}
 else if(id==='event'){startEvent(g,name);if(name==='ghost')route(g,'ghost',true);else route(g,'event',true);align(g);resume()}
 else if(id==='sky'||id==='time'){
  let y=$('panel').scrollTop
  if(id==='time')g.hour=({Morning:8,Noon:12.1,Evening:17.27,Night:22})[name]
  else changeWeather(g,name)
  $('content').innerHTML=settings();$('panel').scrollTop=y
 }else if(id==='buy'){
  if(service(g,name))resume()
  else $('feedback').textContent='Insufficient balance.'
 }else open(id)
}
$('back').onclick=closePage;$('menu').onclick=e=>{if(e.target===$('menu'))closePage()}
$('sound').onclick=()=>{cfg.volume=cfg.volume?0:.6;soundOn(cfg.volume);sfx('click');persist();updateCover()}
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{$('full').title='Fullscreen is unavailable in this browser'}}
if(!document.fullscreenEnabled)$('full').hidden=true
$('start').onclick=()=>launch()
$('pause').onclick=()=>open('pause')
$('map').onclick=$('mini').onclick=()=>open('map')
$('use').onclick=()=>interact(g)
$('objective').onclick=e=>{if(!e.target.closest('button'))align(g)}
$('police').onclick=()=>join(g,'police');$('crew').onclick=()=>join(g,'criminal')
for(let b of document.querySelectorAll('[data-page]'))b.onclick=()=>open(b.dataset.page)
initHUD();updateCover()
let restart=document.createElement('button');restart.id='restart';restart.innerHTML=icon('arrow')+'New game';restart.onclick=()=>open('new')
document.querySelector('.secondary').appendChild(restart)
function refreshNew(){restart.hidden=!record()}
refreshNew()
new MutationObserver(refreshNew).observe($('cover'),{attributes:true,attributeFilter:['hidden']})
