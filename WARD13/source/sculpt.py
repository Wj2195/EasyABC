"""Run from WARD13 with blender -b -t 4 -P source/sculpt.py.
Coordinates in metres, Y up and local +Z towards the viewer. Blender axes
are converted at the mesh boundary. Export rigid groups with shared pivots.
"""
import bpy, math, random, struct, json, gzip, os
from math import sin,cos,exp,pi,sqrt
from mathutils import Vector
random.seed(13)
bpy.ops.wm.read_factory_settings(use_empty=True)
TAU=2*pi
def coord(p):return (p[0],-p[2],p[1])
def game(p):return (p[0],p[2],-p[1])
def add(a,b):return tuple(x+y for x,y in zip(a,b))
def mesh(name,v,f,uv=None,sub=0):
    m=bpy.data.meshes.new(name)
    m.from_pydata([coord(p) for p in v],[],f)
    m.update()
    o=bpy.data.objects.new(name,m)
    bpy.context.collection.objects.link(o)
    if uv:
        layer=m.uv_layers.new()
        for l in m.loops:layer.data[l.index].uv=uv[l.vertex_index]
    for p in m.polygons:p.use_smooth=True
    if sub:o.modifiers.new('Cloth smoothing','SUBSURF').levels=sub
    return o
def ring(name,rows,n=24,change=None,sub=1,x=0):
    v=[];f=[]
    for j,(y,w,d,z,*off) in enumerate(rows):
        for i in range(n):
            a=i*TAU/n; p=(x+w*sin(a)+(off[0] if off else 0),y,z+d*cos(a))
            v.append(change(j,a,*p) if change else p)
            if j:
                k=(j-1)*n+i;l=(j-1)*n+(i+1)%n
                f.append((k,l,l+n,k+n))
    f.extend([tuple(range(n))[::-1],tuple(range(len(v)-n,len(v)))])
    return mesh(name,v,f,sub=sub)
def oval(name,c,r,n=14,m=9):
    return ring(name,[(c[1]-r[1]*cos(i*pi/m),r[0]*sin(i*pi/m),r[2]*sin(i*pi/m),c[2]) for i in [0.09,*range(1,m),m-.09]],n,sub=0,x=c[0])
def cable(name,pts,rs,n=7,sub=0):
    vs=[];f=[];up=Vector((1,0,0))
    for j,p in enumerate(pts):
        tangent=(Vector(pts[min(j+1,len(pts)-1)])-Vector(pts[max(0,j-1)])).normalized()
        if abs(tangent.dot(up))>.96:up=Vector((0,0,1))
        side=tangent.cross(up).normalized()
        up=side.cross(tangent).normalized()
        for i in range(n):
            a=TAU*i/n
            vs.append(tuple(Vector(p)+(up*sin(a)+side*cos(a))*rs[j]))
            if j:
                k=(j-1)*n+i;l=(j-1)*n+(i+1)%n
                f.append((l,k,k+n,l+n))
    return mesh(name,vs,f,sub=sub)
def bevel(name,c,size,r,seg=3):
    bpy.ops.mesh.primitive_cube_add(size=1,location=coord(c))
    o=bpy.context.object;o.name=name;o.dimensions=tuple(abs(i) for i in coord(size))
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    b=o.modifiers.new('Rolled edges','BEVEL');b.width=r;b.segments=seg;b.harden_normals=True
    o.modifiers.new('Normals','WEIGHTED_NORMAL')
    return o
# Head pivot is the base of the skull, y=1.53. Ring cross-sections
# control jaw, zygoma, temple and cranial vault.
profile=[(-.012,.012,.052,.015),(.002,.041,.082,.019),(.026,.061,.085,.012),(.057,.073,.089,.003),(.084,.078,.093,-.002),(.104,.083,.098,-.003),(.125,.082,.097,-.004),(.153,.081,.101,-.005),(.196,.086,.099,-.008),(.227,.078,.085,-.009),(.249,.052,.063,-.01),(.26,.011,.016,-.01)]
def bell(d,w):return exp(-(d/w)**2)
def radius(y):
    for a,b in zip(profile,profile[1:]):
        if y<=b[0]:return tuple(p+(q-p)*(y-a[0])/(b[0]-a[0]) for p,q in zip(a[1:],b[1:]))
    return profile[-1][1:]
