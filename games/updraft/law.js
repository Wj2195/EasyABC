// Reputation controls dialogue and pay. Only active wanted stars authorize pursuit.
export const starSeconds=20
export const stars=g=>Math.max(0,Math.min(5,Math.round(g.heat||0)))
export function crime(g,count=1){
 if(!stars(g))g.nextPursuit=0
 g.heat=Math.min(5,stars(g)+count)
 g.clearIn=starSeconds
}
export function coolWanted(g,dt){
 if(!stars(g))return
 g.clearIn=(g.clearIn??starSeconds)-dt
 while(g.clearIn<=1e-8&&stars(g)){
  g.heat=stars(g)-1
  g.clearIn+=starSeconds
 }
 if(!stars(g)){
  // A character still being carried must remain until released.
  g.pursuit=g.pursuit.filter(o=>o.held||o.thrown)
  g.note('Wanted level cleared',2)
 }
}
