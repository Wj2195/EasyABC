import {createRivals,drawRivals,swapRival} from './rivals.js'
import {showCharge} from './orbs.js'
import {heroPicker,scoreboard,potions,drink} from './gear.js'
import {setupLobby,lobby} from './lobby.js'
import {account,flush} from './account.js'
import {heroes,heroOf} from './heroes.js'
import {nearestAir,drawFleet} from './aviation.js'
import {layout,pointAt,movement,landscape,beginCharge,cancelCharge,chargeAt,finishCharge,padIcon} from './controls.js'
import {software} from './software.js'
import {T,V,renderer,scene,camera,screen,setup,makeSky,lighting,U,clamp,abs,min,max,sin,cos,hypot} from './engine.js'
import {makeCity,places,visibility,solidAt,district} from './city.js'
import {initLife,drawLife,taxiHere} from './life.js'
import {beginActors,endActors,makeBoy,setupActors,shadow} from './actors.js'
import {updateFX,setupFX} from './fx.js'
import {occupants} from './interiors.js'
import {sfx,soundOn,quiet,volume} from './sound.js'
import {resetObject,squadWave,action,startEvent,join,ghostSite,clearStory} from './story.js'
import {battleSpawn,startBattle,fly,travel,startingState,interact,align,route,changeWeather,service,follow,tick,clock,when} from './play.js'
import {$,icon,drawMap,makeMap,initHUD,paint,sizeHUD,notify} from './hud.js'