v=[];f=[];uv=[]
nx,ny=92,72
for j in range(ny+1):
    y=-.012+.272*j/ny
    w,d,oz=radius(y)
    for i in range(nx+1):
        a=(i/nx-.5)*TAU
        x=w*sin(a);u=abs(x);z=oz+d*cos(a)
        if cos(a)>0:
            z+=.012*bell(u-.044,.022)*bell(y-.095,.026)
            z-=.012*bell(u-.036,.021)*bell(y-.128,.014)
            z+=.009*bell(u-.035,.026)*bell(y-.146,.012)
            z+=.005*bell(u-.036,.011)*bell(y-.127,.007)
            z+=.021*bell(x,.010)*bell(y-.105,.034)+.022*bell(x,.011)*bell(y-.083,.011)
            z+=.012*bell(u-.012,.007)*bell(y-.079,.007)
            z-=.005*bell(u-.009,.004)*bell(y-.076,.003)
            z+=.007*bell(x,.026)*(bell(y-.039,.005)+bell(y-.049,.005))
            z-=.006*bell(x,.025)*bell(y-.043,.003)
            z-=.008*bell(u-.049,.014)*bell(y-.063,.022)
        v.append((x,y,z))
        uv.append((.5+x*5.03,max(.008,min(.995,(y+.004)/.216))))
        if i and j:
            b=len(v)-1; f.append((b-nx-2,b-nx-1,b,b-1))
mesh('head:face',v,f,uv)
for s in (-1,1):
    oval('head:skin',(s*.081,.093,-.006),(.013,.03,.016))
    oval('head:glint',(s*.035,.129,.083),(.0014,.0016,.0013),8,5)
# Swept hair, clumped locks, hanging tendrils and bun
def scalp(j,a,x,y,z):return (x,y-(.095-.017*j)*(1-cos(a))+.003*sin(a*6),z)
ring('head:hair',[(.178,.088,.106,-.01),(.193,.092,.112,-.009),(.229,.09,.102,-.011),(.259,.062,.065,-.018),(.27,.025,.029,-.02)],36,scalp)
oval('head:hair',(0,.128,-.105),(.083,.083,.066),24,14)
for i in range(88):
    a=random.uniform(-pi,pi)
    if abs(a)<.47 and i%4:continue
    length=random.uniform(.1,.47)*(1 if abs(a)>.72 else .56)
    thick=random.uniform(.001,.0045) if abs(a)<1.05 else random.uniform(.003,.016)
    ps=[];rs=[];phase=random.random()*6
    for k in range(11):
        t=k/10;b=a+.08*sin(5*t+phase)+.07*sin(12*t+phase)*t
        r=.066+.04*sin(min(1,t*3)*pi*.5)+.025*t
        z=r*cos(b)-.014+.014*sin(t*8+phase)*t
        ps.append((r*sin(b),.216-length*t-.048*(1-cos(a)),z))
        rs.append(thick*(1.03-t**3))
    cable('head:hair' if i%4 else 'head:silk',ps,rs,4)
# Folded nurse cap with stitched emblem
ring('cap:linen',[(.193,.094,.114,-.017),(.2,.097,.115,-.017),(.256,.117,.122,-.022),(.287,.126,.124,-.023),(.291,.12,.114,-.023),(.276,.096,.108,-.028),(.277,.02,.03,-.012)],28,lambda j,a,x,y,z:(x,y+.024*cos(a)+.004*sin(a*5),z))
bevel('cap:oxblood',(0,.263,.102),(.014,.053,.007),.002)
bevel('cap:oxblood',(0,.263,.103),(.048,.014,.007),.002)
ring('torso:skin',[(1.33,.083,.07,0),(1.42,.066,.062,.013),(1.5,.048,.052,.026),(1.6,.054,.061,.04)],20)
def folds(j,a,x,y,z):
    wave=(.64*sin(14*a+y*3)+.3*cos(27*a-y*2)+.26*sin(33*a+y*6))
    r=.005+max(0,.94-y)*.046
    return (x+sin(a)*r*wave,y+(.038*sin(7*a)+.019*cos(23*a)+.012*sin(47*a))*(j<2),z+cos(a)*r*wave)
