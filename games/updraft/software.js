// A Canvas 2D depth-buffer renderer for browsers without WebGL 2.
// Draws the same Three.js transforms, Blender character and city as the GPU path.
import {T,V,U,max,min,clamp,abs,cos,sin,tau,mapSize} from './engine.js'
const red=c=>c&255,green=c=>(c>>8)&255,blue=c=>(c>>16)&255
const pack=(r,g,b)=>0xff000000|min(255,max(0,r|0))|min(255,max(0,g|0))<<8|min(255,max(0,b|0))<<16
const byte=c=>Math.sqrt(clamp(c))*255
const linear=v=>pack(byte(v.r),byte(v.g),byte(v.b))
const roundUp=Math.ceil,roundDown=Math.floor
const copy=m=>new Uint32Array(m.image.getContext('2d').getImageData(0,0,m.image.width,m.image.height).data.buffer)
const cache=new WeakMap()
function colorArray(g){
 let a=cache.get(g)
 if(a)return a
 let c=g.attributes.color
 if(c){
   a=new Uint32Array(c.count)
   for(let i=0;i<c.count;i++){
    if(g.attributes.kind)a[i]=pack(c.array[i*3],c.array[i*3+1],c.array[i*3+2])
    else a[i]=pack(byte(c.getX(i)),byte(c.getY(i)),byte(c.getZ(i)))
   }
   cache.set(g,a)
 }
 return a
}
export function software(canvas){
 const context=canvas.getContext('2d',{alpha:false}),vp=new T.Matrix4(),mvp=new T.Matrix4(),model=new T.Matrix4(),instance=new T.Matrix4(),clip=new T.Frustum(),lum=V(),point=V(),tint=new T.Color(),cam=V()
 let w,h,hw,hh,image,pixels,depth,zoom=1,F,day,gloom,wet,hazeR,hazeG,hazeB,sky,hr,hg,hb,shadows,atlas,weather,clouds,shadeImage
 let x=new Float32Array(65536),y=new Float32Array(65536),z=new Float32Array(65536),s=new Float32Array(65536),t=new Float32Array(65536)
 let contact=[]
 function size(W,H){
   let f=min(zoom,Math.sqrt((zoom<.75?316000:zoom>1.08?740000:470000)/W/H))
   canvas.width=w=Math.max(64,Math.round(W*f));canvas.height=h=Math.max(64,Math.round(H*f));hw=w*.5;hh=h*.5
   image=context.createImageData(w,h);pixels=new Uint32Array(image.data.buffer);depth=new Float32Array(w*h)
 }
 function skyBox(camera){
  let a=camera.matrixWorld.elements,S=U.sun.value,B=U.sky.value,rx=a[0]*S.x+a[1]*S.y+a[2]*S.z,ry=a[4]*S.x+a[5]*S.y+a[6]*S.z,rz=-(a[8]*S.x+a[9]*S.y+a[10]*S.z)
  let top=1-U.gloom.value,tm=U.time.value*.0011
  let forwardX=-a[8],forwardZ=-a[10]
  for(let j=0;j<h;j++){
    let rise=(hh-j)/F,q=max(0,-a[9]+rise*a[5]),f=clamp(q*1.73),num=j*w
    let r=hr+(B.x*255-hr)*f,g=hg+(B.y*255-hg)*f,b=hb+(B.z*255-hb)*f
    if(q<.004){pixels.fill(pack(r,g,b),num,num+w);continue}
    let ix=(forwardX+rise*a[4]-hw/F*a[0]),iz=(forwardZ+rise*a[6]-hw/F*a[2]),sc=104/(q+.09),ixs=a[0]/F,izs=a[2]/F
    for(let i=0;i<w;i++,ix+=ixs,iz+=izs){
      let side=(i-hw)/F,p=(rx*side+ry*rise+rz)/Math.sqrt(1+side*side+rise*rise),d=p*p,high=max(0,(d-.72)*3.571)
      let noise=clouds[(((iz*sc+tm*512)&511)<<9)|((ix*sc+tm*512)&511)]
      let cov=clamp(((noise&255)*.81+(noise>>8&255)*.19-125+gloom*57)*.009)*min(1,q*5)
      let add=(p>0?day:.18)*top*((p>0?155:48)*high*high+(d>.9993?221:0))*(1-.68*cov)
      let cloud=35+day*181-gloom*60*day
      pixels[num+i]=pack(r+(cloud-r)*cov+add,g+(cloud-g)*cov+add*(p>0?.66:1),b+(cloud-b)*cov*.86+add*(p>0?.34:1.64)+(day<.21&&noise%541==3?115:0))
    }
  }
 }
 // Integer colour framebuffer, reciprocal depth and perspective-correct UVs.
 function triangle(a,b,c,k,r,g,bl,emission,two=false){
   let x0=x[a],x1=x[b],x2=x[c],y0=y[a],y1=y[b],y2=y[c]
   let area=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0)
   if(area>=-.028&&!two||abs(area)<.008)return
   if(y1<y0){let v=a;a=b;b=v;v=x0;x0=x1;x1=v;v=y0;y0=y1;y1=v}
   if(y2<y0){let v=a;a=c;c=v;v=x0;x0=x2;x2=v;v=y0;y0=y2;y2=v}
   if(y2<y1){let v=b;b=c;c=v;v=x1;x1=x2;x2=v;v=y1;y1=y2;y2=v}
   if(y0>=h||y2<0)return
   let j0=max(0,roundUp(y0)),j2=min(h,roundUp(y2))
   let top=(x1-x0)/(y1-y0||1),base=(x2-x0)/(y2-y0||1),tail=(x2-x1)/(y2-y1||1)
   let z0=1/z[a],z1=1/z[b],z2=1/z[c]
   let u0=s[a]*z0,u1=s[b]*z1,u2=s[c]*z2,v0=t[a]*z0,v1=t[b]*z1,v2=t[c]*z2
   let inv=1/((x1-x0)*(y2-y0)-(x2-x0)*(y1-y0))
   let L=(y2-y0)*inv,R=(y1-y0)*inv,DZ=(z1-z0)*L-(z2-z0)*R,DU=(u1-u0)*L-(u2-u0)*R,DV=(v1-v0)*L-(v2-v0)*R
   let invY=1/(y2-y0),dyz=(z2-z0)*invY,dyu=(u2-u0)*invY,dyv=(v2-v0)*invY
   let window=k>=1&&k<=5,road=k===6,pavement=k>=6&&k<=9
   let rim=k==1?.047:k==2?.141:k==4?.17:.079,beams=k==1?.055:k==2?.099:k==5?.07:.16
   let fog=1/(1+max(0,z[a]+z[b]+z[c]-12)*.00062*(1+gloom*1.14))
   let fr=hr*(1-fog),fg=hg*(1-fog),fb=hb*(1-fog)
   let R0=r*fog,G0=g*fog,B0=bl*fog
   let flat=pack(R0+fr,G0+fg,B0+fb)
   for(let j=j0;j<j2;j++){
     let offset=j-y0,X=x0+base*offset,Y=j<y1?x0+top*offset:x1+tail*(j-y1)
     let left=max(0,roundUp(min(X,Y))),right=min(w,roundUp(max(X,Y)))
     if(left>=right)continue
     let ix=j*w+left,fi=j*w+right
     let iz=z0+dyz*offset+DZ*(left-X),u=u0+dyu*offset+DU*(left-X),v=v0+dyv*offset+DV*(left-X)
     if(!window&&!pavement&&k!==11&&k!==12&&k!==19){
       for(;ix<fi;ix++,iz+=DZ)if(iz>depth[ix]){depth[ix]=iz;pixels[ix]=flat}
       continue
     }
     for(;ix<fi;ix++,iz+=DZ,u+=DU,v+=DV){
       if(iz<=depth[ix])continue
       let Z=1/iz,U0=u*Z,V0=v*Z
       depth[ix]=iz
       if(window){
        let col=roundDown(U0),row=roundDown(V0),inside=abs(U0-col-.5)<.5-rim&&abs(V0-row-.5)<.5-beams
        if(!inside){pixels[ix]=flat;continue}
        let code=(Math.imul(col+19,1957381)^Math.imul(row+64,399943))>>>0
        code=Math.imul(code^(code>>>11),22543)>>>0
        let n=(code&255)/255,sh=(.73+.36*n)*(.64+.36*(1-j/h))*(k==5?.72:1),lit=(n>.68||k==5?(.4+((code>>9)&255)*.0023)*emission:0)
        if(Z<96){
         let v=V0-row,u=U0-col
         if(abs(u-.5)<.012)sh*=.47
         if(v>.81-n*.23&&n>.57){sh*=.74;lit*=.61+.35*((v*32|0)%2)}
         if(v>.86)sh*=.68
        }
        let ref=.51*day+.15
        pixels[ix]=pack(fr+R0*.39*sh+fog*(98*sh*ref+lit*230),
         fg+G0*.49*sh+fog*(129*sh*ref+lit*174),fb+B0*.56*sh+fog*(144*sh*ref+lit*(code%5===1?196:101)))
       }else if(pavement){
        let idx=(((V0/mapSize+.5)*2048|0)<<11)+((U0/mapSize+.5)*2048|0),oc=shadows[idx]||0xffffff
        let light=(.56+.44*(oc&255)/255)*(.58+.42*(oc>>8&255)/255)
        let line=0
        if(road){
         let xp=abs(U0-106*Math.round(U0/106)),zp=abs(V0-106*Math.round(V0/106)),side=min(xp,zp),dist=max(xp,zp)
         if(dist>13){
          if(side<.25)line=1
          else if(abs(side-8.76)<.113||abs(side-4.45)<.11&&dist%6>3.19)line=2
         }else if(dist>9.77&&side<8.45&&(dist<12.06&&side%1<.58||dist>12.69))line=2
        }
        let f=1/(1+Z*(.00167+.00212*gloom))
        let v1=light*(.94+.1*((ix*958*(j+34))%512)/512)
        let snow=weather*(road?.39:.75),rv=wet*.16
        let ar=line?204:r,ag=line==1?149:line?211:g,ab=line==1?70:line?217:bl
        let f2=f*v1*(1-snow-rv),f3=1-f+rv*f+snow*f
        pixels[ix]=pack(ar*f2+hr*f3,ag*f2+hg*f3,ab*f2+hb*f3)
       }else if(k==11){
        let pixel=atlas[((1-V0)*1024|0)*2048+(U0*2048|0)]
        pixels[ix]=pixel|0xff000000
       }else if(k===19){
        let f=clamp(1-((U0-.5)**2+(V0-.5)**2)*4),C=pixels[ix],l=1-f*.63
        pixels[ix]=pack(red(C)*l,green(C)*l,blue(C)*l)
       }else{
        let l=.25+.21*cos(V0*3+sin(U0*6)+U.time.value*2)
        let air=1/(1+Z*.005)
        pixels[ix]=pack(hr+(r+hr*l*.5-hr)*air,hg+(g+hg*l*.5-hg)*air,hb+(bl+hb*l*.5-hb)*air)
       }
     }
   }
 }
 function nearTri(a,b,c,k,r,g,bl,e,two){
   const near=.16
   let start=x.length-8,m=0,prev=c
   for(let i=0;i<3;i++){
    let next=i==0?a:i==1?b:c
    if((z[next]<near)!==(z[prev]<near)){
     let d=(near-z[prev])/(z[next]-z[prev]),id=start+m++
     z[id]=near
     x[id]=hw+((x[prev]-hw)*z[prev]*(1-d)+(x[next]-hw)*z[next]*d)/near
     y[id]=hh+((y[prev]-hh)*z[prev]*(1-d)+(y[next]-hh)*z[next]*d)/near
     s[id]=s[prev]+(s[next]-s[prev])*d;t[id]=t[prev]+(t[next]-t[prev])*d
    }
    if(z[next]>=near){let j=start+m++;x[j]=x[next];y[j]=y[next];z[j]=z[next];s[j]=s[next];t[j]=t[next]}
    prev=next
   }
   for(let i=2;i<m;i++)triangle(start,start+i-1,start+i,k,r,g,bl,e,two)
 }
 function geometry(mesh,matrix,cr=1,cg=1,cb=1){
   let geo=mesh.geometry,attr=geo.attributes,pos=attr.position.array,uv=attr.uv?.array,norm=attr.normal?.array,kind=attr.kind?.array
   if(!norm)return
   const M=mvp.multiplyMatrices(vp,matrix).elements,indices=geo.index?.array,colors=colorArray(geo),m=matrix.elements
   let count=pos.length/3
   if(count>x.length-8){x=new Float32Array(count+8);y=new Float32Array(count+8);z=new Float32Array(count+8);s=new Float32Array(count+8);t=new Float32Array(count+8)}
   let defaultColor=mesh.material.color?linear(mesh.material.color):-1
   let unlit=mesh.material.isMeshBasicMaterial,shade=mesh.material.map&&mesh.isInstancedMesh
   let sx=m[0]*lum.x+m[1]*lum.y+m[2]*lum.z,sy=m[4]*lum.x+m[5]*lum.y+m[6]*lum.z,sz=m[8]*lum.x+m[9]*lum.y+m[10]*lum.z
   if(mesh.isInstancedMesh){sx/=Math.hypot(m[0],m[1],m[2])||1;sy/=Math.hypot(m[4],m[5],m[6])||1;sz/=Math.hypot(m[8],m[9],m[10])||1}
   let lightLevel=1-day*.95+U.sunset.value*.29+gloom*.29
   for(let i=0,j=0;i<count;i++,j+=3){
    let px=pos[j],py=pos[j+1],pz=pos[j+2],d=(M[3]*px+M[7]*py+M[11]*pz+M[15])||.00001
    x[i]=hw+hw*(M[0]*px+M[4]*py+M[8]*pz+M[12])/d
    y[i]=hh-hh*(M[1]*px+M[5]*py+M[9]*pz+M[13])/d;z[i]=d
    if(kind&&kind[i]>=6&&kind[i]<=12&&kind[i]!=11){s[i]=px;t[i]=pz}
    else if(uv){s[i]=uv[i*2];t[i]=uv[i*2+1]}
   }
   for(let i=0,total=indices?indices.length:count;i<total;i+=3){
    let a=indices?indices[i]:i,b=indices?indices[i+1]:i+1,c=indices?indices[i+2]:i+2
    let near=z[a]<.16||z[b]<.16||z[c]<.16
    if(near&&z[a]<.16&&z[b]<.16&&z[c]<.16)continue
    if(!near&&(x[a]<0&&x[b]<0&&x[c]<0||x[a]>w&&x[b]>w&&x[c]>w||y[a]<0&&y[b]<0&&y[c]<0||y[a]>h&&y[b]>h&&y[c]>h))continue
    let k=kind?kind[a]:shade?19:0,two=mesh.material.side===T.DoubleSide
    if(!near&&!two&&(x[b]-x[a])*(y[c]-y[a])>=(x[c]-x[a])*(y[b]-y[a]))continue
    let id=a*3,nx=norm[id],ny=norm[id+1],nz=norm[id+2],d=max(0,nx*sx+ny*sy+nz*sz)
    let sunlit=day*(1-gloom)*d,fl=U.storm.value*.63
    let intensity=fl+(kind?.29+.376*day:.47+.32*day)+.18*ny+.079*nx+.62*sunlit
    let tx=colors?colors[a]:defaultColor
    let ri=(unlit||k==10?1:intensity-.075+.05*sunlit),gi=(unlit||k==10?1:intensity-sunlit*.12),bi=(unlit||k==10?1:intensity+.083-sunlit*.27)
    let r=red(tx)*cr*ri,g=green(tx)*cg*gi,bl=blue(tx)*cb*bi
    if(near)nearTri(a,b,c,k,r,g,bl,lightLevel,two)
    else triangle(a,b,c,k,r,g,bl,lightLevel,two)
   }
 }
 const layers=[]
 function render(scene,camera){
  scene.updateMatrixWorld();camera.updateMatrixWorld()
  vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);clip.setFromProjectionMatrix(vp)
  cam.copy(camera.position);F=hh*camera.projectionMatrix.elements[5]
  lum.copy(U.sun.value);day=U.day.value;gloom=U.gloom.value;weather=U.snow.value;wet=U.wet.value
  hr=255*U.haze.value.x;hg=255*U.haze.value.y;hb=255*U.haze.value.z
  if(!atlas){atlas=copy(U.atlas.value);clouds=copy(U.noiseTex.value)}
  if(shadeImage!==U.shadow.value.image){shadeImage=U.shadow.value.image;shadows=copy(U.shadow.value)}
  depth.fill(0);skyBox(camera);layers.length=0;contact.length=0
  scene.traverseVisible(m=>{
    if(m.isSprite||m.isLine||m.isPoints||m.material?.transparent&&!m.isInstancedMesh){layers.push(m);return}
    if(!m.isMesh)return
    if(m.isInstancedMesh&&m.material.map){contact.push(m);return}
    if(m.isInstancedMesh){
      let a=m.instanceMatrix.array,plant=m.geometry.type==='IcosahedronGeometry',limit=plant?222:m.geometry.attributes.position.count>250?98:148
      for(let i=0;i<m.count;i++){
        let j=i*16+12,X=a[j]-cam.x,Y=a[j+1]-cam.y,Z=a[j+2]-cam.z
        if(X*X+Y*Y+Z*Z>limit*limit)continue
        point.set(a[j],a[j+1],a[j+2])
        if(!clip.containsPoint(point)&&X*X+Y*Y+Z*Z>225){
          let r=plant?5.5:3.4
          if(clip.planes.some(plane=>plane.distanceToPoint(point)< -r))continue
        }
        m.getMatrixAt(i,instance);model.multiplyMatrices(m.matrixWorld,instance)
        if(m.instanceColor)m.getColorAt(i,tint);else tint.set(0xffffff)
        geometry(m,model,byte(tint.r)/255,byte(tint.g)/255,byte(tint.b)/255)
      }
    }else if(m.geometry.attributes.kind){
      if(!clip.intersectsObject(m))return
      let bs=m.geometry.boundingSphere
      if(bs&&bs.radius<300&&cam.distanceToSquared(bs.center)>630*630)return
      geometry(m,m.matrixWorld)
    }else if((!m.material.isShaderMaterial||m.material.userData?.softwareSolid)&&clip.intersectsObject(m))geometry(m,m.matrixWorld)
  })
  for(let m of contact)for(let i=0;i<m.count;i++){
   m.getMatrixAt(i,instance)
   point.setFromMatrixPosition(instance)
   if(cam.distanceToSquared(point)<5800)geometry(m,instance)
  }
  context.putImageData(image,0,0)
  context.save();context.globalCompositeOperation='lighter'
  for(let m of layers){
    let color=m.material.color?'#'+m.material.color.getHexString():'#69fff9'
    let a=m.geometry?.attributes?.position
    let e=mvp.multiplyMatrices(vp,m.matrixWorld).elements
    context.strokeStyle=context.fillStyle=color;context.globalAlpha=clamp(m.material.opacity||.58);context.lineWidth=1.1
    if(m.isLine||m.isPoints){
      context.beginPath()
      for(let j=0;j<a.count;j++){
        let X=a.getX(j),Y=a.getY(j),Z=a.getZ(j),d=e[3]*X+e[7]*Y+e[11]*Z+e[15]
        if(d<.25)continue
        let x=hw+hw*(e[0]*X+e[4]*Y+e[8]*Z+e[12])/d,y=hh-hh*(e[1]*X+e[5]*Y+e[9]*Z+e[13])/d
        if(m.isPoints){if(x>0&&x<w&&y>0&&y<h)context.fillRect(x,y,1.8,1.8)}
        else if(m.isLineSegments&&j%2===0||!j)context.moveTo(x,y)
        else context.lineTo(x,y)
      }
      context.stroke()
    }else if(e[15]>.16){
      let r=clamp(F*m.scale.x/e[15],1,hw),x=hw+hw*e[12]/e[15],y=hh-hh*e[13]/e[15]
      if(m.isSprite){
       if(m.material.opacity<=.001||x+r<0||y+r<0||x-r>w||y-r>h)continue
       if(m.userData.flame){
         let a=r*m.parent.scale.x,b=a*m.scale.y/m.scale.x
         context.globalCompositeOperation='source-over'
         context.drawImage(m.material.map.image,x-a*.5,y-b*.5,a,b)
         context.globalCompositeOperation='lighter'
         continue
       }
       if(m.userData.smoke){
        r*=m.parent.scale.x
        context.globalCompositeOperation='source-over'
        let cloud=context.createRadialGradient(x,y,0,x,y,r*.54)
        cloud.addColorStop(0,'#323638');cloud.addColorStop(.58,'#505050ae');cloud.addColorStop(1,'#53535300')
        context.fillStyle=cloud;context.fillRect(x-r,y-r,2*r,2*r);context.globalCompositeOperation='lighter';continue
       }
       let grad=context.createRadialGradient(x,y,0,x,y,r*.58)
       grad.addColorStop(0,color);grad.addColorStop(.24,color+'73');grad.addColorStop(1,color+'00')
       context.fillStyle=grad;context.fillRect(x-r,y-r,2*r,2*r)
      }else if(m.userData.shockwave){
       const wave=context.createRadialGradient(x,y,0,x,y,r)
       wave.addColorStop(0,color+'20');wave.addColorStop(.84,color+'77')
       wave.addColorStop(.96,color);wave.addColorStop(1,color+'00')
       context.fillStyle=wave;context.fillRect(x-r,y-r,2*r,2*r)
      }else if(m.geometry.type==='RingGeometry'||m.material.isShaderMaterial){
       context.lineWidth=2;context.globalAlpha*=.6;context.beginPath();context.arc(x,y,r,0,tau);context.stroke()
      }else if(m.geometry.type==='PlaneGeometry'&&m.material.map){
        context.globalCompositeOperation='source-over';context.drawImage(m.material.map.image,x-r*2,y-r*2,r*4,r*4);context.globalCompositeOperation='lighter'
      }else if(m.geometry.type==='LatheGeometry'){
        context.beginPath();context.ellipse(x,y-r,r*.38,r,0,0,tau);context.fill()
      }
    }
  }
  context.restore()
 }
 return {software:true,render,setSize:size,setPixelRatio:z=>zoom=z}
}
