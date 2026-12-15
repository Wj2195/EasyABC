import * as T from './vendor/three.module.min.js'
export {T}
export const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),tau=Math.PI*2,{sin,cos,abs,sqrt,max,min,floor,hypot}=Math
export const clamp=(x,a=0,b=1)=>min(b,max(a,x)), mix=(x,y,t)=>x+(y-x)*t, damp=(a,b,k,dt)=>mix(a,b,1-Math.exp(-k*dt))
export const turn=(a,b,k,dt)=>a+Math.atan2(sin(b-a),cos(b-a))*(1-Math.exp(-k*dt))
export function rng(seed){return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)}
export const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.16,4300)
export const STEP=106,N=7,EDGE=N*STEP, nearest=v=>Math.round(v/STEP)*STEP
export const mapSize=EDGE*2+40
export const U={}
for(let [key,value] of Object.entries({time:0,day:1,wet:0,snow:0,gloom:0,storm:0,sunset:0,sun:V(.6,.3,-.6),light:V(1,.95,.9),sky:V(.2,.53,.8),haze:V(.8,.85,.9),distanceFog:.001,shadow:null,noiseTex:null,atlas:null})){ U[key]={value} }
export const screen=document.getElementById('world')
export let renderer
export function setup(fallback){
 const opts={antialias:true,alpha:false,powerPreference:'high-performance'}
 let gl
 try{gl=screen.getContext('webgl2',opts)}catch{}
 renderer=gl?new T.WebGLRenderer({...opts,canvas:screen,context:gl}):fallback(screen)
 scene.fog=new T.FogExp2(0x9ab2c7,.001)
 scene.add(camera)
}
export function canvas(w,h=w){let c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d')}
export function texture(ctx,srgb=false,repeat=false){
 let t=new T.CanvasTexture(ctx.canvas)
 if(srgb)t.colorSpace=T.SRGBColorSpace
 if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping
 t.anisotropy=4;return t
}
export const color=v=>V((v>>16&255)/255,(v>>8&255)/255,(v&255)/255)
const flatVertex=`
attribute vec3 color;
attribute float kind;
varying vec3 P,N,C;
varying vec2 Q;
flat varying int K;
void main(){
 vec4 wp=modelMatrix*vec4(position,1.);
 P=wp.xyz; N=mat3(modelMatrix)*normal; C=color;Q=uv;K=int(kind+0.5);
 gl_Position=projectionMatrix*viewMatrix*wp;
}`
const uniforms=`
uniform float time,day,wet,snow,storm,sunset,gloom,distanceFog;
uniform vec3 sun,sky,haze,light;
uniform sampler2D noiseTex,shadow,atlas;
float hash(vec2 a){
 vec3 p=fract(vec3(a.xyx)*vec3(.1031,.11369,.13787));
 p+=dot(p,p.yzx+19.19);
 return fract((p.x+p.y)*p.z);
}
vec3 skyColor(vec3 ray){
 float y=max(0.,ray.y);
 vec3 base=mix(haze,sky,smoothstep(-.08,.67,pow(y,.72)));
 float spot=max(0.,dot(ray,sun));
 vec3 tint=mix(vec3(.95,.86,.76),vec3(1.,.49,.14),sunset);
 base+=tint*day*(.12*pow(spot,6.)+.22*pow(spot,28.)+.32*pow(spot,250.))*(1.-gloom);
 return base;
}
vec3 fogged(vec3 base,vec3 ray,float len){
 float fog=1.-exp(-max(0.,len-9.)*distanceFog);
 vec3 mist=haze+vec3(.32,.115,.03)*pow(max(dot(ray,sun),.0),5.)*day*(1.-gloom);
 return mix(base,mist,clamp(fog,0.,1.));
}`
const flatFragment=uniforms+`
varying vec3 P,N,C;
varying vec2 Q;
flat varying int K;
void main(){
 vec3 v=P-cameraPosition;
 float len=length(v);v/=len;
 vec3 n=normalize(N);
 vec3 r=reflect(v,n);
 float nl=max(.0,dot(n,sun));
 float up=max(0.,n.y);
 float h=max(P.y,0.);
 float ground=1.-smoothstep(1.,9.,h);
 vec2 tc=P.xz/${mapSize.toFixed(1)}+.5;
 vec2 occ=texture2D(shadow,vec2(tc.x,1.-tc.y)).rg;
 float shadeCast=mix(1.,occ.r,ground);
 float ao=mix(1.,occ.g,ground);
 float direct=day*nl*(1.-gloom);
 vec3 ambient=mix(vec3(.31,.393,.49),vec3(.515,.677,.849),day);
 ambient*=.83+.19*up+.06*n.x-.055*n.z;
 vec3 lum=ambient*(1.-.15*gloom)+light*direct*.69*shadeCast;
 vec3 col=C*lum;float lamp=1.-.97*day+.21*gloom+.3*sunset;
 if(K>=1 && K<=5){
    vec2 st=Q;
    vec2 f=fract(st);
    vec2 id=floor(st);
    float shade=hash(id+floor(C.rg*25.));
    float vertical=min(f.x,1.-f.x);
    float horizontal=min(f.y,1.-f.y);
    float hf=hash(vec2(id.y,C.b));
    float panel=K==1?.045:K==2?.128:K==3?.06:K==4?.17:.072;
    float beam=K==1?.052:K==2?.093:K==3?.165:K==4?.171:.055;
    float glass=step(panel,vertical)*step(beam,horizontal);
    float fin=step(vertical,.027)+step(horizontal,.024);
    float roof=smoothstep(0.,1.,min(h/48.,1.));
    float horizon=clamp(r.y*.87+.32+.27*roof,.09,1.);
    vec3 refl=skyColor(r)*mix(vec3(.14,.34,.49),vec3(.74,.93,1.),horizon);
    float skyline=hash(vec2(floor((st.x+v.x*9.+v.z*15.)*.21),C.g));
    refl*=.8+.2*smoothstep(.01,.055,r.y+.24+roof*.27-skyline*.42);
    vec3 pane=mix(refl,C*lum,.32)*(.8+.16*shade+.084*hf);
    float reflectedTower=smoothstep(.31,.38,.5+v.x*.11+v.z*.12+.18*skyline+.4*r.y);
    pane*=.64+.36*reflectedTower;
    pane+=light*day*(1.-gloom)*.19*pow(max(.0,dot(r,sun)),7.);
    float room=step(.73-.16*hf,shade)*step(.14,hf);
    vec3 bulb=mix(vec3(1.,.63,.285),vec3(.75,.894,1.),step(.79,hash(id+7.3)));
    pane+=bulb*room*(.39+.38*hash(id+2.2))*lamp*(.66+f.y*.4);
    pane+=light*pow(max(0.,dot(r,sun)),90.)*day*(1.-gloom)*.49;
    // Recessed jambs, tinted partitions and partially lowered office blinds.
    float nearDetail=1.-smoothstep(42.,155.,len);
    vec2 inside=(f-vec2(panel,beam))/vec2(1.-2.*panel,1.-2.*beam);
    float blind=step(.58,hf)*smoothstep(.62+.34*shade,.64+.34*shade,inside.y);
    float slats=.75+.25*sin(inside.y*117.);
    float divider=1.-smoothstep(.005,.014,abs(inside.x-.5));
    float edgeLight=1.-smoothstep(.0,.032,vertical-panel);
    float shadeTop=smoothstep(.0,.18,1.-inside.y);
    float curtain=step(.61,shade)*step(inside.x,.19)*(.72+.23*sin(f.x*105.));
    pane*=1.-nearDetail*(.34*divider+.21*(1.-shadeTop)+.12*curtain);
    pane=mix(pane,bulb*(.29+lamp*.36)*slats,blind*nearDetail*.71);
    pane+=nearDetail*(.15*edgeLight+.07*step(.979,inside.y));
    pane*=.87+.13*step(.12,f.y);
    if(K==5)pane=mix(pane,vec3(1.,.788,.49)*(.47+.43*shade),.18+.57*lamp);
    vec3 stone=K==2||K==4?C*lum*1.19:C*lum*(.43+.24*hf);
    if(K==3)stone+=vec3(.235)*lum;
    float aging=texture2D(noiseTex,vec2(st.x*.36,st.y*.082)).g;
    stone*=1.-min(fin,.7)*.31+nearDetail*(aging-.53)*.36;
    if(K==4){
      vec2 brick=st*vec2(8.,25.);
      float joint=min(fract(brick.y),fract(brick.x+.5*mod(floor(brick.y),2.)));
      stone*=1.-.19*nearDetail*(1.-smoothstep(.025,.107,joint));
    }
    float aa=smoothstep(.23,1.4,max(fwidth(st.x),fwidth(st.y)));
    col=mix(stone,pane,mix(glass,(1.-2.*panel)*(1.-2.*beam),aa));
    col+=light*direct*step(vertical,.022)*.08;
    col*=.61+.39*smoothstep(1.,37.,h);
 }else if(K==6 || K==7 || K==8 || K==9){
    vec4 a=texture2D(noiseTex,P.xz*.045);
    vec4 grit=texture2D(noiseTex,P.xz*.42);
    col*=.80+.22*a.g+.155*grit.b+.09*(a.r-.5);
    if(K==7){
      vec2 f=abs(fract(P.xz/2.4)-.5);
      col*=1.-.18*smoothstep(.486,.5,max(f.x,f.y))*(1.-smoothstep(8.,45.,len));
    }else if(K==6){
      vec2 streets=abs(mod(P.xz+53.,106.)-53.);
      float side=min(streets.x,streets.y);
      float travel=max(streets.x,streets.y);
      float aa=clamp(fwidth(travel)+fwidth(side),.02,1.2)*.43;
      float zebra=(1.-smoothstep(.29-aa,.29+aa,abs(fract(side)-.5)))*(1.-smoothstep(1.07-aa,1.07+aa,abs(travel-10.98)))*step(side,8.42);
      float stopline=(1.-smoothstep(.17-aa,.17+aa,abs(travel-12.95)))*step(side,8.32);
      float yellow=(1.-smoothstep(.07-aa,.07+aa,abs(side-.161)))*step(12.98,travel);
      float lane=(1.-smoothstep(.084-aa,.084+aa,abs(side-4.41)))*step(.55,fract(travel/6.));
      float edge=(1.-smoothstep(.09-aa,.09+aa,abs(side-8.74)));
      col=mix(col,vec3(.83,.85,.82)*lum,max(max(zebra,stopline),step(13.,travel)*max(edge,lane))*.85);
      col=mix(col,vec3(.96,.69,.24)*lum,yellow*.92);
      col*=1.-.18*smoothstep(.10,.36,abs(fract(side/3.95)-.5));
      col*=1.-.24*smoothstep(7.8,9.3,side);
      col*=1.+lamp*.6*(1.-smoothstep(5.,9.,abs(travel-31.)))*smoothstep(1.,7.5,side);
    }else if(K==8)col*=.69+.67*a.r;
    if(K!=8){
      float puddle=smoothstep(.33,.68,a.r+.06*grit.r);
      col=mix(col,col*.55+skyColor(r)*(.16+.35*puddle)*(.49+.65*shadeCast)+light*day*.7*pow(max(dot(r,sun),0.),29.),wet);
    }
    col=mix(col,lum*.96,snow*clamp(a.r*1.6-(K==6?.36:.03),0.,1.));
 }else if(K==10)col=C*(.83+lamp*.62);
 else if(K==11){
    vec3 ad=texture2D(atlas,Q).rgb;
    col=ad*(.9+.23*lamp+.08*nl);
 }else if(K==12){
    vec2 uv=P.xz*.006;
    vec3 a=texture2D(noiseTex,uv+vec2(.006,.016)*time).rgb;
    vec3 b=texture2D(noiseTex,uv*vec2(1.8,5.9)-time*.025).rgb;
    vec3 w=normalize(vec3(.24*(a.g+b.r-1.),1.,.21*(a.r+b.g-1.)));
    vec3 re=reflect(v,w);
    col=mix(C*lum,skyColor(re),.33+.52*pow(1.-abs(v.y),3.))*(.74+.23*a.r);
    col+=light*pow(max(0.,dot(sun,re)),96.)*day*(1.-gloom);
    ao=1.;
 }
 if(K!=10 && K!=11)col*=ao;
 col=fogged(col+storm*.32,v,len);
 col=clamp((col-.24)*1.125+.232,0.,1.);
 gl_FragColor=vec4(col,1.);
}`
let material
export class Batch{
 constructor(){this.p=[];this.c=[];this.q=[];this.index=[];this.k=[];this.n=[]}
 quad(a,b,c,d,col,k=0,u=1,v=1,l=0,t=0){
    const A=this.p.length/3, x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],xx=c[0]-a[0],yy=c[1]-a[1],zz=c[2]-a[2]
    const i=y*zz-z*yy,j=z*xx-x*zz,h=x*yy-y*xx, mag=hypot(i,j,h)||1
    this.p.push(...a,...b,...c,...d)
    this.index.push(A,A+1,A+2,A,A+2,A+3)
    for(let a=0;a<4;a++){this.c.push(col>>16&255,col>>8&255,col&255);this.k.push(k);this.n.push(i/mag,j/mag,h/mag)}
    this.q.push(l,t,u,t,u,v,l,v)
 }
 // Axis-aligned prism with facade uv measured in panes.
 box(x,y,z,w,height,d,col,k=0,sx=2.7,sy=3.4,roof=col,bottom=false){
   let a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2,h=y+height
   if(height){
    let u=max(1,Math.round(w/sx)),v=max(1,Math.round(height/sy)),s=max(1,Math.round(d/sx))
    this.quad([a,y,e],[b,y,e],[b,h,e],[a,h,e],col,k,u,v)
    this.quad([b,y,c],[a,y,c],[a,h,c],[b,h,c],col,k,u,v)
    this.quad([a,y,c],[a,y,e],[a,h,e],[a,h,c],col,k,s,v)
    this.quad([b,y,e],[b,y,c],[b,h,c],[b,h,e],col,k,s,v)
   }
   this.quad([a,h,e],[b,h,e],[b,h,c],[a,h,c],roof,k>0&&k<6?0:k)
   if(bottom)this.quad([a,y,c],[b,y,c],[b,y,e],[a,y,e],col,0)
 }
 pipe(a,b,r,c,k=0,n=6,r2=r){
   let x=V(...a),y=V(...b),t=y.clone().sub(x).normalize(),p=t.clone().cross(abs(t.y)>.97?V(1):V(0,1)).normalize(),q=t.clone().cross(p),prev
   for(let i=0;i<=n;i++){
    let pt=p.clone().multiplyScalar(cos(i*tau/n)).addScaledVector(q,sin(i*tau/n))
    if(prev)this.quad(x.clone().addScaledVector(prev,r).toArray(),x.clone().addScaledVector(pt,r).toArray(),y.clone().addScaledVector(pt,r2).toArray(),y.clone().addScaledVector(prev,r2).toArray(),c,k)
    prev=pt
   }
 }
 mesh(parent=scene){
    material??=new T.ShaderMaterial({vertexShader:flatVertex,fragmentShader:flatFragment,uniforms:U})
    let geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    geo.setAttribute('color',new T.Uint8BufferAttribute(this.c,3,true))
    geo.setAttribute('normal',new T.Float32BufferAttribute(this.n,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(this.q,2))
    geo.setAttribute('kind',new T.Uint8BufferAttribute(this.k,1))
    geo.setIndex(this.index)
    const m=new T.Mesh(geo,material);parent.add(m);return m
 }
}
const hemi=new T.HemisphereLight(0xd7ebff,0x998581,1.75),dir=new T.DirectionalLight(0xffe3c0,2.1)
scene.add(dir,hemi)
export function makeSky(){
 let rand=rng(223),ctx=canvas(512),im=ctx.getImageData(0,0,512,512)
 for(let k=0;k<2;k++){
  let field=new Float32Array(512*512)
  for(let m=k?32:4;m<=512;m*=2){
    const grid=Float32Array.from({length:m*m},()=>rand()-.5),gain=(k?.8:1)*Math.pow((k?32:4)/m,.69)
    for(let j=0;j<512;j++){
      let y=j*m/512,yi=floor(y),v=y-yi;v=v*v*(3-2*v)
      let a=yi*m,b=(yi+1)%m*m
      for(let i=0;i<512;i++){
        let x=i*m/512,l=floor(x),r=(l+1)%m,u=x-l;u=u*u*(3-2*u)
        field[j*512+i]+=mix(mix(grid[a+l],grid[a+r],u),mix(grid[b+l],grid[b+r],u),v)*gain
      }
    }
  }
  for(let i=0;i<field.length;i++){im.data[4*i+k]=(field[i]*.78+.5)*255;im.data[4*i+2]=rand()*255;im.data[4*i+3]=255}
 }
 ctx.putImageData(im,0,0);U.noiseTex.value=texture(ctx,false,true)
 const dome=new T.Mesh(new T.SphereGeometry(3500,48,32),new T.ShaderMaterial({depthWrite:false,side:T.BackSide,uniforms:U,vertexShader:`
 varying vec3 ray;
 void main(){ray=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}
 `,fragmentShader:uniforms+`
 varying vec3 ray;
 void main(){
  vec3 v=normalize(ray);
  vec3 base=skyColor(v);
  float y=max(v.y,0.);
  vec2 uv=v.xz*.21/(y+.11)+time*.0013;
  vec4 a=texture2D(noiseTex,uv);
  vec4 b=texture2D(noiseTex,uv*2.2-time*.002);
  float density=.66*a.r+.24*b.r+.1*a.g+.32*gloom;
  float cover=smoothstep(.44,.78,density)*smoothstep(.0,.17,y);
  float l=max(0.,dot(v,sun));
  vec3 rim=vec3(1.,.65,.33)*pow(l,7.)*day;
  vec3 clouds=mix(vec3(.064,.093,.153),mix(vec3(.95,.98,1.),vec3(.975,.715,.59),sunset),day)*(.8+.23*b.g-.38*gloom);
  clouds*=1.-.36*smoothstep(.56,.95,density);
  clouds+=rim*.49*(1.-gloom);
  vec3 skyc=mix(base,clouds,cover);
  skyc+=vec3(1.,.93,.715)*smoothstep(.99977,.99993,l)*day*(1.-cover*.9)*(1.-gloom);
  float moon=dot(v,-sun);
  skyc+=vec3(.75,.9,1.)*(smoothstep(.99955,.99966,moon)+.16*pow(max(moon,0.),54.))*(1.-day)*(1.-cover);
  vec2 starsUV=v.xz/(y+.45)*470.;
  float stars=step(.996,hash(floor(starsUV)))*(1.-smoothstep(.0,.43,length(fract(starsUV)-.5)));
  skyc+=stars*(1.-day)*(1.-cover)*smoothstep(.02,.37,y);
  gl_FragColor=vec4(skyc+storm*.67,1.);
 }`}))
 dome.frustumCulled=false;dome.renderOrder=50;scene.add(dome)
}
export function lighting(hour,weather,dt,indoors=false){
 let angle=(hour-6)*tau/24,elev=sin(angle),sun=U.sun.value.set(-.71*cos(angle),elev,-.71*abs(cos(angle))).normalize()
 let day=clamp((elev+.155)*3.3),set=clamp(1-abs(elev-.095)*2.25)
 let goal={Rain:.69,Snow:.55,Thunderstorm:.91}[weather]||0
 let g=U.gloom.value=damp(U.gloom.value,goal,1.1,dt)
 U.wet.value=damp(U.wet.value,weather=='Rain'||weather=='Thunderstorm'?1:0,.72,dt)
 U.snow.value=damp(U.snow.value,weather=='Snow'?1:0,.19,dt)
 U.day.value=indoors?1:day;U.sunset.value=set;U.time.value+=dt
 U.haze.value.copy(color(0x1f3851)).lerp(color(0xc2dbe3).lerp(color(0xf3b184),set),day).lerp(color(0x9aa9ba).multiplyScalar(.25+.75*day),g)
 U.sky.value.copy(color(0x071433)).lerp(color(0x236fad).lerp(color(0x1d476a),set),day).lerp(color(0x526478).multiplyScalar(.25+.75*day),g)
 U.light.value.copy(color(0xfff1d3)).lerp(color(0xffae6b),set)
 U.distanceFog.value=.00124+g*.00265+(1-day)*.00042
 scene.fog.density=U.distanceFog.value*1.25;scene.fog.color.setRGB(...U.haze.value.toArray(),T.SRGBColorSpace)
 hemi.intensity=indoors?2.25:1.06+day*.93+U.storm.value
 dir.color.setRGB(...U.light.value.toArray(),T.SRGBColorSpace)
 dir.position.copy(sun).multiplyScalar(100);dir.position.y=max(16,dir.position.y);dir.intensity=indoors?.86:.31+2.06*day*(1-g)+U.storm.value*1.9
}
let bloom
export function glow(color,size,alpha=.8,p=scene){
 if(!bloom){
  let c=canvas(128),grad=c.createRadialGradient(64,64,0,64,64,64)
  for(let [x,v] of [[0,1],[.08,.84],[.24,.35],[.55,.089],[1,0]])grad.addColorStop(x,'rgba(255,255,255,'+v+')')
  c.fillStyle=grad;c.fillRect(0,0,128,128);bloom=texture(c)
 }
 let s=new T.Sprite(new T.SpriteMaterial({color,map:bloom,transparent:true,depthWrite:false,opacity:alpha,blending:T.AdditiveBlending}))
 s.scale.setScalar(size);p.add(s);return s
}
