// Walk style: turns led by the head, back-to-back walks as one curved path, deterministic and seekable.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scene, evaluateScene } from '../src/scene/index.ts'
import { fromFoundation } from '../src/index.ts'
import { qRotate, wrap } from '../src/core/math.ts'

const yaw = (q: readonly number[]) => { const f = qRotate(q as never, [0, 0, 1]); return Math.atan2(f[0], f[2]) }
const turnSpec = (f: 'stylized' | 'blocky', walkStyle: string) => ({
  name: `ws-${f}-${walkStyle}`, duration: 6, fps: 30, size: [320, 320], seed: 11,
  character: fromFoundation(f, { id: `ws-${f}` } as never),
  start: { at: [-1.2, -0.6], facing: Math.PI / 2 },
  walks: [{ to: [0.2, -0.6], at: 0.5 }, { to: [0.2, 1.2], at: 2.4 }],
  walkStyle,
})
const turnScene = (f: 'stylized' | 'blocky', walkStyle: 'none' | 'natural' | 'cartoon') => scene(turnSpec(f, walkStyle) as never)

test('back-to-back walks are walked as one curve: no stop at the corner (both motion paths)', () => {
  for (const f of ['stylized', 'blocky'] as const) {
    const minSpeed = (ev: ReturnType<typeof evaluateScene>) => { let m = Infinity; for (let t = 1.5; t < 3.2; t += 0.05) { const a = ev.sampleAt(t - 0.05).world.pelvis.p, b = ev.sampleAt(t + 0.05).world.pelvis.p; m = Math.min(m, Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.1) } return m }
    const v = minSpeed(evaluateScene(turnScene(f, 'natural')))
    assert.ok(v > 0.25, `${f}: the body slows to ${v.toFixed(2)} m/s at the corner (stop, pivot, go)`)
  }
})

test('a turn is led by the head, then the chest, then the hips', () => {
  const ev = evaluateScene(turnScene('stylized', 'natural'))
  // Time at which each part has done half of its turn (from facing +X to facing +Z).
  const half = (id: string) => { for (let t = 1.0; t < 4.5; t += 1 / 60) { if (Math.abs(wrap(yaw(ev.sampleAt(t).world[id].q))) < Math.PI / 4) return t } return Infinity }
  const head = half('head'), chest = half('chest'), pelvis = half('pelvis')
  assert.ok(head + 0.1 < chest && chest < pelvis, `head ${head.toFixed(2)} s, chest ${chest.toFixed(2)} s, hips ${pelvis.toFixed(2)} s`)
})

test('walk style: seekable and deterministic; none leaves the upper body to the motion system; unknown styles refused', () => {
  const sc = turnScene('stylized', 'cartoon')
  const a = evaluateScene(sc), b = evaluateScene(sc)
  const frames = [0, 75, 30, 120, 61, 170]
  assert.deepEqual(frames.map(n => JSON.stringify(b.sample(n).world)), frames.map(n => JSON.stringify(a.sample(n).world)))
  // Arms swing more with a style than without, mid-walk: the hand's fore-and-aft range relative to the hips.
  const swing = (ev: ReturnType<typeof evaluateScene>) => { let lo = Infinity, hi = -Infinity; for (let t = 1.0; t < 2.0; t += 0.02) { const w = ev.sampleAt(t).world, d = w['wrist.R'].p[0] - w.pelvis.p[0]; lo = Math.min(lo, d); hi = Math.max(hi, d) } return hi - lo }
  const styled = swing(a), plain = swing(evaluateScene(turnScene('stylized', 'none')))
  assert.ok(styled > plain + 0.05, `swing ${styled.toFixed(3)} m vs ${plain.toFixed(3)} m without a style`)
  assert.throws(() => scene(turnSpec('stylized', 'bouncey') as never), /walkStyle: unknown style "bouncey"/)
})
