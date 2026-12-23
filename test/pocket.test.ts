import {test} from 'node:test'
import assert from 'node:assert/strict'
import {auditAlpha,importAlignment,scene,evaluateScene} from '../src/scene/index.ts'
import {mascot} from '../src/characters/mascot.ts'
import {lines} from '../examples/narration/voice.ts'

test('pixel diagnostics ignore transparent holes, clip partial boxes and report overlap',()=>{
 const data=new Uint8ClampedArray(4*4*4)
 data[3]=255;data[7]=10;data[63]=255
 const box={id:'a',left:-1,top:-1,width:3,height:3}
 const image={data,width:4,height:4}
 assert.deepEqual(auditAlpha(image,[box],2),[{id:'a',time:2,pixels:1,coverage:.25}])
 assert.equal(auditAlpha(image,[{...box,left:1,top:1,width:2,height:2}],2).length,0)
 assert.throws(()=>auditAlpha(image,[{...box,width:-1}],2))
})
test('word import preserves pauses and absolute time across millisecond sources',()=>{
 const result=importAlignment([{start:0,end:1400,text:'Hai Naya',words:[{start:0,end:300,word:'Hai'},{start:900,end:1400,word:'Naya'}]}],{unit:'ms',offset:2})
 const phones=result[0].phones!
 assert.equal(phones[0][0],2)
 assert.ok(phones.every(p=>p[1]<=2.30001||p[0]>=2.9))
 assert.ok(Math.abs(phones.at(-1)![1]-3.4)<1e-6)
})
test('reject ambiguous, overlapping and out of range input',()=>{
 const base={text:'a',start:0,end:1,phones:[[0,1,'a']] as const}
 assert.throws(()=>importAlignment([base,base]))
 assert.throws(()=>importAlignment([{...base,words:[]}]))
 assert.throws(()=>importAlignment([{...base,end:.9}]))
 assert.throws(()=>importAlignment([base],{offset:-.1}))
})
test('new actor reuses all five phone tracks and retains jaw motion',()=>{
 const speech=importAlignment(lines)
 assert.deepEqual(speech.map(s=>s.phones),lines.map(s=>s.phones))
 const ev=evaluateScene(scene({duration:15,fps:24,character:mascot({id:'Other',hair:'short',outfit:'tee',color:'#7285eb'}),speech}))
 for(const line of lines){
  const mouth=Array.from({length:20},(_,i)=>ev.sampleAt(line.start+(line.end-line.start)*i/20).pose.face['mouth.open'])
  assert.ok(Math.max(...mouth)-Math.min(...mouth)>.1)
 }
})
