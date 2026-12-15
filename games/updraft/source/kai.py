# Blender 4.3 - Updraft cast. Model in metre units, export articulated indexed surfaces.
import bpy, math, random, struct, os, gzip
from math import pi,sin,cos
from mathutils import Vector as Vec
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(2219)
parts=[]
def part(name, x,y,z):
    global verts,faces,cols,pivot
    verts=[];faces=[];cols=[];pivot=Vec((x,y,z))
    parts.append((name,pivot,verts,faces,cols))
def vertex(p,c):
    verts.append(tuple(Vec(p)-pivot))
    cols.append(bytes.fromhex(c))
    return len(verts)-1
def link(rings):
    for a,b in zip(rings,rings[1:]):
        for j in range(len(a)):
            k=(j+1)%len(a)
            faces.append((a[j],b[j],b[k],a[k]))
    faces.append(tuple(rings[0]));faces.append(tuple(reversed(rings[-1])))
def loft(x,z,rows,c,n=16,fold=0,sq=1):
    rings=[]
    for i,row in enumerate(rows):
        y,rx,rz=row[:3];dz=row[3] if len(row)>3 else 0;dx=row[4] if len(row)>4 else 0
        ring=[]
        for j in range(n):
            a=j*pi*2/n
            f=1+fold*(.48*sin(5*a+.67*i)+.52*sin(9*a-.4*i))
            k=lambda v:math.copysign(abs(v)**sq,v)*f
            ring.append(vertex((x+dx+rx*k(cos(a)),y+fold*.055*sin(a*3+i*1.5),z+dz+rz*k(sin(a))),c))
        rings.append(ring)
    link(rings)
def egg(x,y,z,w,h,d,c,n=12):
    loft(x,z,[(y+sin(a)*h,w*cos(a),d*cos(a)) for a in [(i/8-.5)*3.09 for i in range(9)]],c,n)
def cord(path,r,c,n=6):
    rings=[]; vecs=list(map(Vec,path))
    for i,p in enumerate(vecs):
        t=(vecs[min(i+1,len(path)-1)]-vecs[max(0,i-1)]).normalized()
        a=t.cross(Vec((0,0,1)) if abs(t.z)<.92 else Vec((1,0,0))).normalized()
        b=a.cross(t)
        rad=r if type(r)!=list else r[i]
        rings.append([vertex(p+rad*(cos(2*pi*j/n)*a+sin(2*pi*j/n)*b),c) for j in range(n)])
    link(rings)
skin='b97650';tan='d99464'; dark='171d25'; jog='26303d';black='10131b';silver='b2b5b3'; white='e8e2d4';red='e54b0c';shade='a93512';hi='ff7724'
part('body',0,.94,0)
egg(0,.895,0,.165,.12,.124,dark)
loft(0,0,[(.858,.178,.126),(.88,.202,.141),(.904,.211,.146)],shade,32,.072)
loft(0,0,[(.885,.20,.145),(.907,.22,.15),(.93,.215,.153),(.941,.211,.14),(.967,.214,.146),(.999,.188,.13),(1.025,.196,.127),(1.064,.183,.122),(1.1,.184,.118),(1.19,.2,.132,-.008),(1.27,.218,.143,-.01),(1.316,.211,.131),(1.35,.18,.11),(1.385,.12,.092),(1.393,.071,.058)],red,40,.105,.85)
cord([(0,.884,-.154),(0,.97,-.153),(0,1.08,-.127),(0,1.26,-.162),(0,1.36,-.114)],.008,black)
for s in (-1,1):
    cord([(s*.117,.914,-.131),(s*.155,1.048,-.092)],.007,dark)
    cord([(s*.119,1.352,-.07),(s*.144,1.268,-.133),(s*.115,1.128,-.125)],[.005,.004,.003],black)
    cord([(s*.137,.898,.119),(s*.166,1.016,.079),(s*.137,1.15,.086),(s*.195,1.324,.074)],.004,shade)
    cord([(s*.1,.89,.12),(s*.111,.835,.147),(s*.11,.81,.16)],[.003,.003,.006],dark)
