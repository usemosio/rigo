import math as m,wave,array
with wave.open('../narration/voice.wav') as a:
 rate=a.getframerate()
 assert a.getnchannels()==1 and a.getsampwidth()==2
 buf=list(array.array('h',a.readframes(a.getnframes())))
def note(start,hz,dur,gain,sweep=0):
 for i in range(int(rate*dur)):
  t=i/rate;j=int(start*rate)+i
  if j>=len(buf): break
  phase=m.tau*(hz*t+.5*sweep*t*t)
  buf[j]+=gain*min(1,t/.008)*m.exp(-5*t/dur)*(m.sin(phase)+.19*m.sin(phase*2))
for i in range(30):
 f=[196,294,392,330,220,330,440,370][i%8]
 note(i*.5,f*.5,.44,1180)
 note(i*.5+.23,f*2,.23,630)
for t in [0,2,4.94,7.93,10.78]:
 note(t,300,.32,3600,1550)
note(4.22,590,.72,2100,-670)
for i,f in enumerate([880,1318,1760,2349]):note(8.58+i*.085,f,.7,2650)
for i,f in enumerate([392,494,587,784]):note(13.24+i*.15,f,.81,2700)
with wave.open('mix.wav','wb') as a:
 a.setparams((1,2,rate,0,'NONE',''))
 a.writeframes(array.array('h',[round(31400*m.tanh(x/31400)) for x in buf]).tobytes())
