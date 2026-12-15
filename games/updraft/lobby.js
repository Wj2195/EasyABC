import {heroPicker} from './gear.js'
import {heroes} from './heroes.js'
import {request,login,logout,restore,oldSave,dismissOld,flush,queueSave,account} from './account.js'
import {Squad} from './squad.js'

const el=id=>document.getElementById(id)
const escapeText=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const arrow='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 12H21M13 4L21 12L13 20"/></svg>'
const action=(id,label,cls='')=>'<button type="button" data-do="'+id+'" class="'+cls+'">'+label+'</button>'
export const lobby={open:false,party:null,booting:true}
export function setupLobby(onPlay,refresh){
 const hub=el('hub'),sheet=el('sheet'),body=el('hubBody'),notice=el('hubNote')
 let screen='',working=false,roster='',lastID=''
 const note=(msg='',error=false)=>{notice.textContent=msg;notice.classList.toggle('bad',error)}
 function show(name,title,markup){
   screen=name;sheet.className='sheet '+screen
   el('hubHeading').textContent=title
   body.innerHTML=markup
   note()
   hub.hidden=false;lobby.open=true;hub.scrollTop=0
   el('hubBack').setAttribute('aria-label',name==='team'?'Leave room':'Back')
 }
 function hide(){
   screen='';lobby.open=false;hub.hidden=true;body.innerHTML='';note()
 }
 function sign(register=false){
   const label=register?'Create player ID':'Sign in'
   show('auth',label,
    '<div class="authTabs">'+action('signin','Sign in',register?'':'sel')+action('signup','Create ID',register?'sel':'')+'</div>'+
    '<form id="identity" data-create="'+Number(register)+'">'+
    '<label>Player ID<input id="playerID" name="username" value="'+escapeText(lastID)+'" autocomplete="username" placeholder="Your player ID" required minlength="3" maxlength="16" autocapitalize="none" spellcheck="false" pattern="[A-Za-z0-9_]{3,16}"></label>'+
    '<label>Password<input id="secret" name="password" type="password" autocomplete="'+(register?'new-password':'current-password')+'" minlength="8" maxlength="100" placeholder="At least 8 characters" required></label>'+
    (register?'<label>Confirm password<input id="confirmSecret" type="password" autocomplete="new-password" minlength="8" maxlength="100" required placeholder="Repeat password"></label>':'')+
    '<button type="submit" class="primary">'+label+arrow+'</button></form>'+
    '<p>'+(register?'Choose 3–16 letters, numbers or underscores. Other players can see your ID. Keep your password safe. There is no email reset.':'Use the same Updraft ID on any device to load your progress. New player? Choose Create ID.')+'</p>')
 }
 function home(){
   if(!account.id)return sign()
   let save=account.save
   if(!save&&oldSave()){
     const old=oldSave()
     return show('import','Bring your save?',
       '<p>This browser has a previous game. Import it to <b>'+account.id+'</b> to continue on your other devices.</p>'+
       '<div class="statRow">Day '+Number(old.day)+' &nbsp; / &nbsp; $'+Number(old.cash)+' &nbsp; / &nbsp; Rep '+Number(old.morale)+'</div>'+
       action('import','Import my progress','primary')+action('skip','Start without importing','subtle')+action('logout','Sign out','subtle'))
   }
   show('play','Play Updraft',
    '<div class="passport"><b>@'+escapeText(account.id)+'</b><span id="saveState">'+account.status+'</span>'+action('logout','Sign out','subtle')+'</div>'+
    '<div class="statRow">'+(save?'Day '+Number(save.day)+' &nbsp; / &nbsp; $'+Number(save.cash)+' &nbsp; / &nbsp; Rep '+Number(save.morale):'Start your first flight in Utropolis')+'</div>'+
    '<div class="soloRow">'+action('solo',(save?'Continue solo':'Play solo')+arrow,'primary')+
    action('choose','<img alt="" src="media/'+(heroes[save?.soloHero]||heroes[0]).file+'.webp"><span>Swap hero</span>','choose')+'</div>'+
    '<div class="divider">Create room &nbsp; / &nbsp; 2–4 players</div>'+
    '<div class="roomChoices">'+action('battle','<b>Battle</b><span>Fight each other</span>','createRoom duel')+
    action('create','<b>Co-op</b><span>Fight together</span>','createRoom')+'</div>'+
    '<form id="joinRoom"><input id="roomCode" required aria-label="Room code" placeholder="Room code" pattern="[A-Fa-f0-9]{8}" maxlength="8" minlength="8" autocapitalize="characters" autocomplete="off" spellcheck="false"><button type="submit" class="primary">Join room</button></form>'+
    (save?action('new','Start over','subtle'):''))
 }
 function renderTeam(){
   let room=lobby.party
   if(!room||screen!=='team')return
   if(room.gone){lobby.party=null;home();note('Room expired. Create or join a new room.',true);return}
   if(room.failures>=3)note('Reconnecting to the room…',true)
   const seats=room.data.members
   const current=JSON.stringify(seats.map(m=>[m.id,m.hero,m.playing]))
   if(current===roster)return
   roster=current
   el('roomCount').textContent=seats.length+' / 4'
   el('heroGrid').innerHTML=heroes.map((h,i)=>{
     const member=seats.find(m=>m.hero===i),mine=member?.peer===room.peer
     const owner=member?escapeText(member.id)+(mine?' · You':member.playing?' · Flying':''):'Available'
     return '<button type="button" class="hero '+(mine?'chosen':member?'taken':'')+'" data-do="hero'+i+'" style="--ink:'+h.ink+'" aria-pressed="'+mine+'" '+(member&&!mine?'disabled':'')+'>'+
      '<span class="portrait"><img alt="" src="media/'+h.file+'.webp"></span><span class="castName">'+h.name+'</span><span class="castPower">'+h.power+'</span><span class="owner">'+owner+'</span></button>'
   }).join('')
   const hero=heroes[room.mine.hero]
   el('powerDesc').innerHTML='<strong style="color:'+hero.ink+'">'+hero.blast+'</strong> '+(room.battle?'Fight each other. Hold Blast to charge. Shield blocks hits.':hero.hint)
   el('enterLabel').textContent='Fly as '+hero.name
 }
 function team(){
   roster=''
   show('team',lobby.party.battle?'Battle · PvP':'Co-op · Heroes',
    '<div class="invite"><span>Room code</span><b id="inviteCode">'+lobby.party.code+'</b>'+action('copy','Copy','copy')+'<span id="roomCount"></span></div>'+
    '<div id="heroGrid"></div><div id="powerDesc"></div>'+
    '<div class="roomBottom">'+action('leave','Leave room','subtle')+action('enter','<span id="enterLabel"></span>'+arrow,'primary')+'</div>'+
    (lobby.party.battle?'<p>Share this code with up to three rivals. Fight for the most knockouts. Use your solo cash for potions.</p>':
    '<p>Share the code with up to three friends. Work together on city emergencies. Your friends can join mid-flight.</p>'))
   renderTeam()
 }
 async function leave(){
   let s=lobby.party;lobby.party=null
   if(s)await s.leave()
 }
 function load(fresh,room,hero){
   hide()
   onPlay(fresh,room,hero)
 }
 async function command(name){
   if(name==='back'){
     if(screen==='team')return command('leave')
     if(screen==='new'||screen==='choose')return home()
     return hide()
   }
   if(name==='signin'||name==='signup'){
     lastID=el('playerID')?.value||''
     return sign(name==='signup')
   }
   if(name==='identity'){
     const password=el('secret').value,isNew=el('identity').dataset.create==='1'
     lastID=el('playerID').value
     if(isNew&&password!==el('confirmSecret').value)throw Error('Passwords do not match.')
     note(isNew?'Creating ID…':'Loading your progress…')
     await login(lastID,password,isNew)
     refresh();return home()
   }
   if(name==='logout'){await logout();refresh();return sign()}
   if(name==='skip'||name==='import'){
     if(name==='import'){
       queueSave(oldSave())
       if(!await flush())throw Error('Import pending. Check your connection.')
     }
     dismissOld();refresh();return home()
   }
   if(name==='new')return show('new','Start over?','<p>This replaces your cloud save on every device.</p>'+action('fresh','Replace my save','primary')+action('back','Keep playing','subtle'))
   if(name==='choose')return show('choose','Fly solo',heroPicker(account.save?.soloHero||0))
   if(name==='solo'||name==='fresh'||/^solo[0-3]$/.test(name)){
     if(account.conflict)throw Error('Reload to continue from your latest cloud save.')
     return load(name==='fresh',null,/^solo[0-3]$/.test(name)?Number(name[4]):undefined)
   }
   if(name==='create'||name==='battle'||name==='joinRoom'){
     if(account.conflict)throw Error('Reload to sync your latest wallet.')
     const creating=name!=='joinRoom'
     const code=el('roomCode').value.trim().toUpperCase()
     note(creating?'Creating room…':'Joining room…')
     const state=await request(creating?'create':'join',{code,client:17,mode:name==='battle'?'battle':'coop'})
     lobby.party=new Squad(state,renderTeam)
     return team()
   }
   if(name==='leave'){await leave();return home()}
   if(name==='copy'){
     try{await navigator.clipboard.writeText(lobby.party.code);note('Room code copied.')}
     catch{note('Share this code  ·  '+lobby.party.code)}
     return
   }
   if(name?.startsWith('hero')){await lobby.party.call('pick',{hero:+name.at(-1)});renderTeam();return}
   if(name==='enter'){
     // Begin fullscreen under the user gesture, before waiting on the server.
     lobby.landscape?.()
     note('Connecting to Utropolis…')
     await lobby.party.call('enter')
     if(lobby.party.mine.playing)load(false,lobby.party)
   }
 }
 async function invoke(name){
   if(working||!name)return
   working=true;sheet.setAttribute('aria-busy','true');note()
   try{await command(name)}catch(e){note(e.message,true)}
   finally{working=false;sheet.removeAttribute('aria-busy')}
 }
 hub.addEventListener('click',e=>{let b=e.target.closest('[data-do]');if(b)invoke(b.dataset.do)})
 hub.addEventListener('submit',e=>{e.preventDefault();invoke(e.target.id)})
 hub.addEventListener('keydown',e=>{if(e.key==='Escape')invoke('back')})
 lobby.show=home;lobby.leave=leave;lobby.create=()=>sign(true)
 account.change=()=>{if(el('saveState'))el('saveState').textContent=account.status;refresh()}
 restore().catch(()=>{}).finally(()=>{lobby.booting=false;refresh()})
}