loft(0,.075,[(1.148,.035,.017,.068),(1.164,.093,.044,.064),(1.186,.134,.067,.043),(1.215,.158,.077,.037),(1.248,.158,.06,.036),(1.277,.178,.094,.015),(1.309,.159,.095,.004),(1.359,.151,.128,-.026),(1.392,.129,.115,-.055)],shade,32,.13)
loft(0,.046,[(1.215,.104,.04,.086),(1.238,.146,.061,.073),(1.255,.159,.085,.066),(1.313,.185,.11,.033),(1.354,.15,.129,0),(1.408,.117,.099,-.032)],red,32,.1)
cord([(-.112,1.388,-.047),(-.147,1.395,.042),(-.164,1.365,.134),(-.108,1.302,.203),(-.02,1.289,.213),(.094,1.314,.2),(.155,1.359,.146),(.151,1.388,.041),(.114,1.39,-.049)],.017,hi,10)
egg(0,1.41,0,.067,.112,.064,skin)
part('head',0,1.418,-.003)
loft(0,0,[(1.418,.029,.035,-.064),(1.442,.06,.074,-.036),(1.486,.082,.094,-.017),(1.515,.09,.103,-.012),(1.571,.093,.106,-.004),(1.63,.08,.085),(1.661,.041,.05)],tan,24)
egg(0,1.503,-.111,.013,.021,.017,skin)
cord([(-.024,1.47,-.109),(0,1.467,-.115),(.024,1.47,-.109)],.0025,'783b30')
for s in (-1,1):
    egg(.09*s,1.508,0,.016,.028,.018,skin)
    egg(.036*s,1.527,-.106,.018,.007,.005,'f0dac3')
    egg(.036*s,1.526,-.111,.007,.0075,.004,black)
    cord([(.015*s,1.542,-.112),(.047*s,1.549,-.102),(.065*s,1.544,-.089)],.004,'331f1b')
egg(0,1.609,.007,.114,.093,.125,'16151b',24)
egg(0,1.55,.059,.099,.093,.066,'16141a',20)
for i in range(118):
    a=random.random()*2*pi;y=random.uniform(-.51,1.49); f=cos(y)
    v=Vec((cos(a)*f,sin(y),sin(a)*f))
    p=Vec((v.x*.1,1.605+v.y*.082,v.z*.116))
    q=Vec((random.uniform(-.06,.033),random.uniform(-.04,.009)+.016*v.y,random.uniform(-.032,.037)))
    cord([p,p+v*.022+q*.29,p+v*.035+q*.72,p+v*random.uniform(.031,.056)+q*1.26],[.019,.018,.011,.0006],random.choice(['14131b','1b1820','292429','1a1619','211f28']),7)
