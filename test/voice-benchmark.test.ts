import {test} from 'node:test'
import assert from 'node:assert/strict'
import {evaluateWorld,scene} from '../src/scene/index.ts'
import {qRotate} from '../src/core/math.ts'
import {runners,direct,lead} from '../examples/voice-benchmark/story.ts'

for (const hero of runners) test(hero.id+' follows the same speech and gaze track',()=>{
 const world=evaluateWorld(direct(hero))
 const at=(frame:number)=>world.sampleAt(lead+frame/30).actors.hero
 const yaw=(frame:number)=>{
   const [x,,z]=qRotate(at(frame).world.head.q,[0,0,1])
   return Math.atan2(x,z)
 }
 assert.ok(at(116).world['wrist.R'].p[1]>at(110).world['wrist.R'].p[1]+.2)
 assert.ok(at(139).world['wrist.L'].p[1]>at(139).world['wrist.R'].p[1]+.1)
 assert.ok(at(118).pose.face['mouth.open']<.09)
 assert.ok(at(139).pose.face['mouth.open']>.25)
 assert.ok(yaw(194)>1 && at(194).pose.face['eye.x']<0)
 for(let i=196;i<=207;i++){
   const delta=yaw(i-1)-yaw(i)
   assert.ok(delta>0 && delta<.18)
 }
 assert.ok(Math.abs(yaw(210))<.02)
 assert.ok(Math.abs(at(194).world['wrist.L'].p[1]-at(210).world['wrist.L'].p[1])<.04)
 assert.deepEqual(at(139).pose,at(139).pose)
})
test('speech accents must be ordered inside the line',()=>{
 for(const beats of [[.9,.3],[1.3],[NaN]]) assert.throws(()=>scene({
   character:runners[0],duration:2,speech:[{start:0,end:1,text:'Halo',beats}]
 }),/beats/)
})
