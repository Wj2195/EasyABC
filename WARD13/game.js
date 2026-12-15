import {Room,nickname,label,colors,cleanKey,validKey} from './room.js?v=5.0'
import {Hospital,Visitor} from './party.js?v=5.0'
import {Companions} from './companions.js?v=5.0'
import {assets,Lens} from './film.js?v=4.6'
import {dress} from './ward.js?v=4.6'
import {figure} from './monsters.js?v=5.0'
import {Run,fresh,goal,restore,modes} from './hauntings.js?v=5.0'
import {zone,clamp,dist,damp,clear} from './plan.js?v=4.5'
import {Sound} from './audio.js?v=4.5'

const $=id=>document.getElementById(id)
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>'
const touch=matchMedia('(pointer: coarse)').matches||navigator.maxTouchPoints>0&&!matchMedia('(pointer: fine)').matches
// The CSS stage rotates clockwise when the browser stays in portrait.
// Invert that rotation for finger motion. DOM buttons already hit-test in CSS.
const portrait=()=>touch&&innerHeight>innerWidth
const axes=(dx,dy)=>portrait()?[dy,-dx]:[dx,dy]
let locking=false
async function landscape(expand=false){
 if(!touch||locking)return
 locking=true
 const orientation=window.screen?.orientation
 try{
   if(expand&&document.fullscreenEnabled&&!document.fullscreenElement){
     try{await document.documentElement.requestFullscreen({navigationUI:'hide'})}catch{}
   }
   await orientation?.lock?.('landscape')
 }catch{/* The stage remains in landscape even without native locking. */}
 finally{locking=false}
}
const canvas=$('game'),content=$('content'),overlay=$('overlay')
const saveKey='ward13.mercy.1',prefKey='ward13.preferences'
const get=key=>{try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
const put=(key,obj)=>{try{localStorage.setItem(key,JSON.stringify(obj));return true}catch{return false}}
const pref=Object.assign({quality:touch?'Balanced':'Ultra',volume:76,look:50,captions:true,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,steady:false},get(prefKey)||{})
const sound=new Sound(pref)
const bank=assets().then(data=>({data})).catch(error=>({error}))
let saved=restore(get(saveKey)??get('ward13.save')),status='title',screen='',run,lens,world,actor,phantom
let pendingCheckpoint=false,busy=false,keys={},stick={x:0,z:0},stickId=null,drag=null,sprint=false,duck=false,holding=false
let previous=performance.now(),count=0,fpsTime=0,nextLevel,escapeTime=0,fps=0
let idleFrames=0,idleTime=0,menuRate=0,gameRate=0
let wantLock=false,activePanel=null,timers={},lastSave=0
const {sin,cos,PI,abs}=Math
function rateLabel(){
 const samples=[]
 if(menuRate)samples.push('Menu '+menuRate+' FPS')
 if(gameRate)samples.push('Last play '+gameRate+' FPS')
 const el=$('rateInfo')
 if(el)setText('rateInfo',samples.join('   /   '))
}
const difficulty={Story:'Explore at your own pace. Hunters are slower and less likely to notice you.',Survival:'Listen for footsteps. Sprinting will draw attention, and light can give you away.',Nightmare:'Hunters move faster, hear farther and can catch you in two strikes.'}
const savePrefs=()=>put(prefKey,pref)
function setText(id,value){if($(id).textContent!==value)$(id).textContent=value}
function delayedText(id,value,sec=3){
 clearTimeout(timers[id]);setText(id,value)
 timers[id]=setTimeout(()=>setText(id,''),sec*1000)
}
function displayTitle(){
 $('continue').hidden=!saved
 $('continue').classList.toggle('primary',!!saved)
 $('newGame').classList.toggle('primary',!saved)
 const mute=pref.volume===0
 $('muteBtn').innerHTML=icon(mute?'mute':'sound');$('muteBtn').title=mute?'Unmute game sounds':'Mute game sounds'
 $('muteBtn').setAttribute('aria-label',$('muteBtn').title)
 $('full').hidden=!document.fullscreenEnabled
}
function release(){
 wantLock=false
 if(document.pointerLockElement)document.exitPointerLock()
}
function take(){
 if(touch||!canvas.requestPointerLock||document.pointerLockElement)return
 wantLock=true
 try{canvas.requestPointerLock()?.catch(()=>{wantLock=false})}catch{wantLock=false}
}
function resetInput(){
 keys={};stick={x:0,z:0};drag=null;stickId=null;holding=false;duck=false;sprint=false
 $('stick').firstElementChild.style.transform=''
 document.querySelectorAll('#pad .on').forEach(b=>b.classList.remove('on'))
}
function closePanel(){
 overlay.hidden=true;screen='';activePanel=null;setText('feedback','')
}
function resume(){
 closePanel()
 if(!run||status==='title')return
 status='active';$('hud').hidden=false;previous=performance.now()
 resetInput();canvas.focus();take();sound.unlock();sound.enable(true)
}
function back(){
 if(['lost','won','teamEnd'].includes(screen))return
 if(['connecting','lobby'].includes(screen)){leave();multiplayer();return}
 if(activePanel==='pause')pause()
 else if(activePanel==='title')closePanel()
 else resume()
}
function title(){
 leave()
 status='title';run=null;closePanel();release();resetInput();sound.silence()
 if(world){world.dispose();world=null}
 $('hud').hidden=true;$('menu').hidden=false;$('loading').hidden=true
 setText('message','');setText('subtitles','');displayTitle()
}
function save(manual=false){
 if(room)return
 if(!run?.safe){if(manual)setText('feedback','Get out of danger before saving.');return}
 const ok=put(saveKey,run.s)
 if(ok){saved=restore(run.s);lastSave=performance.now();pendingCheckpoint=false}
 if(manual)setText('feedback',ok?'Checkpoint saved on this device.':'Storage unavailable. Export your save instead.')
 if(!ok&&!manual)delayedText('message','Storage unavailable. Export your save from Pause.',4)
}
function button(id,text,primary=false){
 return '<button id="'+id+'" class="'+(primary?'primary':'action')+'">'+text+(primary?icon('forward'):'')+'</button>'
}
const options=(list,value)=>list.map(x=>'<option'+(x===value?' selected':'')+'>'+x+'</option>').join('')
const select=(id,title,values,value)=>'<div class="line"><label for="'+id+'">'+title+'</label><select id="'+id+'">'+options(values,value)+'</select></div>'
function modal(id,tag,head,html,parent=null,locked=false){
 if(status==='active')sound.enable(false)
 if(status!=='title')status='paused'
 resetInput();release();screen=id;activePanel=parent
 $('hud').hidden=true;overlay.hidden=false;$('closeBtn').hidden=locked
 $('panelTag').textContent=tag;$('heading').textContent=head;content.innerHTML=html
 setText('feedback','');$('panel').scrollTop=0
 const first=content.querySelector('select,button:not(:disabled),input')
 if(!touch||id!=='multi')first?.focus({preventScroll:true})
}
let room=null,party=null,lastRoster='',loadTicket=0
const showKey=k=>k.slice(0,4)+'-'+k.slice(4)
function leave(){
 loadTicket++;busy=false;room?.close();room=party=null;lastRoster=''
 $('squad').hidden=true;$('markers').innerHTML='';nextLevel=null
}
function multiplayer(error='',key='',name=''){
 modal('multi','Online co-op   /   2–4 players','Play together',
  '<div class="roomForm"><label class="alias">Name <small>Optional</small><input maxlength="14" id="nickname" autocomplete="off" placeholder="Patient"></label>'+
  '<div class="roomChoice">'+button('createRoom','Create room',true)+'<span>or join</span></div>'+
  '<div class="joinLine"><input id="roomCode" aria-label="Room key" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" maxlength="12" placeholder="ROOM KEY">'+button('joinRoom','Join room')+'</div></div>'+
  '<p class="aside">No account needed. Share your key only with friends. The host keeps the game open. Rooms use a direct connection when available.</p>','title')
 $('roomCode').value=key;$('nickname').value=name
 if(error)setText('feedback',error)
 $('roomCode').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();connect(false)}}
 $('createRoom').onclick=()=>connect(true)
 $('joinRoom').onclick=()=>connect(false)
}
function connect(host){
 if(room)return
 const key=cleanKey($('roomCode').value),name=nickname($('nickname').value)
 if(!host&&!validKey(key)){setText('feedback','Enter the eight characters of your friend’s room key.');return}
 sound.unlock()
 const link=room=new Room({host,key,name,event:(...args)=>{if(room===link)return online(...args)}})
 modal('connecting','Online co-op',host?'Creating room':'Joining room',
   '<div class="loader"><b></b></div><p class="aside" id="joining">'+(host?'Connecting to the ward…':'Looking for the host…')+'</p><div class="row">'+button('cancelRoom','Cancel')+'</div>','title')
 $('cancelRoom').onclick=back
 link.open().catch(()=>link.end('Could not connect. Check your internet connection and try again.'))
}
function roomCode(){
 return '<div class="keyRow"><div><span class="caps">Room key</span><strong>'+showKey(room.key)+'</strong></div>'+button('copyKey','Copy key')+'</div>'
}
function copyKey(){
 const code=room.key,btn=$('copyKey')
 navigator.clipboard?.writeText(code).then(()=>{btn.textContent='Copied';setTimeout(()=>btn.textContent='Copy key',1900)}).catch(()=>setText('feedback','Select the key above to copy it.'))
 if(!navigator.clipboard)setText('feedback','Select the key above to copy it.')
}
function lobby(){
 if(screen!=='lobby'){
   modal('lobby','Online co-op   /   Saint Mercy','Waiting room',roomCode()+
     '<div id="players" class="patients"></div><div id="roomState" class="caps" aria-live="polite"></div>'+
     (room.host?select('roomMode','Difficulty',modes,room.mode):'')+
     '<div class="row">'+button('leaveRoom',room.host?'Close room':'Leave room')+(room.host?button('startRoom','Start together',true):'')+'</div>'+
     '<p class="aside">Share health and objectives. Supplies are personal. Taking the stairs moves everyone. Co-op leaves solo saves untouched.</p>','title')
   $('copyKey').onclick=copyKey
   $('leaveRoom').onclick=back
   if(room.host){
     $('roomMode').onchange=()=>{room.mode=$('roomMode').value;room.roster()}
     $('startRoom').onclick=()=>room.start()
   }
 }
 $('players').innerHTML=[1,2,3,4].map(slot=>{
   const m=room.members.find(p=>p.slot===slot)
   return '<div class="seat'+(m?'':' vacant')+'" style="--slot:'+colors[slot-1]+'"><b>0'+slot+'</b><span>'+(m?label(m):'Open')+'</span><small>'+(m?(m.slot===1?'HOST':'')+(m.id===room.id?' YOU':''):'')+'</small></div>'
 }).join('')
 const n=room.members.length
 setText('roomState',!room.connected?'Reconnecting…':n+' / 4   ·   '+(room.host?(n<2?'Waiting for a friend':'Ready to start'):room.mode+'   ·   Waiting for host'))
 if(room.host)$('startRoom').disabled=n<2||!room.connected
}
function online(type,a,b){
 switch(type){
 case 'network':if(screen==='lobby')lobby();break
 case 'list':{
   if(!room.playing){lobby();break}
   const before=lastRoster;lastRoster=room.members.map(p=>p.id).join()
   party?.syncMembers?.()
   if(before&&before!==lastRoster&&status==='active')delayedText('message',room.members.length+' / 4 players in the ward',2)
   break
 }
 case 'start':
   lastRoster=room.members.map(p=>p.id).join()
   start(fresh(room.mode),false)
   break
 case 'snapshot':if(party?.state&&room.host)return party.state();break
 case 'state':if(party&&!room.host)party.state(a);break
 case 'input':party?.input?.(a,b);break
 case 'commands':return party?.commands?.()
 case 'end':{
   const key=room.key,name=room.name
   if(party?.result){leave();return}
   title();multiplayer(a,showKey(key),name)
   break
 }
 }
}
function teamMenu(){
 modal('pause','Co-op   /   '+room.members.length+' patients','Team menu',
   roomCode()+'<p class="aside">The game continues while this menu is open. '+(room.host?'Closing your room ends the session for everyone.':'The host must stay connected.')+'</p>'+
   '<div class="row">'+button('resume','Resume',true)+button('bagBtn','Inventory')+button('mapBtn','Map')+'</div>'+
   '<div class="row">'+button('optBtn','Settings')+button('howBtn','Controls')+button('quit',room.host?'Close room':'Leave room')+'</div>')
 $('copyKey').onclick=copyKey;$('resume').onclick=resume
 $('mapBtn').onclick=()=>map('pause');$('bagBtn').onclick=()=>bag('pause')
 $('optBtn').onclick=()=>settings('pause');$('howBtn').onclick=()=>instructions('pause')
 $('quit').onclick=()=>{
   if(!room.host){title();return}
   modal('leave','Online co-op','End this room?','<p>Everyone will return to the menu. This run cannot be resumed.</p><div class="row">'+button('stay','Keep playing',true)+button('closeRoom','Close room')+'</div>','pause')
   $('stay').onclick=resume;$('closeRoom').onclick=title
 }
}
function teamEnd(result){
 const win=result==='won',s=run.s
 modal('teamEnd','Saint Mercy   /   '+room.mode,win?'You escaped together':'The ward took you',
   '<p>'+room.members.length+' players   ·   '+Math.floor(s.seconds/60)+' min '+Math.floor(s.seconds%60)+' sec   ·   '+s.captures+' captures   ·   '+s.records.length+' / 3 files</p>'+
   '<p>'+(win?(s.records.length===3?'The last case file reveals the nurse’s identity. The team leaves with the truth.':'The ambulance doors open and your team makes it out into the rain.'):'Your team ran out of health.')+'</p><div class="row">'+button('teamReturn','Main menu',true)+'</div>',null,true)
 $('teamReturn').onclick=title
 // Flush the terminal state before the host can close the room.
 if(room.host){room.lastSend=0;room.tick()}
}
function act(k){
 if(party){party.action(k);return}
 if(k==='use')run.interact()
 else if(k==='hide')run.hide()
 else if(k==='light')run.flashlight()
 else if(k==='restart')run.restart()
 else run.use(k)
}

