// Original articulated invaders. One shared geometry per moving part and species.
import {Batch,T,scene,V,glow,tau,cos,sin,clamp,U} from './engine.js'
import {mesh} from './actors.js'

const shell=0x344463,ink=0x16122b,lip=0xa8bace,bone=0xe6d7c4,rust=0xc5543d
const skin=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.49,metalness:.28,flatShading:true})
const bright=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
const parts=new Map()
function piece(root,tag,build,mat=skin){
 let geo=parts.get(tag)
 if(!geo){const b=new Batch();build(b);geo=mesh(b);parts.set(tag,geo)}
 const part=new T.Mesh(geo,mat)
 root.add(part)
 return part
}
function shellBody(b,rows,color,n=10){
 let last
 for(const [z,w,h,y=0] of rows){
   const row=[]
   for(let i=0;i<n;i++){
     const a=tau*i/n
     row.push([w*cos(a),y+h*sin(a),z])
   }
   if(last)for(let i=0;i<n;i++){
     const j=(i+1)%n
     b.quad(last[i],last[j],row[j],row[i],i>n*.5?ink:color)
   }
   last=row
 }
}
function launcher(b,x,y,z){
 b.box(x,y-.22,z,.66,.51,1.29,shell,0,1,1,lip,true)
 for(const d of [-.15,.15]){
   b.pipe([x+d,y,z-.84],[x+d,y,z+.71],.125,ink,0,8)
   b.pipe([x+d,y,z-.9],[x+d,y,z-.74],.15,rust,0,8)
   b.pipe([x+d,y,z-.92],[x+d,y,z-.9],.014,0xffaf51,0,8,.098)
 }
}
function head(b,heavy,leaper){
 shellBody(b,[[-1.94,.12,.05,-.03],[-1.49,.62,.47],[-.65,.93,.71],[.51,.71,.6],[1.3,.27,.28],[1.65,.01,.02,.2]],heavy?0x64374e:shell,12)
 for(const s of [-1,1]){
   b.pipe([s*.49,-.19,-1.25],[s*.75,-.57,-1.76],.17,lip,0,6,.09)
   b.pipe([s*.75,-.57,-1.76],[s*.28,-.62,-2.17],.103,bone,0,6,.001)
   for(let i=0;i<4;i++){
     const z=-.99+i*.5
     b.pipe([s*.4,.16,z],[s*.91,.27,z+.65],.33,shell,0,7,.052)
     b.pipe([s*.34,-.23,z],[s*.61,-.58,z+.3],.103,rust,0,6,.02)
   }
   if(heavy){
     for(let i=0;i<4;i++)b.pipe([s*.36,.37,-1.16+i*.49],[s*(.58+i*.22),1.45-i*.13,-.48+i*.6],.22,i%2?rust:bone,0,6,.005)
     b.pipe([s*.57,.17,-1.18],[s*.94,.64,-2.24],.19,bone,0,7,.018)
   }
   if(leaper){
     b.pipe([s*.56,.18,-.72],[s*1.09,-.39,-1.06],.28,shell,0,6,.17)
     b.pipe([s*1.09,-.39,-1.06],[s*.87,-1.04,-1.87],.19,lip,0,6,.035)
   }
 }
 for(let i=0;i<4;i++)b.pipe([0,.34,-1.47+i*.56],[0,.79,-.86+i*.55],.32,heavy?rust:lip,0,5,.025)
}
function wing(b,heavy){
 // Tapered leading bone and ribbed flight membrane, with a swept, split tip.
 const edge=[[0,.1,-.82],[1.08,.49,-1.11],[2.62,.33,-.78],[3.83,.29,.36],[4.7,-.02,1.56]]
 const rear=[[0,.02,1.09],[.96,-.12,1.65],[2.31,-.26,2.1],[3.48,.01,2.58],[4.7,-.02,1.56]]
 for(let i=0;i<4;i++){
   b.quad(edge[i],edge[i+1],rear[i+1],rear[i],i%2?0x703168:0x382b55)
   b.pipe(edge[i],edge[i+1],.19-i*.035,shell,0,7,.16-i*.035)
   b.pipe(edge[i],rear[i],.104,lip,0,5,.014)
   const [x,y,z]=edge[i]
   b.pipe([x,y+.06,z+.19],[x+.85,y+.17,z+1.09],.207,heavy?rust:0x6a8aa7,0,5,.006)
   if(heavy)b.pipe(rear[i],[rear[i][0]+.65,rear[i][1]-.18,rear[i][2]+1.12],.16,bone,0,6,.001)
 }
}
function leg(b){
 b.pipe([0,0,0],[.61,-.22,.64],.33,shell,0,7,.19)
 b.pipe([.61,-.22,.64],[.75,-1.01,-.43],.2,lip,0,7,.12)
 b.pipe([.75,-1.01,-.43],[.68,-1.68,.55],.15,shell,0,6,.081)
 for(const s of [-1,1])b.pipe([.68,-1.68,.55],[.72+.21*s,-1.84,-.36],.103,bone,0,6,.012)
}
export function creature(kind){
 const huge=kind==='titan',leap=kind==='jumper',armed=kind!=='hunter'
 const scale=huge?3.55:leap?1.46:armed?1.31:1
 const color=huge?0xff773c:armed?0xffb248:0xff417d
 const root=new T.Group(),body=new T.Group()
 root.add(body);body.scale.setScalar(scale)
 piece(body,kind,b=>{
   head(b,huge,leap)
   if(armed)for(const s of [-1,1])launcher(b,s*(leap?.78:1.14),leap?.51:.04,-.44)
 })
 piece(body,kind+' eyes',b=>{
   for(const side of [-1,1]){
     b.pipe([side*.08,.117,-1.91],[side*.63,.224,-1.48],.068,color,0,6,.126)
     for(let i=0;i<3;i++)b.pipe([side*.78,.04,-.92+i*.39],[side*.87,.11,-.74+i*.39],.067,color,0,4)
   }
 },bright)
 glow(color,1.9,.9,body).position.set(0,.094,-1.89)
 const hinges=[]
 for(const side of [-1,1]){
   const pivot=new T.Group();body.add(pivot)
   pivot.position.set(side*.57,leap?-.09:.14,leap?.48:0)
   pivot.scale.x=side
   const part=leap?piece(pivot,'legs',leg):piece(pivot,'wing'+huge,b=>wing(b,huge))
   if(!leap)piece(pivot,kind+' veins',b=>{
     b.pipe([.87,.43,-1.26],[2.68,.38,-.91],.044,color)
     b.pipe([2.68,.38,-.91],[3.73,.27,.22],.046,color,0,5,.008)
   },bright)
   hinges.push(pivot)
 }
 const tail=[]
 if(!leap){
   let parent=body
   for(let i=0;i<(huge?6:3);i++){
     const node=new T.Group()
     parent.add(node);node.position.z=i?.54:1.07
     node.scale.setScalar(.89)
     piece(node,'tail',b=>{
       b.pipe([0,0,0],[0,0,.68],.32,shell,0,6,.23)
       b.pipe([0,.24,.14],[0,.58,.8],.15,lip,0,5,.01)
     })
     parent=node;tail.push(node)
   }
   glow(color,1.68,.71,parent).position.z=.61
 }
 root.userData.animate=(time,air,bank)=>{
   const phase=time*(huge?2.32:armed?4.33:6.83)
   body.rotation.z=bank;body.rotation.x=(leap?-.43:.035)+.065*sin(phase)
   for(let i=0;i<2;i++){
     if(!leap)hinges[i].rotation.z=(i?1:-1)*(.045+sin(phase)*(huge?.17:.39))
     else hinges[i].rotation.x=air?.58+.22*sin(phase+i*3):.17*sin(phase+i*3)
   }
   for(let i=0;i<tail.length;i++){
     tail[i].rotation.y=.21*sin(phase-i*.64)
     tail[i].rotation.x=.16*cos(phase*.64-i*.54)
   }
 }
 scene.add(root)
 return root
}
// A horizontal tear, visible from both sides. The accretion bands shear
// faster at the centre. The moving teeth are physical geometry in silhouette.
export function breach(position){
 const root=new T.Group();scene.add(root);root.position.copy(position)
 root.rotation.z=-.21
 const material=new T.ShaderMaterial({uniforms:{clock:U.time},side:T.DoubleSide,
  vertexShader:'varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 p;uniform float clock;
  void main(){
    float r=length(p),t=clock*.7,a=atan(p.y,p.x)-t;
    float x=r+.019*sin(8.*a+t*6.)+.012*sin(17.*a-r*5.);
    float storm=sin(12.*a+28.*x+5.*sin(5.*a+14.*x+t*4.)+t*6.);
    float lines=pow(.5+.5*sin(80.*x+storm*3.-t*7.),3.);
    vec3 c=vec3(.025,.007,.065)+vec3(.26,.025,.45)*smoothstep(.04,.87,x)*(.45+storm*.22+lines);
    c+=vec3(.88,.14,.42)*exp(-abs(x-.89)*14.);
    c+=vec3(1.,.93,.84)*exp(-abs(x-.90)*81.);
    gl_FragColor=vec4(c,1.);
  }`})
 material.color=new T.Color(0x430b51)
 material.userData.softwareSolid=true
 const disc=new T.Mesh(new T.CircleGeometry(26,80),material);disc.rotation.x=-Math.PI/2;root.add(disc)
 for(const [r,w,c] of [[25.7,.32,0xff4a77],[26.7,.16,0xffb973],[19,.09,0xdaa1ff]]){
   const arc=new T.Mesh(new T.TorusGeometry(r,w,5,88),new T.MeshBasicMaterial({color:c}))
   arc.rotation.x=Math.PI/2;root.add(arc)
 }
 const shards=new Batch()
 for(let i=0;i<38;i++){
   const a=i*2.4,r=26.5+i%6,k=(i%7)*.36
   shards.pipe([r*cos(a),-.6,r*sin(a)],[(r+1.1)*cos(a+.08),1+k,(r+1.1)*sin(a+.08)],.45+k*.23,i%3?ink:lip,0,4,.04)
 }
 root.add(new T.Mesh(mesh(shards),new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})))
 glow(0xe9388f,83,.53,root)
 return root
}
export function missile(){
 const root=new T.Group()
 piece(root,'missile',b=>{
   b.pipe([0,0,-.82],[0,0,.57],.18,lip,0,7)
   b.pipe([0,0,.57],[0,0,1.04],.19,rust,0,7,0)
   for(const s of [-1,1])b.quad([0,0,-.12],[.49*s,0,-.76],[.49*s,0,-.93],[0,0,-.81],rust)
 })
 piece(root,'jet',b=>b.pipe([0,0,-.78],[0,0,-2.42],.17,0xffbd41,0,7,.001),bright)
 glow(0xff681a,3.36,.94,root).position.z=-.81
 scene.add(root);return root
}
// Materials and geometry for each species are shared. Only per-instance
// sprite materials need disposal on death or when leaving a mission.
export function removeCreature(root){
 root.traverse(m=>{if(m.isSprite)m.material.dispose()})
 root.removeFromParent()
}
