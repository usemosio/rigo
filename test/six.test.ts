import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mascot} from '../src/characters/mascot.ts'
import {evaluateWorld} from '../src/scene/index.ts'
import {cast,direct,script} from '../examples/six/story.ts'
test('mascot specs serialize and reject invalid bodies',()=>{
 for(const a of cast){
  const result=mascot(a)
  assert.equal(result.personality,a.personality)
  assert.equal(result.id,a.id)
  assert.deepEqual(JSON.parse(JSON.stringify(result)),JSON.parse(JSON.stringify(mascot(JSON.parse(JSON.stringify(a))))))
 }
 assert.throws(()=>mascot({...cast[0],personality:{energy:2}}))
 assert.throws(()=>mascot({...cast[0],outfit:'invalid' as never}))
 assert.throws(()=>mascot({...cast[0],id:''}))
 assert.throws(()=>mascot({...cast[0],body:'unknown' as never}))
})
for(const blind of [true,false])test('shared speech and independent performances, blind='+blind,()=>{
 const samples=cast.map(a=>{
  const scene=direct(a,blind)
  const w=evaluateWorld(scene)
  const at=(t:number)=>w.sampleAt(t).actors.hero
  const first=at(8.71)
  const track=Array.from({length:450},(_,i)=>at(i/30))
  assert.deepEqual(first.pose,at(8.71).pose)
  return {
   mouth:track.map(f=>[f.pose.face['mouth.open'],f.pose.face['mouth.round']]),
   hands:track.map(f=>['L','R'].flatMap(s=>f.world['wrist.'+s].p.slice(0,2))),
  }
 })
 assert.equal(script.speech.length,5)
 for(const a of samples){
  assert.ok(a.hands.flat().every(Number.isFinite))
  assert.deepEqual(a.mouth,samples[0].mouth)
  assert.ok(a.mouth.some(([open])=>open>.25))
 }
 const gaps=samples.flatMap((a,i)=>samples.slice(i+1).map(b=>
  Math.sqrt(a.hands.reduce((sum,v,f)=>sum+v.reduce((n,x,j)=>n+(x-b.hands[f][j])**2,0),0)/450)))
 console.log('minimum pairwise RMS (both wrists, metres)',Math.min(...gaps))
 assert.ok(Math.min(...gaps)>.025)
})