for s,t in [(-1,'l'),(1,'r')]:
    x=s*.218
    part(t+'s',x,1.297,0)
    loft(x,0,[(.985,.067,.068),(.997,.08,.078),(1.014,.086,.085),(1.046,.078,.078),(1.063,.089,.087),(1.088,.079,.082),(1.123,.078,.078),(1.175,.09,.083),(1.285,.084,.093),(1.338,.073,.073,0,-.02*s),(1.357,.044,.046,0,-.043*s)],red,24,.114)
    loft(x,0,[(1.184,.089,.084),(1.214,.088,.085)],dark,24,.065)
    cord([(x+.087*s,1.187,.016),(x+.087*s,1.21,.016)],.004,white)
    part(t+'e',x,1.018,0)
    loft(x,0,[(.873,.05,.052),(.888,.069,.067),(.908,.084,.08),(.933,.08,.079),(.95,.074,.072),(.965,.085,.082),(.989,.081,.081),(1.019,.076,.076),(1.048,.066,.066)],red,20,.143)
    loft(x,0,[(.854,.049,.05),(.894,.056,.055)],shade,24,.11)
    loft(x,0,[(.712,.03,.031),(.762,.032,.034),(.85,.047,.044),(.9,.044,.045)],tan)
    part(t+'h',x,.743,0)
    egg(x,.702,-.005,.028,.061,.043,tan)
    for j in range(4):
        z=.021-j*.018;y=.606+abs(j-1.8)*.009
        cord([(x,.685,z),(x-.003*s,.652,z*1.27),(x-.01*s,y,z*1.58),(x-.018*s,y-.014,z*1.66)],[.011,.009,.008,.005],tan)
    cord([(x,.714,-.024),(x-.025*s,.688,-.053),(x-.039*s,.659,-.06)],[.02,.014,.009],tan)
    x=s*.099
    part(t+'t',x,.897,0)
    loft(x,0,[(.499,.068,.074,-.01),(.527,.079,.075,-.01),(.56,.082,.091),(.578,.074,.086),(.622,.086,.098),(.692,.089,.103),(.796,.103,.118),(.903,.094,.108),(.957,.073,.08)],jog,24,.08,.88)
    loft(x+.081*s,0,[(.595,.018,.061),(.619,.03,.076),(.737,.029,.079)],dark,16,.024,.36)
    loft(x+.086*s,0,[(.702,.032,.082),(.753,.028,.08)],'333b45',16,.03,.3)
    part(t+'k',x,.524,-.006)
    loft(x,0,[(.183,.053,.05),(.22,.057,.055),(.227,.069,.064),(.25,.071,.073),(.269,.064,.069),(.281,.074,.072),(.34,.064,.073,.008),(.408,.073,.084,.009),(.469,.077,.078),(.482,.072,.072,-.01),(.505,.081,.084,-.01),(.528,.073,.076,-.006),(.562,.064,.06)],jog,24,.113)
    loft(x,0,[(.174,.052,.05),(.21,.06,.06)],black,24,.07)
    egg(x,.155,0,.039,.071,.04,skin)
    part(t+'f',x,.105,0)
    loft(x,0,[(.006,.059,.134,-.06),(.025,.068,.144,-.063),(.04,.068,.145,-.063)],dark,24,0,.62)
    loft(x,0,[(.021,.068,.142,-.06),(.026,.072,.146,-.06),(.052,.069,.143,-.06)],white,24,0,.62)
    loft(x,0,[(.051,.068,.141,-.06),(.069,.069,.133,-.055),(.093,.063,.097,-.029),(.124,.059,.071,-.005),(.144,.053,.058,-.003)],'49535e',24,0,.72)
    for j in range(5):
        cord([(x-.039,.081+j*.011,-.132+j*.016),(x,.091+j*.011,-.141+j*.016),(x+.039,.081+j*.011,-.132+j*.016)],.004,white)
        cord([(x-.04,.004,-.163+j*.05),(x+.04,.004,-.163+j*.05)],.004,'58606a')
    cord([(x+.068*s,.063,-.115),(x+.068*s,.068,-.036),(x+.053*s,.109,.029),(x,.103,.069),(x-.05*s,.112,.033)],.009,white)
    cord([(x,.078,.073),(x,.143,.053),(x,.157,.035)],.008,dark)
def packpos(p):return struct.pack('<hhh',*(max(-32767,min(32767,round(x*16000))) for x in p))
buf=bytearray()
for name,pivot,verts,faces,cols in parts:
    m=bpy.data.meshes.new(name);m.from_pydata(verts,[],faces);m.update()
    obj=bpy.data.objects.new(name,m);bpy.context.collection.objects.link(obj)
    obj.location=pivot
    m.calc_loop_triangles()
    buf.extend(struct.pack('<HH',len(verts),len(m.loop_triangles)*3));buf.extend(packpos(pivot))
    for i,v in enumerate(m.vertices):
        buf.extend(packpos(v.co));buf.extend(struct.pack('<bbb',*(round(x*126) for x in v.normal)));buf.extend(cols[i])
    for tri in m.loop_triangles:buf.extend(struct.pack('<HHH',*tri.vertices))
with gzip.open('media/kai.bin','wb',compresslevel=9) as f:f.write(buf)
print('Rig',len(parts),'bones,',len(buf),'bytes')