ring('torso:linen',[(.488,.292,.213,.009),(.52,.288,.204,0),(.68,.248,.178,0),(.89,.21,.159,-.01),(1.01,.176,.129,-.01),(1.108,.133,.101,.005),(1.19,.14,.114,.006),(1.31,.179,.152,.014),(1.39,.181,.127,.007),(1.44,.204,.098,.006),(1.472,.167,.076,.014),(1.485,.067,.069,.019)],64,folds)
ring('torso:trim',[(1.056,.158,.12,0),(1.058,.159,.125,0),(1.098,.149,.12,0),(1.1,.148,.117,0)])
ring('torso:trim',[(1.442,.118,.11,0),(1.48,.08,.077,.025),(1.51,.066,.072,.025)])
for y,z in [(1.13,.116),(1.195,.131),(1.255,.155),(1.316,.165),(1.376,.15),(1.433,.113)]:oval('torso:button',(0,y,z),(.009,.009,.006),9,5)
for j in range(2):
    s=1-2*j
    # Joint centres at shoulder, elbow, hip and knee.
    ring('arm%d:skin'%j,[(-.339,.038,.04,0,.04*s),(-.296,.043,.046,0,.04*s),(-.13,.052,.055,0,.029*s),(.018,.047,.044,0)])
    ring('arm%d:linen'%j,[(-.209,.072,.079,0,.03*s),(-.19,.073,.072,0,.028*s),(-.073,.08,.076,.001,.021*s),(.033,.083,.081,0),(.061,.056,.066,0),(.056,.011,.045,0)],26,folds)
    ring('arm%d:trim'%j,[(-.209,.075,.081,0,.03*s),(-.187,.075,.08,0,.03*s)])
    ring('fore%d:skin'%j,[(-.32,.029,.024,.024),(-.27,.03,.026,.02),(-.14,.038,.041,.007),(-.065,.045,.047,.002),(.023,.037,.042,0)],16)
    oval('fore%d:skin'%j,(0,-.35,.035),(.029,.073,.048))
    for k in range(5):
        a=(k-2)*.019+.032
        h=[.076,.104,.127,.116,.092][k];xx=s*(.017 if k==0 else 0)
        cable('fore%d:skin'%j,[(xx,-.374,a),(xx+s*.008,-.401,a),(xx+s*.008,-.387-h*.59,a+.01),(xx-.019*s,-.385-h*.92,a+.021),(xx-.037*s,-.382-h,a+.023)],[.013,.011,.009,.007,.002],6,1)
    ring('thigh%d:skin'%j,[(-.431,.05,.055,0),(-.35,.057,.058,0),(-.09,.087,.091,0),(.03,.073,.078,0)],16)
    ring('leg%d:skin'%j,[(-.389,.034,.034,.006),(-.274,.034,.04,-.002),(-.153,.05,.067,-.018),(-.082,.057,.067,-.013),(-.021,.05,.051,.009),(.038,.043,.049,.002)],16)
    oval('leg%d:skin'%j,(0,-.405,.05),(.046,.045,.113),18,9)
    for k in range(5):oval('leg%d:skin'%j,(s*(k-2)*.016,-.426,.156-k*.006),(.011,.015,.026),8,5)
# Mattress and fabric: bevelled mattress with shaped compression, irregular
# creases from the open edge, draped sheet and a central pillow depression.
bevel('bed:mattress',(0,.701,0),(.89,.154,1.966),.062,5)
for pillow in (True,False):
    vs=[];fs=[]
    N,M=44,54
    for j in range(M+1):
        for i in range(N+1):
            a=i/N*2-1;b=j/M*2-1
            if pillow:
                x=.343*a*(1-.09*b*b)
                z=.205*b-.685+.017*a
                y=.799+.132*(1-a*a)*(1-b*b)-.077*bell(a,.43)*bell(b,.56)+.009*sin(16*a+8*b)
            else:
                x=.465*a+.03*b+.019*sin(b*6)*a
                z=.67*b+.314+.044*sin(a*5)+.048*a
                y=.804+.024*sin(15*a+b*4+.47*sin(8*b))+.016*cos(6*b+3*a)+.013*sin(23*b-6*a)*sin(a*6+b)
                y+=.069*bell(.81*b+a,.41)+.039*bell(b+.96,.1)
                if abs(x)>.439:
                    y-=(abs(x)-.439)*3.8
                    x=math.copysign(.446+.014*sin(b*8)+.01*abs(x),x)
            vs.append((x,y,z))
            if i*j:
                b=len(vs)-1;fs.append((b-1,b,b-N-1,b-N-2))
    m=mesh('bed:pillow' if pillow else 'bed:sheet',vs,fs)
    thick=m.modifiers.new('Fabric backing','SOLIDIFY');thick.thickness=.022 if pillow else .005
    if pillow:thick.thickness=.041
# Pack evaluated Blender meshes, including bevel, subdivision and solidify.
deps=bpy.context.evaluated_depsgraph_get()
groups={}
for o in bpy.context.scene.objects:
    n=o.name.split('.')[0]; ev=o.evaluated_get(deps);m=ev.to_mesh()
    m.calc_loop_triangles()
    vertices,idx,lookup=groups.setdefault(n,([],[],{}))
    for tri in m.loop_triangles:
        for l in tri.loops:
            i=m.loops[l].vertex_index
            p=game(o.matrix_world@m.vertices[i].co)
            normal=game(m.corner_normals[l].vector)
            uv=m.uv_layers.active.data[l].uv if n=='head:face' else (0,0)
            key=struct.pack('<3h3bx2H',*(round(x*12000) for x in p),*(round(x*127) for x in normal),*(round(x*65535) for x in uv))
            if key not in lookup:lookup[key]=len(vertices);vertices.append(key)
            idx.append(lookup[key])
    ev.to_mesh_clear()
data=bytearray();desc=[]
for n,(v,i,_) in groups.items():
    desc.append([n,len(v),len(i)])
    data.extend(b''.join(v));data.extend(struct.pack('<%sH'%len(i),*i))
head=json.dumps(desc).encode()
with open('media/figures.bin','wb') as out:out.write(struct.pack('<I',len(head))+head+data)
print(desc,len(data))
if os.getenv('WARD_BLEND'):bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(os.getenv('WARD_BLEND')))