const defaults={volume:.6,music:true,look:1,graphics:'Auto',shake:true,flashes:!matchMedia('(prefers-reduced-motion: reduce)').matches}
let prefs='easyabc.updraft.prefs',cfg={...defaults}
try{Object.assign(cfg,JSON.parse(localStorage.getItem(prefs)||'{}'))}catch{}
let g,boy,models=[],running=false,busy=false,started=false,paused=false,screenName='',touch=matchMedia('(pointer:coarse)').matches||(navigator.maxTouchPoints>0&&matchMedia('(hover:none)').matches)||new URLSearchParams(location.search).get('touch')==='1'
let view=layout(innerWidth,innerHeight,touch),boosting=false,barMode='',fingerButtons=new Map(),buttonElements={}
const root=$('stage')
function syncView(){
 const width=Math.round(window.visualViewport?.width||innerWidth),height=Math.round(window.visualViewport?.height||innerHeight)
 const next=layout(width,height,touch)
 if(next.rotated!==view.rotated&&running)clear()
 view=next
 root.classList.toggle('sideways',view.rotated)
 root.classList.toggle('phone',touch)
 root.classList.toggle('short',view.height<=335)
 root.classList.toggle('narrow',view.width<685)
 root.style.width=view.width+'px';root.style.height=view.height+'px'
 root.style.setProperty('--unit',view.height/100+'px')
 root.style.setProperty('--wide',view.width/100+'px')
}
syncView()
let held=new Set(),drag=null,stick=null,joystick={x:0,z:0},last=0,stamp=0,lastCheck=0,frames=0,ratio=1,selection,lockWasActive=false,lockWanted=true
const reduced=()=>cfg.graphics==='Low'||cfg.graphics==='Auto'&&ratio<=.76
function persist(){try{localStorage.setItem(prefs,JSON.stringify(cfg))}catch{}}
function updateCover(){
 let save=account.save
 $('start').disabled=lobby.booting
 $('createID').hidden=lobby.booting||!!account.id
 $('cta').textContent=lobby.booting?'Loading…':account.id?'Play':'Sign in'
 $('saveline').textContent=account.id?'@'+account.id+(save?'   /   Day '+save.day+'   /   $'+save.cash:'')+'   /   '+account.status:'Sign in to sync your progress'
 if(running&&screenName==='pause'&&$('cloudState'))$('cloudState').textContent=account.status
 $('sound').innerHTML=icon(cfg.volume?'sound':'silent')
}
function resize(manual=false){
 syncView()
 if(!renderer)return
 if(manual===true)ratio=cfg.graphics==='Ultra'?min(devicePixelRatio,1.8):cfg.graphics==='Low'?.69:cfg.graphics==='High'?1:touch?.86:1
 let cap=Math.sqrt((cfg.graphics==='Ultra'?4600000:cfg.graphics==='Low'?990000:2400000)/(view.width*view.height))
 renderer.setPixelRatio(min(cap,ratio));renderer.setSize(view.width,view.height,false)
 camera.aspect=view.width/view.height;camera.updateProjectionMatrix();sizeHUD(view.width,view.height)
}
function lock(){
 if(touch||!lockWanted||!screen.requestPointerLock)return
 try{screen.requestPointerLock()?.catch(()=>{})}catch{}
}
function unlock(){
 if(document.pointerLockElement===screen)document.exitPointerLock?.()
}
function startBlast(owner,time=performance.now()){
 if(!running||paused||g.drive||g.seat||g.p.hp<=0)return
 if(g.p.held){action(g,'lift');return}
 beginCharge(g,owner,time)
}
function fire(owner,time=performance.now()){
 if(!running||paused){cancelCharge(g);return}
 finishCharge(g,owner,time,action)
}
function charging(){
 if(!g.charge)return
 const prev=g.p.charge||0
 g.p.charge=chargeAt(g,performance.now())
 if(g.p.charge>0&&!prev)sfx('charge')
 if(g.p.charge===1&&prev<1&&g.p.xp>=30)sfx('ready')
}
function clear(){
 cancelCharge(g);if(g)g.aimSkill=null;boosting=false;fingerButtons.clear()
 held.clear();drag=stick=null;joystick.x=joystick.z=0
 $('stick').firstElementChild.style.transform='none'
 document.querySelectorAll('#touch button').forEach(b=>b.classList.remove('down'))
}
function resume(doLock=true){
 if(!running||busy)return
 screenName='';$('menu').hidden=true;paused=false;clear();last=performance.now();lastCheck=last;frames=0
 soundOn(cfg.volume)
 if(doLock)lock()
 screen.focus({preventScroll:true})
}
function closePage(){
 if(!running){screenName='';$('menu').hidden=true;return}
 if(screenName==='pause'||screenName==='service'||screenName==='map'||screenName==='heroes'||screenName==='potions')resume()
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
async function launch(fresh=false,party=null,hero){
 if(!account.id||busy||running||lobby.booting)return
 busy=true;paused=false;screenName='';$('menu').hidden=true;$('loading').hidden=false
 if(touch)landscape(document,window.screen).then(()=>resize())
 soundOn(cfg.volume);sfx('lift');lock()
 try{
  if(!started){
   await waitFrame()
   setup(software);resize(true);makeSky();lighting(17.24,'Clear',2);let actor=makeBoy()
   $('loadtxt').textContent='Building Utropolis'
   await waitFrame();makeCity();makeMap()
   $('loadtxt').textContent='Bringing the city to life'
   await waitFrame();initLife();setupActors();setupFX()
   models[0]=await actor;started=true
  }
  if(models.length<heroes.length){
   $('loadtxt').textContent='Assembling the squad'
   const cast=await Promise.all(heroes.slice(1).map((_,i)=>makeBoy(i+1)))
   models.push(...cast)
  }
  if(g)clearStory(g)
  for(let m of models)m.root.visible=false
  g=startingState(cfg,notify,open,!fresh);g.touch=touch
  if(!party&&hero!=null)g.soloHero=hero
  g.hero=party?party.mine.hero:g.soloHero;boy=models[g.hero]
  const quick=$('quick')
  quick.innerHTML=icon(party?'flask':'switcher')+'<span>'+(party?'Potions':'Swap')+'</span>'
  quick.title=party?'Potions (B)':'Swap hero (X)'
  quick.setAttribute('aria-label',quick.title)
  $('hud').classList.toggle('duel',!!party?.battle)
  for(let id of ['map','mini']){
    $(id).title=party?.battle?'Battle scores (M)':'City map (M)'
    $(id).setAttribute('aria-label',$(id).title)
  }
  $('map').innerHTML=icon(party?.battle?'score':'map')
  if(party){
    party.attach(g,models,battleSpawn)
    if(party.battle)startBattle(g)
    else{
     travel(g,V(-6+4*g.hero,0,88+g.hero*2),0,78)
     squadWave(g);align(g)
    }
    g.hour=17.24;g.weather='Clear';g.weatherLock=true
  }
  else createRivals(g)
  if(fresh||!account.save||hero!=null)g.save()
  $('hud').classList.toggle('touch',touch);$('touch').hidden=!touch
  if(touch)touchBar()
  clear()
  $('loadtxt').textContent='Taking flight'
  render(.016)
  await waitFrame()
  $('cover').hidden=true;$('loading').hidden=true;$('hud').hidden=false
  running=true;busy=false;last=lastCheck=performance.now();frames=0
  if(party?.battle)notify(touch?'Face to target   /   Hold Blast to charge':'T to target   /   Hold J to charge   /   B for potions',3)
  else if(renderer.software)notify('Compatibility graphics   /   Enable WebGL 2 for full detail',4)
  else if(!touch&&!document.pointerLockElement)notify('Click to capture the mouse or drag to look around',4)
  else if(touch)notify('Drag to look. Hold Blast, then release.',4)
  else notify('T to face your objective   /   M for the map   /   P to pause',4)
  requestAnimationFrame(loop)
 }catch(e){if(party)lobby.leave();fail(e)}
}
function keys(){
 let h=(...k)=>k.some(a=>held.has(a))
 return {x:clamp(joystick.x+h('KeyD','ArrowRight')-h('KeyA','ArrowLeft'),-1,1),z:h('Gas','Reverse')?Number(h('Gas'))-Number(h('Reverse')):clamp(joystick.z+h('KeyW','ArrowUp')-h('KeyS','ArrowDown'),-1,1),
  boost:boosting||h('ShiftLeft','ShiftRight'),rise:h('Space'),down:h('KeyC','ControlLeft','ControlRight'),shield:h('mouse2','KeyQ'),jab:h('KeyK')}
}
function render(dt){
 charging()
 if(touch)refreshPad()
 follow(g,dt);lighting(g.hour,g.weather,dt,!!g.room)
 visibility(g.p.pos,reduced()?485:cfg.graphics==='Ultra'?1150:806,!!g.room)
 beginActors()
 boy.root.visible=g.p.hp>0&&!g.drive&&camera.position.distanceTo(g.p.pos.clone().add(V(0,1.16,0)))>.93
 boy.update(g.p,dt,g.t)
 if(g.party)g.party.frame(dt)
 else drawRivals(g,models,dt)
 showCharge(g,boy)
 if(!g.party?.battle)drawFleet(g)
 if(g.room)occupants(g)
 else{
  if(!g.party?.battle){drawLife(g);drawStory(g)}
  let p=g.p.pos,b=solidAt(p.x,p.z),y=b?b.h:.197
  if(g.p.hp>0&&!g.seat&&!g.drive&&p.y-y<7)shadow(p.x,y+.019,p.z,1.52,1.05)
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

  frames++
  if(now-lastCheck>3400&&cfg.graphics==='Auto'){
    let fps=frames*1000/(now-lastCheck),v=ratio
    if(fps<34)ratio=max(.61,ratio-.13)
    else if(fps>54)ratio=min(1.06,ratio+.064)
    if(abs(v-ratio)>.01)resize()
    frames=0;lastCheck=now
  }
 }else if(g.party?.battle)updateRoomMenu()
 requestAnimationFrame(loop)
}
// Keep battle scores and health current even while the local menu is open.
let menuStamp=''
function updateRoomMenu(){
 if(!g?.party?.battle||busy)return
 if(screenName==='pause'&&$('ranking')){
   if(menuStamp!==g.party.data.stamp){
     $('ranking').innerHTML=scoreboard(g.party)
     menuStamp=g.party.data.stamp
   }
 }else if(screenName==='potions'&&menuStamp!==g.p.hp){
   let feedback=$('brewNote')?.textContent||'',top=$('panel').scrollTop
   $('content').innerHTML=potions(g);$('brewNote').textContent=feedback
   $('panel').scrollTop=top;menuStamp=g.p.hp
 }
}
function press(code){
 if(code==='Escape'||code==='KeyP'){
   if(paused)closePage();else if(running)open('pause');else if(screenName)closePage()
   return
 }
 if(!running)return
 if((code==='KeyX'&&!g.party)||(code==='KeyB'&&g.party)){
   let id=g.party?'potions':'heroes'
   if(screenName===id)resume()
   else open(id)
   return
 }
 if(code==='KeyM'){
  if(screenName==='map'||screenName==='pause'&&g.party?.battle)resume()
  else if(!g.room)open('map')
  return
 }
 if(paused)return
 switch(code){
  case 'Flight':fly(g);break
  case 'KeyF':action(g,'extra');break
  case 'KeyE':interact(g);break
  case 'KeyG':action(g,'skill');break
  case 'KeyR':action(g,'uppercut');break
  case 'KeyK':action(g,'jab');break
  case 'KeyJ':startBlast('keyboard');break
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
 if(lobby.open)return
 if(!running&&!screenName&&!lobby.booting&&!busy&&e.code==='Enter'&&!e.repeat&&!e.target.closest('button')){lobby.show();return}
 if(e.target.closest('input,select')&&e.code!=='Escape')return
 if(running&&!paused&&['Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault()
 if(!e.repeat)press(e.code)
 if(running&&!paused)held.add(e.code)
})
addEventListener('keyup',e=>{held.delete(e.code);if(e.code==='KeyJ')fire('keyboard')})
addEventListener('blur',()=>{clear();if(running&&!paused)open('pause')})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&running){g.save();open('pause')}})
addEventListener('pagehide',e=>{if(running)g.save();if(!e.persisted&&lobby.party)lobby.leave()})
addEventListener('online',()=>flush())
addEventListener('resize',resize)
window.visualViewport?.addEventListener('resize',resize)
document.addEventListener('fullscreenchange',()=>requestAnimationFrame(()=>resize()))
window.screen?.orientation?.addEventListener?.('change',()=>requestAnimationFrame(()=>resize()))
document.addEventListener('pointerlockchange',()=>{
 let has=document.pointerLockElement===screen
 if(!has&&lockWasActive&&running&&!paused&&!busy)open('pause')
 lockWasActive=has
})
screen.addEventListener('webglcontextlost',e=>{e.preventDefault();if(running)g.save();fail(Error('WebGL context lost'))})
screen.addEventListener('contextmenu',e=>e.preventDefault())
screen.addEventListener('pointerdown',e=>{
 if(!running||paused)return
 if(e.pointerType==='touch'&&!touch){touch=g.touch=true;$('hud').classList.add('touch');$('touch').hidden=false;resize(true);touchBar()}
 const mouse=e.pointerType!=='touch'
 if(mouse&&e.button===2){held.add('mouse2');return}
 if(mouse&&e.button===0)startBlast('mouse'+e.pointerId,e.timeStamp)
 if(document.pointerLockElement!==screen){
   if(drag)return
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,travel:0}
   if(mouse&&!touch&&lockWanted)lock()
   try{screen.setPointerCapture(e.pointerId)}catch{}
 }
})
document.addEventListener('mousemove',e=>{
 if(document.pointerLockElement===screen&&running&&!paused)look(e.movementX,e.movementY,.00234)
})
screen.addEventListener('pointermove',e=>{
 if(running&&!paused&&drag?.id===e.pointerId&&!document.pointerLockElement){
   const [dx,dy]=movement(view,e.clientX-drag.x,e.clientY-drag.y)
   drag.travel+=hypot(dx,dy)
   if(drag.travel>6&&!lockWanted&&g.charge?.owner==='mouse'+e.pointerId)cancelCharge(g)
   look(dx,dy,touch?.0054:.0044);drag.x=e.clientX;drag.y=e.clientY
 }
})
addEventListener('pointerup',e=>{
 held.delete('mouse'+e.button)
 if(e.pointerType!=='touch'&&e.button===0)fire('mouse'+e.pointerId,e.timeStamp)
 if(drag?.id===e.pointerId)drag=null
})
addEventListener('pointercancel',e=>{
 if(drag?.id===e.pointerId)drag=null
 if(g?.charge?.owner==='mouse'+e.pointerId)cancelCharge(g)
 if(e.pointerType!=='touch')held.delete('mouse2')
})
document.addEventListener('mouseup',e=>{
 if(e.button===0&&String(g?.charge?.owner).startsWith('mouse'))fire(g.charge.owner,e.timeStamp)
 if(e.button===2)held.delete('mouse2')
})
screen.addEventListener('wheel',e=>{if(running&&!paused)g.p.zoom=clamp(g.p.zoom*Math.exp(.001*e.deltaY),.67,1.95)},{passive:true})
const mode=()=>g.seat?'aboard':g.drive?'taxi':g.room?'inside':'city'
function touchBar(){
 clear();barMode=mode()
 let left=barMode==='city'?[['ShiftLeft','Boost'],['Flight',g.p.fly?'Land':'Fly']]:barMode==='taxi'?[['ShiftLeft','Boost']]:[]
 let right=barMode==='city'?[['Space','Up'],['KeyC','Down'],['KeyG',heroOf(g).skill],['KeyF',heroOf(g).extra],['KeyQ','Shield'],['KeyR','Punch'],['KeyJ','Blast']]:
  barMode==='taxi'?[['KeyT','Face'],['Reverse','Reverse'],['Gas','Gas'],['Brake','Brake']]:barMode==='inside'?[['Exit','Exit'],['KeyG',heroOf(g).skill],['KeyK','Fight'],['KeyR','Punch'],['KeyJ','Blast']]:[['Exit','Leave']]
 if(g.party?.battle)left.push(['KeyT','Face'])
 $('touch').dataset.mode=barMode
 $('touchKeys').innerHTML=$('travelKeys').innerHTML=''
 buttonElements={}
 for(let [code,name] of [...left,...right]){
  const b=document.createElement('button'),key=code==='Brake'?'Space':code
  const cont=left.some(a=>a[0]===code)?$('travelKeys'):$('touchKeys')
  b.dataset.key=code;b.innerHTML=padIcon(code==='KeyG'?heroOf(g).skill:code==='KeyF'?heroOf(g).extra:code)+'<span>'+name+'</span>';b.setAttribute('aria-label',name)
  buttonElements[code]=b;cont.appendChild(b)
  if(code==='ShiftLeft')b.setAttribute('aria-pressed','false')
  let owner=null,px,py
  b.onpointerdown=e=>{
   e.preventDefault()
   if(!running||paused||owner!==null&&fingerButtons.has(owner))return
   if(code==='Exit'){if(g.seat)interact(g);else if(g.room)service(g,'exit');return}
   owner=e.pointerId;px=e.clientX;py=e.clientY
   fingerButtons.set(owner,key)
   try{b.setPointerCapture(owner)}catch{}
   if(code==='ShiftLeft'){boosting=!boosting;return}
   b.classList.add('down')
   if(code==='KeyJ')startBlast(owner,e.timeStamp)
   else if(code==='KeyF'||code==='KeyG')g.aimSkill={key,owner}
   else{press(key);held.add(key)}
  }
  b.onpointermove=e=>{
   if(!paused&&e.pointerId===owner&&(code==='KeyJ'&&g.charge?.owner===owner||g.aimSkill?.owner===owner)){
     const [dx,dy]=movement(view,e.clientX-px,e.clientY-py)
     look(dx,dy,.0041);px=e.clientX;py=e.clientY
   }
  }
  b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{
   if(e.pointerId!==owner)return
   const id=owner;owner=null
   if(!fingerButtons.delete(id))return
   if(code==='KeyJ'&&g.charge?.owner===id){
    if(e.type==='pointerup')fire(id,e.timeStamp)
    else cancelCharge(g)
   }
   if(g.aimSkill?.owner===id){
     g.aimSkill=null
     if(e.type==='pointerup'&&!paused&&running)press(key)
   }
   held.delete(key);b.classList.remove('down')
  }
 }
}
function refreshPad(){
 if(mode()!==barMode)touchBar()
 const boost=buttonElements.ShiftLeft
 if(boost){
   boost.classList.toggle('tired',!!g.p.exhausted&&!g.drive)
   boost.classList.toggle('latched',boosting)
   if(boost.getAttribute('aria-pressed')!==String(boosting))boost.setAttribute('aria-pressed',String(boosting))
 }
 const label=(id,text)=>{
   const b=buttonElements[id]
   if(b&&b.lastElementChild.textContent!==text){b.lastElementChild.textContent=text;b.setAttribute('aria-label',text)}
 }
 label('Flight',g.p.fly?'Land':'Fly')
 const extra=buttonElements.KeyF,hero=heroOf(g),back=g.p.anchor?.until>g.t
 const active=Math.ceil((g.p.reflectUntil||0)-g.t)
 const cooldown=Math.ceil((g.extraReady?.[g.hero]||0)-g.t)
 if(extra){
   extra.style.setProperty('--ink',hero.ink)
   extra.classList.toggle('recover',cooldown>0&&!back&&active<=0)
   extra.classList.toggle('reflecting',active>0)
   label('KeyF',active>0?'On '+active+'s':back?'Return':cooldown>0?cooldown+'s':hero.extra)
 }
 const waiting=Math.ceil((g.skillReady?.[g.hero]||0)-g.t)
 const special=buttonElements.KeyG
 if(special){
   special.style.setProperty('--ink',heroOf(g).ink)
   special.classList.toggle('recover',waiting>0&&!g.p.held)
 }
 label('KeyG',g.p.held?'Throw':waiting>0?waiting+'s':heroOf(g).skill)
 const blast=buttonElements.KeyJ
 if(blast){
  const fraction=g.p.charge||0
  const arc=Math.round(fraction*360)+'deg'
  if(blast.style.getPropertyValue('--charge')!==arc)blast.style.setProperty('--charge',arc)
  blast.classList.toggle('ready',fraction===1&&g.p.xp>=30)
  label('KeyJ',g.p.held?'Throw':fraction===1?(g.p.xp>=30?'Fire!':'Low'):fraction>0?Math.floor(fraction*100)+'%':'Blast')
 }
}
const stickMove=e=>{
 if(e.pointerId!==stick)return
 const [u,v]=pointAt(view,$('stick').getBoundingClientRect(),e)
 let x=u-.5,z=.5-v,f=max(.34,hypot(x,z))
 joystick.x=x/f;joystick.z=z/f
 $('stick').firstElementChild.style.transform='translate('+x/f*$('stick').offsetWidth*.29+'px,'+(-z/f*$('stick').offsetHeight*.29)+'px)'
}
$('stick').onpointerdown=e=>{if(stick!==null)return;e.preventDefault();stick=e.pointerId;$('stick').setPointerCapture(stick);stickMove(e)}
$('stick').onpointermove=stickMove
$('stick').onpointerup=$('stick').onlostpointercapture=$('stick').onpointercancel=e=>{if(e.pointerId!==stick)return;stick=null;joystick.x=joystick.z=0;$('stick').firstElementChild.style.transform='none'}
const button=(id,name,desc='',symbol='arrow')=>'<button class="option" data-action="'+id+'">'+icon(symbol)+name+'<span>'+desc+'</span></button>'
const plain=(id,name,on=false)=>'<button class="opt '+(on?'on':'')+'" data-action="'+id+'">'+name+'</button>'
const primary=(id,name)=>'<button class="primary" data-action="'+id+'">'+name+icon('arrow')+'</button>'
const row=(a,b)=>'<div class="row"><span>'+a+'</span>'+b+'</div>'
const info='At 16, Kai learns to move objects with his mind. In Utropolis a police call can turn into a getaway job. What you do changes who comes after you.'
function controls(){
 let a=[['Move','W A S D'],['Look / zoom','Mouse / wheel'],['Fly / rise','Space'],['Descend / land','Hold C'],['Boost in view direction','Shift + W'],['Face objective','T'],['Ride, leave or use','E'],['Taxi drive / steer','W S / A D'],['Taxi brake','Space']]
 let b=[['Blast or hold to charge','Click / J'],['Shield (hold)','Right click / Q'],['Hero ability','G'],['Second power','F'],['Hand combat','K'],['Wall punch','R'],['Help police / crew','1 / 2'],['Map / pause','M / P'],['Free cursor','V'],['Solo hero / potions','X / B']]
 if(touch){
   a=[['Move','Left stick'],['Look around','Drag view'],['Fly / Land','Below Boost'],['Rise / descend','Up / Down'],['Toggle speed','Boost'],['Face target','Tap mission'],['Use or ride','Tap prompt'],['Map','Tap radar'],['Taxi pedals','Gas / Reverse / Brake']]
   b=[['Quick shot','Tap Blast'],['Charged blast','Hold + release'],['Protect yourself','Hold Shield'],['Hero ability','Next to Up'],['Second power','Below hero ability'],['Fight indoors','Fight'],['Heavy punch','Punch'],['Choose side','Police / Crew'],['Menu','Pause']]
 }
 let table=rows=>rows.map(([a,b])=>row(a,'<kbd>'+b+'</kbd>')).join('')
 return '<p>'+info+'</p>'+(touch?'<p>Move with the left stick. Drag the city view to turn and tap the mission panel to face your target. Tap Boost to toggle fast movement. Hold Blast or either power button, drag to aim and release to cast. Tap the radar to travel.</p>':'')+
 '<div class="cols"><div><h3>Movement</h3>'+table(a)+'</div><div><h3>Powers & choices</h3>'+table(b)+'</div></div>'+
 '<h3>Sky rift · Solo invasion</h3><p>Open Pause and choose Alien invasion to fly to the rift. Three waves of winged hunters, bombers, leaping stalkers and giant Crown beasts attack the city. The three rival heroes fight each other and the aliens. Attack a rival and they can fight back. Red beams mark laser and rocket paths. Move, take cover or use Shield. Tap the mission panel or press T to face a visible enemy. Clear all three waves to earn $640.</p>'+
 '<h3>Solo rivals</h3><p>Rivals can chase, dodge, raise shields and retreat behind buildings. During recovery they may blend in as pedestrians and disappear from radar. Walk with powers off to stay hidden yourself. Your status appears beside the weather. Downed rivals return after 13 seconds.</p>'+
 '<h3>Charged blasts</h3><p>Aim ahead of a moving target. Every Blast travels straight after release, so moving, flying or ducking behind a wall can make it miss. Tap Blast for a quick shot. Hold for 1.25 seconds and release a slower projectile that reaches 240 metres in solo and co-op, or 130 metres in Battle. Every impact explodes, even on the ground or a wall. The blast radius grows from 5 to 12 metres. Damage falls with distance. Get behind a solid wall to take cover.</p><h3>Shields</h3><p>Hold Shield to absorb 75% of a hit. Aegis blocks 100% and sends the damage back to the attacker once. His Reflect power also protects him while he attacks.</p>'+
 '<h3>Hero abilities</h3><p>Use G for the first ability and F for the second. On mobile, tap Fly below Boost to take off. Tap Land to descend, or tap Fly again to hover. The second power sits directly below Lift, Nova, Dash, Tide or Prison. Hold Up or Down to change altitude.</p><p>Both powers auto-lock on a valid enemy when you cast. Aim near the enemy you want. Hold either button on mobile and drag to move the brackets. A moving enemy cannot dodge the lock. Walls, disguise and spawn protection prevent it. Range is 95 m, or 46 m for Lift. Shields still reduce damage and resist grabs and imprisonment.</p>'+
 heroes.map(h=>'<p><strong style="color:'+h.ink+'">'+h.name+' · '+h.ball+'</strong><br><b>'+h.skill+'</b> '+h.ability+'<br><b>'+h.extra+' · '+h.cost+' XP</b> '+h.detail+'</p>').join('')+
 '<h3>Hero switching and potions</h3><p>Choose Swap hero in solo or press X in flight. Your location, money and stats stay with you. Use your cash in either multiplayer mode. Tap Potions or press B to buy an instant refill or boost your maximum until you leave the room.</p>'+
 '<h3>Battle rooms</h3><p>Select Battle to fight up to three friends. Tap Face or press T to turn toward the nearest rival. Use Blast or Punch. Press K on a keyboard for a quick strike. Hold Shield to reduce damage and lower it to attack. After a knockout you respawn in four seconds with three seconds of protection. Tap the radar or press M to see scores. Menus leave you exposed.</p>'+
 '<h3>Squad flight</h3><p>Sign in with your own player ID. Create a room and share its code, or enter a friend’s code. Each hero fills one place. Choose a hero and fly in. In Co-op, work together to defeat the three alien ships and the meteor. Switch devices after Save &amp; exit to load your progress. City jobs, traffic and property damage are individual.</p>'+
 '<h3>Flights over Utropolis</h3><p>Open the map, choose Helicopter or Airplane, then select Ride now. You can also fly within 19 metres and use the Ride prompt. Look around from your seat. Use Leave or press E to hover beside the aircraft.</p>'+
 '<h3>XP and stamina</h3><p>Normal flight and hovering are free. Boost and physical attacks spend stamina. A power punch spends both stamina and XP. Blast, Shield and hero abilities use XP. Rest between moves to recover. Completing a job also earns XP.</p>'+
 '<h3>Driving a taxi</h3><p>Choose Taxi shift on the map, travel there and use Drive taxi. Hold Gas and steer with the stick, or use W/S to drive and A/D to turn. Stop in each yellow ring using Brake or Space. Use Reverse to back up. End taxi shift leaves the car.</p>'+
 '<h3>Wanted level</h3><p>Police pursue you from one star. A low reputation alone will never make them fire. Go 20 seconds without a new crime to lose a star. The countdown runs during play, including taxi trips.</p>'+
 '<h3>First dispatch</h3><p>Face the orange marker, then boost toward it. Land nearby and pick a side. Police wear blue. The crew wears red. Look up for the jetpack runner. Tap Blast for a quick shot. Hold for 1.25 seconds and release for a full sphere that costs 30 XP. On desktop, hold the left mouse button or J. The moving line shows the path and distance while you aim. A glowing trail follows each shot.</p>'+
 '<p>As Kai, aim at a rival hero, person, crate or passing car within 46 metres, or an aircraft within 92 metres. Use Lift once to hold and again to throw. A lift costs 12 XP in the city, 16 in Battle or 24 for aircraft, plus XP while holding. Harming a civilian lowers your reputation and attracts police.</p>'+
 '<p>Repeated blasts, heavy punches and thrown objects can damage buildings. Watch for flames, smoke and falling debris. Rain slows fires. A collapsed service building closes while it is rebuilt.</p>'+
 '<p>Walk to a marked entrance or a parked taxi to interact. Inside, use the counter to buy food, sleep or bank your cash. Rest falls over time. Meals restore health and stamina. If you collapse, you lose up to $30 from your wallet.</p>'+
 '<p class="muted">The game saves your location, time, money, reputation, needs and completed jobs to your player ID. Unfinished trips and emergencies restart when you reload.</p>'+primary('close','Got it')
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
 let group=g.party
 return '<div class="saveTag">@'+account.id+' &nbsp; / &nbsp; <span id="cloudState">'+account.status+'</span></div>'+
 (group?'<div class="invite"><span>Room</span><b>'+group.code+'</b><span>'+group.playing+' / 4</span></div>'+
 (group.battle?'<div id="ranking">'+scoreboard(group)+'</div>':'<p>'+group.data.members.map(m=>heroes[m.hero].name+' · '+m.id).join(' &nbsp; / &nbsp; ')+'</p>')+
 '<p class="muted">'+(group.battle?'The fight continues in menus. Players rank by knockouts, then fewest outs.':'Squad time continues while the menu is open.')+'</p>':'')+
 '<p>Day '+g.day+'  /  '+clock(g.hour)+'  /  '+g.weather+'  /  '+(g.room?.name||district(g.p.pos))+'</p>'+
 primary('resume','Resume')+
 (!group&&!g.drive&&!g.room&&!g.seat&&(!g.event||g.event.invasion)?button(g.event?'front':'event-alien',g.event?'Return to invasion':'Alien invasion',g.event?'Fly to battle':'3 waves · $640','rift'):'')+
 (group?button('potions','Potions','$'+g.cash+' · B','flask'):button('heroes','Swap hero',heroOf(g).name+' · X','switcher'))+
 (group?.battle?'':g.room?button('service',g.room.name,'Services','home'):button('map','City map','M','map'))+
 button('controls','Controls','H','controls')+button('settings','Settings','Weather & graphics','settings')+button('title',account.conflict?'Load newer save':group?'Save & leave room':'Save & exit','Title screen','save')+
 '<p class="muted">'+g.cases+' cases closed &nbsp; · &nbsp; '+g.fares+' fares &nbsp; · &nbsp; '+g.saves+' emergencies stopped</p>'
}
function services(){
 let id=g.room.id
 return '<p>Wallet $'+g.cash+' &nbsp; · &nbsp; Bank $'+g.bank+' &nbsp; · &nbsp; Rest '+Math.ceil(g.p.sleep)+'%</p><div id="feedback"></div>'+
 (id==='shop'?button('buy-meal','Hot meal','$12  ·  +25 HP · +45 stamina')+button('buy-snack','Snack','$4  ·  +5 HP · +20 stamina')+button('buy-water','Water','Free · +8 stamina'):
 id==='rest'?button('buy-sleep','Sleep for 8 hours','Free  ·  Full health'):
 id==='fuel'?button('buy-drink','Energy drink','$5  ·  +35 rest')+button('buy-taxi','Start taxi shift','Paid work'):
 button('buy-deposit','Deposit cash','Up to $50')+button('buy-withdraw','Withdraw cash','Up to $50'))+
 button('buy-exit','Return to street','','home')+primary('resume','Stay inside')
}
function mapPage(){
 let a=g.incident,q=g.event,cab=taxiHere(g.p.pos)
 const flights=['heli','plane'].map(kind=>nearestAir(g,kind)).filter(Boolean).map(o=>[o.type,o.name,o.pos])
 let list=[...(a?[['crime',a.title,a.pos]]:[]),['taxi','Taxi shift',cab.pos],...flights,...places.map(x=>[x.id,x.title+(x.closed?' · Closed':''),x.door])]
 if(g.ghost)list.push(['ghost','Park spirit',ghostSite])
 if(q&&q.targets.some(x=>x.hp>0))list.unshift(['event',q.invasion?'Sky rift':q.type==='meteor'?'Meteor':'Alien craft',q.targets.find(x=>x.hp>0).pos])
 if(!list.some(a=>a[0]===selection))selection=list[0][0]
 let cur=list.find(k=>k[0]===selection),air=flights.some(k=>k[0]===selection)
 let html='<div id="mapWrap"><div><canvas id="cityMap" aria-label="Map of Utropolis" width="790" height="790"></canvas><p class="muted">White arrow · You &nbsp; / &nbsp; Orange · Dispatch &nbsp; / &nbsp; Mint · Services &nbsp; / &nbsp; H · Helicopter &nbsp; / &nbsp; P · Plane</p></div>'+
 '<div><div id="destinations">'+list.map(([id,name,pos])=>plain('dest-'+id,name+'<small>'+Math.round(g.p.pos.distanceTo(pos))+' m</small>',id===selection)).join('')+'</div>'+
 (g.drive?'<p>End your shift to use fast travel. Your fare is marked in yellow.</p>':'<div class="mapTools"><button class="plain" data-action="pin">'+(air?'Track aircraft':'Set waypoint')+'</button><button class="plain on" id="travel" data-action="travel">'+(air?'Ride now':'Travel now')+' '+icon('arrow')+'</button></div>')+
 (g.waypoint?'<div class="btns">'+plain('remove','Clear waypoint')+'</div>':'')+
 (g.party?'<h3>Squad</h3><p class="muted">Alien and meteor waves run automatically. Your teammates appear in their hero colours.</p>':'<h3>Rare encounters</h3><p class="muted">Events occur during play. Start one now to try it.</p>'+
 (g.event?'<p>Emergency active. Finish it to start another.</p>':g.drive?'<p>Available after this trip.</p>':'<div class="btns">'+plain('event-meteor','Meteor')+plain('event-alien','Alien invasion')+plain('event-ghost','Ghost')+'</div>'))+'</div></div>'+primary('resume','Back to city')
 $('content').innerHTML=html;drawMap(g,true,g.drive?g.ride.dest:cur[2])
 $('cityMap').onclick=e=>{
  const [u,v]=pointAt(view,e.target.getBoundingClientRect(),e)
  let x=(u-.5)*1670,z=(v-.5)*1670
  let nearest=list.sort((a,b)=>hypot(a[2].x-x,a[2].z-z)-hypot(b[2].x-x,b[2].z-z))[0]
  selection=nearest[0];mapPage()
 }
}
function open(name){
 if(busy)return
 if(name==='map'&&g?.party?.battle)name='pause'
 if((name==='potions'&&!g?.party)||(name==='heroes'&&g?.party))return
 if(g?.party?.battle&&g.p.guard){g.p.guard=false;g.party.guardChanged()}
 if(name==='map'&&g?.room)name='service'
 if(running){paused=true;unlock();clear();quiet()}
 screenName=name
 $('menu').hidden=false;$('panel').className=name==='controls'?'big':name==='map'?'mapview':''
 $('panel').scrollTop=0
 $('heading').textContent=({settings:'Settings',heroes:'Swap hero',potions:'Potions',pause:g?.party?.battle?'Battle scores':g?.party?'Squad menu':'Paused',controls:'How to play',map:'Utropolis',service:g?.room?.name,new:'Start over?'})[name]
 $('overline').textContent=name==='map'?'City map':name==='service'?'City services':'Updraft'
 menuStamp=''
 if(name==='heroes')$('content').innerHTML=heroPicker(g.hero,true)
 else if(name==='potions')$('content').innerHTML=potions(g)
 else if(name==='map'){selection=g.event?'event':g.incident?'crime':'taxi';mapPage()}
 else $('content').innerHTML=name==='settings'?settings():name==='controls'?controls():name==='pause'?pause():name==='service'?services():'<p>Starting a new game replaces your cloud progress.</p>'+button('fresh','New game')+primary('close','Keep my save')
}
$('content').oninput=e=>{
 let t=e.target,k=t.dataset.setting
 if(!k)return
 cfg[k]=t.type==='checkbox'?t.checked:t.type==='range'?+t.value:t.value
 if(k==='graphics')resize(true)
 if(k==='volume'){soundOn(cfg.volume);sfx('click')}
 persist();updateCover()
}
$('content').onclick=async e=>{
 let full=e.target.closest('button')?.dataset.action
 if(!full||busy)return
 let [id,name,kind]=full.split('-')
 if(id==='swap'&&screenName==='heroes'&&!g.party&&/^[0-4]$/.test(name)){
   if(g.p.captor||g.p.toss||g.p.prisonUntil>g.t){notify('Break free before swapping',1.2);resume();return}
   if(g.p.held&&Number(name)!==g.hero){resetObject(g.p.held);g.p.held=null;g.airFocus=null}
   for(const model of models)model.root.visible=false
   swapRival(g,Number(name))
   g.hero=g.soloHero=Number(name);boy=models[g.hero]
   if(touch)touchBar()
   g.blastTrail=null;g.p.swing=0
   g.save();resume();sfx('lift')
   notify(heroOf(g).name+'   /   '+heroOf(g).blast,2)
   return
 }
 if(id==='drink'&&screenName==='potions'&&g.party){
   busy=true
   let message,top=$('panel').scrollTop
   $('brewNote').textContent='Using potion…'
   try{message=await drink(g,name,kind)}catch(err){message=err.message}
   finally{busy=false}
   $('content').innerHTML=potions(g)
   $('brewNote').textContent=message
   $('panel').scrollTop=top
   return
 }
 if(id==='resume')resume()
 else if(id==='close')closePage()
 else if(id==='title'){
  if(busy)return
  busy=true
  $('overline').textContent='Saving…'
  if(!account.conflict)g.save()
  const done=await flush()
  if(!done&&!account.conflict){busy=false;$('overline').textContent='Offline · Reconnect and retry';return}
  if(account.conflict&&!confirm('Another device saved a newer game. Discard this tab’s changes and load it?')){busy=false;return}
  if(g.party)await lobby.leave()
  busy=false
  if(account.conflict){location.reload();return}
  if(g.room)service(g,'exit')
  if(touch){try{window.screen?.orientation?.unlock?.()}catch{}}
  running=false;paused=false;screenName='';$('menu').hidden=true;$('hud').hidden=true;$('cover').hidden=false
  $('injury').style.opacity=0;updateCover();quiet()
 }else if(id==='fresh')launch(true)
 else if(id==='dest'){selection=name;mapPage()}
 else if(id==='travel'||id==='pin'){if(g.seat&&id==='pin')interact(g);route(g,selection,id==='travel');resume()}
 else if(id==='remove'){g.waypoint=null;resume()}
 else if(id==='front'&&g.event?.invasion){route(g,'event',true);resume()}
 else if(id==='event'&&!g.party&&!g.event){startEvent(g,name);if(name==='ghost')route(g,'ghost',true);else route(g,'event',true);if(!g.event?.invasion)align(g);resume()}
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
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(touch)await landscape(document,window.screen);else await document.documentElement.requestFullscreen()}catch{$('full').title='Fullscreen is unavailable in this browser'}}
if(!document.fullscreenEnabled)$('full').hidden=true
$('createID').onclick=()=>{if(!busy&&!running&&!lobby.booting&&!account.id)lobby.create()}
$('start').onclick=()=>{if(!busy&&!running&&!lobby.booting)lobby.show()}
$('pause').onclick=()=>open('pause')
$('quick').onclick=()=>open(g.party?'potions':'heroes')
$('map').onclick=$('mini').onclick=()=>open('map')
$('use').onclick=()=>interact(g)
$('objective').onclick=e=>{if(!e.target.closest('button'))align(g)}
$('police').onclick=()=>join(g,'police');$('crew').onclick=()=>join(g,'criminal')
for(let b of document.querySelectorAll('[data-page]'))b.onclick=()=>open(b.dataset.page)
$('touch').addEventListener('contextmenu',e=>e.preventDefault())
// Scroll menus along the landscape Y axis even in portrait-only webviews.
let pan=null
$('panel').addEventListener('touchstart',e=>{
 pan=view.rotated&&e.touches.length===1&&!e.target.closest('input,select,canvas')?{x:e.touches[0].clientX,top:$('panel').scrollTop}:null
},{passive:true})
$('panel').addEventListener('touchmove',e=>{
 if(!pan||e.touches.length!==1||!view.rotated)return
 let dy=e.touches[0].clientX-pan.x
 if(Math.abs(dy)>5||pan.active){
   pan.active=true;e.preventDefault();$('panel').scrollTop=pan.top+dy
 }
},{passive:false})
initHUD();updateCover()
lobby.landscape=()=>{if(touch)landscape(document,window.screen).then(()=>resize())}
setupLobby(launch,updateCover)