function newGame(){
 modal('new','Saint Mercy Hospital   /   00:13','Patient 013',
   '<p>You wake in a deserted hospital. The ambulance shutters are sealed. Restore power downstairs and find your way out.</p>'+
   select('difficulty','Difficulty',modes,'Survival')+
   select('sex','Patient',['Female','Male'],'Female')+
   '<p id="modeCopy"></p><div class="row">'+button('enter','Enter ward',true)+'</div>'+
   (saved?'<p class="aside">Starting over replaces your current checkpoint.</p>':''),'title')
 const copy=()=>setText('modeCopy',difficulty[$('difficulty').value])
 $('difficulty').onchange=copy;copy()
 $('enter').onclick=()=>start(fresh($('difficulty').value,$('sex').value.toLowerCase()),false)
}
function instructions(parent='title'){
 const lines=touch?[
 ['Walk / look','Left stick / swipe the scene'],['Sprint / crouch','Tap Run or Crouch'],['Use / push / door','Tap Use'],['Light / throw','Tap Light or Throw'],['Hide / emerge','Tap Hide near cover'],['Hold breath','Hold the breath button while hidden'],['Map / bag / pause','Top right buttons']
 ]:[
 ['Move / look','W A S D  ·  Mouse or drag'],['Sprint / crouch','Shift  /  Ctrl or C'],['Interact / push / door','E'],['Flashlight / bottle','F  /  G'],['Hide / emerge','H near a bed, cart or locker'],['Hold breath','Space while hidden'],['Map / inventory','M  /  I'],['Pause','P or Esc']
 ]
 modal('help','Patient guide','How to play','<p>Face the wristband on the cart and interact. Recover the plan in Reception to see both floors. Face a door to open or close it. Walk through the open stair doors or ambulance shutter to continue.</p>'+
   lines.map(([a,b])=>'<div class="line"><span>'+a+'</span><kbd>'+b+'</kbd></div>').join('')+
   '<p class="aside">Crouch to quiet your steps. Throw a bottle to draw a hunter away, or use a flare from the bag to buy nine seconds. Still shadows vanish harmlessly. The hunter can follow you, but a closed door blocks its view and slows it down.</p><p class="aside">Contains sudden sounds, disturbing imagery and flickering lights. Steady lighting is available in Settings.</p>',parent)
}
function settings(parent='title'){
 const slider=(id,label,min=0)=>'<div class="line"><label for="'+id+'">'+label+' · <span id="'+id+'Val">'+pref[id]+'</span></label><input id="'+id+'" type="range" min="'+min+'" max="100" value="'+pref[id]+'"></div>'
 const check=(id,label)=>'<div class="line"><label for="'+id+'">'+label+'</label><input id="'+id+'" type="checkbox" '+(pref[id]?'checked':'')+'></div>'
 modal('settings','Game preferences','Settings',select('quality','Graphics',['Ultra','Balanced','Low'],pref.quality)+slider('volume','Sound')+slider('look','Look speed',10)+check('captions','Subtitles & sound cues')+check('reduced','Reduce camera movement')+check('steady','Steady lighting')+'<div id="rateInfo" class="caps"></div>'+
  '<p class="aside">Ultra adds anti-aliasing and sharper reflections. Balanced adapts to your device. Low turns off reflections and flashlight shadows.</p><div class="row">'+(parent==='title'?button('import','Import save')+'<input type="file" id="file" hidden accept=".json,application/json">':'')+button('done','Done',true)+'</div>',parent)
 rateLabel()
 for(const id of ['volume','look'])$(id).oninput=()=>{pref[id]=Number($(id).value);setText(id+'Val',pref[id]);savePrefs();displayTitle()}
 for(const id of ['captions','reduced','steady'])$(id).onchange=()=>{pref[id]=$(id).checked;savePrefs()}
 $('quality').onchange=()=>{pref.quality=$('quality').value;savePrefs();if(lens){lens.scale=1;lens.economy=false;lens.resize();fpsTime=count=fps=0}}
 $('done').onclick=back
 if(parent==='title'){
   $('import').onclick=()=>$('file').click()
   $('file').onchange=async()=>{
     try{
       const file=$('file').files[0]
       if(!file)return
       if(file.size>65536)throw Error()
       const data=JSON.parse(await file.text())
       if(!Number.isFinite(data.hp)||!data.items||!Number.isInteger(data.floor))throw Error()
       const restored=restore(data)
       if(!restored||screen!=='settings')throw Error()
       modal('import','Saved game','Patient 013','<p>Import a '+restored.difficulty+' save from '+(restored.floor?'the basement':'the ground floor')+'? Your current checkpoint will be replaced.</p><div class="row">'+button('acceptImport','Import',true)+'</div>','title')
       $('acceptImport').onclick=()=>{
         saved=restored;put(saveKey,saved);displayTitle();closePanel()
       }
     }catch{setText('feedback','Choose a valid WARD 13 save file.')}
   }
 }
}
function pause(){
 if(!run||run.caught||!run.s.hp||run.s.won)return
 if(party){teamMenu();return}
 const s=run.s
 modal('pause','Patient 013   /   '+zone(run.l,s),'Paused','<p>'+goal(s).text+'</p>'+
   '<div class="row">'+button('resume','Resume',true)+button('checkpoint','Save game')+'</div><div class="row">'+button('bagBtn','Inventory')+button('mapBtn','Map')+button('optBtn','Settings')+'</div><div class="row">'+button('howBtn','Controls')+button('export','Export save')+button('quit','Main menu')+'</div><br>'+
   select('diff','Difficulty',modes,s.difficulty)+
   '<div class="caps">'+(lens.economy?'Adaptive low':pref.quality)+'   /   '+canvas.width+' × '+canvas.height+(fps?'   /   '+fps+' FPS':'')+'</div>'+
   '<p class="aside">'+(run.danger?'You are being hunted. Saving and difficulty changes are locked. Returning to the menu keeps the previous checkpoint.':'Progress saves at discoveries and while you are safe.')+'</p>')
 $('resume').onclick=resume;$('checkpoint').onclick=()=>save(true)
 $('mapBtn').onclick=()=>map('pause');$('bagBtn').onclick=()=>bag('pause')
 $('optBtn').onclick=()=>settings('pause');$('howBtn').onclick=()=>instructions('pause')
 $('diff').disabled=$('checkpoint').disabled=$('export').disabled=run.danger
 $('diff').onchange=()=>{if(run.safe){s.difficulty=$('diff').value;save(true)}}
 $('quit').onclick=()=>{if(run.safe)save();title()}
 $('export').onclick=()=>{
   if(!run.safe)return
   const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(s)],{type:'application/json'}))
   a.href=url;a.download='WARD13-checkpoint.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)
 }
}
function bag(parent=null){
 const s=run.s
 const inv=[['med','First aid','Restore 48 health'],['battery','Spare cell','Recharge 72%'],['bottle','Glass bottle','Throw'],['flare','Distress flare','Light for 9 s']]
 modal('bag','Health '+s.hp+'   /   Battery '+Math.ceil(s.battery)+'%','Inventory',
 inv.map(([k,n,act])=>'<div class="line"><span>'+n+'   × '+s.items[k]+'</span><button class="action" data-item="'+k+'" '+(!s.items[k]||k==='med'&&s.hp>=100||k==='battery'&&s.battery>=99||k==='flare'&&run.flare?'disabled':'')+'>'+act+'</button></div>').join('')+
 '<p class="aside">Carrying '+[s.memory?'wristband':'',s.map?'floor plans':'',s.card?'security card':'',s.fuse&&!s.power?'fuse':''].filter(Boolean).join(', ').replace(/^$/,'no key items')+'<br>Patient records found  ·  '+s.records.length+' / 3</p><div class="row">'+button('closeBag','Return to ward',true)+'</div>',parent)
 for(const b of content.querySelectorAll('[data-item]'))b.onclick=()=>{resume();act(b.dataset.item)}
 $('closeBag').onclick=resume
}
function map(parent=null){
 const s=run.s
 if(!s.map){
   if(parent)setText('feedback','Recover the plan in Reception first.')
   else delayedText('message','Recover the plan in Reception first.')
   return
 }
 const z=run.l,t=goal(s),q=z.items.find(o=>o.kind===t.kind)
 let svg='<svg id="plan" viewBox="-11.2 -18 22.4 36" role="img" aria-label="Hospital map, north up"><rect x="-10" y="-16.5" width="20" height="33" fill="#253536" stroke="none"/>'
 for(const o of z.walls)svg+='<rect x="'+(o.x-o.w/2)+'" y="'+(o.z-o.d/2)+'" width="'+o.w+'" height="'+o.d+'" fill="#98aba7" stroke="none"/>'
 for(const d of z.doors)for(const b of d.parts)if(!b.retracted)svg+='<rect x="'+(b.x-b.w/2)+'" y="'+(b.z-b.d/2)+'" width="'+b.w+'" height="'+b.d+'" fill="#cf805b" stroke="#cf805b" stroke-width=".095"/>'
 for(const o of z.props)svg+='<rect x="'+(o.x-o.w/2)+'" y="'+(o.z-o.d/2)+'" width="'+o.w+'" height="'+o.d+'" fill="#3f5251" stroke="none"/>'
 for(const r of [...z.spaces,{x:0,z:-16.97,name:s.floor?'UP TO G':'DOWN TO B1'},{x:0,z:17.46,name:s.floor?'SERVICE HALL':'AMBULANCE BAY'}]){
   svg+='<text x="'+r.x+'" y="'+r.z+'" fill="#dae3d8" font-family="Ward" font-size=".96" text-anchor="middle" stroke="none">'+r.name+'</text>'
 }
 if(party)for(const teammate of party.views()){
   const member=room.members.find(p=>p.id===teammate.id)
   if(member)svg+='<circle cx="'+teammate.pose.x+'" cy="'+teammate.pose.z+'" r=".48" fill="'+colors[member.slot-1]+'" stroke="#0a1414" stroke-width=".13"/>'
 }
 if(q)svg+='<circle cx="'+q.x+'" cy="'+q.z+'" r=".65" stroke-width=".17" stroke="#ffb968" fill="#ffb96822"/>'
 svg+='<path d="M0 -1.05L.61 .64 0 .36 -.61 .64Z" stroke-width=".093" stroke="white" fill="#db4434" transform="translate('+s.x+' '+s.z+') rotate('+(-s.yaw*180/PI)+')"/></svg>'
 modal('map','Red arrow · You     /     Gold · Objective',s.floor?'Basement B1':'Ground floor',svg+'<div class="caps">'+t.text+'</div>',parent)
}
function record(o){
 const entries={
  '0-1':['Radiology · 11:47 p.m.','The scan came back blank. She stood at the end of the table and asked why I kept calling her a patient. Under her gown, she still wore a nurse’s uniform.'],
  '0-8':['Discharge · 12:08 a.m.','I found my signature on every discharge sheet. The last one had only a number, 013. I heard a child crying behind the ambulance doors.'],
  '1-1':['Morgue · 12:13 a.m.','There were twelve names in the ledger. The next line was marked STAFF. Whoever wrote it pressed so hard the letters cut through the paper. My name was underneath.']
 }
 const [tag,text]=entries[o.id]||entries['0-1']
 modal('record',tag,'Patient file','<p>'+text+'</p><div class="row">'+button('return','Close file',true)+'</div>')
 $('return').onclick=resume
}
function breaker(){
 let progress=0
 modal('breaker','Emergency supply   /   B1','Generator','<p>The ceramic fuse fits. A service label gives the restart order. Press each breaker in sequence.</p><p class="caps">Service label   /   3 &nbsp; → &nbsp; 1 &nbsp; → &nbsp; 2</p><div class="row">'+[1,2,3].map(n=>button('switch'+n,'Switch '+n)).join('')+'</div>')
 for(const i of [1,2,3])$('switch'+i).onclick=()=>{
   if([3,1,2][progress]!==i){progress=0;setText('feedback','Circuit reset. Start with switch 3.');for(const b of content.querySelectorAll('button'))b.className='action';return}
   $('switch'+i).className='primary'
   setText('feedback',++progress+' of 3 circuits online.')
   if(progress===3){resume();act('restart')}
 }
}
function ending(won){
 const s=run.s,found=s.records.length===3,t=Math.floor(s.seconds)
 modal(won?'won':'lost','Saint Mercy   /   '+s.difficulty,won?'You escaped':'You were taken',
   '<p>'+(won?(found?'The shutters rise. In the ambulance mirror, you see your old uniform. Your name badge says “Night Nurse · 013”.':'The shutters rise. Cold rain falls across your face. Behind you, the ward falls silent.'):'The last thing you hear is the rattle of a trolley. Your last safe checkpoint is intact.')+'</p><p class="caps">'+Math.floor(t/60)+' min '+t%60+' sec   ·   '+s.captures+' captures   ·   '+s.records.length+'/3 files</p><div class="row">'+button('again',won?'New game':'Retry checkpoint',true)+button('home','Main menu')+'</div>',null,true)
 sound.enable(true)
 if(won){put(saveKey,{won:true});saved=null}
 $('again').onclick=()=>{if(won){title();newGame()}else start(restore(saved)||fresh(s.difficulty,s.sex),true)}
 $('home').onclick=title
}
function emit(event,...a){
 switch(event){
 case 'teamEnd':teamEnd(a[0]);break
 case 'sound':sound.play(...a);break
 case 'message':delayedText('message',...a);break
 case 'caption':if(pref.captions)delayedText('subtitles',a[0],3.26);break
 case 'save':if(room)break;if(run.safe)save();else pendingCheckpoint=true;break
 case 'level':nextLevel=a[0];break
 case 'record':record(a[0]);break
 case 'breaker':breaker();break
 case 'caught':resetInput();break
 case 'lost':ending(false);break
 case 'won':
   escapeTime=0;status='escaping';$('hud').hidden=true;resetInput();release()
   world.sync(run.s,run.l);phantom.g.visible=false
   break
 }
}
function setupWorld(){
 if(!nextLevel)return
 if(world)world.dispose()
 world=dress(nextLevel,lens)
 $('markers').innerHTML=''
 if(room)world.friends=new Companions(world.scene,lens,room,$('markers'),sound)
 actor=figure(lens,!!nextLevel.level);phantom=figure(lens,false,true);phantom.kind=0
 world.scene.add(actor.g,phantom.g);sound.bind(run.s,nextLevel)
 nextLevel=null
}
async function start(s,continuing){
 if(busy)return
 const ticket=++loadTicket
 busy=true;sound.unlock();if(touch)landscape(true);sound.silence();closePanel();$('menu').hidden=true;$('loading').hidden=false
 status='loading';setText('loadText',continuing?'Restoring checkpoint':'Admitting patient 013')
 take()
 try{
   const {data,error}=await bank
   if(ticket!==loadTicket)return
   if(error)throw error
   if(!lens)lens=new Lens(canvas,data,pref)
   lens.resize();fpsTime=count=fps=0
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
   if(ticket!==loadTicket)return
   pendingCheckpoint=false;run=new Run(s,emit)
   if(room)party=room.host?new Hospital(room,run,emit):new Visitor(room,run,emit)
   setupWorld();run.arrival=.72
   render(.016);$('loading').hidden=true
   status='active';$('hud').hidden=false
   resetInput();canvas.focus();sound.enable(true)
   if(!room&&!continuing)save()
   setText('message','');setText('subtitles','')
   if(sound.failed)delayedText('message','Sound unavailable on this device.',4)
   previous=performance.now()
 }catch(err){
   console.error('Ward initialization failed',err);title()
   modal('error','Saint Mercy','Unable to enter','<p>The game needs WebGL 2 and the local game assets. Check that graphics acceleration is available, then reload.</p><div class="row">'+button('retryLoad','Reload',true)+'</div>','title')
   $('retryLoad').onclick=()=>location.reload()
 }finally{if(ticket===loadTicket)busy=false}
}
function hud(){
 const s=run.s,q=run.target
 if(room){
   const waiting=!party.ready||!room.host&&room.now()-party.last>2200
   $('squad').hidden=false
   setText('squad',waiting?'Syncing with host…':!room.connected&&!room.direct?'Reconnecting…':'TEAM  '+room.members.length+'/4  ·  P'+room.me.slot+'  ·  '+label(room.me))
   $('squad').style.color=colors[room.me.slot-1]
 }
 setText('health',Math.ceil(s.hp));setText('charge',Math.ceil(s.battery)+'%')
 setText('place',(s.floor?'B1':'G')+'   /   '+zone(run.l,s));setText('mission',goal(s).text)
 const m=run.hidden?run.breath:s.stamina
 $('effort').style.opacity=m>99?.34:1;$('effort').firstElementChild.style.transform='scaleX('+m/100+')'
 $('hud').classList.toggle('holding',!!run.hidden)
 const hint=run.caught?'':q?(touch?'':'<kbd>E</kbd>')+q.name:''
 if($('prompt').dataset.last!==hint){$('prompt').innerHTML=hint;$('prompt').dataset.last=hint}
 setText('status',run.caught?'':run.hidden?(run.hold?'Holding breath':touch?'Hidden':'Hidden   /   Space to hold breath'):run.flare>0?'Flare   ·   '+Math.ceil(run.flare)+'s':run.exhausted?'Exhausted':run.crouch?'Crouched':performance.now()-lastSave<1150?'Saved':'')
 if(touch){
   $('pad').classList.toggle('ready',!!q)
   for(const [go,on] of [['run',sprint],['crouch',duck],['light',s.light&&!run.hidden]])document.querySelector('[data-go="'+go+'"]').classList.toggle('on',!!on)
 }
}
function actorVisible(l,s,e){
 const walls={solids:l.walls}
 return clear(walls,s,e)||clear(walls,s,{x:e.x+.34,z:e.z+.24})||clear(walls,s,{x:e.x-.34,z:e.z-.24})
}
function render(dt){
 setupWorld()
 const s=run.s,e=run.hunter,g=run.ghost,t=s.seconds,c=lens.camera
 const bob=pref.reduced?0:run.sway,phase=run.step*PI
 const pulse=pref.reduced?0:.004*sin(t*1.97)+run.threat*.009*sin(t*6.6)
 const jump=run.caught?clamp((1.68-run.caught)*3.27):0
 let yaw=s.yaw,pitch=s.pitch
 let x=s.x,z=s.z,y=run.eye+pulse+(.5-abs(cos(phase)))*.055*bob
 if(run.caught){
   const target=Math.atan2(s.x-e.x,s.z-e.z)
   yaw=s.yaw+Math.atan2(sin(target-s.yaw),cos(target-s.yaw))*jump
   pitch=damp(s.pitch,.025,4,jump)
   x+=(e.x+.636*sin(target)-s.x)*jump
   z+=(e.z+.636*cos(target)-s.z)*jump
   y+=((s.floor?1.683:1.588)-y)*jump
   e.angle=target
 }
 const roll=pref.reduced?0:.009*bob*sin(phase)-.013*jump*sin(22*run.caught)
 c.position.set(x,y,z);c.rotation.set(pitch+.0032*bob*sin(phase*2),yaw,roll,'YXZ')
 const fov=clamp(68+(1.39-c.aspect)*15,65,84)+(run.run&&run.speed>2.5&&!pref.reduced?5:0)-jump*6
 c.fov=damp(c.fov,fov,6.32,dt);c.updateProjectionMatrix()
 actor.g.position.set(e.x,0,e.z);actor.g.rotation.y=e.angle
 actor.g.visible=!lens.lite||!!run.caught||dist(s,e)<5||actorVisible(run.l,s,e)
 world.foot.visible=actor.g.visible
 actor.pose(t,e.phase,e.speed,e.state==='chase',e.look*(1-jump),dt,jump)
 world.foot.position.set(e.x,0,e.z)
 if(g&&phantom.kind!==g.kind){
   world.scene.remove(phantom.g);phantom.g.traverse(o=>o.geometry?.dispose())
   phantom=figure(lens,g.kind===2,true,g.kind===1);phantom.kind=g.kind;world.scene.add(phantom.g)
 }
 phantom.g.visible=!!g&&g.opacity>.01
 if(g){
   phantom.g.position.set(g.x,.002,g.z);phantom.g.rotation.y=g.angle
   phantom.pose(1.46,0,0,false,0,0)
   phantom.head.rotation.z+=g.kind===0?-.32:g.kind===1?.21:.44
   phantom.head.rotation.x+=g.kind===1?.42:0
   phantom.g.scale.y=g.kind===2?1.109:1
 }
 world.projectile.visible=!!run.bottle
 if(run.bottle){
   const b=run.bottle
   world.projectile.position.set(b.x,b.y,b.z);world.projectile.rotation.set(b.t*13,b.t*4,b.t*9)
 }
 world.sync(s,run.l)
 if(party)world.friends.sync(party.views(),run,c,dt)
 hud()
 lens.draw(world.scene,world.floor,s,dt,{
   pitch:run.caught?pitch:run.beamPitch,yaw:run.caught?yaw:run.beamYaw,light:run.caught?.48:run.torch,
   flick:pref.steady?1:run.flick,flash:pref.steady?0:run.flash,flare:run.flare?(pref.steady?1.5:1.57+.136*sin(18*t))*clamp(run.flare):0,
   gait:e.phase,ghost:g?.opacity||0,stress:pref.reduced?0:clamp(run.threat*.64+jump),black:Math.max(clamp(run.arrival*1.23),run.caught?clamp(1-run.caught*1.88):0),focus:run.arrival*.61
 })
}
function escapeScene(dt){
 const s=run.s;escapeTime+=dt;s.seconds+=dt
 const x=clamp(escapeTime/2.85),t=x*x*(3-2*x)
 world.sync(s,run.l)
 const c=lens.camera
 c.position.set(s.x*(1-t),run.eye+(.07*sin(t*PI)),s.z+(19.24-s.z)*t)
 const turn=Math.atan2(sin(PI-s.yaw),cos(PI-s.yaw))
 c.rotation.set(s.pitch*(1-t),s.yaw+turn*clamp(escapeTime*1.9),0,'YXZ')
 lens.draw(world.scene,world.floor,s,dt,{pitch:0,yaw:PI,light:0,flick:1,flash:0,flare:0,gait:0,ghost:0,stress:0,black:clamp((escapeTime-2.56)*1.28),focus:t*.26})
 if(escapeTime>3.38)ending(true)
}
function frame(now){
 requestAnimationFrame(frame)
 let elapsed=(now-previous)/1000;previous=now
 if(status==='escaping'){escapeScene(clamp(elapsed,.001,.095));return}
 if(status==='paused'&&party&&!party.result&&run){
   const dt=clamp(elapsed,.001,.18),steps=Math.ceil(dt*45)
   for(let k=0;k<steps&&!party.result;k++)party.update(dt/steps,{})
   if(nextLevel)setupWorld()
 }
 if(status!=='active'||!run){
   // A slow browser refresh can be independent of GPU load. Establish a
   // baseline while there is no WebGL work and the menu is visible.
   if(status==='title'&&!document.hidden&&elapsed>0&&elapsed<2.5){
     idleTime+=elapsed;idleFrames++
     if(idleTime>=1.54&&idleFrames>=3){
       menuRate=Math.max(1,Math.round(idleFrames/idleTime))
       if(screen==='settings')rateLabel()
       idleFrames=idleTime=0
     }
   }
   return
 }
 const dt=clamp(elapsed,.001,.18)
 const move={x:stick.x+Number(!!(keys.KeyD||keys.ArrowRight))-Number(!!(keys.KeyA||keys.ArrowLeft)),
   z:stick.z+Number(!!(keys.KeyS||keys.ArrowDown))-Number(!!(keys.KeyW||keys.ArrowUp)),
   run:sprint||keys.ShiftLeft||keys.ShiftRight,crouch:duck||keys.ControlLeft||keys.ControlRight||keys.KeyC,hold:keys.Space||holding}
 if(keys.KeyQ)run.s.yaw+=dt*1.8
 if(keys.KeyR)run.s.yaw-=dt*1.8
 // Substeps keep movement, pursuit and collision in sync if a frame is late.
 run.halfView=Math.atan(Math.tan(lens.camera.fov*PI/360)*lens.camera.aspect)
 const steps=Math.ceil(dt*45)
 for(let n=0;n<steps&&status==='active';n++)(party||run).update(dt/steps,move)
 if(status!=='active')return
 if(pendingCheckpoint&&run.safe&&!run.arrival){pendingCheckpoint=false;save()}
 sound.mix(dt,run.danger||!!run.ghost||run.startleCooldown>0);render(dt)
 // Measure real frame intervals, separately from simulation time. Resolve
 // a substantial stall quickly, then use hysteresis to avoid oscillation.
 if(elapsed>0&&!document.hidden){
   fpsTime+=Math.min(1,elapsed);count++
   if(fpsTime>=1.74&&count>=5){
     const rate=count/fpsTime,was=lens.scale
     fps=gameRate=Math.round(rate)
     // Scaling resolution won't raise a frame rate capped by the browser.
     const capped=menuRate>0&&menuRate<=15&&rate>=menuRate*.61
     if(capped){
       if(lens.economy||was!==1){lens.economy=false;lens.scale=1;lens.resize()}
     }else if(rate<19&&was<.76&&!lens.lite){
       lens.economy=true;lens.scale=.78;lens.resize()
     }else{
       if(rate<18)lens.scale=Math.max(.45,was*.72)
       else if(rate<30&&was>.45)lens.scale=Math.max(.45,was*.87)
       else if(rate>54&&was<1)lens.scale=Math.min(1,was+.05)
       if(was!==lens.scale)lens.resize()
     }
     count=fpsTime=0
   }
 }
}
function go(action){
 if(status!=='active'||run.caught)return
 switch(action){
 case 'use':act('use');break
 case 'throw':act('bottle');break
 case 'hide':act('hide');break
 case 'map':map();break
 case 'bag':bag();break
 case 'light':act('light');break
 case 'pause':pause();break
 case 'run':sprint=!sprint;if(sprint)duck=false;break
 case 'crouch':duck=!duck;if(duck)sprint=false;break
 }
}
const keyActs={KeyE:'use',KeyF:'light',KeyG:'throw',KeyH:'hide',KeyP:'pause',KeyM:'map',KeyI:'bag',Escape:'pause'}
document.addEventListener('keydown',e=>{
 if(e.metaKey||e.altKey)return
 if(status!=='active'){
   if(!e.repeat&&screen&&(e.code==='Escape'||(e.code==='KeyI'&&screen==='bag')||(e.code==='KeyM'&&screen==='map')||(e.code==='KeyP'&&screen==='pause')))back()
   return
 }
 if(e.code==='Tab'||e.code==='Space'||e.code.startsWith('Arrow')||e.ctrlKey)e.preventDefault()
 keys[e.code]=true
 if(!e.repeat&&keyActs[e.code])go(keyActs[e.code])
})
document.addEventListener('keyup',e=>{delete keys[e.code]})
document.addEventListener('pointerlockchange',()=>{
 if(document.pointerLockElement===canvas){drag=null;return}
 if(wantLock&&status==='active')pause()
})
document.addEventListener('pointerlockerror',()=>{wantLock=false})
function look(dx,dy,touchInput){
 if(status!=='active'||run.caught)return
 const sensitivity=pref.look/50*(touchInput?.0054:.00227)
 run.s.yaw-=dx*sensitivity;run.s.pitch=clamp(run.s.pitch-dy*sensitivity,-1.41,1.41)
}
document.addEventListener('mousemove',e=>{if(document.pointerLockElement===canvas)look(e.movementX,e.movementY,false)})
canvas.addEventListener('pointerdown',e=>{
 if(status!=='active'||document.pointerLockElement||drag)return
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,travel:0}
 canvas.setPointerCapture(e.pointerId)
})
canvas.addEventListener('pointermove',e=>{
 if(e.pointerId!==drag?.id)return
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y
 look(...axes(dx,dy),e.pointerType!=='mouse');drag.x=e.clientX;drag.y=e.clientY;drag.travel+=Math.abs(dx)+Math.abs(dy)
})
function endDrag(e){
 if(e.pointerId!==drag?.id)return
 if(e.type==='pointerup'&&drag.travel<4&&!touch)take()
 drag=null
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,endDrag)
document.querySelectorAll('[data-go]').forEach(b=>{
 // A second finger must work while the first one is holding the stick.
 if(touch&&b.closest('#pad')){
   b.onpointerdown=e=>{if(e.pointerType==='touch'){e.preventDefault();go(b.dataset.go)}}
   b.onclick=e=>{if(!e.detail||e.pointerType==='mouse'||e.pointerType==='pen')go(b.dataset.go)}
 }else b.onclick=()=>go(b.dataset.go)
})
if(touch){
 document.body.classList.add('touch')
 landscape()
 const joy=$('stick'),hold=$('hold')
 function steer(e){
   if(stickId!==e.pointerId)return
   const r=joy.getBoundingClientRect()
   const [x,z]=axes((e.clientX-r.left)*2/r.width-1,(e.clientY-r.top)*2/r.height-1)
   const len=Math.hypot(x,z),d=len<.09?Infinity:Math.max(1,len)
   stick={x:x/d,z:z/d};joy.firstElementChild.style.transform='translate('+stick.x*74+'%,'+stick.z*74+'%)'
 }
 joy.onpointerdown=e=>{if(stickId!==null)return;joy.setPointerCapture(e.pointerId);stickId=e.pointerId;steer(e)}
 joy.onpointermove=steer
 hold.onpointerdown=e=>{hold.setPointerCapture(e.pointerId);holding=true}
 for(const type of ['pointerup','pointercancel','lostpointercapture']){
   joy.addEventListener(type,e=>{if(e.pointerId===stickId){stickId=null;stick={x:0,z:0};joy.firstElementChild.style.transform=''}})
   hold.addEventListener(type,()=>{holding=false})
 }
}
$('closeBtn').onclick=back
$('newGame').onclick=newGame
$('multiplayer').onclick=()=>multiplayer()
window.addEventListener('pagehide',()=>{if(room)title()})
$('continue').onclick=()=>{if(saved)start(restore(saved),true)}
$('howTo').onclick=()=>instructions()
$('settings').onclick=()=>settings()
$('muteBtn').onclick=()=>{
 if(pref.volume>0){pref.prevVolume=pref.volume;pref.volume=0}else pref.volume=pref.prevVolume||76
 displayTitle();savePrefs()
}
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{delayedText('boot','Fullscreen unavailable')}}
let turned=portrait()
function fitScreen(){
 if(turned!==portrait()){turned=portrait();resetInput()}
 lens?.resize()
}
window.addEventListener('resize',fitScreen)
if(touch&&window.ResizeObserver)new ResizeObserver(fitScreen).observe($('stage'))
document.addEventListener('fullscreenchange',()=>{
 if(document.fullscreenElement)landscape()
 else if(touch)try{window.screen?.orientation?.unlock?.()}catch{}
})
window.addEventListener('blur',()=>{resetInput();if(status==='active'&&!run.caught)pause()})
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){sound.enable(false);if(status==='active'){if(run.safe)save();pause()}}
 else if(status==='active')sound.enable(true)
})
canvas.addEventListener('webglcontextlost',e=>{
 e.preventDefault();if(run?.safe)save();if(room)leave();sound.silence()
 modal('lost','Graphics suspended','Display interrupted','<p>The graphics device was reset. Reload to return to your last safe checkpoint.</p>'+button('reload','Reload',true),null,true)
 $('reload').onclick=()=>location.reload()
})
for(let i=0;i<46;i++){
 const mote=document.createElement('i'),size=.7+Math.random()*1.9
 mote.style.cssText='left:'+Math.random()*96+'%;top:'+Math.random()*114+'%;width:'+size+'px;height:'+size+'px;animation-duration:'+(7+Math.random()*15)+'s;animation-delay:-'+Math.random()*16+'s'
 $('motes').append(mote)
}
displayTitle();clearTimeout(bootTimer);setText('boot','')
requestAnimationFrame(frame)
