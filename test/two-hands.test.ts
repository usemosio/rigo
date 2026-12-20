// Running, carrying a box with both hands, pulling a rope hand over hand.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scene, evaluateScene } from '../src/scene/index.ts'
import { builtinCharacter, fromFoundation } from '../src/index.ts'

type P = readonly number[]
const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const box = { id: 'box', shape: { kind: 'box' as const, size: [0.34, 0.26, 0.28] as [number, number, number] }, at: [0, 0.13, 0.45] as [number, number, number], look: 'plain' as const }
const carryScene = (ch: ReturnType<typeof builtinCharacter>) => evaluateScene(scene({ duration: 9, fps: 30, character: ch, objects: [box], start: { at: [0, 0], facing: 0 }, walks: [{ to: [1.5, 1.2], at: 2.4 }], carries: [{ object: 'box', start: 0.5, end: 7.5 }] }))

for (const [label, ch] of [['articulated', builtinCharacter('nila')], ['stick', fromFoundation('stickman', { id: 'k' })]] as const) {
  test(`carry (${label}): picked up from the floor, carried along the walk, put down, hands on its sides`, () => {
    const ev = carryScene(ch)
    const at = (t: number) => ev.sampleAt(t)
    assert.deepEqual([...at(0.3).props.box.p], [0, 0.13, 0.45], 'still on the floor before the pick-up')
    assert.ok(at(1.2).world.pelvis.p[1] < at(0.2).world.pelvis.p[1] - 0.12, 'crouches for the floor pick-up')
    const mid = at(5)
    assert.ok(mid.props.box.p[1] > 0.5, 'held up while walking')
    assert.ok(dist(mid.props.box.p, mid.world.pelvis.p) < 0.6, 'rides with the body')
    let worst = 0, acc = 0
    const W: P[] = []
    for (let n = 0; n < ev.frames; n++) {
      const f = ev.sample(n), t = n / 30, b = f.props.box.p, gp = [b[0], b[1] + 0.13 * 0.35, b[2]]
      W.push(f.world['wrist.R'].p)
      if (n >= 2) acc = Math.max(acc, dist([W[n][0] - 2 * W[n - 1][0] + W[n - 2][0], W[n][1] - 2 * W[n - 1][1] + W[n - 2][1], W[n][2] - 2 * W[n - 1][2] + W[n - 2][2]], [0, 0, 0]))
      if (t < 1.2 || t > 7.05) continue
      for (const s of ['L', 'R']) { const w = f.world[`wrist.${s}`].p; worst = Math.max(worst, Math.abs(Math.hypot(w[0] - gp[0], w[2] - gp[2]) - 0.18)) }
    }
    assert.ok(worst < 0.03, `wrists stay at the box sides (worst ${worst.toFixed(3)} m)`)
    assert.ok(acc < 0.09, `no wrist jumps (max ${(acc * 1000).toFixed(0)} mm/frame²)`)
    const end = at(8.5).props.box.p
    assert.ok(Math.abs(end[1] - 0.13) < 1e-6 && dist(end, [1.5, 0.13, 1.2]) < 0.6, 'put down on the floor near where the walk ended')
    assert.deepEqual([...at(8.9).props.box.p], [...end], 'stays where it was put')
  })
}

test('pull: the hands go hand over hand on the rope, half a cycle apart', () => {
  const ev = evaluateScene(scene({ duration: 5, fps: 30, character: builtinCharacter('nila'), start: { at: [0, 0], facing: 0 },
    objects: [{ id: 'rope', shape: { kind: 'cylinder', radius: 0.02, height: 2.4 }, at: [0, 1.2, 0.35], look: 'plain' }], pulls: [{ rope: 'rope', start: 0.5, end: 4.5 }] }))
  let opposite = 0, near = 0, n = 0
  for (let t = 1; t < 4.2; t += 0.1) {
    const a = ev.sampleAt(t), b = ev.sampleAt(t + 0.1), l = a.world['wrist.L'].p, r = a.world['wrist.R'].p
    const vl = b.world['wrist.L'].p[1] - l[1], vr = b.world['wrist.R'].p[1] - r[1]
    if (vl * vr < 0) opposite++
    if (Math.hypot(l[0], l[2] - 0.35) < 0.15 && Math.hypot(r[0], r[2] - 0.35) < 0.15) near++
    n++
  }
  assert.ok(opposite / n > 0.6, `one hand goes up while the other pulls down (${opposite}/${n})`)
  assert.ok(near / n > 0.9, `both hands stay at the rope (${near}/${n})`)
})

test('carries and pulls are validated', () => {
  const base = { duration: 5, fps: 30, character: builtinCharacter('nila'), objects: [box], start: { at: [0, 0] as [number, number] } }
  assert.throws(() => scene({ ...base, carries: [{ object: 'nope', start: 0.5, end: 4 }] }), /not one of the scene objects/)
  assert.throws(() => scene({ ...base, carries: [{ object: 'box', start: 0.5, end: 1.5 }] }), /at least 2.6 s/)
  assert.throws(() => scene({ ...base, pulls: [{ rope: 'box', start: 0.5, end: 3 }] }), /must be a cylinder/)
})

test('run: the same walk arrives sooner at a run', () => {
  const arrive = (pace: 'walk' | 'run') => {
    const ev = evaluateScene(scene({ duration: 8, fps: 30, character: builtinCharacter('nila'), start: { at: [0, 0], facing: 0 }, walks: [{ to: [0, 6], at: 0.3, pace }] }))
    for (let t = 0; t < 8; t += 1 / 30) if (ev.sampleAt(t).world.pelvis.p[2] > 5.8) return t
    return 99
  }
  const w = arrive('walk'), r = arrive('run')
  assert.ok(r < w * 0.75, `run ${r.toFixed(2)} s vs walk ${w.toFixed(2)} s`)
})

test('carry is deterministic and seekable', () => {
  const a = carryScene(builtinCharacter('nila')), b = carryScene(builtinCharacter('nila'))
  for (const t of [6.3, 1.4, 4.1]) assert.deepEqual(a.sampleAt(t).world, b.sampleAt(t).world)
})
