/* STRIKEZONE · Operation Meridian */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const menu=$('mainMenu');
if(!menu||menu.classList.contains('szLobby'))return;
const header=menu.querySelector('.menuHeader');
const content=menu.querySelector('.menuContent');
const training=menu.querySelector('.trainingOptions');
const footer=menu.querySelector('.menuFooter');
const controls=content.querySelector('.menuActions');
const modes=content.querySelector('.modeSelect');
const armory=content.querySelector('.armoryChooser');
const buttons={};
for(const id of ['deploy','onlineBtn','howTo','menuFullscreen','menuSound']){
 buttons[id]=$(id);if(!buttons[id])return;
}
menu.classList.add('szLobby');
// Keep the legacy training control OUT of the lobby stacking context.
// The same live controls are moved into the popup on demand.
const trainingHome=document.createElement('div');
trainingHome.id='szTrainingControlStorage';
trainingHome.hidden=true;
trainingHome.style.display='none';
menu.append(trainingHome);
trainingHome.append(training);
const icon=(d,cls='')=>'<svg class="'+cls+'" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+d+'"/></svg>';
const profiles=[
 'M4 8l12-5 12 5v8l-12 13L4 16z M9 17l7-7 7 7M12 21l4-4 4 4',
 'M2 6h13l5 4h10l-8 8h-4l-4 9-4-10H7l-4-5h9M15 6l-3-3',
 'M16 1v8m0 14v8M1 16h8m14 0h8M16 5a11 11 0 1 0 .01 0M16 14l2 2-2 2-2-2z',
 'M16 3l12 4v9q0 7-12 13Q4 23 4 16V7z M16 9v14m-6-10h12',
 'M16 1l4 10 10 5-10 4-4 11-4-11-10-4 10-5z M4 4l3 3m18 18 3 3M4 28l3-3M25 7l3-3',
 'M2 20L24 3l-7 12h11L7 30l8-11z'
];
const profileIcon=icon('M22 10a6 6 0 1 0-12 0 6 6 0 0 0 12 0M5 28v-3a11 7 0 0 1 22 0v3z');
const cog=icon('M5 8l3-3 4 2 2-4h4l2 4 4-2 3 3-2 4 4 2v4l-4 2 2 4-3 3-4-2-2 4h-4l-2-4-4 2-3-3 2-4-4-2v-4l4-2zM21 16a5 5 0 1 0-10 0 5 5 0 1 0 10 0');
const friends=icon('M16 10a5 5 0 1 0-10 0 5 5 0 0 0 10 0M2 27v-3a9 6 0 0 1 18 0v3 M21 5a5 5 0 0 1 0 10M23 18q7 2 7 9');
const globe=icon('M29 16A13 13 0 1 0 3 16a13 13 0 0 0 26 0M3 16h26M16 3c8 6 8 20 0 26-8-6-8-20 0-26z');
const pin=icon('M16 30Q5 19 5 12a11 11 0 1 1 22 0Q27 19 16 30zM20 12a4 4 0 1 0-8 0 4 4 0 1 0 8 0');
const rotate=icon('M6 11C0 15 3 22 16 22s17-7 10-11M12 18l5 4-5 4');
const next=icon('M8 6l10 10L8 26M17 6l10 10-10 10');
const sliders=icon('M4 8h7m6 0h11M4 16h16m6 0h2M4 24h3m6 0h15M11 5h6v6h-6zm9 8h6v6h-6zM7 21h6v6H7z');
header.insertAdjacentHTML('beforeend',`
  <nav id="szLobbyTabs" aria-label="Main lobby navigation">
   <button type="button" class="on" id="szHome" aria-current="page">PLAY</button>
   <button type="button" data-lobby-tab="equipment">EQUIPMENT</button>
   <button type="button" data-lobby-tab="missions">MISSIONS</button>
   <button type="button" data-lobby-tab="rankings">LEADERBOARD</button>
   <button type="button" data-lobby-tab="news">NEWS</button>
  </nav>
  <div class="szTopStatus">
   <button id="szTopFriends" aria-label="Friends" title="Friends">${friends}<span>FRIENDS</span></button>
   <button id="szTopSettings" aria-label="Settings" title="Settings">${cog}</button>
   <button id="szProfile" aria-label="Open player account" title="Player account">${profileIcon}
    <span><b id="szLobbyName">GUEST</b><small id="szLobbyRank">SIGN IN</small></span>
   </button>
  </div>`);
