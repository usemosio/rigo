import numpy as np,wave
rng=np.random.default_rng(28)
with wave.open('voice.wav') as f:
 r=f.getframerate();v=np.frombuffer(f.readframes(f.getnframes()),dtype='<i2')/32768.
fx=np.zeros_like(v)
def sound(start,d,f,a,end=None,noise=False):
 n=int(start*r);t=np.arange(min(int(d*r),len(v)-n))/r
 y=np.sin(2*np.pi*(t*f+t*t*((end or f)-f)/2/d))
 if noise:y=np.convolve(rng.standard_normal(len(t)),np.ones(7)/7,mode='same')
 env=np.sin(np.pi*t/d)**2 if noise else np.minimum(1,t/.007)*np.exp(-4*t/d)
 fx[n:n+len(y)]+=a*y*env
for tm in [1.52,2.75,3.4,4.21,5.08,5.61,6.01,13.48,14.86]:
 sound(tm,.19,720,.104,930);sound(tm+.08,.28,1108,.078,1108)
for tm in [2.55,6.32,9.59,12.69,16.17]:
 sound(tm,.48,0,.123,noise=True);sound(tm+.14,.4,190,.095,48)
for tm in [.26,.57,.9,1.19]:sound(tm,.13,138,.12,57)
for tm in [10.12,15.32,18.48]:
 for i,f in enumerate([523,659,784,1046]):sound(tm+i*.075,.46,f,.068)
for i in range(40):
 t=i*.5
 f=[130.81,110,87.31,98][(i//4)%4]
 sound(t,.28,126,.05,40)
 sound(t,.46,f,.049)
 if i%2:sound(t,.12,0,.044,noise=True)
 for q in [2,2.5 if f!=110 else 2.4,3]:sound(t+.22,.27,f*q,.016)
def save(name,y):
 with wave.open(name,'wb') as f:
  f.setparams((1,2,r,0,'NONE',''));f.writeframes((np.clip(y,-1,1)*32767).astype('<i2').tobytes())
save('effects.wav',fx)
save('mix.wav',.96*np.tanh(1.65*v+fx))
