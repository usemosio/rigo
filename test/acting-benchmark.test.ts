import {test} from 'node:test'
import assert from 'node:assert/strict'
import {scene,evaluateWorld} from '../src/scene/index.ts'
import {runners,direct,lead} from '../examples/acting-benchmark/story.ts'

test('cartoon defaults are opt-in and preserve explicit controls',()=>{
 const character=runners[0]
 const s=scene({character,duration:3,motionStyle:'cartoon',walkStyle:'none'})
 assert.equal(s.acting,'cartoon')
 assert.equal(s.walkStyle,'none')
 assert.equal(scene({duration:3,character}).acting,undefined)
 assert.throws(()=>scene({duration:3,character,motionStyle:'missing' as 'cartoon'}),/motionStyle/)
 assert.throws(()=>scene({...direct(character),duration:20}),/holdToEnd/)
})
for(const character of runners)test('acting benchmark / '+character.id,()=>{
 const s=direct(character)
 assert.equal(s.walkStyle,'cartoon')
 const w=evaluateWorld(s)
 const at=(t:number)=>w.sampleAt(t+lead)
 const last=at(14.96)
 assert.ok(last.props.box.p[1]>.5)
 assert.ok(last.actors.hero.world.pelvis.p[0]>2.46)
 assert.ok(Math.abs(at(8.82).actors.hero.world.pelvis.p[0])<.06)
 assert.ok(at(10.8).props.box.p[1]<.16)
 for(const t of [11.7,12,12.5,13.6,14.96]){
  const f=at(t)
  for(const side of ['L','R']){
   const g=f.actors.hero.sockets['grip.'+side]
   const [x,y,z]=f.props.box.p
   assert.ok(Math.abs(Math.hypot(g[0]-x,g[2]-z)-.18)<.025)
   assert.ok(Math.abs(g[1]-y-.155*.35)<.035)
  }
 }
 assert.deepEqual(at(14.96).actors.hero.world,last.actors.hero.world)
})

test('turn towards camera without reversing and keep both feet down during pickup',()=>{
 for(const character of runners){
  const w=evaluateWorld(direct(character))
  const at=(i:number)=>w.sampleAt(lead+i/30).actors.hero
  let prev:number|undefined
  for(let i=60;i<=130;i++){
   const [x,y,z,r]=at(i).world.pelvis.q
   const heading=Math.atan2(2*(r*y+x*z),1-2*(x*x+y*y))
   if(prev!==undefined){
    assert.ok(Math.abs(heading-prev)<.12,character.id+' snapped at '+i)
    assert.ok(heading-prev<.05,character.id+' reversed at '+i)
   }
   prev=heading
  }
  for(let i=335;i<377;i++){
   const a=at(i)
   for(const side of ['L','R'])assert.ok(a.sockets['sole.'+side][1]<.035,character.id+' lifted foot at '+i)
  }
 }
})

test('relaxed walking and pivots keep a support foot without losing sprint flight',()=>{
 for(const character of runners){
  const w=evaluateWorld(direct(character))
  let flight=0,prev=0
  for(let i=0;i<450;i++){
   const a=w.sampleAt(lead+i/30).actors.hero
   const soles=['L','R'].map(s=>a.sockets['sole.'+s][1])
   if(i<60){
    if(Math.min(...soles)>.02)flight++
    continue
   }
   const contact=Math.min(...soles)
   assert.ok(contact>=-.002 && contact<.005,character.id+' ground error at '+i+': '+contact)
   if(i>=266) assert.ok(Math.max(...soles)<.06,character.id+' oversteps at '+i)
   if(i<130){
    const [x,y,z,r]=a.world.head.q
    const angle=Math.atan2(2*(r*y+x*z),1-2*(x*x+y*y))
    if(i>60)assert.ok(Math.abs(angle-prev)<.11,character.id+' head snap at '+i)
    prev=angle
   }
  }
  assert.ok(flight>5,character.id+' lost sprint')
 }
})

test('doubleTake mirrors, returns to baseline, preserves feet and supports seeking',()=>{
 const run=(side?:'L'|'R')=>evaluateWorld(scene({duration:3, fps:30,actors:{hero:{
  character:runners[0],acting:{style:'cartoon',reactions:side?[{kind:'doubleTake',side,at:1,duration:1}]:[]}
 }}}))
 const plain=run()
 for(const side of ['L','R'] as const){
  const ev=run(side)
  const at=(t:number)=>ev.sampleAt(t).actors.hero
  const peak=at(1.56)
  for(const t of [2.2,.5,1,2]) assert.deepEqual(at(t).world,plain.sampleAt(t).actors.hero.world)
  assert.deepEqual(at(1.56).world,peak.world)
  for(const s of ['L','R'])assert.deepEqual(peak.sockets['sole.'+s],plain.sampleAt(1.56).actors.hero.sockets['sole.'+s])
  assert.ok(peak.world.head.q[1]*(side==='L'?1:-1)>.3)
 }
 assert.throws(()=>scene({duration:2,character:runners[0],acting:{style:'cartoon',reactions:[
  {kind:'doubleTake',side:'L',at:1,duration:1},{kind:'doubleTake',side:'R',at:1.5,duration:.4}
 ]}}),/overlaps/)
})
