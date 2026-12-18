import {T,V,U,scene,clamp,cos,sin,tau,glow} from './engine.js'
import {heroes} from './heroes.js'

const sphere=new T.SphereGeometry(1,30,20)
const colors=[0xc8fffb,0xffdc68,0xebe2ff,0xa1f6ff,0xfff9d9]
const hues=[[.19,1,.85],[1,.23,.035],[.61,.28,1],[.06,.52,1],[1,.61,.09]]
// The effects follow their model. A shield is a second, wider moving surface.
function surface(id,shield){
 const mat=new T.ShaderMaterial({
   uniforms:{clock:U.time,tint:{value:V(...hues[id])},pulse:{value:0},element:{value:id},guarding:{value:shield?1:0}},
   transparent:true,depthWrite:false,blending:T.AdditiveBlending,
   vertexShader:`varying vec3 surfacePos,normalView,eyeView;
   void main(){
     surfacePos=position;
     normalView=normalMatrix*normal;
     vec4 p=modelViewMatrix*vec4(position,1.);
     eyeView=-p.xyz;
     gl_Position=projectionMatrix*p;
   }`,
   fragmentShader:`varying vec3 surfacePos,normalView,eyeView;
   uniform vec3 tint;
   uniform float clock,pulse,element,guarding;
   void main(){
     vec3 p=surfacePos;
     float t=clock;
     float edge=pow(1.-abs(dot(normalize(normalView),normalize(eyeView))),2.);
     float u=atan(p.z,p.x);
     float f=sin(5.*u+4.*p.y-3.*t)+sin(10.*p.y+2.*p.x+5.*t);
     float band=pow(.5+.5*cos(p.y*19.+f+6.*t),7.);
     vec3 c=tint;
     if(element<.5){
       band=pow(.5+.5*cos(p.y*24.+f*.45+9.*t),10.);
     }else if(element<1.5){
       float fire=sin(p.y*12.-t*10.+sin(u*8.+p.y*3.+t)*3.+f);
       band=.42+.38*fire+.18*sin(f*4.);
       c=mix(tint,vec3(1.,.8,.13),smoothstep(.32,1.,band));
     }else if(element<2.5){
       float arc=p.y+.34*sin(3.*u+5.*t)+.08*sin(u*14.+22.*t)+.04*sin(u*37.-51.*t);
       band=pow(1.-abs(sin(6.*arc)),7.);
       c=mix(tint,vec3(1.,.9,1.),band);
     }else if(element>3.5){
       vec2 cell=vec2(u*2.54,p.y*6.+t*.45);
       cell.x+=.5*mod(floor(cell.y),2.);
       vec2 tile=abs(fract(cell)-.5);
       band=smoothstep(.44,.49,max(tile.x,tile.y));
       c=mix(tint,vec3(1.,.95,.73),band);
     }else{
       float wave=sin(8.*p.z+t*3.+f)+sin(9.*p.x+4.*p.y-t*2.);
       band=pow(1.-abs(sin(wave*1.6)),4.);
       c=mix(tint,vec3(.56,.99,1.),band*.8);
     }
     float a=mix(.26+.69*edge+.48*band,.016+.33*edge+.072*band,guarding);
     gl_FragColor=vec4(c,clamp(a+edge*pulse*.48,0.,1.));
   }`
 })
 mat.color=new T.Color(heroes[id].color)
 return new T.Mesh(sphere,mat)
}
// One dynamic line buffer per hero or projectile for the flowing strands.
function filaments(parent,id,n,steps){
 const geo=new T.BufferGeometry(),v=new T.BufferAttribute(new Float32Array(n*steps*6),3)
 v.setUsage(T.DynamicDrawUsage)
 geo.setAttribute('position',v)
 let col=new T.Color(heroes[id].color),hot=new T.Color(colors[id]),list=[]
 for(let i=0;i<n;i++)for(let j=0;j<steps;j++)for(let a=0;a<2;a++){
    let k=1-(j+a)/steps
    list.push(...(i%3?col:hot).clone().multiplyScalar(k*k).toArray())
 }
 geo.setAttribute('color',new T.Float32BufferAttribute(list,3))
 const mesh=new T.LineSegments(geo,new T.LineBasicMaterial({vertexColors:true,blending:T.AdditiveBlending,transparent:true,opacity:.74,depthWrite:false}))
 mesh.frustumCulled=false;parent.add(mesh)
 const pt=V(),last=V()
 return function update(f){
   let cursor=0
   for(let i=0;i<n;i++)for(let j=0;j<=steps;j++){
     f(pt,i,j/steps)
     if(j){v.setXYZ(cursor++,last.x,last.y,last.z);v.setXYZ(cursor++,pt.x,pt.y,pt.z)}
     last.copy(pt)
   }
   v.needsUpdate=true
 }
}
export function aura(root,id){
 const field=new T.Group()
 root.add(field)
 const shell=surface(id,true),glint=glow(heroes[id].color,2.68,.25,field)
 glint.position.y=1
 shell.position.y=1;shell.scale.set(1.16,1.36,1.16)
 field.add(shell)
 const move=filaments(field,id,12,16),wind=V(),up=V(0,1,0)
 return (p,t)=>{
   let mirror=p.reflectUntil>t,guard=mirror||p.guard||p.deflect>0
   field.visible=!!((guard||p.fly)&&!p.seated&&p.hp!==0)
   if(!field.visible)return
   shell.visible=!!guard
   shell.material.uniforms.pulse.value=mirror?.89:clamp((p.deflect||0)*2.4)
   glint.material.opacity=(guard?.35:.21)+.045*sin(t*4)
   wind.copy(p.vel).applyAxisAngle(up,-root.rotation.y).multiplyScalar(-.052)
   move((pt,i,a)=>{
     let z=t-a*.38+i*.67,phase=i*2.4+z*(id===3?2.3:3.9)
     let r=.33+.11*sin(phase*2)+a*.15,h=.42+(i%5)*.257+a*.3
     if(id===1){h+=a*.78+.14*sin(z*8);r+=sin(13*z)*.064}
     if(id===2){r+=.105*sin(51*a+i+Math.floor(t*18)*3);h+=.12*cos(77*a+i*7)}
     if(id===3){h+=.24*sin(phase*1.8);phase+=a*2.65}
     if(id===4){phase+=a*1.65;h+=.13*sin(z*3);r+=a*.18}
     if(id===0){phase+=a*3.4;h+=.18*sin(phase)}
     if(guard){
       let lat=1.21*sin(z*1.4+i*.45)
       h=1+1.34*sin(lat);r=1.18*cos(lat)+(id===2?.065*sin(49*a+17*z):0)
       phase+=a*2.6
     }
     pt.set(r*cos(phase),h,r*sin(phase))
     if(!guard)pt.addScaledVector(wind,a)
   })
 }
}

