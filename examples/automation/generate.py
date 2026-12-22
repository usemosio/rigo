"""Optional voice regeneration. Run in this folder with Piper 1.9.2."""
import json, wave, tempfile, sys
from pathlib import Path
from piper_tts import PiperVoice, SynthesisConfig

script = [(.22,'Baru buka toko, pesan sudah menumpuk!',[]),(3.55,'Tanya harga, stok, sampai ongkir.',[]),(6.65,'Kalau dibalas satu-satu, kapan jualannya?',[]),(10.25,'Pakai otomatisasi watsap di Wazapin.',[]),(13.6,'Pertanyaan rutin langsung terjawab.',[]),(16.72,'Kamu fokus jualan.',[]),(18.45,'Coba Wazapin!',[])]
tmp = tempfile.TemporaryDirectory()
base = Path(tmp.name)
v=PiperVoice.load(sys.argv[1],include_alignments=True)
for i, (_, txt, _) in enumerate(script):
 a=next(v.synthesize(txt,SynthesisConfig(length_scale=.87,noise_scale=.47,noise_w_scale=.45),include_alignments=True))
 with wave.open(str(base/str(i))+'.wav','wb') as f:
  f.setparams((1,2,a.sample_rate,0,'NONE','')); f.writeframes(a.audio_int16_bytes)
 print(i,txt)
 print(i,len(a.audio_int16_bytes)/44100,[(p.phoneme,int(p.num_samples)) for p in a.phoneme_alignments])
 json.dump([[p.phoneme,int(p.num_samples)] for p in a.phoneme_alignments],open(str(base/str(i))+'.json','w'))
sample=22050;buf=bytearray(sample*20*2)
lines=[]
for i,(start,txt,beats) in enumerate(script):
 a=wave.open(str(base/f'{i}.wav'));data=a.readframes(a.getnframes());n=round(start*sample);assert n+len(data)//2 <= round((script[i+1][0] if i+1<len(script) else 20)*sample), "Voice too long for scene";buf[n*2:n*2+len(data)]=data
 phones=[];marks=[];word=0;stress=None
 for ph,length in json.load(open(base/f'{i}.json')):
  t=round(n/sample,5);n+=length;end=round(n/sample,5)
  if ph==' ':word+=1
  if ph=='ˈ':
   if word in beats: marks.append(round(end+.015,4))
   stress=t
  elif ph not in '^$ ,.!?ˌ':
   phones.append([t if stress==None else stress,end,{'ʃ':'s','ʒ':'s','j':'i','r':'l','f':'t','aɪ':'a','aʊ':'a','ɡ':'g','ɲ':'n','ɛ':'e','ə':'e','ŋ':'n'}.get(ph,ph)])
   stress=None
 lines.append(dict(start=start,end=end,text=txt,phones=phones,beats=marks))
with wave.open('voice.wav','wb') as f:
 f.setparams((1,2,sample,0,'NONE',''));f.writeframes(buf)
open('voice.ts','w').write('export const lines = '+json.dumps(lines,ensure_ascii=False,indent=1)+' as const\n')
print([(s['start'],s['end'],s['beats']) for s in lines])