const markup=`
<div id="szLobbyBody" class="szLobbyBody">
 <section class="szLobbyPlay" aria-label="Play Strikezone">
   <div class="szKicker"><i></i>OPERATION &nbsp; 01</div>
   <h1>MERIDIAN</h1>
   <div class="szLocation">${pin} TRI-SECTOR LABYRINTH</div>
   <div id="szPlayActions"></div>
 </section>
 <section class="szLobbyStage" aria-label="Selected operator preview">
   <div class="szPreviewFloor" aria-hidden="true"></div>
   <canvas id="szOperatorCanvas" aria-label="Drag to rotate your operator"></canvas>
   <div id="szPreviewFallback" class="szPreviewFallback" aria-live="polite">
     <span></span><span>LOADING OPERATOR</span>
   </div>
   <div class="szStageCaption">${rotate} DRAG TO ROTATE</div>
 </section>
 <aside class="szLobbyGear">
  <div class="szLoadHead"><span class="szKicker">OPERATOR &nbsp;<b id="szIndex">01</b></span><span class="szTeamBadge"><i></i> BLUE TEAM</span></div>
  <h2 id="szGearRole">VANGUARD</h2>
  <p id="szGearDescription">Versatile armored fighter.</p>
  <div id="szGearArmory"></div>
  <div class="szStatRow"><span>POWER</span><div><i id="szStatDamage"></i></div></div>
  <div class="szStatRow"><span>FIRE RATE</span><div><i id="szStatRate"></i></div></div>
  <div class="szStatRow"><span>RANGE</span><div><i id="szStatRange"></i></div></div>
  <div class="szPowerLabel">${icon(profiles[3])}<span>SHIELD POWER<small>3s defense &nbsp; / &nbsp; 60s cooldown</small></span></div>
 </aside>
</div>
<section class="szRosterStrip" aria-label="Operator selection">
 <header><span>SELECT OPERATOR</span><i></i><span id="szStats"><b id="szLobbyXP">0</b> XP &nbsp; &nbsp; / &nbsp; &nbsp; <b id="szLobbyKills">0</b> KILLS</span></header>
 <div id="szRosterItems" class="szRosterItems"></div>
</section>
<div class="szFoot">
 <button type="button" id="szFieldTraining">${cog} TRAINING & SETTINGS</button>
 <button type="button" id="szManual">CONTROLS</button>
 <button type="button" id="szAudio">SOUND</button>
 <button type="button" id="szExpand">FULLSCREEN</button>
 <small>STRIKEZONE &nbsp; / &nbsp; V4.0</small>
</div>

<div id="szLobbyDrawer" class="szLobbyDrawer" hidden role="dialog" aria-modal="true" aria-labelledby="szDrawerTitle">
 <div class="szDrawerCard"><header><h2 id="szDrawerTitle">EQUIPMENT</h2>
 <button type="button" id="szDrawerClose" aria-label="Close panel">✕</button></header>
 <div id="szDrawerContent"></div></div>
</div>`;
footer.insertAdjacentHTML('beforebegin',markup);
$('szGearArmory').append(armory);
$('szPlayActions').append(buttons.deploy,buttons.onlineBtn);
buttons.deploy.innerHTML='<span>QUICK BATTLE<small id="szSelectedMode">TEAM DEATHMATCH</small></span>'+next;
buttons.onlineBtn.innerHTML=globe+'<span>ONLINE ROOM</span>';
const custom=document.createElement('button');
custom.id='szCustomMatch';custom.type='button';
custom.innerHTML=sliders+'<span>CUSTOM MATCH</span>';
buttons.deploy.after(custom);
const fieldTraining=$('szFieldTraining');
const syncMode=()=>$('szSelectedMode').textContent=modes.querySelector('.selected strong')?.textContent||'TEAM DEATHMATCH';
modes.addEventListener('click',syncMode);syncMode();
$('szManual').onclick=()=>buttons.howTo.click();
$('szExpand').onclick=()=>buttons.menuFullscreen.click();
$('szAudio').onclick=()=>{buttons.menuSound.click();syncSound();};
$('szHome').onclick=()=>{closeDrawer();buttons.deploy.focus();};
function syncSound(){
 $('szAudio').textContent=buttons.menuSound.textContent.includes('OFF')?'SOUND OFF':'SOUND ON';
}
syncSound();new MutationObserver(syncSound).observe(buttons.menuSound,{childList:true,subtree:true});
const drawer=$('szLobbyDrawer'),drawerContent=$('szDrawerContent'),title=$('szDrawerTitle');
const gearMeta=[
 {role:'VANGUARD',type:'ASSAULT OPERATOR',description:'Versatile armored fighter for mid-range engagements.',weapon:0},
 {role:'RAPTOR',type:'SMG OPERATOR',description:'Light tactical kit built for close quarters.',weapon:1},
 {role:'RANGER',type:'MARKSMAN',description:'Focused precision combat at longer distances.',weapon:2},
 {role:'AEGIS',type:'SHIELD UNIT',description:'Armored breacher with a directional ballistic shield.',weapon:7},
 {role:'NOVA',type:'ENERGY OPERATOR',description:'Experimental energy cannon and shockwave support.',weapon:6},
 {role:'BLADE',type:'MELEE UNIT',description:'Fast close-combat operator with an energy blade.',weapon:8}
];
const weaponNames=['VORTEX AR','RAPTOR SMG','RANGER DMR','JUDGE 12','SPECTRE P9','PHANTOM SR','NOVA PULSE','AEGIS S8','LIGHTSABER'];

