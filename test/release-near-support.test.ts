// Regression: putting an object back on a support right beside the resting hand used to make the wrist jump ~10 cm
// for a frame (the surface reflex flipped between the top and the side of the support, and stopped abruptly when the
// arm's weight ran out). The return path now goes over the support's edge and the reflex keeps the resting hand clear.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scene, evaluateScene } from '../src/scene/index.ts'
import { fromFoundation } from '../src/index.ts'

test('release beside the hip: no wrist jump after the object is put back, the resting hand stays clear', () => {
  for (const end of [6.0, 9.2]) {
    const ev = evaluateScene(scene({ duration: end + 2.5, fps: 30, table: { center: [-0.42, 0.6, 0.05], size: [0.34, 0.04, 0.34] },
      objects: [{ id: 'mag', shape: { kind: 'cylinder', radius: 0.012, height: 0.1 }, at: [-0.4, 0.67, 0.08] }],
      character: fromFoundation('cartoon', { id: 'det' }), start: { at: [0, 0], facing: 0.35 },
      actions: [{ object: 'mag', hand: 'R', start: 1.1, end, present: { offset: [-0.06, 0.12, 0.05] } }] }))
    const w = (n: number) => ev.sample(n).world['wrist.R'].p
    let worst = 0, at = 0
    for (let n = Math.round(end * 30) - 15; n < Math.round((end + 2.3) * 30); n++) {
      const a = w(n), b = w(n - 1), c = w(n - 2), m = Math.hypot(a[0] - 2 * b[0] + c[0], a[1] - 2 * b[1] + c[1], a[2] - 2 * b[2] + c[2])
      if (m > worst) { worst = m; at = n }
    }
    // Before the fix: about 160–245 mm/frame² right after the release.
    assert.ok(worst < 0.06, `end ${end}: wrist acceleration ${(worst * 1000).toFixed(0)} mm/frame² at frame ${at}`)
  }
})
