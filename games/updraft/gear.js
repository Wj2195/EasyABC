import {heroes} from './heroes.js'
import {account,flush} from './account.js'
import {sfx} from './sound.js'

export function heroPicker(active,inCity=false){
 return '<div id="heroGrid" class="picker">'+heroes.map((h,i)=>
   '<button type="button" class="hero '+(i===active?'chosen':'')+'" style="--ink:'+h.ink+'" '+
   (inCity?'data-action="swap-'+i+'"':'data-do="solo'+i+'"')+' aria-pressed="'+(i===active)+'">'+
   '<span class="portrait"><img alt="" src="media/'+h.file+'.webp"></span>'+
   '<span class="castName">'+h.name+'</span><span class="castPower">'+h.power+'</span>'+
   '<span class="owner">'+h.skill+' · '+h.extra+'</span></button>').join('')+'</div>'+
   '<p>Tap a hero to switch. Your cash, stats and progress stay with you.</p>'
}
const bottles=[
 ['hp','Health','#ff9178',10,'M8 16h8m-4-4v8'],
 ['xp','XP','#78fbe2',8,'M13 12l-4 5h4l-2 4 5-6h-4z'],
 ['stamina','Stamina','#ffdb79',6,'M8 18l4-4 4 4']
]
const flask=symbol=>'<svg viewBox="0 0 24 25" aria-hidden="true"><path d="M9 5v3c-8 4-7 15 3 15S23 12 15 8V5M8 2h8v3H8Z"/><path d="M6 12h12a7 7 0 1 1-12 0" fill="currentColor" opacity=".18" stroke="none"/><path d="'+symbol+'"/></svg>'
export function potions(g){
 const p=g.p
 let text='<div class="shopHeader"><strong>$'+g.cash+'</strong> Shared wallet <span>Instant use</span></div>'
 text+='<div class="brew">'+bottles.map(([stat,name,ink,cost,symbol])=>{
   let v=p[stat],max=p.max[stat]
   const choice=(boost,price,full)=>'<button data-action="drink-'+stat+'-'+(boost?'boost':'restore')+'" '+
     (full||price>g.cash||!p.hp?'disabled':'')+'><span>'+(boost?'Boost +25':'Restore +50')+'</span><b>'+
     (full?(boost?'Max':'Full'):'$'+price)+'</b></button>'
   return '<div style="--ink:'+ink+'"><div class="bottle">'+flask(symbol)+'<div>'+name+
    '<small>'+Math.ceil(v)+' / '+max+'</small></div></div><div class="level"><i style="width:'+100*v/max+'%"></i></div>'+
    choice(false,cost,v>=max)+choice(true,25,max>=150)+'</div>'
 }).join('')+'</div>'
 return text+'<p id="brewNote" role="status"></p><p class="muted">Restore refills up to 50. Boost adds 25 to your level and maximum, up to 150 for this room. '+
  (g.party.battle?'You can still be hit while shopping.':'Earn more cash in solo or co-op.')+'</p>'+
  '<button data-action="resume" class="primary">Back to flight</button>'
}
export function scoreboard(group){
 return '<div class="score"><div><span>Player</span><span>Hero</span><span>KOs</span><span>Outs</span></div>'+
   group.board.map(m=>'<div style="--ink:'+heroes[m.hero].ink+'"><strong>'+m.id+(m.peer===group.peer?' · You':'')+
   '</strong><span>'+heroes[m.hero].name+'</span><b>'+m.kos+'</b><span>'+m.outs+'</span></div>').join('')+'</div>'
}
export async function drink(g,stat,kind){
 const group=g.party,p=g.p,boost=kind==='boost',b=bottles.find(([k])=>k===stat)
 if(!b||!['boost','restore'].includes(kind)||g.purchasing||!group||group.closed||!group.mine.playing)throw Error('Enter a room to buy potions.')
 if(!p.hp)throw Error('Wait until you respawn.')
 if(g.cash<(boost?25:b[3]))throw Error('Not enough cash.')
 if(boost?p.max[stat]>=150:p[stat]>=p.max[stat])throw Error('Already full.')
 // Pause input, flush any new earnings and submit the revision with a one-use receipt.
 if(!g.save())throw Error('Reload to sync the latest wallet.')
 g.purchasing=true
 try{
   if(!await flush())throw Error('Wallet sync pending. Reconnect before buying.')
   let token=crypto.randomUUID()
   const body={token,stat,kind,value:p[stat],rev:account.rev}
   let result
   try{result=await group.call('potion',body,true)}catch(e){
     if(!/Connection lost|reach the game server/.test(e.message))throw e
     result=await group.call('potion',body,true)
   }
   const receipt=result.purchase
   if(receipt?.token!==token||receipt.rev!==account.rev+1)throw Error('Reload to check your balance.')
   account.rev=receipt.rev
   g.cash=receipt.cash
   account.save={...account.save,cash:g.cash}
   account.change()
   if(stat!=='hp'||!group.battle){
     p[stat]=Math.min(p.max[stat],p[stat]+(boost?25:50))
     if(stat==='xp')p.drained=false
     if(stat==='stamina')p.exhausted=false
   }
   sfx('pay')
 }finally{g.purchasing=false}
 if(!group.battle)g.save()
 return b[1]+(boost?' boosted':' restored')+'  ·  $'+g.cash+' remaining'
}

