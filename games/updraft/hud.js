import {blastRadius} from './combat.js'
import {concealed} from './abilities.js'
import {exposed} from './rivals.js'
import {heroes,heroOf} from './heroes.js'
import {stars} from './law.js'
import {camera,U,V,nearest,STEP as L,N,EDGE as E,clamp,mix,abs,sin,cos,tau,floor,min,max,hypot} from './engine.js'
import {buildings,parks,places,trace,district,lamps} from './city.js'
import {cabs,taxiHere,horizontal} from './life.js'
import {target,grabbable,aimAt,attackPath,throwGuide} from './story.js'
import {marker,when,clock,context} from './play.js'
export const $=id=>document.getElementById(id)
const paths={
 rift:'M12 2 2 8l4 5 6 2 6-2 4-5-10-6ZM4 9l8 3 8-3M9 17l-3 4m9-4 3 4m-6-4v5',
 flask:'M8 2h8v3H8zM9 5v3c-8 4-7 14 3 14S23 12 15 8V5M5 13h14m-9 4h4m-2-2v4',
 switcher:'M3 7h17l-4-4m4 4-4 4M21 17H4l4-4m-4 4 4 4',
 score:'M3 10h6v10H3zM9 4h6v16H9zM15 13h6v7h-6z',
 sound:'M11 4 5 9H2v6h3l6 5ZM15 8a6 6 0 0 1 0 8M18 4a11 11 0 0 1 0 16',
 silent:'M11 4 5 9H2v6h3l6 5ZM16 9l6 6m0-6-6 6',
 full:'M3 9V3h6M15 3h6v6M3 15v6h6m6 0h6v-6',
 controls:'M3 5h18v14H3zM6 9h.5m3 0h.5m3 0h.5m3 0h.5M6 12h.5m3 0h.5m3 0h.5m3 0h.5M8 15.5h8',
 settings:'M3 6h3m4 0h11M3 12h11m4 0h3M3 18h5m4 0h9M10 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm8 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm-6 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
 save:'M4 4h13l3 3v13H4ZM8 4v6h8V4M8 20v-6h8v6',
 map:'M3 5 9 3l6 3 6-2v15l-6 2-6-3-6 2ZM9 3v15m6-12v15',
 pause:'M8 5v14m8-14v14',
 back:'M5 5l14 14M5 19 19 5',
 arrow:'M4 12h16m-7-7 7 7-7 7',
 home:'M4 10 12 3l8 7v11H4ZM9 21v-7h6v7',
 pin:'M19 10c0 4-7 11-7 11S5 14 5 10a7 7 0 1 1 14 0ZM14 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
 star:'M12 2 14 9l8 3-8 3-2 7-2-7-8-3 8-3Z'
}
export const icon=name=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(name==='pause'?4:1.75)+'" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[name]+'"/></svg>'
const stats=[['hp','Health','#ff866b'],['xp','XP','#6bfaea'],['stamina','Stamina','#ffda72'],['sleep','Rest','#b7afff']]
export function initHUD(){
 for(let id of ['pause','map','back','full'])$(id).innerHTML=icon(id)
 $('settings').innerHTML=icon('settings')+'Settings';$('guide').innerHTML=icon('controls')+'Controls'
 $('saveIcon').innerHTML=icon('save')
 $('vitals').innerHTML=stats.map(([key,label,color])=>'<div><span>'+label+'</span><i><b id="'+key+'" style="background:'+color+'"></b></i><em id="'+key+'val"></em></div>').join('')
 for(let i=0;i<43;i++){
  let e=document.createElement('i')
  e.style.cssText='left:'+Math.random()*99+'%;top:'+Math.random()*89+'%;animation-delay:-'+Math.random()*16+'s;animation-duration:'+(6+Math.random()*11)+'s'
  $('embers').appendChild(e)
 }
}
let until=0,lastToast=''
export function notify(msg,secs=3.7){
 let now=performance.now()
 if(msg===lastToast&&now<until+700)return
 lastToast=msg;until=now+secs*1000;$('toast').textContent=msg
}
const gold='#ffb572',cyan='#6ffbe4'
const ctx=$('overlay').getContext('2d')
let dpr=1,w=1,h=1
export function sizeHUD(width=innerWidth,height=innerHeight){
 w=width;h=height;dpr=min(devicePixelRatio||1,2)
 ctx.canvas.width=w*dpr;ctx.canvas.height=h*dpr
 ctx.setTransform(dpr,0,0,dpr,0,0)
}
function project(p){
 let v=p.clone().project(camera)
 return [(v.x+1)*w/2,(1-v.y)*h/2,v.z>1||v.z< -1]
}
function circle(c,x,y,r,fill,stroke,width=2){
 c.beginPath();c.arc(x,y,r,0,tau)
 if(fill){c.fillStyle=fill;c.fill()}
 if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
}
function label(x,y,txt,col,large=false){
 ctx.font=(large?'bold 13px':'bold 12px')+' Arial';ctx.textAlign='center';ctx.textBaseline='middle'
 let width=ctx.measureText(txt).width
 ctx.fillStyle='#081821e8';ctx.beginPath();ctx.roundRect(x-width*.5-7,y-10,width+14,20,4);ctx.fill()
 ctx.fillStyle=col;ctx.fillText(txt,x,y+.5)
}
function point(p,txt,col,clamped=false){
 let [x,y,behind]=project(p)
 let off=x<27||x>w-27||y<48||y>h-103||behind
 if(!clamped&&off)return
 if(off){
   let angle=Math.atan2((y-h*.5)*(behind?-1:1),(x-w*.5)*(behind?-1:1))
   let r=min((w/2-53)/max(.01,abs(cos(angle))),(h/2-(h>560?122:74))/max(.01,abs(sin(angle))))
   x=w/2+cos(angle)*r;y=h/2+sin(angle)*r
   ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(15,0);ctx.lineTo(2,-7);ctx.lineTo(2,7);ctx.fill();ctx.restore()
 }else{
  ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);ctx.fillStyle='#071b23b8';ctx.fillRect(-8,-8,16,16)
  ctx.strokeStyle=col;ctx.lineWidth=2;ctx.strokeRect(-8,-8,16,16);ctx.fillStyle=col;ctx.fillRect(-3,-3,6,6);ctx.restore()
 }
 label(clamp(x,55,w-55),y-25,txt,col)
}
function optics(g){
 const sun=U.sun.value,day=U.day.value,weather=1-U.gloom.value
 let cam=camera.position
 ctx.save();ctx.globalCompositeOperation='screen'
 const halo=(x,y,r,c,a)=>{
   let gradient=ctx.createRadialGradient(x,y,0,x,y,r)
   gradient.addColorStop(0,c);gradient.addColorStop(.25,c+'72');gradient.addColorStop(1,c+'00')
   ctx.fillStyle=gradient;ctx.globalAlpha=clamp(a);ctx.fillRect(x-r,y-r,r*2,r*2)
 }
 if(sun.y>.0&&day>.24&&weather>.36){
   const loc=cam.clone().addScaledVector(sun,1400)
   let [x,y,behind]=project(loc)
   if(!behind&&x>-.18*w&&x<1.18*w&&y>-.15*h&&y<h&&!trace(cam,loc).hit){
     let a=day*weather*.48
     halo(x,y,.235*h,'#ffbc71',a)
     halo(x,y,.058*h,'#fff5bf',a+.22)
     halo(w*.6-x*.2,h*.6-y*.2,.051*h,'#5ddabf',a*.179)
     halo(w*.76-x*.52,h*.76-y*.52,.1*h,'#ffb879',a*.127)
   }
 }
 if(day<.76&&cam.y<43){
   let strength=1-day*.99
   for(let [x,y,z] of lamps){
    if(abs(x-cam.x)>72||abs(z-cam.z)>72)continue
    let pt=V(x,y,z),[X,Y,behind]=project(pt)
    if(behind||X<0||X>w||Y<0||Y>h||trace(cam,pt).hit)continue
    let size=clamp(h*1.3/pt.distanceTo(cam),8,95)
    halo(X,Y,size*.83,'#ffb664',strength*.49)
    halo(X,Y,size*.26,'#fff5c1',strength*.96)
   }
 }
 ctx.restore()
}
// Draw in screen space so a narrow path remains visible on phones and in software mode.
function trajectory(g,line,preview){
 let [x,y,back]=project(line.end),[sx,sy,hidden]=project(line.palm)
 if(back||x<0||x>w||y<0||y>h)return
 if(hidden){sx=w*.42;sy=h*.75}
 const age=preview?0:clamp((g.t-line.born)/line.life)
 const cost=line.kind==='lift'?(line.range===92?24:g.party?.battle?16:12):line.kind==='volley'?22:9+Math.round(21*line.strength)
 const low=preview&&g.p.xp<cost
 const ink=low?gold:heroes[line.id??g.hero]?.ink||cyan
 const r=10+line.strength*3
 ctx.save()
 ctx.globalAlpha=1-age*age
 ctx.lineCap='round'
 const stroke=(color,width)=>{
  ctx.strokeStyle=color;ctx.lineWidth=width
  ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(x,y);ctx.stroke()
 }
 stroke('#061e3099',preview?5:8)
 ctx.shadowColor=ink;ctx.shadowBlur=7
 if(preview){
   ctx.setLineDash([8,7]);ctx.lineDashOffset=-g.t*38
   stroke(ink,2.6);ctx.setLineDash([])
 }else{
   stroke(ink,4+2*line.strength);stroke('#ffffff',1.7)
 }
 const head=preview?(g.t*1.5)%1:line.moving?1:clamp(age*2.45)
 circle(ctx,mix(sx,x,head),mix(sy,y,head),preview?3.5:5+line.strength*3,'#fff',ink,2)
 ctx.shadowBlur=0
 if(line.moving){ctx.restore();return}
 const size=preview?r+1.3*sin(g.t*6):r+age*(18+line.strength*14)
 circle(ctx,x,y,size,null,'#06212b9c',5)
 circle(ctx,x,y,size,null,ink,2)
 circle(ctx,x,y,2.4,ink)
 if(preview){
   let name=line.dest?.disguised?'CIVILIAN':line.dest&&concealed(line.dest,g.t)?'CONTACT':line.dest?.peer?line.dest.id:line.dest?.bot?line.dest.name:line.dest?.jetpack?'JETPACK':line.dest?.role?.toUpperCase()||line.dest?.name||(line.hit?'WALL':line.contact?'IMPACT':'RANGE')
   let range=Math.round(line.start.distanceTo(line.end))
   let above=abs(x-w*.5)<85&&abs(y-h*.5)<54?min(y-29,h*.5-43):y-29
   label(clamp(x,77,w-77),above<18?y+31:above,name+'  ·  '+range+' m',ink)
 }
 ctx.restore()
}
// The corners belong to the selected power. Blast always uses the centre reticle.
function powerMarker(g,line,held){
 const o=line.dest,ink=heroes[g.hero].ink,name=line.name.toUpperCase()
 if(!o){
   if(held)label(w*.5,h*.5+41,'NO LOCK  ·  '+line.range+' m',ink)
   return
 }
 const [x,y,back]=project(line.end)
 if(back||x<19||x>w-19||y<22||y>h-22){
   if(held)point(line.end,name,ink,true)
   return
 }
 const r=held?19:14
 ctx.save();ctx.lineWidth=2;ctx.strokeStyle=ink;ctx.shadowColor='#0e1522';ctx.shadowBlur=3
 ctx.beginPath()
 for(const i of [-1,1])for(const j of [-1,1]){
   ctx.moveTo(x+i*(r-6),y+j*r);ctx.lineTo(x+i*r,y+j*r);ctx.lineTo(x+i*r,y+j*(r-6))
 }
 ctx.stroke();ctx.restore()
 if(held){
   const title=o.name||o.id||(o.role||o.kind||'target').toUpperCase()
   label(clamp(x,85,w-85),y>h-58?y-35:y+35,name+' · '+title+' · '+Math.round(line.start.distanceTo(line.end))+' m',ink)
 }
}
function markWorld(g,m){
 let p=g.p,preview=g.aimSkill?.key
 const aiming=g.charge&&!g.drive&&!g.seat?attackPath(g,'air',p.charge):
   preview==='KeyF'&&!p.held&&!(p.anchor?.until>g.t)?attackPath(g,'extra'):
   preview==='KeyG'&&!p.held?attackPath(g,'skill'):null
 let lock=aiming?aiming.dest:!g.drive&&!g.seat?target(g):null,dist=m?.pos.distanceTo(p.pos)
 ctx.clearRect(0,0,w,h)
 if(!g.room)optics(g)
 if(!g.room)for(const o of g.bots||[]){
   if(o.hp<=0||concealed(o,g.t))continue
   let d=o.pos.distanceTo(p.pos)
   if(d>160||trace(camera.position,aimAt(o)).hit)continue
   let [x,y,behind]=project(o.pos.clone().add(V(0,2.4+min(d*.023,4),0)))
   if(behind||x<8||x>w-8||y<28||y>h-26)continue
   let hero=heroes[o.hero],inSight=o.target===p&&exposed(g),ink=inSight?'#ff927a':hero.ink
   label(clamp(x,72,w-72),y-8,hero.name+' · BOT'+(o.prisonUntil>g.t?' · Locked':o.reflectUntil>g.t||o.hero===4&&o.guard?' · Reflect':o.guard?' · Shield':inSight?' · !':' · '+Math.round(d)+' m'),ink)
   ctx.fillStyle='#061620';ctx.fillRect(x-26,y+4,52,5)
   ctx.fillStyle=ink;ctx.fillRect(x-25,y+5,50*clamp(o.hp/o.maxHp),3)
   if(o===lock)circle(ctx,x,y+17,4,null,ink,2)
 }
 if(g.party)for(const o of g.party.avatar.values()){
   if(!o.visible||concealed(o,g.t))continue
   let d=o.pos.distanceTo(p.pos),ink=heroes[o.hero].ink
   let [x,y,behind]=project(o.pos.clone().add(V(0,2.35+min(d*.018,5),0)))
   if(!behind&&x>16&&x<w-16&&y>24&&y<h-18){
     const shield=o.guard||o.safeUntil>performance.now()
     label(clamp(x,76,w-76),y-8,o.id+' · '+(o.prisonUntil>g.t?'LOCKED':o.reflectUntil>g.t||o.hero===4&&o.guard?'REFLECT':shield?'SHIELD':Math.round(d)+' m'),ink)
     if(g.party.battle&&o===lock)circle(ctx,x,y+17,5,null,'#ff9a6e',2)
     ctx.fillStyle='#051a25';ctx.fillRect(x-24,y+5,48,5)
     ctx.fillStyle=ink;ctx.fillRect(x-23,y+6,46*clamp(o.hp/(o.maxHp||100)),3)
   }
 }
 if(!g.drive&&!g.seat){
  let col=p.guard?'#77fff3':g.reticle>0?'#ffb887':'#ffffff'
  let x=w/2,y=h/2
  circle(ctx,x,y,2.1,col,'#13273569',1)
  ctx.shadowColor='#08151d';ctx.shadowBlur=3
  for(let i=0;i<4;i++){ctx.beginPath();ctx.arc(x,y,8+g.reticle*20,i*tau/4-.42,i*tau/4+.42);ctx.strokeStyle=col;ctx.lineWidth=1.8;ctx.stroke()}
  ctx.shadowBlur=0
  if(aiming?.lock)powerMarker(g,aiming,true)
  else if(aiming)trajectory(g,aiming,true)
  else if(g.blastTrail)trajectory(g,g.blastTrail,false)
  if(!aiming&&!preview&&!p.guard&&p.hp>0&&!p.held&&!g.room&&!p.captor&&!p.toss&&!(p.prisonUntil>g.t)){
    const ready=!(g.skillReady?.[g.hero]>g.t)&&p.xp>=[g.party?.battle?16:12,24,16,25,22][g.hero]
    const extra=!(g.extraReady?.[g.hero]>g.t)&&p.xp>=heroOf(g).cost&&!(p.anchor?.until>g.t)
    const primary=ready&&attackPath(g,'skill')
    if(primary?.dest)powerMarker(g,primary,false)
    else if(extra&&(!ready||g.hero===0))powerMarker(g,attackPath(g,'extra'),false)
  }
  if(p.charge>0){
    let full=p.charge>=1,ink=p.xp<9+Math.round(p.charge*21)?'#ffb572':full?'#f4ffca':cyan
    circle(ctx,x,y,22,null,'#08131fb5',6)
    ctx.beginPath();ctx.arc(x,y,22,-Math.PI/2,tau*p.charge-Math.PI/2)
    ctx.lineWidth=3.5;ctx.strokeStyle=ink;ctx.stroke()
    label(x,y+41,p.xp<9+Math.round(p.charge*21)?'LOW XP':(full?'RELEASE':Math.floor(p.charge*100)+'%')+'  ·  '+Math.round(blastRadius(p.charge))+' m',ink)
  }else if(p.guard)label(x,y+42,g.hero===4?'REFLECT  ·  100%':'SHIELD  ·  75%',heroOf(g).ink)
  if(p.held){
    const arc=throwGuide(g)
    for(let i=1;i<arc.length;i++){
      const [ax,ay,behind]=project(arc[i])
      if(!behind)circle(ctx,ax,ay,i===arc.length-1?4.1:2.2,(i+Math.floor(g.t*10))%4?'#72ffe6':'white','#0a293e',1)
    }
    label(x,y+42,'THROW',cyan)
  }
  if(g.event?.invasion&&g.event.dangerUntil>g.t)label(x,y-52,g.event.warning+'  ·  EVADE','#ff9e79')
  if(p.prisonUntil>g.t)label(x,y+62,'PRISON · '+Math.ceil(p.prisonUntil-g.t)+'s',gold)
  else if(p.captor)label(x,y+62,'SHIELD TO ESCAPE',gold)
  else if(p.reflectUntil>g.t||p.mistUntil>g.t||p.surgeUntil>g.t||p.anchor?.until>g.t){
    const left=Math.ceil(Math.max(p.reflectUntil||0,p.mistUntil||0,p.surgeUntil||0,p.anchor?.until||0)-g.t)
    label(x,y+65,(p.anchor?'RETURN':heroOf(g).extra.toUpperCase())+' · '+left+'s',heroOf(g).ink)
  }
  let lift=!aiming&&!p.held&&grabbable(g)
  let picked=p.held||lift
  if(picked&&!concealed(picked,g.t)){
    let at=aimAt(picked)
    let [sx,sy,back]=project(at)
    if(!back&&sx>0&&sx<w&&sy>0&&sy<h){
      let title=picked.name||picked.id||({crate:'Crate',car:'Car',police:'Police',criminal:picked.jetpack?'Jetpack':'Crew'})[picked.role||picked.kind]
      let help=p.held?'Throw':g.touch?'Lift':'G · Lift'
      let tag=title+'   /   '+help
      let rise=picked.kind==='aircraft'?42:picked.kind==='person'?35:26
      let yy=clamp(sy-rise,18,h-28)
      if(abs(sx-w*.5)<88&&abs(yy-h*.5)<44)yy=h*.5-53
      if(!p.held)circle(ctx,sx,sy,12,null,'#84fff1aa',1.5)
      label(clamp(sx,75,w-75),yy,tag,cyan)
    }
  }
  let civ=lock?.role==='civilian'?lock:g.lastCivilian
  if(civ&&(civ===lock||g.t<g.civilianUntil)&&!civ.held&&civ.pos.distanceTo(p.pos)<82&&!trace(camera.position,aimAt(civ)).hit){
    let [sx,sy,back]=project(civ.pos.clone().add(V(0,civ.down?.65:2.07,0)))
    if(!back){ctx.fillStyle='#080e17d9';ctx.fillRect(sx-21,sy,42,5);ctx.fillStyle='#ffc47d';ctx.fillRect(sx-20,sy+1,40*clamp(civ.hp/100),3)}
  }
  if(g.party?.battle){
    if(!p.hp)label(w/2,h*.4,'RESPAWN  ·  '+Math.ceil(g.party.respawn)+'s','#ffb780',true)
    else if(g.party.safe>.05)label(w/2,h*.39,'PROTECTED  ·  '+Math.ceil(g.party.safe)+'s',cyan)
    if(m&&dist>4.8){
      let at=m.pos.clone().add(V(0,1,0)),[mx,my,back]=project(at)
      if(back||mx<18||mx>w-18||my<25||my>h-25)point(at,m.label+' · '+Math.round(dist)+' m',m.color,true)
    }
    return
  }
  if(g.room)return
  for(let o of g.fleet){
    if(o.hidden||o.held||o.thrown||o.disabled)continue
    let d=o.pos.distanceTo(p.pos)
    if(d>189||trace(camera.position,o.pos).hit)continue
    let [sx,sy,back]=project(o.pos.clone().add(V(0,o.plane?6.4:3.7,0)))
    if(back||sx<50||sx>w-50||sy<20||sy>h-50)continue
    if(o!==aiming?.dest&&o!==lift&&o!==g.waypoint?.air)label(sx,sy-10,o.name+' · '+Math.round(d)+' m','#b0defd')
    if(o.hp<o.maxHP||o===lock){ctx.fillStyle='#09212b';ctx.fillRect(sx-27,sy+6,54,6);ctx.fillStyle='#ffc282';ctx.fillRect(sx-26,sy+7,52*clamp(o.hp/o.maxHP),4)}
  }
  let b=g.lastBuilding
  if(b&&g.t<g.buildingUntil&&b.hit.distanceTo(p.pos)<175){
    let pct=Math.ceil(b.hp/b.strength*100)
    let name=b.place?.name||'Structure'
    let state=b.flattening?'Collapsed':(b.burn?'On fire · ':'')+pct+'%'
    let yy=h*.5-(h<420?82:94)
    label(w*.5,yy,name+'   /   '+state,b.burn||b.flattening?'#ffac7d':'#dbf8f9')
    ctx.fillStyle='#061826cc';ctx.fillRect(w*.5-56,yy+13,112,5)
    ctx.fillStyle=pct>55?cyan:'#ffa36d';ctx.fillRect(w*.5-55,yy+14,1.1*pct,3)
  }
  for(let o of [...(g.incident?.team||[]),...g.pursuit,...(g.event?.targets||[])]){
   let d=o.pos.distanceTo(p.pos)
   if(o.hp<=0||o.held||o.thrown||d>(o.model?160:73))continue
   let v=o.pos.clone().add(V(0,o.species?o.radius+1.16:o.model?5.2:2.26,0))
   let [x,y,behind]=project(v)
   if(behind||x<0||x>w||y<0||y>h||trace(camera.position,v,.03).hit)continue
   let col=o.prisonUntil>g.t?'#ffdb78':o.species?o.huge?'#ff8a54':'#ff6186':o.model?gold:o.role==='police'?'#65baff':'#ff7165'
   if((o===lock||o.huge||o.prisonUntil>g.t)&&!aiming){
    if(o===lock)circle(ctx,x,y+11,8,null,col,2)
    if(d<48||o.model)label(x,y-17,o.prisonUntil>g.t?'LOCKED · '+Math.ceil(o.prisonUntil-g.t)+'s':o.jetpack?'JETPACK':(o.name||o.role).toUpperCase(),col)
   }
   ctx.fillStyle='#091922d9';ctx.fillRect(x-15,y-2,30,6)
   ctx.fillStyle=col;ctx.fillRect(x-14,y,28*clamp(o.hp/(o.maxHp||(o.role==='meteor'?188:100))),3)
  }
  for(let a of places){
   let d=p.pos.distanceTo(a.door)
   if(d>55||d<4||g.waypoint?.pos===a.door)continue
   let v=a.door.clone().add(V(0,3.3,0))
   if(!trace(camera.position,v).hit)point(v,a.closed?'Rebuilding':a.title,a.closed?gold:cyan)
  }
  let cab=taxiHere(p.pos,26)
  if(cab&&p.pos.distanceTo(cab.pos)>4.8&&g.waypoint?.pos!==cab.pos)point(cab.pos.clone().add(V(0,2.59,0)),'Taxi','#ffe279')
 }
 if(m&&!g.room&&(dist>(m.pos===g.incident?.pos?25:g.drive?5:g.event?34:4.8))){
   let txt=Math.round(dist)+' m'
   if(dist>999)txt=(dist/1000).toFixed(2)+' km'
   point(m.pos.clone().add(V(0,2.6,0)),txt,m.color,true)
 }
}
let mapBase
export function makeMap(){
 const b=document.createElement('canvas');b.width=b.height=1800;let c=b.getContext('2d')
 c.translate(900,900);c.fillStyle='#1e3540';c.fillRect(-E-17,-E-17,2*E+34,2*E+34)
 for(let i=-N;i<=N;i++){
  let x=i*L;c.fillStyle='#577180';c.fillRect(x-7,-E-10,14,E*2+20);c.fillRect(-E-10,x-7,2*E+20,14)
 }
 for(let b of buildings){c.fillStyle=b.place?'#589e9a':b.h>90?'#405865':'#2d4652';c.fillRect(b.a,b.c,b.w,b.d)}
 for(let p of parks){c.fillStyle='#25554e';c.fillRect(p.x-41,p.z-41,82,82)}
 mapBase=b
}
export function drawMap(g,large=false,focus=null){
 let c=$(large?'cityMap':'radar').getContext('2d'),w=c.canvas.width
 c.clearRect(0,0,w,w);c.save();c.translate(w/2,w/2)
 let size=large?1670:g.drive?351:g.p.pos.y>52?518:256,r=w/size,p=g.room?g.room.door:g.p.pos,ox=large?0:p.x,oz=large?0:p.z
 let x=a=>(a-ox)*r,y=a=>(a-oz)*r
 c.fillStyle='#0b202e';c.fillRect(-w/2,-w/2,w,w)
 c.drawImage(mapBase,x(-900),y(-900),1800*r,1800*r)
 let markerNow=marker(g),dest=focus||markerNow?.pos
 if(dest){
  c.strokeStyle='#85fae5';c.globalAlpha=.85;c.lineWidth=large?3:4;c.setLineDash([7,8]);c.beginPath();c.moveTo(x(p.x),y(p.z))
  if(g.drive){
   // Stops sit on north-south roads. Route via a cross street between blocks.
   let sx=nearest(p.x),sz=nearest(p.z),tx=nearest(dest.x)
   if(abs(p.z-sz)<10)sx=p.x
   if(sx!==tx){
    let next=sz+Math.sign(dest.z-p.z)*L
    if(abs(p.z-sz)>10&&abs(next)<=E&&abs(next-p.z)+abs(next-dest.z)<abs(sz-p.z)+abs(sz-dest.z))sz=next
    c.lineTo(x(sx),y(sz));c.lineTo(x(tx),y(sz))
   }
   c.lineTo(x(tx),y(dest.z))
  }
  c.lineTo(x(dest.x),y(dest.z));c.stroke();c.setLineDash([]);c.globalAlpha=1
 }
 function dot(a,col,text='',radius=large?9:13){
  let X=x(a.x),Y=y(a.z)
  circle(c,X,Y,radius,col,'#102430',2.8)
  if(text){c.font='bold '+(large?15:18)+'px Arial';c.fillStyle='#10212b';c.textAlign='center';c.textBaseline='middle';c.fillText(text,X,Y+1)}
 }
 for(let b of buildings)if(b.burn||b.closed){c.fillStyle=b.closed?'#696666':'#dc653b';c.fillRect(x(b.a),y(b.c),b.w*r,b.d*r)}
 if(!g.party?.battle)for(let o of g.fleet)if(!o.disabled&&!o.hidden)dot(o.pos,'#a1d6ff',o.plane?'P':'H',large?11:13)
 if(!large)for(let a of cabs)dot(a.pos,'#ffd15f','T',12)
 for(let a of places)dot(large?a:a.door,a.closed?'#8796a2':cyan,a.id==='fuel'?'F':a.letter,large?11:14)
 for(let b of g.bots||[])if(b.hp>0&&!concealed(b,g.t))dot(b.pos,heroes[b.hero].ink,heroes[b.hero].name[0],large?12:13)
 if(g.party)for(let other of g.party.avatar.values())if(!other.room&&!concealed(other,g.t)&&(!g.party.battle||other.visible))dot(other.pos,heroes[other.hero].ink,heroes[other.hero].name[0],large?12:14)
 if(g.incident)dot(g.incident.pos,gold,'!',large?11:15)
 if(g.event)for(let o of g.event.targets)if(o.hp>0)dot(o.pos,o.huge?'#ffa03b':'#ff625d',o.huge?'★':'!',o.huge?19:14)
 if(g.ghost)dot(g.ghost.position,'#d0bdff','?',13)
 if(dest)circle(c,x(dest.x),y(dest.z),large?17:20,null,'#fff',3)
 if(!large)for(let o of [...(g.incident?.team||[]),...g.pursuit])if(o.hp>0)dot(o.pos,o.role==='police'?'#44adff':'#ff5243','',5.8)
 c.save();c.translate(x(p.x),y(p.z));c.rotate(g.p.yaw)
 c.fillStyle='#fff';c.lineWidth=3;c.strokeStyle='#0b1720';c.beginPath();c.moveTo(0,-20);c.lineTo(14,15);c.lineTo(0,9);c.lineTo(-14,15);c.closePath();c.fill();c.stroke();c.restore()
 c.font='bold 22px Arial';c.textAlign='center';c.fillStyle='white';c.fillText('N',0,-w/2+30)
 c.restore()
}
const html=(el,msg)=>{if($(el).innerHTML!==msg)$(el).innerHTML=msg}
const text=(el,msg)=>{if($(el).textContent!==msg)$(el).textContent=msg}
let lastMap=-1,lastTips=''
function prompts(g){
 let a=g.incident,p=g.p,b=g.room,tag='',title='',body='',sides=false
 if(g.party?.battle){
  const group=g.party,me=group.mine,lead=group.board[0]
  tag='Battle   /   '+me.kos+' KO'+(me.kos===1?'':'s')
  title=group.gone?'Room closed':!p.hp?'Respawn · '+Math.ceil(group.respawn)+'s':group.playing<2?'Waiting for rivals':lead.kos?lead.id+' · '+lead.kos+' KO'+(lead.kos===1?'':'s'):'Free for all'
  body=group.gone?'Leave from the menu.':group.playing<2?'Share code '+group.code:(g.touch?'Tap Face to aim.':'T to face a rival.')+' Earn KOs to take the lead.'
 }else if(g.seat){
  tag='Aboard   /   '+g.seat.code;title=g.seat.name;body=g.touch?'Drag to look around. Tap Leave to fly.':'Look around. Press E to fly.'
 }else if(b){
  tag='Indoors';title=b.name;body=b.about+' Walk to the glass doors to leave.'
 }else if(g.drive){
  tag='Taxi shift';title=g.ride.onboard?'Drop off  ·  $'+g.ride.fare:'Pick up passenger';body=g.touch?'Hold Gas, steer with the stick. Brake in the yellow ring.':'W/S drive · A/D steer. Brake with Space in the yellow ring.'
 }else if(g.waypoint){
  tag='Waypoint';title=g.waypoint.label;body=g.waypoint.air?'Fly close and use Ride to board.':'Follow the mint marker. Open the map to change course.'
 }else if(g.event?.invasion){
  const e=g.event
  tag='Sky rift  /  '+Math.ceil(e.timer)+'s'
  title='Wave '+e.round+' / 3  ·  '+e.left+' left'
  body=e.next?'Reinforcements incoming':(g.touch?'Tap here':'Press T')+' to face an alien. Dodge red beams.'
 }else if(g.event){
  tag=(g.event.wave?'Wave '+g.event.wave:'Emergency')+'   /   '+Math.ceil(g.event.timer)+'s'
  title=g.event.type==='meteor'?'Meteor inbound':'Alien incursion'
  body=g.event.type==='meteor'?'Fly up. Blast the meteor before impact.':'Bring down all three craft with Blast.'
 }else if(g.party&&!g.party.gone){
  tag='Squad';title='Next wave';body='Regroup in '+Math.max(0,Math.ceil(-g.party.age))+' seconds.'
 }else if(a){
  tag=a.side?(a.side==='police'?'Police assist':'Crew job'):'City dispatch';title=a.title
  sides=!a.side&&p.pos.distanceTo(a.pos)<73
  body=a.side?(a.side==='police'?'Stop the red crew.':'Stop officers in blue.')+' '+a.team.filter(o=>o.hp>0&&o.role!==a.side).length+' left.':sides?'Pick a side or attack first.':'Fly to the orange marker. Help police or back the crew.'
 }else{
  tag='Free roam';title='Utropolis';body='Take a taxi shift or explore until the next dispatch.'
 }
 text('taskType',tag);text('task',title);text('detail',body);$('sides').hidden=!sides
 let c=context(g)
 $('use').hidden=!c||!!g.seat&&g.touch
 if(c)text('use',(g.touch?'':'E   ·   ')+c.label)
 let tips=g.seat?'Mouse|Look around|E|Leave aircraft|M|Map|P|Pause':g.drive?'W S|Drive|A D|Steer|Space|Brake|M|Map':''
 if(!g.seat&&!g.drive){
   const hero=heroOf(g)
   const wait=Math.ceil((g.skillReady?.[g.hero]||0)-g.t),cd=Math.ceil((g.extraReady?.[g.hero]||0)-g.t)
   const key='G|'+(p.held?'Throw':hero.skill+(wait>0?' '+wait+'s':''))
   const extra='F|'+(p.anchor?'Return':hero.extra+(cd>0?' '+cd+'s':''))
   if(g.room)tips='WASD|Walk|E|Use|'+key+'|Click|Blast|K|Fight|P|Pause'
   else tips=key+'|'+extra+'|Space|'+(p.fly?'Rise':'Fly')+'|C|Land|J|Blast|Q|Shield|'+
      (g.party?.battle?'T|Face|B|Potions':'Shift|Boost|M|Map')
 }
 if(tips!==lastTips){
   lastTips=tips;$('tips').innerHTML=tips.split('|').map((s,i)=>i%2?'<span>'+s+'</span>':'<kbd>'+s+'</kbd>').join('')
 }
}
export function paint(g){
 let p=g.p
 text('area',g.party?heroOf(g).name+' · '+g.party.status:g.room?g.room.title:district(p.pos))
 text('squadInfo',g.party?heroOf(g).name+' · '+g.party.status:'')
 $('squadInfo').hidden=!g.party
 const state=p.mistUntil>g.t?'Mist':g.bots&&!g.room&&!g.seat&&!g.drive?(!exposed(g)?'Hidden':g.spotted?'Spotted':'Visible'):''
 text('climate',clock(g.hour)+' · '+g.weather+(state?' · '+state:''))
 $('climate').style.color=state==='Spotted'?'#ffb387':state==='Hidden'?'#8ffae0':''
 text('money','$'+g.cash)
 text('morale',g.party?.battle?g.party.mine.kos+' KO / '+g.party.mine.outs+' out':(g.morale>=30?'Hero':g.morale<=-30?'Outlaw':'Rep')+' '+(g.morale>0?'+':'')+g.morale)
 $('morale').style.color=g.morale<0?'#ffa478':'#d9ebf1'
 text('wanted',stars(g)?'Wanted  '+'★'.repeat(stars(g))+'  '+Math.ceil(g.clearIn)+'s':'')
 for(let [id] of stats){$(id).style.transform='scaleX('+p[id]/(p.max?.[id]||100)+')';text(id+'val',String(Math.ceil(p[id])))}
 let speed=Math.round(p.vel.length()*3.6)
 text('speed',g.seat?Math.round(p.pos.y)+' M ALT   /   '+speed+' KM/H':g.room?'INDOORS':g.drive?speed+' KM/H':p.fly||!p.grounded?Math.round(p.pos.y)+' M ALT   /   '+speed+' KM/H':speed>15?'RUNNING':'ON FOOT')
 $('injury').style.opacity=g.damage
 $('toast').classList.toggle('show',performance.now()<until)
 let m=marker(g)
 $('nav').hidden=!m||g.room||g.touch
 if(m)text('nav',m.label+'   ·   T to face')
 if(lastMap<0||g.t-lastMap>.087||g.t<lastMap){drawMap(g);lastMap=g.t}
 markWorld(g,m);prompts(g)
}
