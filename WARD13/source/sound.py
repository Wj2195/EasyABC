"""Render the original WARD13 effects bank. Run from WARD13, using Python
with NumPy, SciPy and FFmpeg with libmp3lame."""
import json, subprocess as sp
import numpy as np
from scipy.signal import butter,sosfilt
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
def breath(t,at,d):
 a=np.maximum(0,np.sin(np.clip((t-at)/d,0,1)*pi))**1.25
 return (noise(t,780,2300)*.71+noise(t,343,837)*.61+noise(t,2800,6200)*.16)*a*(.86+.14*np.sin(42*t))
bank=[];marks={};offset=0
def save(name,a,level=.8):
 global offset
 n=len(a)
 ramp=np.linspace(0,1,min(500,len(a)//3));a[-len(ramp):]*=ramp[::-1];a[:32]*=np.linspace(0,1,32)
 a=norm(a)*level
 marks[name]=[round(offset/sr,5),round(n/sr,5)]
 bank.extend([a,np.zeros(int(sr*.14))]);offset+=n+int(sr*.14)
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
save('flare',noise(t,1200,6800)*env(t,.01,.04,1.19)+noise(t,201,758)*env(t,.01,.052,.39)+ring(t,0,269,.062))
a=noise(t,48,263)*env(t,0,.007,.459)+wave(t,175,42,.154)*env(t,0,.02,.98)
for j in range(6):a+=.31*wave(t,rand(568,701),rand(214,346),.59)*env(t,.035,.07,.491)
save('caught',a+.5*breath(t,.06,1.07))
# Door catches release, rollers accelerate on metal, then strike the stop.
for name,duration in [('open',.57),('close',.57),('shutter',1.26)]:
 t=clock(duration+.45)
 end=duration-.033
 roll=np.sin(pi*np.clip(t/duration,0,1))**.66
 a=roll*(noise(t,56,322)*.37+.13*noise(t,742,2770))
 a+=roll*wave(t,385,192,.42)*(.1+.034*np.sin(t*69))
 for k in np.arange(.03,end,.063 if name=='shutter' else .124):
  a+=.21*ring(t,k,rand(133,169),.051)
 if name=='open':a+=noise(t,355,2756)*env(t,.01,.001,.043)*.57+ring(t,.02,472,.052)*.61
 a+=ring(t,end,108,.097)*.67+noise(t,73,435)*env(t,end,.002,.066)*.73
 if name=='close':a+=ring(t,end+.051,322,.083)+noise(t,1552,4100)*env(t,end+.06,.001,.04)*.48
 save(name,a)
# Two distinct one-shots. A clipped dissonant cry for a stationary shadow,
# and a descending, vowel-shaped moan for the physically approaching hunter.
for short in [True,False]:
 t=clock(1.12 if short else 2.33)
 length=.68 if short else 1.74
 u=t/length
 f=(463+231*np.exp(-((u-.18)/.14)**2)-227*u if short else 179+142*np.exp(-((u-.35)/.24)**2)-91*u)
 f*=1+.034*np.sin(39*t)+.012*np.sin(71*t)
 phase=2*pi*np.cumsum(f)/sr
 cry=np.zeros_like(t)
 for detune,weight in [(1,1.),(1.041,.53),(.502,.45)]:
  for j in range(1,15):
   freq=f*j*detune
   formant=.67*np.exp(-((freq-792)/288)**2)+.33*np.exp(-((freq-1516)/271)**2)+.16*np.exp(-((freq-2770)/340)**2)
   cry+=weight*(.37/j+formant)*np.sin(j*detune*phase+.17*np.sin(j*13*t))
 cry=norm(cry)*1.45
 envelope=env(t,.009,.013 if short else .125,.287 if short else .72)
 cry*=envelope*(.89+.11*np.sin(61*t))
 cry+=.38*breath(t,.015,length)+.37*noise(t,107,620)*env(t,0,.004,.164)
 cry+=.82*wave(t,166 if short else 127,42,.082)*env(t,0,.004,.264 if short else .63)
 for shift,gain in [(.074,.21),(.144,.13),(.257,.09)]:
  n=round(shift*sr);cry[n:]+=cry[:-n]*gain
 save('startle' if short else 'approach',np.tanh(cry*1.28),.84)
out=np.concatenate(bank)
sp.run(['ffmpeg','-v','error','-y','-ar',str(sr),'-f','f32le','-i','pipe:','-b:a','96k','media/echo.mp3'],input=out.astype('f').tobytes(),check=True)
with open('cues.js','w') as f:f.write('export default '+json.dumps(marks,indent=1)+'\n')
print(len(marks),'effects,',len(out)/sr,'s')
