// Elastic (rubber hose) acting timing: wind-up, whip with a big overshoot, squash on impact, springy recovery.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scene, evaluateScene } from '../src/scene/index.ts'
import { builtinCharacter } from '../src/index.ts'

const run = (timing: string) => evaluateScene(scene({ duration: 4, fps: 60, character: builtinCharacter('selang'), start: { at: [0, 0] }, acting: { style: 'cartoon', auto: false, timing: timing as never, cues: [{ pose: 'wave', at: 1.5, hold: 1.5 }] } }))
const measure = (ev: ReturnType<typeof run>) => {
  const y = (t: number) => ev.sampleAt(t).world['wrist.R'].p[1], pose = y(2.65)
  let hi = -Infinity, sMin = 0, sMax = 0
  for (let t = 0.9; t < 2.7; t += 1 / 60) { hi = Math.max(hi, y(t)); const s = ev.sampleAt(t).pose.face['body.stretch'] ?? 0; sMin = Math.min(sMin, s); sMax = Math.max(sMax, s) }
  return { overshoot: hi - pose, sMin, sMax, settled: Math.abs(y(2.5) - pose) }
}

test('elastic timing: bigger overshoot and squash-stretch than snappy, settles, deterministic, validated', () => {
  const snappy = measure(run('snappy')), elastic = measure(run('elastic'))
  assert.ok(elastic.overshoot > snappy.overshoot * 1.6, `overshoot ${elastic.overshoot.toFixed(3)} vs ${snappy.overshoot.toFixed(3)} m`)
  assert.ok(elastic.sMax > 0.15 && elastic.sMin < -0.08, `stretch ${elastic.sMin.toFixed(2)}…${elastic.sMax.toFixed(2)}`)
  assert.ok(elastic.settled < 0.01, 'back on the pose within a second (before the next wind-up)')
  const a = run('elastic'), b = run('elastic')
  for (const n of [120, 30, 95, 150]) assert.equal(JSON.stringify(a.sample(n).world), JSON.stringify(b.sample(n).world))
  assert.throws(() => run('bouncy'), /timing must be 'snappy', 'smooth' or 'elastic'/)
})
