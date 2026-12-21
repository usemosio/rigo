import {test} from 'node:test'
import assert from 'node:assert/strict'
import {scene,evaluateWorld} from '../src/scene/index.ts'
import {capabilities,fromFoundation} from '../src/index.ts'
import {sprintFoot,SPRINT_STEP} from '../src/acting/cartoon-sprint.ts'
import {runners,direct} from '../examples/native-sprint/story.ts'

test('sprint: contact cancels root travel and cycle closes',()=>{
  const start=sprintFoot(0)
  for(let i=0;i<=27;i++){
    const f=i/100
    assert.ok(Math.abs(sprintFoot(f).forward+2*SPRINT_STEP*f-start.forward)<1e-9)
    assert.equal(sprintFoot(f).lift,0)
  }
  assert.ok(Math.abs(sprintFoot(1).forward-start.forward)<1e-9)
})
for(const hero of runners)test('native sprint: '+hero.id,()=>{
  assert.ok(capabilities(hero).walkPaces.includes('cartoon-sprint'))
  const w=evaluateWorld(direct(hero))
  const seq=Array.from({length:60},(_,i)=>w.sampleAt(2.1+i/30).actors.runner)
  let air=0,contact=0
  for(let i=59;i>=0;i--){
    assert.deepEqual(w.sampleAt(2.1+i/30).actors.runner.world,seq[i].world)
    const soles=['L','R'].map(k=>seq[i].sockets['sole.'+k])
    if(soles.every(p=>p[1]>.02))air++
    soles.forEach((p,j)=>{
      assert.ok(p.every(Number.isFinite)&&p[1]>-.005)
      if(!i)return
      const prev=seq[i-1].sockets[j?'sole.R':'sole.L']
      if(p[1]<.01&&prev[1]<.01){
        contact++
        assert.ok(Math.hypot(p[0]-prev[0],p[2]-prev[2])<.015)
      }
    })
  }
  assert.ok(air>8&&contact>8)
})
test('ordinary run stays separate and later sprint does not affect it',()=>{
  const character=runners[0]
  const make=(next:'run'|'cartoon-sprint')=>evaluateWorld(scene({
    duration:12,actors:{runner:{character,start:{at:[-9,0],facing:Math.PI/2},
    walks:[{at:0,to:[1,0],pace:'run'},{at:5,to:[14,0],pace:next}]}}}))
  const a=make('run'),b=make('cartoon-sprint')
  assert.deepEqual(a.sampleAt(2.5).actors.runner.world,b.sampleAt(2.5).actors.runner.world)
  assert.notDeepEqual(a.sampleAt(8).actors.runner.world,b.sampleAt(8).actors.runner.world)
})
test('unavailable preset fails explicitly on basic rigs',()=>{
  const character=fromFoundation('stickman',{id:'basic'})
  assert.ok(!capabilities(character).walkPaces.includes('cartoon-sprint'))
  assert.throws(()=>direct(character),/cartoon-sprint/)
})
