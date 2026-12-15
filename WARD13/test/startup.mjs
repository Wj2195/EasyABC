import fs from 'node:fs'
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
registerHooks({
 load(url,ctx,next){
  if(url.endsWith('/three.module.min.js'))return {shortCircuit:true,format:'module',source:`
   export * from "${url}?real"
   export class WebGLRenderer{
    constructor(){this.capabilities={maxSamples:4}}
    setClearColor(){}
    setSize(w,h){this.w=w;this.h=h;globalThis.drawSize=[w,h]}
    getDrawingBufferSize(p){p.set(this.w,this.h)}
    setRenderTarget(){}
    render(s,c){if(!s.isObject3D||!c.isCamera)throw Error('bad draw')}
   }
   export class TextureLoader{async loadAsync(){return {}}}
  `}
  return next(url,ctx)
 }
})
// Load module under unique specifier to use a renderer test double.
const mobile=process.argv[2]==='mobile',portrait=process.argv.includes('portrait')
const locks=[]
const objs={}
const button=id=>objs[id]??=new TestElement()
class TestElement{
 constructor(){
 this.hidden=false;this.dataset={};this.textContent='';this.classList={toggle(){},add(){},remove(){}}
 this.style={};this.firstElementChild={style:{}};this.value='';this.children=[];this.events={}
 }
 set innerHTML(s){
   this.html=s
   for(const a of s.matchAll(/id="([^"]*)"/g))button(a[1])
 }
 get innerHTML(){return this.html}
 querySelector(){return null}
 querySelectorAll(){return []}
 addEventListener(k,f){this.events[k]=f}
 focus(){}
 append(){}
 setPointerCapture(){}
 setAttribute(){}
}
const queue=[],store=new Map()
if(process.argv.includes("low"))store.set("ward13.preferences",JSON.stringify({quality:"Low"}))
Object.assign(globalThis,{
 document:Object.assign(new TestElement(),{createElement:()=>new TestElement(),body:new TestElement(),getElementById:button,querySelectorAll:()=>[],querySelector:button}),
 innerWidth:1280,innerHeight:720,devicePixelRatio:1,window:new TestElement(),matchMedia:()=>({matches:process.argv[2]==='mobile'}),bootTimer:null,
 localStorage:{setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)},requestAnimationFrame:fn=>queue.push(fn),
 fetch:async url=>({ok:true,arrayBuffer:async()=>fs.readFileSync(new URL('../'+url.slice(2),import.meta.url)).buffer})
})
if(mobile){
 const w=portrait?390:844,h=portrait?844:390
 Object.assign(globalThis,{innerWidth:w,innerHeight:h})
 Object.assign(button('game'),{clientWidth:844,clientHeight:390})
 const light=button('lightButton')
 light.dataset.go='light';light.closest=()=>button('pad')
 document.querySelectorAll=q=>q==='[data-go]'?[light]:[]
 if(!portrait){
   document.fullscreenEnabled=true
   document.documentElement={requestFullscreen:async()=>{document.fullscreenElement=document.documentElement}}
   window.screen={orientation:{lock:async name=>{locks.push(name);if(!document.fullscreenElement)throw Error('Requires fullscreen')}}}
 }
}
let err=false
console.error=(...args)=>{console.log(...args);err=true}
await import('../game.js?entry')
const frame=async(tm)=>{await new Promise(r=>setImmediate(r));for(let fn of queue.splice(0))fn(tm)}
let time=performance.now()
const run=async(n)=>{for(let j=0;j<n;j++)await frame(time+=16.67)}
button('newGame').onclick();button('difficulty').value='Story';button('sex').value='Female'
let p=button('enter').onclick()
await run(12);await p;await run(100)
console.log(button('mission').textContent,button('prompt').innerHTML)
assert.ok(button('prompt').innerHTML.includes('Examine'))
const key=async code=>{document.events.keydown({code,preventDefault(){}});await run(2);document.events.keyup({code})}
await key('KeyE');await run(307)
assert.ok(button('mission').textContent.includes('Reception'))
await key('KeyP');assert.equal(button('heading').textContent,'Paused')
button('bagBtn').onclick();assert.equal(button('heading').textContent,'Inventory')
button('closeBag').onclick();await run(120)
await key('KeyI');await key('KeyI');await key('KeyF')
if(process.argv[2]==='mobile'){
 assert.ok(drawSize[0]>drawSize[1])
 if(!portrait){assert.ok(document.fullscreenElement);assert.equal(locks.at(-1),'landscape')}
 const pad=button('stick')
 pad.getBoundingClientRect=()=>({width:100,height:100,left:0,top:0})
 pad.onpointerdown({pointerId:1,clientX:portrait?100:50,clientY:portrait?50:0})
 const light=button('lightButton')
 light.onpointerdown({pointerType:'touch',preventDefault(){}})
 light.onclick({pointerType:'touch',detail:1})
 await run(180)
 pad.events.pointerup({pointerId:1})
 const canvas=button('game')
 canvas.events.pointerdown({pointerId:2,clientX:20,clientY:20})
 canvas.events.pointermove({pointerId:2,pointerType:'touch',clientX:portrait?20:70,clientY:portrait?70:20})
 canvas.events.pointerup({pointerId:2,type:'pointerup'})
 await key('KeyP');button('checkpoint').onclick()
 const save=JSON.parse(store.get('ward13.mercy.1'))
 console.log('touch z position',save.z)
 assert.ok(save.z<10);assert.ok(Math.abs(save.x)<.1)
 assert.ok(Math.abs(save.yaw+.27)<.001);assert.equal(save.light,true)
 if(portrait){
   Object.assign(globalThis,{innerWidth:844,innerHeight:390});window.events.resize()
   pad.onpointerdown({pointerId:3,clientX:50,clientY:0})
   assert.ok(pad.firstElementChild.style.transform.includes('-74%'))
   pad.events.pointerup({pointerId:3})
 }
 button('resume').onclick()
}
await run(40);await key('KeyP');button('quit').onclick()
assert.ok(!button('continue').hidden)
p=button('continue').onclick();await run(9);await p;await run(15)
assert.ok(button('mission').textContent.includes('Reception'))
assert.ok(!err)
console.log('OK game startup, frame submission, pickup, pause, inventory and continue')
process.exit(0)
