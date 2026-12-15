import * as T from './vendor/three.module.min.js'
import {clear,clamp,damp} from './plan.js?v=4.5'

// RGB stores diffuse irradiance in the ward plane. Alpha holds the contact
// term. Compute once at load time. All effects share these same lamp positions.
export function field(level){
 const w=240,h=396,data=new Uint8Array(w*h*4),shadowers=level.solids.filter(o=>!o.push&&!o.door)
 const lights=level.lights.map(o=>({...o,hue:({gold:[1,.74,.45],red:[1,.145,.08],blue:[.59,.89,.97],rain:[.31,.63,.89],bad:[.54,.81,.78]})[o.type]}))
 const panel={solids:level.walls}
 for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++){
   const q={x:(x+.5)/12-10,z:(y+.5)/12-16.5}
   let r=.033,g=.051,b=.063,ao=1
   for(const o of shadowers){
     const u=Math.max(0,Math.abs(q.x-o.x)-o.w*.5)
     if(u>1.3)continue
     const v=Math.max(0,Math.abs(q.z-o.z)-o.d*.5)
     if(v>1.3)continue
     const d=u*u+v*v
     ao*=1-(o.high?.7:.56)*Math.exp(-d*13)
   }
   for(const l of lights){
     const dx=l.x-q.x,dz=l.z-q.z,d=dx*dx+dz*dz
     if(d>59)continue
     const reach=l.type==='rain'?7:10
     let a=l.energy*Math.exp(-d/reach)
     if(!clear(panel,q,l))a*=.052
     r+=l.hue[0]*a;g+=l.hue[1]*a;b+=l.hue[2]*a
   }
   data[k++]=Math.min(255,r*190);data[k++]=Math.min(255,g*190);data[k++]=Math.min(255,b*190);data[k++]=clamp(ao)*255
 }
 const tex=new T.DataTexture(data,w,h)
 tex.magFilter=tex.minFilter=T.LinearFilter;tex.needsUpdate=true
 return tex
}
export const vertex=`
attribute vec4 surface;
varying vec4 material;
varying vec3 P,N,L;
varying vec2 st;
uniform float clockTime;
uniform float gait;
void main(){
  vec3 p=position;
  if (surface.w==12. && position.y>.2 && position.y<2.16 && abs(position.x)<1.1 && abs(position.z)<.15){
    p.z+=.043*(1.-smoothstep(.0,2.1,p.y))*sin(p.x*3.7+clockTime*1.1);
  }
  if (surface.w==10. && abs(position.x)<.36 && position.y<1.){
    p.z+=sin(gait)*p.x*.51*(1.-smoothstep(.42,.96,p.y));
    p.x+=.013*sin(clockTime*3.6+p.y*10.);
  }
  vec4 w=modelMatrix*vec4(p,1.);
  P=w.xyz; L=position; N=normalize(mat3(modelMatrix)*normal);
  st=uv;material=surface;
  gl_Position=projectionMatrix*viewMatrix*w;
}`
export const fragment=`
uniform sampler2D plaster,face,atlas,lux,mirror;
uniform highp sampler2D shade;
uniform mat4 beamMatrix;
uniform vec3 beam,ghost,flarePos;
uniform vec2 pixels;
uniform float clockTime,lightOn,backup,lightning,flick,shadows,reflecting,flareGlow,ghostGlow,lower;
varying vec4 material;
varying vec3 P,N,L;
varying vec2 st;
float sq(float x){return x*x;}
float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float visibleLight(vec3 q,float angle) {
 if(shadows<.5)return 1.;
 float s=0.;
 float edge=(.00062+.0024*(1.-abs(angle)))*(1.+2.8*(1.-q.z));
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++)
    s+=step(q.z-edge,textureLod(shade,q.xy+vec2(float(i),float(j))*.00105,0.).x);
 return .04+.96*s/9.;
}
void main(){
  vec3 n=normalize(N),v=normalize(cameraPosition-P);
  if(dot(v,n)<0.)n=-n;
  vec3 a=material.xyz;
  int k=int(material.w+.5);
  bool spectral=k>=20;
  if(spectral){
    k-=20;
    float density=ghostGlow*smoothstep(.0,.77,P.y);
    if(hash(floor(gl_FragCoord.xy))>density)discard;
  }
  float dis=distance(P,cameraPosition);
  vec2 flatPos=abs(n.y)>.65?P.xz:vec2(abs(n.x)>.68?P.z:P.x,P.y);
  vec2 planar=flatPos*vec2(.309,.307);
  vec3 dirt=texture2D(plaster,planar).rgb;
  vec3 detail=texture2D(plaster,flatPos*1.04+.32).rgb;
  float dry=dirt.g;
  float grit=detail.g;
  float patina=smoothstep(.31,.84,dry*.78+grit*.22);
  float gloss=.035;
  vec3 emission=vec3(0.);
  float wet=0.;
  vec2 ripple=vec2(0.);
  // Painted plaster, damp skirting and upper mould.
  if(k==1){
    float distress=smoothstep(.24,.5,dry+.06*(grit-.68));
    if(P.y<1.34) a=mix(vec3(.34,.272,.21),mix(vec3(.18,.36,.345),vec3(.24,.303,.306),lower),distress);
    a*=dirt*1.42*(.71+.34*grit);
    a*=.41+.59*smoothstep(0.,.72,P.y+.31*(dry-.74));
    a*=.58+.42*smoothstep(0.,.6,3.27-P.y+.23*(grit-.55));
    float runs=texture2D(plaster,flatPos*vec2(1.4,.153)).g;
    a*=mix(.38,1.04,smoothstep(.16,.72,runs));
    float leak=texture2D(plaster,planar*vec2(.54,1.67)+.33).g;
    a*=.65+.47*smoothstep(.26,.72,leak);
    float stain=1.-smoothstep(.35,.54,dry-.06*sin(P.y*4.)+.06*grit);
    a=mix(a,vec3(.17,.118,.079),stain*.68);
    if(P.y<1.34)a*=.63+.55*dry;
    gloss=.038+.07*smoothstep(.61,.82,grit);
  } else if(k==2){
    vec2 t=P.xz/.475;
    vec2 f=fract(t);vec2 edge=min(f,1.-f);
    float seam=min(edge.x,edge.y);
    float salt=hash(floor(t));
    float check=mod(floor(t.x)+floor(t.y),2.);
    vec3 tile=mix(vec3(.34,.39,.38),vec3(.42,.435,.416),check);
    if(abs(abs(P.x)-1.66)<.24 || abs(P.x)<.021)tile*=vec3(.59,.72,.71);
    a=tile*(.83+.22*salt)*(.58+.72*dry)*(.65+.55*grit);
    float grout=smoothstep(.001,.014+min(.025,dis*.002),seam);
    a*=.32+.68*grout;
    float pool=texture2D(plaster,P.xz*.163).g;
    float dirty=texture2D(plaster,P.xz*vec2(.18,.064)+.272).g;
    a*=.5+.71*dirty;
    float stain=1.-smoothstep(.4,.54,.36*dirty+.24*dry+.4*grit);
    a=mix(a,vec3(.169,.101,.062),stain*.65);
    wet=clamp((1.-smoothstep(.565,.76,mix(pool,grit,.17)))*.52+.26+.11*salt,.1,.9)*grout;
    ripple=(vec2(dry,grit)-.69)*.034+.003*(1.-grout)*sign(f-.5);
    gloss=.21+wet*.4;
    float h=grit*.13+grout*.06;
    n=normalize(n+vec3(dFdx(h),0.,dFdy(h))*.56);
  } else if(k==3){
    vec2 id=P.xz/.61,e=abs(fract(id)-.5);
    float line=smoothstep(.474,.494,max(e.x,e.y));
    a*=vec3(.65+.47*hash(floor(id)))*dirt*(1.-line*.71);
  } else if(k==4){
    a=mix(a,vec3(.297,.134,.081),1.-smoothstep(.28,.475,grit));
    a*=.21+.92*dry;gloss=.41;
  } else if(k==5||k==6){
    vec4 decal=texture2D(atlas,st);
    if(decal.a<.36)discard;
    a*=decal.rgb*(.68+.46*grit);
    if(k==6)emission=a*.82;
  } else if(k==7){
    emission=a*1.29*(abs(P.z+3.4)<1.&&abs(P.x)<1.?flick:1.);
  } else if(k==8){
    // Window behind the wired glass. Rain and transient light stay outdoors.
    vec2 r=flatPos*vec2(23.,.91);
    float seed=hash(vec2(floor(r.x),2.));
    float trail=pow(max(0.,1.-abs(fract(r.x)-.5)*9.),3.)*smoothstep(.57,.96,fract(r.y+clockTime*(.31+seed*.3)+seed*29.));
    emission=a*(.41+lightning+trail*.39)*(.51+grit*.71)*(.7+.3*sin(flatPos.y*3.1));
    gloss=.29;
  } else if(k==9){
    a=texture2D(face,st).rgb*vec3(.98,1.04,1.05);
    gloss=.075;
  } else if(k==10||k==11){
    vec2 cloth=vec2(L.x+L.z*.5,L.y)*2.4;
    float dark=texture2D(plaster,cloth).r;
    a*=mix(vec3(.33,.096,.063),vec3(1.),smoothstep(.25,.69,dark));
    if(k==10){
       a*=.35+.36*smoothstep(.44,.92,L.y+.14*dark);
       float streaks=texture2D(plaster,cloth*vec2(1.6,.37)).g;
       float stains=1.-smoothstep(.48,.636,dark*.52+streaks*.48);
       a=mix(a,vec3(.205,.067,.042),stains);
    }
  } else if(k==12){
    float band=smoothstep(.007,.026,min(st.x,1.-st.x));
    a*=.55+.43*grit;
    a*=.64+.36*band;
  } else if(k==13){
    a*=.69+.48*grit;emission=vec3(1.,.62,.16)*(.16+.08*sin(clockTime*3.7));

  } else if(k==17){
    vec2 rain=flatPos*vec2(128.,4.);
    float lane=floor(rain.x+rain.y*.3);
    float s=hash(vec2(lane,0.91));
    float drop=smoothstep(.842,1.,fract(rain.y+clockTime*(4.+s*6.)+s*61.))*s;
    float glow=smoothstep(.0,.94,P.y);
    emission=a*(.36+.39*glow+.27*drop)+vec3(.21,.038,.013)*(.5+.5*sin(clockTime*3.));
  } else if(k==16){
    vec2 xy=st-.5;
    float fade=length(xy)+.33*(grit-.61)+.45*(dry-.65);
    if(fade>.363||min(min(st.x,st.y),min(1.-st.x,1.-st.y))<.025) discard;
    a*=.61+grit*.72;gloss=.17;
  } else if(k==15){
    float mask=1.-smoothstep(.03,.52,length(st-.5));
    if(mask<.01)discard;
    gl_FragColor=vec4(vec3(0.),mask*.74);return;
  } else {
    a*=.64+.5*grit;
  }
  vec4 field=texture2D(lux,(P.xz+n.xz*.118)/vec2(20.,33.)+.5);
  float above=smoothstep(.01,1.19,P.y);
  float contact=mix(.17+.83*field.a,.89+.11*field.a,above);
  float hall=1.-smoothstep(2.04,2.79,abs(P.x));
  float z=mix(8.25*(floor(P.z/8.25)+.5),floor((P.z+14.7)/5.59+.5)*5.59-14.7,hall);
  vec3 toLamp=vec3((1.-hall)*sign(P.x)*6.6,3.02,z)-P;
  vec3 ld=normalize(toLamp);
  float angle=dot(ld,n);
  float flicker=mix(1.,flick,hall*(1.-smoothstep(.2,3.8,abs(P.z+3.4))));
  vec3 power=field.rgb*1.36*flicker;
  power+=backup*vec3(.12,.18,.167);
  power+=vec3(.38,.59,.78)*lightning*(.1+.83*smoothstep(2.,9.,abs(P.x)))*(1.-lower);
  vec3 ambient=vec3(.046,.06,.071)+power*(.20+.51*max(0.,angle)+.082*n.y)*(.83+.25*above);
  float spec=pow(max(0.,dot(n,normalize(ld+v))),28.)*gloss;
  vec3 col=a*ambient+power*spec;
  // Local spot with a soft scuffed reflector ring and nine-tap depth test.
  vec4 bp=beamMatrix*vec4(P,1.);
  vec3 q=.5*bp.xyz/max(.0001,bp.w)+.5;
  float radial=length(q.xy-.5)*2.;
  if(lightOn>.001&&bp.w>0.&&radial<1.&&q.z<1.){
    vec3 l=normalize(beam-P);
    float lambert=dot(n,l);
    float d=distance(beam,P);
    float cone=(.24+.76*exp(-radial*radial*6.4)+.078*exp(-sq((radial-.52)*17.)))*(1.-smoothstep(.59,1.,radial));
    float spot=lightOn*cone*mix(1.,visibleLight(q,lambert),smoothstep(.4,1.75,d))*1.6/(1.+.085*d*d);
    col+=vec3(1.,.91,.745)*spot*(a*(.125+.85*max(0.,lambert))+gloss*.51*pow(max(0.,dot(n,normalize(l+v))),28.));
  }
  if(k==9){
    col+=a*.225;
    col+=vec3(.118,.136,.145)*pow(1.-abs(dot(n,v)),3.);
  }
  float fl=flareGlow/(1.+sq(distance(flarePos,P))*.85);
  col+=vec3(1.,.104,.042)*fl*(a+.32);
  col*=contact;
  col+=emission;
  if(k==2&&reflecting>.5){
    vec2 uv=gl_FragCoord.xy/pixels;uv.y=1.-uv.y;
    float strength=wet*(.22+.74*pow(1.-max(0.,v.y),2.));
    vec3 rr=texture2D(mirror,uv+ripple).rgb;
    col=col*(1.-.45*strength)+rr*strength;
  }
  if(k!=7){
    vec3 peak=max(vec3(0.),col-.63);
    col=min(col,vec3(.63))+.37*peak/(.37+peak);
  }
  float mist=1.-exp(-dis*(.043+lower*.005));
  vec3 air=vec3(.078,.131,.15)*(.86+backup*.4+.25*lightning);
  float heightMist=exp(-P.y*2.6);
  col=mix(col,air+vec3(.031,.052,.06)*heightMist,mist);
  if(spectral)col=vec3(.004,.006,.008)+vec3(.038,.062,.07)*pow(1.-abs(dot(n,v)),3.)+(k==7?vec3(.42,.48,.42):vec3(0.));
  // Integrate a smooth approximation of the haze around the fluorescent tubes.
  if(abs(cameraPosition.x)<4.8||abs(P.x)<2.25){
    for(int i=0;i<6;i++){
      float lampZ=-14.7+5.59*float(i);
      vec3 delta=vec3(0.,2.94,lampZ)-cameraPosition;
      float travel=clamp(dot(delta,-v),0.,dis);
      vec3 u=delta+travel*v;u.x*=.68;
      float d=dot(u,u);
      float intensity=(i==2?flicker:1.)*(.083*exp(-d*1.1)+.212*exp(-d*17.));
      bool red=lower>.5?(i==0||i==2||i==3||i==5):(i==0||i==3);
      col+=intensity*(red?vec3(1.,.15,.085):vec3(.52,.95,1.));
    }
  }
  gl_FragColor=vec4(col,1.);
}`
// Single pass for lower-power graphics. Keep light pools, weathering, tiled
// floors, the active torch and the character textures. No render targets.
export const compactVertex=`
attribute vec4 surface;
varying vec4 surfaceData;
varying vec3 pos,n;
varying vec2 tex,grainUV;
varying float fog;
void main(){
  vec4 w=modelMatrix*vec4(position,1.);
  pos=w.xyz;n=normalize(mat3(modelMatrix)*normal);tex=uv;
  grainUV=(abs(n.y)>.64?pos.xz:vec2(abs(n.x)>.69?pos.z:pos.x,pos.y))*.314;
  if(surface.w>8.5&&surface.w<11.5)grainUV=vec2(position.x+position.z*.5,position.y)*2.35;
  surfaceData=surface;
  vec4 mv=viewMatrix*w;
  fog=max(0.,-mv.z);
  gl_Position=projectionMatrix*mv;
}`
export const compact=`
uniform sampler2D lux,plaster,face,atlas;
uniform float backup,clockTime,lightOn,lightning,flick,flareGlow,ghostGlow,injury,black;
uniform vec2 pixels;
uniform vec3 beam,beamDir,flarePos;
varying vec4 surfaceData;
varying vec3 pos,n;
varying vec2 tex,grainUV;
varying float fog;
void main(){
  vec3 a=surfaceData.rgb;
  int k=int(surfaceData.w+.5);
  bool spirit=k>=20;
  if(spirit)k-=20;
  vec2 uv=gl_FragCoord.xy/pixels-.5;
  vec4 lm=texture2D(lux,(pos.xz+n.xz*.118)/vec2(20.,33.)+.5);
  float weather=texture2D(plaster,grainUV).g;
  float wear=.43+.77*weather;
  vec3 emission=vec3(0.);
  if(k==1){
    if(pos.y<1.34)a=vec3(.19,.357,.324);
    a*=weather*1.38*(.51+.49*min(1.,min(pos.y,3.28-pos.y)*2.24));
  }
  if(k==2||k==3){
    vec2 cell=pos.xz/(k==2?.475:.61);
    vec2 f=abs(fract(cell)-.5);
    float check=mod(floor(cell.x)+floor(cell.y),2.);
    float joint=smoothstep(.466,.499,max(f.x,f.y));
    if(k==2){
      a=mix(vec3(.35,.39,.371),vec3(.423,.43,.414),check);
      float d=abs(pos.x)-1.67;
      if(abs(d)<.23)a*=vec3(.56,.68,.67);
      vec2 closest=vec2(pos.x,mod(pos.y+pos.z+17.5,5.59)-2.795);
      float dampSpot=max(0.,1.-weather);
      emission=lm.rgb*(.045+dampSpot*.54)/(1.+closest.x*closest.x*6.+closest.y*closest.y*.7);
    }else a*=.54+check*.15;
    a*=1.-joint*.55;
  }
  if(k==5||k==6){
    a=texture2D(atlas,tex).rgb;
    if(k==6)emission=a*.66;
  }
  if(k==7)emission=a*(abs(pos.z+3.4)<1.?flick:1.);
  if(k==8||k==17)emission=a*(.53+lightning);
  if(k==9){a=texture2D(face,tex).rgb;emission=a*.225;}
  if(k==10||k==11)a*=vec3(.42,.28,.24)+.62*smoothstep(.42,.69,weather);
  if(k==13)emission=vec3(.22,.15,.052);
  if(k==16){
    if(length(tex-.5)+.5*(weather-.67)>.34)discard;
  }
  if(k==15){gl_FragColor=vec4(0.,0.,0.,.56*(1.-smoothstep(.01,.5,length(tex-.5))));return;}
  vec3 d=pos-beam;
  float r2=dot(d,d);
  vec3 dir=d*inversesqrt(.001+r2);
  float cone=smoothstep(.81,.986,dot(beamDir,dir));
  float flash=lightOn*cone*cone*(.19+.84*abs(dot(dir,n)))/(1.+.085*r2);
  float contact=mix(.25+.75*lm.a,1.,min(1.,pos.y));
  vec3 irradiance=vec3(.056,.073,.091)+lm.rgb*(.62+.27*n.y)*(.7+.34*min(1.,pos.y))+.137*backup;
  vec3 col=a*wear*contact*(irradiance+vec3(1.36,1.22,.996)*flash)+emission;
  col+=vec3(.94,.12,.05)*flareGlow/(1.+r2);
  if(spirit){
    float stipple=fract(dot(floor(gl_FragCoord.xy),vec2(.75487,.56984)));
    if(stipple>ghostGlow*min(1.,pos.y*1.56))discard;
    col=k==7?vec3(.48,.51,.49):vec3(.004,.007,.009);
  }
  col=mix(col,vec3(.078,.13,.143),fog/(fog+21.));
  float vig=dot(uv,uv);
  col*=1.086-.96*vig;col.r+=injury*vig*.4;
  gl_FragColor=vec4(col*(1.-black),1.);
}`

