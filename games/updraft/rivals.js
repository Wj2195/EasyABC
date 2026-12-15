import {V,clamp,cos,sin,turn,EDGE,nearest,STEP} from './engine.js'
import {solidAt,trace} from './city.js'
import {heroes} from './heroes.js'
import {ring,burst} from './fx.js'
import {launchBall} from './orbs.js'

const eye=o=>o.pos.clone().add(V(0,1,0))
const street=x=>clamp(nearest(x),-EDGE+STEP,EDGE-STEP)
export function exposed(g){
 const p=g.p
 return !g.room&&!g.drive&&!g.seat&&p.hp>0&&!!(p.fly||p.guard||p.held||g.charge||g.t<g.revealUntil)
}
function place(g,b,i){
 const p=g.p.pos,x=street(p.x),z=street(p.z)
 // Stay above a street even if the player is beside a tall tower.
 b.pos=V(x+[0,36,-34][i],clamp(p.y+12+i*4,24,315),z+[-41,0,0][i])
 b.vel.set(0,0,0);b.impulse.set(0,0,0)
 b.hp=b.maxHp=120;b.cool=1.5+i*.57;b.think=.13*i;b.stun=0
 b.guard=false;b.protectUntil=g.t+1.25;b.target=null;b.charge=b.swing=0
 b.focusUntil=0;b.focus=null;b.heavy=false
 b.home=V(x,b.pos.y,z);b.life=(b.life||0)+1
}
function rival(g,hero,i){
 const b={hero,name:heroes[hero].name,bot:true,kind:'hero',role:'rival',slot:i,
   fly:true,grounded:false,vel:V(),impulse:V(),yaw:0,face:0,pitch:0,strafe:0,hand:0,action:'air',duration:.48}
 place(g,b,i)
 return b
}
export function createRivals(g){
 if(g.party)return
 g.bots=[0,1,2,3].filter(id=>id!==g.hero).map((id,i)=>rival(g,id,i))
}
export function swapRival(g,newHero){
 if(!g.bots||newHero===g.hero)return
 const i=g.bots.findIndex(b=>b.hero===newHero)
 if(i<0)return
 const old=g.bots[i],next=rival(g,g.hero,i)
 next.pos.copy(old.pos);next.home.copy(old.home)
 old.hp=0
 g.bots[i]=next
 for(const b of g.bots)if(b.target===old){b.target=null;b.think=0}
}
export function drawRivals(g,models,dt){
 for(const b of g.bots||[]){
   const m=models[b.hero]
   m.root.visible=!g.room&&b.hp>0&&b.pos.distanceToSquared(g.p.pos)<360*360
   if(m.root.visible)m.update(b,dt,g.t)
 }
}
export function hitRival(g,b,amount,dir,attacker=g.p){
 if(!b.hp)return
 if(b.guard||b.protectUntil>g.t){
   b.deflect=.45;ring(eye(b),dir,1.53,heroes[b.hero].color)
   if(attacker===g.p)g.note(b.name+' blocked your hit',.95)
   return
 }
 b.hp=Math.max(0,b.hp-amount)
 b.impulse.copy(dir).normalize().multiplyScalar(Math.min(30,amount*.4))
 b.stun=.15;b.focus=attacker;b.focusUntil=g.t+3;b.think=0
 if(attacker===g.p)g.reticle=.21
 burst(eye(b),heroes[b.hero].color,.62)
 if(!b.hp){
   b.revive=g.t+13;b.target=null;b.guard=false
   ring(eye(b),V(0,1,0),4.2,heroes[b.hero].color,.61)
   if(attacker===g.p)g.note(b.name+' down  ·  Returns in 13s',2)
 }
}
function visible(g,b,o){
 return o&&o!==b&&o.hp>0&&(o!==g.p||exposed(g))&&b.pos.distanceToSquared(o.pos)<148*148&&!trace(eye(b),eye(o),.08).hit
}
function acquire(g,b){
 let closest=null,best=Infinity
 for(const o of [...g.bots,g.p]){
   if(!visible(g,b,o))continue
   const d=b.pos.distanceTo(o.pos)+(o===g.p?14:0)-(o===b.target?10:0)-(o===b.focus&&g.t<b.focusUntil?80:0)
   if(d<best){closest=o;best=d}
 }
 b.target=closest
 b.think=.17+.035*b.slot
}
function shoot(g,b,o,hurt){
 const a=eye(b),end=eye(o),dir=end.clone().sub(a).normalize()
 const strength=b.heavy?.84:.32,life=o.life
 const palm=a.addScaledVector(dir,.62)
 b.swing=b.duration;b.hand=1-b.hand;b.action='air'
 const track=()=>o.hp>0&&o.life===life&&(o!==g.p||exposed(g))?eye(o):null
 launchBall(g,b.hero,{palm,end,strength,dest:o},shot=>{
   if(!shot.dest||!track())return
   if(o===g.p)hurt(g,strength>.5?11:6,b)
   else hitRival(g,o,strength>.5?34:20,shot.dir,b)
 },track,.085*clamp(1-g.p.pos.distanceTo(b.pos)/140))
 b.cool=2.1+Math.random()*1.65
 b.heavy=Math.random()<.36
}
export function tickRivals(g,dt,hurt){
 if(!g.bots||g.party||g.room)return
 let seen=0
 for(const b of g.bots){
   if(b.hp<=0){
     if(g.t>=b.revive)place(g,b,b.slot)
     continue
   }
   if(b.pos.distanceToSquared(g.p.pos)>315**2&&b.home.distanceTo(g.p.pos)>205)place(g,b,b.slot)
   b.cool-=dt;b.think-=dt;b.stun-=dt
   b.swing=Math.max(0,b.swing-dt);b.deflect=Math.max(0,(b.deflect||0)-dt)
   if(b.think<=0||b.target===g.p&&!exposed(g)||b.target?.hp<=0)acquire(g,b)
   const o=b.target
   if(o===g.p)seen++
   const t=g.t,phase=t*.31+b.slot*2.09,dir=V(),at=b.pos
   b.guard=!!o&&b.cool>.93&&(t+b.slot*1.82)%6.8<.89
   b.charge=o&&b.cool<.72?clamp(1-b.cool/.72)*(b.heavy?.84:.32):0
   if(o){
     dir.subVectors(o.pos,at)
     const d=dir.length()
     dir.normalize()
     b.yaw=turn(b.yaw,Math.atan2(dir.x,-dir.z),9,dt);b.face=b.yaw
     b.pitch=-Math.asin(clamp(dir.y,-1,1))
     if(b.cool<=0&&d<122&&b.stun<=0&&visible(g,b,o))shoot(g,b,o,hurt)
     const side=sin(phase*2.2)*6.8
     b.strafe=side/9
     dir.multiplyScalar(clamp((d-26)*.48,-9,19)).add(V(cos(b.yaw)*side,1.6*sin(phase*2),sin(b.yaw)*side))
   }else{
     // Patrol the nearby grid. Regroup over the avenue if buildings separate rivals.
     b.home.x=street(g.p.pos.x);b.home.z=street(g.p.pos.z)
     b.home.y=clamp(g.p.pos.y+16,27,320)
     dir.copy(b.home).add(V(27*cos(phase),sin(phase)*6,27*sin(phase))).sub(at).clampLength(0,14)
     b.yaw=b.face=turn(b.yaw,Math.atan2(dir.x,-dir.z),4,dt)
     b.pitch=b.strafe=0
   }
   if(b.stun>0)dir.multiplyScalar(.1)
   b.vel.lerp(dir,1-Math.exp(-dt*4))
   const step=b.vel.clone().add(b.impulse).multiplyScalar(dt)
   b.impulse.multiplyScalar(Math.exp(-dt*4.4))
   let wall=solidAt(at.x+step.x,at.z+step.z,.7)
   if(wall&&at.y<wall.h+.7){
     b.vel.y=Math.max(11,b.vel.y)
     if(!solidAt(at.x+step.x,at.z,.7))at.x+=step.x
     else if(!solidAt(at.x,at.z+step.z,.7))at.z+=step.z
   }else{at.x+=step.x;at.z+=step.z}
   at.x=clamp(at.x,-EDGE-7,EDGE+7);at.z=clamp(at.z,-EDGE-7,EDGE+7)
   at.y=clamp(at.y+step.y,Math.max(3,(solidAt(at.x,at.z,.6)?.h||0)+.55),350)
 }
 if(seen&&!g.spotted&&g.t>=(g.nextSpot||0)){
   g.note('Rival spotted you  ·  Land and stop using powers to hide',2.7)
   g.nextSpot=g.t+16
 }
 g.spotted=seen
}
