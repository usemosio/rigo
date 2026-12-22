import {test} from 'node:test'
import assert from 'node:assert/strict'
import {add,sub,qRotate} from '../src/core/math.ts'
import {evaluateWorld} from '../src/scene/index.ts'
import {cast,direct} from '../examples/express/story.ts'

for(const blind of [false,true])test('express: lips, wrist paths, and box contact, uniform appearance='+blind,()=>{
 const all=cast.map(actor=>{
  const ev=evaluateWorld(direct(actor,blind))
  const ref=ev.sampleAt(12.3)
  const frames=Array.from({length:360},(_,i)=>ev.sampleAt(i/24))
  assert.deepEqual(ev.sampleAt(12.3).actors.hero.pose,ref.actors.hero.pose)
  const arms=frames.map(f=>f.actors.hero.world['shoulder.R'].q)
  const mouth=frames.map(f=>['mouth.open','mouth.round','seal'].map(k=>f.actors.hero.pose.face[k]))
  const speeds=[[3.5,4.5],[8.4,9.4]].map(([a,b])=>ev.sampleAt(b).actors.hero.world.pelvis.p[0]-ev.sampleAt(a).actors.hero.world.pelvis.p[0])
  assert.ok(speeds[0]>.4 && speeds[1]>speeds[0]*1.5)
  const heights=frames.slice(288,304).map(f=>f.props.parcel.p[1])
  assert.ok(heights.at(-1)!>.65)
  assert.ok(heights.every((h,i)=>!i||h>=heights[i-1]-.001))
  let worst=0
  for(const f of frames.slice(288)){
   const box=f.props.parcel
   for(const side of ['R','L']){
    const wrist=f.actors.hero.world['wrist.'+side].p
    const point=add(box.p,qRotate(box.q,[side==='L'?.178:-.178,.0525,0]))
    worst=Math.max(worst,Math.hypot(...sub(wrist,point)))
   }
  }
  console.log(actor.id,'walk/run m/s',speeds.map(s=>s.toFixed(2)),'max wrist offset',worst.toFixed(4))
  assert.ok(worst<.03)
  return {mouth,arms,face:frames[24].actors.hero.pose.face,mid:ref.props.parcel.p[1]}
 })
 assert.ok(all[0].face.smile-all[4].face.smile>.5)
 assert.ok(all[4].face.browAngle-all[0].face.browAngle>.5)
 for(const a of all)assert.deepEqual(a.mouth,all[0].mouth)
 if(blind){
  for(const [i,a] of all.entries())for(const b of all.slice(0,i)){
   for(const start of [84,202])assert.notDeepEqual(a.arms.slice(start,start+24),b.arms.slice(start,start+24))
  }
  assert.ok(all[2].mid>all[3].mid+.1)
 }
})