const pool=heroes.map(()=>[])
function shieldDisc(){
 const plate=new T.Group()
 const shape=new T.Shape()
 shape.moveTo(0,1);shape.lineTo(.91,.63);shape.lineTo(.74,-.29)
 shape.lineTo(0,-1.09);shape.lineTo(-.74,-.29);shape.lineTo(-.91,.63);shape.closePath()
 const geo=new T.ExtrudeGeometry(shape,{depth:.083,bevelSegments:1,bevelThickness:.025,bevelSize:.031})
 for(const [s,c,z] of [[1,0xffd173,0],[.84,0x463024,-.07],[.7,0xffa61e,-.14],[.43,0xfff6d4,-.21]]){
   const face=new T.Mesh(geo,new T.MeshBasicMaterial({color:c,side:T.DoubleSide}))
   face.scale.set(s,s,1);face.position.z=z;plate.add(face)
 }
 return plate
}
function newBall(id){
 const root=new T.Group(),skin=surface(id,false)
 const disc=id===4?shieldDisc():null
 if(disc)root.add(disc)
 root.add(skin)
 const fire=glow(heroes[id].color,3.65,.74,root)
 const core=glow(colors[id],1.46,.76,root)
 const move=filaments(root,id,14,18)
 const axis=V(0,0,1)
 return {root,
   show(p,dir,r,t){
     root.position.copy(p);root.quaternion.setFromUnitVectors(axis,dir)
     if(disc){
       disc.scale.setScalar(r*1.1);disc.rotation.z=t*5
       skin.scale.set(r,r,r*.18)
     }else skin.scale.setScalar(r)
     skin.rotation.y=disc?0:t*3.2
     fire.scale.setScalar(r*(3.64+.15*sin(t*15)))
     core.scale.setScalar(r*(id===0?.84:1.65))
     move((pt,i,a)=>{
       let angle=i*2.4+a*3.4-t*(i%2?5:3),radius=(.58+.37*sin(i*3.7))*r
       let tail=(a*3.1+.28)*r
       if(i<6){
         let lat=t*(1+i*.13)+i*2-a*4.6
         radius=r*1.06*cos(lat);tail=r*sin(lat)
         angle=i*tau/6+t*1.6
       }else if(id===0){radius=r*(1+a*.52);angle+=a*4}
       else if(id===1){radius+=r*.16*sin(18*a+i+11*t);tail*=1.38}
       else if(id===3){radius+=r*.28*sin(t*6+i-a*7);angle+=a*2.7}
       if(id===2){radius+=r*.22*sin(78*a+i+Math.floor(t*22));angle+=.17*sin(i*51+43*a+t*18)}
       pt.set(cos(angle)*radius,sin(angle)*radius+(id===1?a*a*r*.5:0),-tail)
     })
   },
   release(){root.removeFromParent();pool[id].push(this)}
 }
}
export function ballMesh(id){
 const b=pool[id].pop()||newBall(id)
 scene.add(b.root)
 return b
}
