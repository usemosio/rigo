import {test} from 'node:test'
import assert from 'node:assert/strict'
import {evaluateWorld,screenTarget,actingProblems} from '../src/scene/index.ts'
import {direct,runners,view,data} from '../examples/chart/story.ts'

const rect={left:0,top:0,width:480,height:810}
const targets=data.map(([,n],i)=>screenTarget({left:275+65*i,top:492-3*n,width:55,height:3*n},rect,view,[.5,0]))

test('HTML target survives viewport offsets and scaling',()=>{
 assert.deepEqual(screenTarget({left:100+275/2,top:45+372/2,width:27.5,height:60},
 {left:100,top:45,width:240,height:405},view,[.5,0]),targets[0])
 assert.throws(()=>screenTarget(rect,{...rect,width:0},view))
 const q={start:1,end:2,target:targets[0],hand:'L'} as const
 assert.ok(actingProblems({style:'cartoon',screenPoints:[q,q]},3).length)
 assert.ok(actingProblems({style:'cartoon',screenPoints:[{...q,target:[0,NaN,0]}]},3).length)
})
for(const hero of runners) test(hero.id+' approaches, speaks, points, and keeps the face clear',()=>{
 const world=evaluateWorld(direct(hero,targets))
 const at=(t:number)=>world.sampleAt(t).actors.hero
 const reference=at(3.5)
 assert.ok(at(3.5).world.pelvis.p[2]-at(3.25).world.pelvis.p[2]>.1)
 assert.ok(at(3.5).pose.face['hand.L.point']>.99)
 const prev:Record<string,readonly number[]>={}
 let max=0,min=Infinity,open=0
 for(let i=0;i<450;i++){
  const a=at(i/30),h=a.sockets['head.center']
  if(i>=98&&i<=106)open=Math.max(open,a.pose.face['mouth.open'])
  for(const side of ['R','L']){
   const e=a.world['elbow.'+side].p,b=a.world['wrist.'+side].p
   if(prev[side])max=Math.max(max,Math.hypot(b[0]-prev[side][0],b[1]-prev[side][1]))
   prev[side]=b
   for(let j=0;j<=12;j++)min=Math.min(min,Math.hypot(e[0]+(b[0]-e[0])*j/10-h[0],e[1]+(b[1]-e[1])*j/10-h[1]))
  }
 }
 assert.ok(open>.05,'speech during walking')
 assert.ok(max<.115,'peak wrist movement '+max)
 assert.ok(min>.3,'minimum projected clearance '+min)
 for(const [i,t] of [4.5,7,10].entries()){
  const a=at(t),e=a.world['elbow.L'].p,b=a.world['wrist.L'].p,v=targets[i]
  const err=Math.abs(Math.atan2(b[1]-e[1],b[0]-e[0])-Math.atan2(v[1]-e[1],v[0]-e[0]))
  assert.ok(err<.02,'aim error '+err)
 }
 assert.deepEqual(at(3.5).pose,reference.pose)
})

import {scene} from '../src/scene/index.ts'
import {lines,acting} from '../examples/narration/story.ts'
test('previous narration idea pose clears the mouth without changing speech',()=>{
 for(const character of runners){
  const run=(protectFace:boolean)=>evaluateWorld(scene({duration:15,fps:30,seed:7,motionStyle:'cartoon',
   actors:{hero:{character,speech:lines,acting:{...acting,protectFace},looks:[{at:'camera',start:0,end:15}]}}})).sampleAt(8.76).actors.hero
  const old=run(false),fixed=run(true)
  const gap=(a:typeof old)=>Math.abs(a.world['wrist.R'].p[0]-a.sockets['head.center'][0])
  assert.ok(gap(fixed)>gap(old)+.12,character.id+' wrist must move outside face')
  assert.equal(old.pose.face['mouth.open'],fixed.pose.face['mouth.open'])
 }
})