export const screenVertex=`
varying vec2 st;
void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`
export const finish=`
varying vec2 st;
uniform sampler2D shot,bloom;
uniform vec2 pixels;
uniform float clockTime,injury,stress,black,focus;
float grain(vec2 v){return fract(52.982*fract(dot(v,vec2(.06711056,.00583715))));}
void main(){
  vec2 d=st-.5;
  float edge=dot(d,d);
  vec2 px=1./pixels;
  vec2 p=st+stress*.00072*vec2(sin(st.y*260.+clockTime*55.),cos(clockTime*8.));
  vec3 c=texture2D(shot,p).rgb;
  vec2 aberr=d*edge*(.0016+.009*stress);
  c.r=texture2D(shot,p+aberr).r;c.b=texture2D(shot,p-aberr).b;
  vec3 glow=texture2D(bloom,p).rgb;
  c+=glow*.35;
  c=mix(c,glow*.75+c*.32,focus);
  c*=1.09;
  c=mix(c,vec3(dot(c,vec3(.238,.651,.111))),.105);
  c=pow(max(c-.006,vec3(0.)),vec3(1.04,.995,.98));
  c*=1.-(.72+stress*.5)*edge;
  c.r+=edge*injury*.43;
  c+=(grain(gl_FragCoord.xy+floor(clockTime*24.))-.5)*.025;
  gl_FragColor=vec4(c*(1.-black),1.);
}`
export const blur=`varying vec2 st;uniform sampler2D inputTex;uniform vec2 delta;
void main(){
  vec3 c=texture2D(inputTex,st).rgb*.227;
  for(int i=1;i<=4;i++){
    vec2 uv=delta*float(i);
    float w=i==1?.1946:i==2?.1216:i==3?.05405:.0162;
    c+=(texture2D(inputTex,st-uv).rgb+texture2D(inputTex,st+uv).rgb)*w;
  }
  gl_FragColor=vec4(max(vec3(0.),c-.073),1.);
}`
export async function assets(){
 const load=async(name,repeat=false)=>{
   const t=await new T.TextureLoader().loadAsync('./media/'+name)
   if(repeat)t.wrapS=t.wrapT=T.MirroredRepeatWrapping
   t.anisotropy=4
   return t
 }
 const [plaster,face,atlas,models]=await Promise.all([load('decay.webp',true),load('iris.webp'),load('signs.png'),fetch('./media/figures.bin').then(r=>{if(!r.ok)throw Error('model');return r.arrayBuffer()})])
 const view=new DataView(models),n=view.getUint32(0,true)
 let i=n+4;const shapes={}
 for(const [name,nv,ni] of JSON.parse(new TextDecoder().decode(new Uint8Array(models,4,n)))){
   const g=new T.BufferGeometry(),p=[],normal=[],uv=[],indices=[]
   for(let j=0;j<nv;j++,i+=14){
     for(let a=0;a<3;a++){p.push(view.getInt16(i+a*2,true)/12000);normal.push(view.getInt8(i+6+a)/127)}
     uv.push(view.getUint16(i+10,true)/65535,view.getUint16(i+12,true)/65535)
   }
   for(let j=0;j<ni;j++,i+=2)indices.push(view.getUint16(i,true))
   g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);shapes[name]=g
 }
 return {plaster,face,atlas,shapes}
}
const bind=values=>Object.fromEntries(Object.entries(values).map(([k,value])=>[k,{value}]))
export class Lens{
 constructor(el,art,settings){
   this.canvas=el;this.art=art;this.r=new T.WebGLRenderer({canvas:el,antialias:false,powerPreference:'high-performance'})
   const r=this.r;r.setClearColor(0x0a1316);r.autoClear=true
   this.camera=new T.PerspectiveCamera(69,1,.04,65);this.camera.rotation.order='YXZ'
   this.reflected=this.camera.clone()
   this.spot=new T.PerspectiveCamera(71,1,.08,18)
   const target=()=>new T.WebGLRenderTarget(2,2)
   this.shot=target();this.mirror=target();this.haze=target();this.halo=target()
   this.depth=new T.WebGLRenderTarget(1024,1024,{depthTexture:new T.DepthTexture(1024,1024,T.UnsignedIntType)})
   this.zmat=new T.MeshDepthMaterial({side:T.DoubleSide})
   const u=this.u=bind({plaster:art.plaster,atlas:art.atlas,face:art.face,clockTime:0,lux:null,mirror:null,shade:this.depth.depthTexture,lightOn:1,backup:0,lightning:0,flick:1,flarePos:new T.Vector3(),flareGlow:0,ghost:new T.Vector3(),ghostGlow:0,shadows:1,reflecting:0,beam:new T.Vector3(),beamMatrix:new T.Matrix4(),pixels:new T.Vector2(),lower:0,gait:0})
   this.mat=new T.ShaderMaterial({uniforms:u,vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide})
   this.shadowMat=new T.ShaderMaterial({uniforms:u,vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide,transparent:true,depthWrite:false})
   this.quick=new T.ShaderMaterial({vertexShader:compactVertex,fragmentShader:compact,side:T.DoubleSide,uniforms:{...u,...bind({beamDir:new T.Vector3(),injury:0,black:0})}})
   this.fx=bind({shot:this.shot.texture,bloom:this.halo.texture,focus:0,black:0,injury:0,stress:0})
   this.post=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:{...this.fx,pixels:u.pixels,clockTime:u.clockTime},vertexShader:screenVertex,fragmentShader:finish}))
   this.blur=new T.Mesh(this.post.geometry,new T.ShaderMaterial({uniforms:bind({inputTex:null,delta:new T.Vector2()}),vertexShader:screenVertex,fragmentShader:blur}))
   this.screenCam=new T.Camera()
   this.settings=settings;this.scale=1;this.frame=0;this.resize()
   this.lastMirror=new T.Vector3(0,999,0);this.mirrorRot=new T.Quaternion()
   this.lastShadow=new T.Vector3(0,999,0);this.shadowRot=new T.Quaternion()
 }
 resize(){
   const r=this.r,q=this.settings.quality
   this.frame=1
   this.ultra=q==='Ultra';this.lite=q==='Low'||!!this.economy
   const w=this.canvas.clientWidth||innerWidth,h=this.canvas.clientHeight||innerHeight,s=Math.min(devicePixelRatio,Math.sqrt((this.lite?950000:this.ultra?3750000:1720000)/(w*h)))*this.scale
   r.setSize(Math.max(2,Math.floor(w*s)),Math.max(2,Math.floor(h*s)),false)
   const size=this.u.pixels.value;r.getDrawingBufferSize(size)
   this.camera.aspect=w/h;this.camera.updateProjectionMatrix()
   const samples=this.ultra&&!this.lite&&this.scale>.76?Math.min(4,r.capabilities.maxSamples):0
   if(samples!==this.shot.samples){this.shot.dispose();this.shot.samples=samples}
   this.shot.setSize(size.x,size.y)
   const f=this.ultra&&this.scale>.76?.55:.36
   this.mirror.setSize(Math.ceil(size.x*f),Math.ceil(size.y*f))
   for(const t of [this.haze,this.halo])t.setSize(Math.ceil(size.x/4),Math.ceil(size.y/4))
 }
 draw(scene,ground,s,dt,fx){
   const r=this.r,c=this.camera,sp=this.spot,u=this.u
   u.clockTime.value=s.seconds;u.gait.value=fx.gait;u.lower.value=s.floor
   u.lightOn.value=fx.light;u.backup.value=damp(u.backup.value,+s.power,2.3,dt)
   u.flareGlow.value=fx.flare;u.flarePos.value.set(s.x,.86,s.z)
   u.ghostGlow.value=fx.ghost;u.flick.value=fx.flick;u.lightning.value=fx.flash
   sp.position.set(.17,-.16,.04).applyQuaternion(c.quaternion).add(c.position)
   sp.rotation.set(fx.pitch-.041,fx.yaw+.028,0,'YXZ')
   sp.updateMatrixWorld()
   u.beam.value.copy(sp.position);u.beamMatrix.value.multiplyMatrices(sp.projectionMatrix,sp.matrixWorldInverse)
   if(this.lite){
     const q=this.quick.uniforms
     sp.getWorldDirection(q.beamDir.value)
     q.black.value=fx.black;q.injury.value=clamp(1-s.hp/80)
     const regular=this.mat
     scene.traverseVisible(o=>{if(o.material===regular)o.material=this.quick})
     r.setRenderTarget(null);r.render(scene,c)
     scene.traverseVisible(o=>{if(o.material===this.quick)o.material=regular})
     return
   }
   this.frame++
   const every=this.scale>.75?1:2
   const refresh=this.frame%every===0||s.seconds<.9||fx.ghost>0||fx.stress>.45
   u.shadows.value=+(!this.lite&&fx.light>.018)
   if(u.shadows.value&&(refresh||sp.position.distanceToSquared(this.lastShadow)>.016||sp.quaternion.angleTo(this.shadowRot)>.033)){
     this.lastShadow.copy(sp.position);this.shadowRot.copy(sp.quaternion)
     scene.overrideMaterial=this.zmat;r.setRenderTarget(this.depth)
     r.render(scene,sp);scene.overrideMaterial=null
   }
   u.mirror.value=null;u.reflecting.value=0
   if(!this.lite){
     // A still reflection can be reused between frames on a slower GPU.
     if(refresh||c.position.distanceToSquared(this.lastMirror)>.0016||c.quaternion.angleTo(this.mirrorRot)>.012){
       this.lastMirror.copy(c.position);this.mirrorRot.copy(c.quaternion)
       const m=this.reflected;m.copy(c);m.position.y*=-1;m.rotation.set(-c.rotation.x,c.rotation.y,-c.rotation.z,'YXZ')
       ground.visible=false
       r.setRenderTarget(this.mirror);r.render(scene,m);ground.visible=true
     }
     u.mirror.value=this.mirror.texture;u.reflecting.value=1
   }
   r.setRenderTarget(this.shot);r.render(scene,c)
   const b=this.blur.material.uniforms
   b.inputTex.value=this.shot.texture;b.delta.value.set(1.2/this.haze.width,0)
   r.setRenderTarget(this.haze);r.render(this.blur,this.screenCam)
   b.inputTex.value=this.haze.texture;b.delta.value.set(0,1.2/this.halo.height)
   r.setRenderTarget(this.halo);r.render(this.blur,this.screenCam)
   this.fx.injury.value=clamp(1-s.hp/80);this.fx.stress.value=fx.stress
   this.fx.black.value=fx.black;this.fx.focus.value=fx.focus
   r.setRenderTarget(null);r.render(this.post,this.screenCam)
 }
}
