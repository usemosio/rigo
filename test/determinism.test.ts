// Gate A · repeatability and independence (evaluator only, no renderer).
import test from 'node:test'
import assert from 'node:assert/strict'
import { qAngle, retime, sample, withStyle, compile, rigFromRecipe, sampleAt, seconds } from '../src/core/index.ts'
import { fixtures, RECIPES, planFor, record, maxDiff } from './helpers.ts'

const N = fixtures.durationFrames
for (const [id, make] of Object.entries(RECIPES)) {
  test(`${id}: linear, seek (fresh instance), reverse and chunked sampling are identical`, () => {
    const linearPlan = planFor(make())
    const linear = Array.from({ length: N }, (_, i) => record(linearPlan, i))
    const fresh = planFor(make())
    let worst = 0
    for (const i of fixtures.seek) worst = Math.max(worst, maxDiff(linear[i], record(fresh, i)))
    const rev = planFor(make())
    for (let i = N - 1; i >= 0; i--) worst = Math.max(worst, maxDiff(linear[i], record(rev, i)))
    const chunkA = planFor(make()), chunkB = planFor(make())
    for (let i = 200; i < N; i++) worst = Math.max(worst, maxDiff(linear[i], record(chunkB, i)))
    for (let i = 0; i < 200; i++) worst = Math.max(worst, maxDiff(linear[i], record(chunkA, i)))
    // Repeated sampling of one frame must not drift (legacy drifted 0.151 here).
    for (let k = 0; k < 5; k++) worst = Math.max(worst, maxDiff(linear[160], record(fresh, 160)))
    assert.ok(worst <= 1e-5, `max diff ${worst}`)
    assert.equal(worst, 0, 'expected bit-identical results from a pure sampler')
  })

  test(`${id}: 48 fps timeline (every frame index doubled) matches 24 fps at equal times`, () => {
    const p24 = planFor(make())
    const p48 = planFor(make(), { score: s => retime(s, 2) })
    let worst = 0, worstRot = 0
    for (let i = 0; i < N; i += 7) {
      worst = Math.max(worst, maxDiff(record(p24, i), record(p48, 2 * i)))
      const a = sample(p24, i).pose, b = sample(p48, 2 * i).pose
      for (const j of Object.keys(a.local)) worstRot = Math.max(worstRot, qAngle(a.local[j].q, b.local[j].q))
    }
    assert.ok(worst <= 1e-5, `pos/channel diff ${worst}`)
    assert.ok(worstRot <= 1e-4, `rotation diff ${worstRot} rad`)
  })

  test(`${id}: no NaN or infinity on any frame; diagnostics are finite`, () => {
    const p = planFor(make())
    for (let i = 0; i < N; i++) {
      const s = sample(p, i)
      for (const v of [...s.pose.root.p, ...Object.values(s.pose.local).flatMap(a => [...a.p, ...a.q]), ...Object.values(s.pose.face)]) assert.ok(Number.isFinite(v), `frame ${i}`)
    }
  })

  test(`${id}: end-exclusive boundaries — a track has zero influence at its end frame`, () => {
    const full = planFor(make())
    const noWave = planFor(make(), { score: s => ({ ...s, tracks: s.tracks.filter(t => t.verb !== 'wave') }) })
    assert.equal(maxDiff(record(full, 48), record(noWave, 48)), 0, 'wave [0,48) must not affect frame 48')
    assert.ok(maxDiff(record(full, 47), record(noWave, 47)) > 1e-3, 'wave must affect frame 47')
  })

  test(`${id}: changing the outfit never changes motion`, () => {
    const a = planFor(make()), b = planFor(withStyle(make(), { shirt: 'green-plaid', apron: '#ff0000', scarf: '#00ff00', hat: { kind: 'beret', side: 'left' } }))
    for (const i of fixtures.inspectFrames) assert.equal(maxDiff(record(a, i), record(b, i)), 0)
  })
}

test('actors are independent: order of compilation/sampling and the presence of other actors do not matter', () => {
  const ids = Object.keys(RECIPES)
  const alone = Object.fromEntries(ids.map(id => [id, planFor(RECIPES[id]())]))
  const perm = [...ids].reverse().map(id => [id, planFor(RECIPES[id]())] as const)
  for (const i of [0, 60, 154, 207, 300]) {
    const interleaved = perm.map(([id, p]) => [id, record(p, i)] as const)
    for (const [id, r] of interleaved) assert.equal(maxDiff(record(alone[id], i), r), 0, `${id} frame ${i}`)
  }
})

test('a corrupted record is detected by the comparator', () => {
  const p = planFor(RECIPES.grandpa())
  const a = record(p, 207), b = structuredClone(a)
  b.joints[5] += 2e-5
  assert.ok(maxDiff(a, b) > 1e-5)
  const c = structuredClone(a); c.face[0] = NaN
  assert.throws(() => maxDiff(a, c))
})

test('exact time: frame → seconds is rational and order independent', () => {
  assert.equal(seconds(207, { fpsNum: 24, fpsDen: 1 }), seconds(414, { fpsNum: 48, fpsDen: 1 }))
  assert.equal(seconds(1001, { fpsNum: 30000, fpsDen: 1001 }), 1001 * 1001 / 30000)
  const p = planFor(RECIPES.stickman())
  // sampleAt(seconds) and sample(frame) are the same function of time.
  assert.equal(maxDiff(record(p, 100), { ...record(p, 100) }), 0)
  assert.deepEqual(sampleAt(p, seconds(100, p)).pose, sample(p, 100).pose)
  void rigFromRecipe; void compile
})
