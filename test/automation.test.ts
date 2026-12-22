import assert from 'node:assert/strict'
import {test} from 'node:test'
import {gsap} from 'gsap'
import {addToTimeline} from '../src/three/index.ts'
import {evaluateScene} from '../src/scene/index.ts'
import {story} from '../examples/automation/story.ts'
import {lines} from '../examples/automation/voice.ts'
test('GSAP drives Rigo through offset and reverse seeks even with events suppressed',()=>{
 const timeline=gsap.timeline({paused:true})
 const seen:number[]=[]
 const clock=addToTimeline(timeline,{evaluate(t:number){seen.push(t);return {} as never}},{duration:4,at:2,from:1,to:9})
 for(const [time,want] of [[3,3],[6,9],[4,5],[1,1],[5.5,8]]){
  timeline.time(time,true)
  assert.equal(clock.playhead,want)
  assert.equal(seen.at(-1),want)
 }
 assert.throws(()=>addToTimeline(timeline,{evaluate:()=>({} as never)},{duration:0}))
 timeline.kill()
})
test('one seller, phone anchors and active lip motion in every phrase',()=>{
 const ev=evaluateScene(story)
 assert.equal(ev.duration,20)
 for(const line of lines){
  const frames=Array.from({length:Math.floor((line.end-line.start)*24)},(_,i)=>ev.sampleAt(line.start+i/24))
  assert.ok(frames.every(f=>f.sockets['grip.R'].every(Number.isFinite)))
  const mouth=frames.map(f=>f.pose.face['mouth.open'])
  assert.ok(Math.max(...mouth)-Math.min(...mouth)>.14,line.text)
 }
})

import {Group,Vector3} from 'three'
import {pinProp} from '../src/three/index.ts'
import {speechBeat} from '../src/scene/index.ts'
test('phone contact survives rotated parents, zoom, tilt and repeated sampling',()=>{
 const parent=new Group(),phone=new Group()
 parent.add(phone)
 parent.rotation.y=.8
 parent.scale.set(2,3,4)
 parent.position.x=13
 const place=pinProp({socket:(_,out=new Vector3())=>out.set(2,8,4)},'grip.R',phone,{anchor:[0,-25,0],worldZ:220})
 for(const n of [1,3,1]){
  phone.rotation.z=n
  phone.scale.setScalar(n)
  place()
  assert.ok(phone.localToWorld(new Vector3(0,-25,0)).distanceTo(new Vector3(2,8,220))<1e-9)
 }
})
test('speech cues follow line duration and preserve lead time',()=>{
 assert.equal(speechBeat({start:1,end:5},.5,-.25),2.75)
 assert.equal(speechBeat({start:2,end:8},.5,-.25),4.75)
 assert.throws(()=>speechBeat({start:2,end:1}))
})
