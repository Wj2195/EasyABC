// Only handle the WARD13 scope. Network first keeps bookmarked v3 URLs current.
const CACHE='ward13-mercy-2.0.0'
const SHELL=['./','./index.html','./play.html','./style.css?v=5.0','./game.js?v=5.0','./room.js?v=5.0','./party.js?v=5.0','./companions.js?v=5.0','./audio.js?v=4.5','./cues.js?v=4.5','./film.js?v=4.6','./hauntings.js?v=5.0','./monsters.js?v=5.0','./plan.js?v=4.5','./ward.js?v=4.6','./vendor/three.core.min.js','./vendor/three.module.min.js','./media/bebas-neue.ttf','./media/dm-mono.ttf','./media/mercy.webp','./media/decay.webp','./media/iris.webp','./media/signs.png','./media/echo.mp3?v=4.5','./media/figures.bin']
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const c=await caches.open(CACHE)
 await Promise.allSettled(SHELL.map(async url=>{
   const r=await fetch(url,{cache:'reload'})
   if(r.ok)await c.put(url,r)
 }))
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keys=await caches.keys()
 await Promise.all(keys.filter(k=>k.startsWith('ward13-')&&k!==CACHE).map(k=>caches.delete(k)))
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const req=event.request
 if(req.method!=='GET'||!req.url.startsWith(self.registration.scope)||req.headers.has('range'))return
 event.respondWith((async()=>{
   const c=await caches.open(CACHE).catch(()=>null)
   const key=req.mode==='navigate'?'./play.html':req
   try{
     const r=await fetch(req)
     if(r.ok&&c)await c.put(key,r.clone()).catch(()=>{})
     if(r.ok||r.status<500)return r
     return (await c?.match(key))||r
   }catch{return (await c?.match(key))||Response.error()}
 })())
})
