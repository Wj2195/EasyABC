"""Render the original WARD13 effects bank. Run from WARD13, using Python
with numpy/scipy and an ffmpeg build with libflite and libmp3lame."""
import json, subprocess as sp
import numpy as np
from scipy.signal import butter,sosfilt,resample_poly,fftconvolve
from scipy.ndimage import gaussian_filter1d
rng=np.random.default_rng(13)
sr=32000
pi=np.pi
rand=rng.uniform
def clock(d):return np.arange(round(d*sr))/sr
def filter(a,lo,hi):return sosfilt(butter(3,[lo,hi],btype='band',fs=sr,output='sos'),a)
def noise(t,lo,hi):
 n=filter(rng.normal(size=len(t)),lo,hi)
 return n/(np.std(n)+1e-8)
def env(t,pos,attack,rel):
 r=np.maximum(0,t-pos)
 return (1-np.exp(-r/attack))*np.exp(-r/rel)
def wave(t,start,end,decay):
 return np.sin(2*pi*(end*t+(start-end)*decay*(1-np.exp(-t/decay))))
def norm(a):return a/max(1e-7,np.max(np.abs(a)))
def ring(t,at,base,rel=.33):
 return sum(wave(t-at,f,f,.1)*env(t,at,.001,rel*rand(.7,1.3))/(1+i*.8) for i,f in enumerate(np.array([1,1.42,1.92,2.61,3.93])*base))
def shift(a,d):
 k=int(sr*d);return np.pad(a,(k,0))[:len(a)]
def breath(t,at,d):
 a=np.maximum(0,np.sin(np.clip((t-at)/d,0,1)*pi))**1.25
 return (noise(t,780,2300)*.71+noise(t,343,837)*.61+noise(t,2800,6200)*.16)*a*(.86+.14*np.sin(42*t))
