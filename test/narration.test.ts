import {test} from 'node:test'
import assert from 'node:assert/strict'
import {planNarration,evaluateWorld} from '../src/scene/index.ts'
import {runners,direct,lines,plan} from '../examples/narration/story.ts'
import {lines as sales} from '../examples/voice-benchmark/voice.ts'

const phrase=(text:string)=>({text,start:.25,end:1})
test('raw Indonesian narration, two scripts and negation',()=>{
 assert.deepEqual(plan.map(p=>p.pose),['wave','think','present','idea','emphasis'])
 assert.ok(plan.every(p=>p.source==='rules'))
 assert.deepEqual(planNarration(sales).plan.map(p=>p.pose),['present','present','think','present'])
 for (const [text,pose] of [['Aku tahu!','idea'],['Aku nggak tahu!','shrug'],['Apa kabar?','think'],['Jangan panik!','emphasis']]){
  assert.equal(planNarration([phrase(text)]).plan[0].pose,pose)
 }
})
test('author intent wins without changing dialogue or clock',()=>{
 const line=phrase('Apa kabar?')
 for(const [intent,pose] of [['greet','wave'],['quiet','idle'],['unsure','shrug']] as const){
  const result=planNarration([{...line,intent}])
  assert.equal(result.plan[0].pose,pose)
  assert.equal(result.plan[0].source,'author')
  assert.equal(result.acting.cues[0].at,line.start-.16)
 }
 assert.throws(()=>planNarration([line,line]))
 assert.throws(()=>planNarration([{...line,end:NaN}]))
})
for(const hero of runners) test(hero.id+' shares all cues, independent of seek order',()=>{
 const sc=direct(hero),world=evaluateWorld(sc)
 const sample=(t:number)=>world.sampleAt(t).actors.hero
 const first=sample(.8)
 assert.ok(first.world['wrist.R'].p[1]>first.world['wrist.L'].p[1]+.15)
 for (const line of lines) {
  const a=sample(line.start+.45)
  assert.ok(a.world.head.p.every(Number.isFinite))
 }
 assert.deepEqual(sample(.8).pose,first.pose)
})
