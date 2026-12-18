// The same landscape coordinate space is used by rendering, menus, drag and aim.
export function layout(width,height,mobile){
 const rotated=mobile&&height>width
 return {rotated,width:rotated?height:width,height:rotated?width:height}
}
export function pointAt(view,box,event){
 const u=(event.clientX-box.left)/box.width,v=(event.clientY-box.top)/box.height
 return view.rotated?[v,1-u]:[u,v]
}
export function movement(view,x,y){return view.rotated?[y,-x]:[x,y]}
export async function landscape(doc,display){
 const root=doc.documentElement
 try{
  if(!doc.fullscreenElement&&!doc.webkitFullscreenElement){
   let enter=root.requestFullscreen||root.webkitRequestFullscreen
   if(enter)await enter.call(root,{navigationUI:'hide'})
  }
 }catch{}
 try{await display?.orientation?.lock?.('landscape')}catch{}
}
// A single owner prevents a second finger, a key repeat or a cancelled touch
// from accidentally releasing a pressure wave.
export const fullTime=1250
export function beginCharge(g,owner,time){
 if(!g||g.seat||g.drive||g.charge||g.p.held||g.p.captor||g.p.toss||g.p.prisonUntil>g.t)return false
 g.charge={owner,since:time};g.p.charge=0
 return true
}
export function chargeAt(g,time){
 if(!g.charge)return 0
 return Math.max(0,Math.min(1,(time-g.charge.since-160)/(fullTime-160)))
}
export function cancelCharge(g){
 if(!g)return
 g.charge=null;g.p.charge=0
}
export function finishCharge(g,owner,time,callback){
 if(!g?.charge||g.charge.owner!==owner)return
 const level=chargeAt(g,time)
 cancelCharge(g)
 callback(g,'air',level)
}
export const padPaths={
 Prison:'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10M7.5 10v9m9-9v9M8 4l9 5M16 4 7 9',
 Reflect:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5ZM8 12h8m-3-3 3 3-3 3M1 9l3 3-3 3',
 Flight:'M12 3 4 13l8-4 8 4ZM5 20l7-4 7 4',
 Recall:'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2',
 Volley:'M12 21V3m-3 4 3-4 3 4m-6 12L2 8l5 2M2 8v5m13 6 7-11-5 2m5-2v5',
 Surge:'M2 11h4l2-6 4 14 3-10 2 5h5M16 2l-2 4h5l-1 3',
 Mist:'M2 7h14a2 2 0 1 0-2-2M5 11h15a2 2 0 1 1-2 2M2 15h10a2 2 0 1 1-2 2M6 20h2',
 Space:'M5 11l7-7 7 7M12 5v15',
 KeyC:'M5 13l7 7 7-7M12 19V4',
 ShiftLeft:'M3 17l6-5-6-5m8 10 6-5-6-5m7 10 5-5-5-5',
 KeyJ:'M12 2l1.7 6.6L20 5l-3.5 6.1L23 13l-6.7 1.5L19 21l-6-3.7L11 23l-1.6-6.3L3 20l3.7-6.5L1 12l6.3-2L4 4l6.3 4Z',
 KeyQ:'M12 2 4 5v6c0 6 5 9 8 11 3-2 8-5 8-11V5ZM8.5 11l2.5 3 5-6',
 KeyK:'M5 16l8-8m-6 1 5-5 4 4M3 21l6-6m1 5L20 10m-4 10 5-5',
 KeyR:'M5 18v-3l-2-4 2-2 3 2V5a2 2 0 0 1 4 0v5-6a2 2 0 0 1 4 0v6-4a2 2 0 0 1 4 0v7l-3 5v3H7v-3Zm1 0h11',
 Nova:'M13 2c1 7 6 8 6 13a7 7 0 1 1-14 0c0-2 1-4 3-6l1 4c2-3 1-6 4-11zM12 15l-2 3a2 2 0 1 0 4 0z',
 Dash:'M14 2 5 14h7l-2 8 10-13h-7zM2 8h3M2 18h4',
 Tide:'M12 2c2 4 7 9 7 13a7 7 0 0 1-14 0c0-4 5-9 7-13ZM9 15h6m-3-3v6',
 KeyG:'M5 7l7-4 7 4v8l-7 4-7-4ZM5 7l7 4 7-4m-7 4v8M3 20h3m12 0h3',
 KeyT:'M12 2v5m0 10v5M2 12h5m10 0h5M20 12a8 8 0 1 0-16 0 8 8 0 0 0 16 0Z',
 Gas:'M5 12l7-7 7 7M5 20l7-7 7 7',
 Reverse:'M5 4l7 7 7-7M5 12l7 7 7-7',
 Brake:'M8 6v12m8-12v12M22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0Z',
 Exit:'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5'
}
export function padIcon(code){
 return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.85"><path d="'+(padPaths[code]||padPaths.KeyG)+'"/></svg>'
}