const roleForWeapon=id=>id===1?gearMeta[1]:id===2||id===5?gearMeta[2]:
 id===7?gearMeta[3]:id===6?gearMeta[4]:id===8?gearMeta[5]:
 gearMeta[0];
const lineup=$('szRosterItems');
for(const [index,role] of gearMeta.entries()){
 const item=document.createElement('button');item.type='button';
 item.className='szRosterCard';item.dataset.weapon=role.weapon;
 item.innerHTML=icon(profiles[index])+'<span><strong>'+role.role+'</strong><small>'+role.type+'</small></span>';
 item.addEventListener('click',()=>selectWeapon(role.weapon));lineup.append(item);
}
function selectWeapon(id){
 const select=$('loadoutSelect');
 if(!select||id<0||id>=select.options.length)return;
 select.value=String(id);select.dispatchEvent(new Event('change',{bubbles:true}));
}
function updateSelection(){
 const select=$('loadoutSelect');
 const weapon=Math.max(0,Math.min(8,Number(select.value)||0));
 const role=roleForWeapon(weapon);
 $('szGearRole').textContent=role.role;
 $('szIndex').textContent='0'+(1+gearMeta.indexOf(role));
 $('szGearDescription').textContent=role.description;
 const stats=[
  [76,72,64],[60,96,41],[85,38,82],[100,19,20],[65,60,43],
  [100,11,100],[78,18,71],[28,22,12],[95,30,7]
 ][weapon];
 for(const [id,val] of [['szStatDamage',stats[0]],['szStatRate',stats[1]],['szStatRange',stats[2]]]){
  $(id).style.width=val+'%';
 }
 for(const b of lineup.children){
  const selected=Number(b.dataset.weapon)===role.weapon;
  b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));
 }
 window.dispatchEvent(new CustomEvent('strike-zone-lobby-loadout',{detail:{weapon,role:role.role}}));
}
$('loadoutSelect').addEventListener('change',updateSelection);
function closeDrawer(){
 drawer.hidden=true;
 // Put old controls back into a permanently hidden home when popup closes.
 // They stay in the DOM and retain their event listeners and saved values.
 if(training.parentElement!==trainingHome)trainingHome.append(training);
 for(const id of ['howTo','menuFullscreen','menuSound']){
  if(buttons[id].parentElement!==controls)controls.append(buttons[id]);
 }
 if(modes.parentElement!==content)content.append(modes);
 drawerContent.replaceChildren();
 menu.classList.remove('drawerOpen');
}
function openDrawer(label,nodes){
 title.textContent=label;
 for(const node of nodes)drawerContent.append(node);
 drawer.hidden=false;menu.classList.add('drawerOpen');$('szDrawerClose').focus({preventScroll:true});
}
function makeParagraph(t){const p=document.createElement('p');p.textContent=t;return p;}
function openSettings(){
 const wrap=document.createElement('div');wrap.className='szSettingsWrap';
 // closeDrawer must run BEFORE moving the controls, otherwise it returns them
 // to their hidden storage and the popup appears empty on the second opening.
 closeDrawer();
 wrap.append(training,buttons.howTo,buttons.menuFullscreen,buttons.menuSound);
 openDrawer('FIELD TRAINING / SETTINGS',[wrap]);
}
function openMatch(){
 closeDrawer();
 const wrap=document.createElement('div');wrap.className='szMatchDrawer';
 wrap.append(makeParagraph('Choose your match mode, then press START CUSTOM MATCH.'),modes);
 const start=document.createElement('button');start.type='button';start.className='szDrawerAction';
 start.textContent='▶ START CUSTOM MATCH';
 start.addEventListener('click',()=>{closeDrawer();buttons.deploy.click();});
 wrap.append(start);openDrawer('CUSTOM MATCH',[wrap]);
}
function openTab(tab){
 closeDrawer();
 if(tab==='friends'){window.SZSocial?.openFriends?.();return;}
 if(tab==='equipment'){
  const description=makeParagraph('Select your operator below or change to any of the nine starting weapons.');
  const panel=document.createElement('div');panel.className='szEquipmentDrawer';
  const cards=document.createElement('div');cards.className='szEquipChoices';
  for(const role of gearMeta){
   const b=document.createElement('button');b.type='button';b.textContent=role.role+' · '+weaponNames[role.weapon];
   b.addEventListener('click',()=>{selectWeapon(role.weapon);closeDrawer();});
   cards.append(b);
  }
  panel.append(description,cards);openDrawer('EQUIPMENT',[panel]);
 }else if(tab==='missions'){
  const panel=document.createElement('div');
  panel.append(makeParagraph('FIELD TRAINING RECORD — progress is saved locally on this device.'));
  const copy=$('szTrainingSummary');if(copy){const stat=copy.cloneNode(true);stat.hidden=false;panel.append(stat);}
  else panel.append(makeParagraph('Win matches and eliminate bots to earn training XP.'));
  openDrawer('MISSIONS / TRAINING',[panel]);
 }else if(tab==='rankings'){
  const panel=document.createElement('div');
  panel.append(makeParagraph('Your local player statistics. Global online rankings have not launched.'));
  const stats=document.createElement('p');
  stats.textContent='MATCHES: '+($('careerMatches')?.textContent||'0')+
   '    KILLS: '+($('careerKills')?.textContent||'0')+
   '    XP: '+($('careerXp')?.textContent||'0');
  panel.append(stats);openDrawer('PLAYER LEADERBOARD',[panel]);
 }else if(tab==='news'){
  openDrawer('STRIKEZONE NEWS',[
   makeParagraph('OPERATION MERIDIAN  /  V4.0'),
   makeParagraph('Tri-Sector Labyrinth has new port scenery, late-afternoon light and weathered surfaces. Choose Fast, High or Ultra under Settings.'),
   makeParagraph('NOVA now checks distance and cover. Direct hits deal 40 damage before protection. Splash damage falls off toward the edge of the blast.'),
   makeParagraph('A red arc shows the direction of incoming damage. Blue hit markers indicate a block.'),
   makeParagraph('Operator model by T. Choonyung / Mixamo, via the Three.js Soldier sample.')
  ]);
 }
}
$('szTopSettings').addEventListener('click',openSettings);
fieldTraining.addEventListener('click',openSettings);
$('szTopFriends').addEventListener('click',()=>openTab('friends'));
$('szProfile').addEventListener('click',()=>window.SZSocial?.openAccount?.('login'));
custom.addEventListener('click',openMatch);
$('szDrawerClose').addEventListener('click',closeDrawer);
drawer.addEventListener('click',e=>{if(e.target===drawer)closeDrawer();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!drawer.hidden){e.stopImmediatePropagation();closeDrawer();}});
for(const button of menu.querySelectorAll('[data-lobby-tab]')){
 button.addEventListener('click',()=>openTab(button.dataset.lobbyTab));
}
const summary=document.createElement('div');summary.id='szTrainingSummary';summary.className='szTrainingSummary';
summary.hidden=true;menu.append(summary);
summary.textContent='BATTLE RECORD · Matches, Kills and XP';
function refreshProfile(){
 if(menu.classList.contains('hidden'))return;
 const account=window.SZSocial?.current?.();
 $('szLobbyName').textContent=account?.name||'GUEST OPERATIVE';
 $('szLobbyRank').textContent=account?.kind==='registered'?'MY ACCOUNT':'GUEST · SIGN IN';
 $('szLobbyXP').textContent=$('careerXp')?.textContent||'0';
 $('szLobbyKills').textContent=$('careerKills')?.textContent||'0';
 summary.textContent='MATCHES: '+($('careerMatches')?.textContent||'0')+
  ' · KILLS: '+($('careerKills')?.textContent||'0')+
  ' · XP: '+($('careerXp')?.textContent||'0');
}
function syncLobbyTeam(){
 const red=$('onlineTeamRed')?.classList.contains('selected');
 const team=red?1:0;
 const badge=menu.querySelector('.szTeamBadge');
 if(badge){
  badge.classList.toggle('red',!!team);
  badge.lastChild.textContent=team?' RED TEAM':' BLUE TEAM';
 }
 window.dispatchEvent(new CustomEvent('strike-zone-lobby-team',{detail:{team}}));
}
for(const id of ['onlineTeamRed','onlineTeamBlue']){
 $(id)?.addEventListener('click',syncLobbyTeam);
}
window.addEventListener('focus',refreshProfile);
setInterval(refreshProfile,2500);
refreshProfile();updateSelection();syncLobbyTeam();
window.StrikeZoneLobby={updateSelection,selectWeapon,openTab};
})();