bank=[];marks={};offset=0
def save(name,a,level=.8,loop=False):
 global offset
 n=len(a)
 if loop:
  blend=round(sr*.4)
  a=a.copy()
  a[:blend]=np.linspace(0,1,blend)*a[:blend]+np.linspace(1,0,blend)*a[-blend:]
  a=a[:-blend];n=len(a)
 else:
  ramp=np.linspace(0,1,min(500,len(a)//3));a[-len(ramp):]*=ramp[::-1];a[:32]*=np.linspace(0,1,32)
 a=norm(a)*level
 marks[name]=[round(offset/sr,5),round(n/sr,5)]
 bank.extend([a,np.zeros(int(sr*.14))]);offset+=n+int(sr*.14)
# Storm against wired glass, corroding fan bearings, a leaking valve.
t=clock(8.4)
a=noise(t,165,550)*(.41+.11*np.sin(2*pi*.25*t))+noise(t,700,5100)*(.26+.063*np.sin(t*2))+noise(t,32,143)*.4
for j in range(620):
 i=int(rand(0,len(t)-1450));k=t[:1440]
 a[i:i+len(k)]+=(noise(k,1400,6100)+.7*wave(k,rand(1100,2100),750,.012))*env(k,0,.001,.009)*rand(.11,.9)
save('rain',a,loop=True)
t=clock(6.4)
a=.2*noise(t,34,105)+.07*noise(t,180,400)+.026*noise(t,420,1600)
for j,fr in enumerate([46.5,47,94,93,139.5,182,279,372]):a+=np.sin(2*pi*t*fr+.11*np.sin(t*5))/(1+j*.79)
save('fan',a,loop=True)
t=clock(5.4)
a=.27*noise(t,33,85)+.18*noise(t,126,240)
for j,fr in enumerate([54,54.6,108,136,136.6,213,272]):
 a+=np.sin(2*pi*t*fr+.4*np.sin(t*.6))*(.58-.05*j)
save('dread',a,loop=True)
t=clock(4.4)
a=.22*noise(t,40,360)+.04*noise(t,760,4700)
for j in range(1,12):a+=np.sin(2*pi*26*t*j+.21*j*np.sin(t*16))/j**.69
save('motor',a*(1+.18*np.cos(t*2*pi*13)),loop=True)
for j in range(4):
 t=clock(.54);shoe=rand(.054,.103)
 a=(1.4*wave(t,153-j*8,62,.028)+noise(t,80,335)) *env(t,0,.002,.049)
 a+=noise(t,755,3400)*env(t,0,.0007,.027)*.34
 a+=noise(t,320,1450)*env(t,shoe,.004,.058)*.66
 a+=noise(t,1900,7000)*env(t,shoe+.037,.023,.086)*.15
 if j>=2:
  a+=ring(t,.018,1320,.077)*.32+noise(t,81,173)*env(t,.018,.001,.115)*.7
  a+=noise(t,210,2500)*env(t,.16,.034,.121)*.29
 save('step'+str(j),a)
t=clock(.76)
save('heart',sum((wave(t-k,98,42,.034)+noise(t,45,146)*.21)*env(t,k,.009,.055)*gain for k,gain in [(0,1),(.175,.6)]))
t=clock(2.35)
save('air',breath(t,.02,.71)*.73+breath(t,1.04,1.09))
save('gasp',breath(t,0,.41)+.4*breath(t,.59,1.21)+.26*wave(t,340,96,.197)*env(t,0,.043,.41))
t=clock(.364)
save('click',noise(t,680,4600)*(env(t,0,.001,.017)+.62*env(t,.062,.002,.025))+ring(t,.064,780,.034))
t=clock(1.32)
save('paper',noise(t,1100,6800)*sum(env(t,k,.021,.078) for k in (0,.13,.23,.56,.72))+.16*ring(t,.18,725))
a=noise(t,1500,8600)*env(t,0,.002,.116)+noise(t,78,388)*env(t,0,.001,.04)*1.5
for k in range(37):a+=ring(t,min(.94,rng.exponential(.19)),rand(860,3220),.079)*rand(.12,.5)
save('break',a)
save('drip',sum(wave(t-k,466,1367,.022)*env(t,k,.002,.052)*v for k,v in [(0,1),(.068,.29),(.481,.38)]))
save('latch',ring(t,.056,279,.19)+noise(t,67,549)*env(t,.052,.002,.12)+.54*noise(t,1773,4144)*env(t,.011,.002,.041))
save('pulse',wave(t,982,957,.171)*env(t,0,.003,.109)+.26*noise(t,1811,3601)*env(t,0,.007,.032))
save('cart',noise(t,30,319)*env(t,.01,.04,.48)+.76*ring(t,.035,121)+.53*ring(t,.24,168)+.39*wave(t,554,749,.43)*env(t,.021,.056,.29))
t=clock(3.7)
a=noise(t,50,322)*env(t,0,.02,.37)+noise(t,710,2700)*env(t,.04,.001,.29)*.26
for j in range(7):a+=ring(t,.157+rand(0,.18),rand(57,232),.66)*.7
save('slam',a)
save('storm',(noise(t,34,92)+.25*noise(t,92,384)+.097*noise(t,1000,3100))*(env(t,.03,.022,.48)+.8*env(t,.21,.139,1.23)+.5*env(t,1.5,.2,.61)))
a=wave(t,147,41,.68)*env(t,0,.071,1.83)+noise(t,47,103)*env(t,0,.018,.89)
for j in range(7):a+=.26*wave(t,rand(418,449),rand(696,743),.64)*env(t,.01,.16,.83)
save('sight',a+breath(t,.46,1.63)*.4)
save('flare',noise(t,1200,6800)*env(t,.01,.04,1.19)+noise(t,201,758)*env(t,.01,.052,.39)+ring(t,0,269,.062))
a=noise(t,48,263)*env(t,0,.007,.459)+wave(t,175,42,.154)*env(t,0,.02,.98)
for j in range(6):a+=.31*wave(t,rand(568,701),rand(214,346),.59)*env(t,.035,.07,.491)
save('caught',a+.5*breath(t,.06,1.07))
# Noise-vocoded hospital PA / whispers. Band energy follows speech.
for name,phrase in [('page','Patient... zero... one... three.'),('hush','Please... do not look at her.'),('back','You were always meant to come back.'),('found','I can hear you breathing.')]:
 raw=sp.check_output(['ffmpeg','-v','error','-f','lavfi','-i','flite=text='+phrase+':voice=slt','-ar',str(sr),'-f','f32le','-'])
 voice=norm(resample_poly(np.frombuffer(raw,dtype='f'),121,100));t=np.arange(len(voice))/sr
 a=0
 bands=np.geomspace(132,7980,29)
 for l,h in zip(bands,bands[1:]):
  ampl=gaussian_filter1d(np.abs(filter(voice,l,h)),96)
  a+=noise(t,l,h)*ampl*(l/610)**.32
 a=norm(a)+.26*voice
 a+=.34*shift(a,.117)+.18*shift(a,.251)
 save(name,a)
out=np.concatenate(bank)
sp.run(['ffmpeg','-v','error','-y','-ar',str(sr),'-f','f32le','-i','pipe:','-b:a','96k','media/echo.mp3'],input=out.astype('f').tobytes(),check=True)
with open('cues.js','w') as f:f.write('export default '+json.dumps(marks,indent=1)+'\n')
print(len(marks),'effects,',len(out)/sr,'s')
