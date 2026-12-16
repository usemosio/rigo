import fs from 'node:fs'
import { character, evaluateShot, shot, performance, shopCamera } from '../../src/index.ts'
import { bakeLocomotion, locomotionWorld } from '../../src/locomotion/index.ts'
const scene = JSON.parse(fs.readFileSync('examples/handling/pak-arif/scene.json', 'utf8'))
const rig = evaluateShot(shot({ fps: 24, frames: 384, size: [960, 650], seed: 23, cast: { lead: character(scene.character) }, camera: shopCamera(), performance: performance('lead', [], { frames: 384 }) })).plans.lead.rig
for (const dx of [-0.1, -0.21, -0.35]) {
  const t = bakeLocomotion(rig, { fps: 24, frames: 200, start: { position: [0, 1.4436], heading: 0 }, walks: [{ to: [0 + dx, 1.4436], at: 24, face: 0 }] })
  const yaw = (n: number) => { const q = locomotionWorld(t, n).pelvis.q; return Math.atan2(2 * (q[3] * q[1] + q[0] * q[2]), 1 - 2 * (q[1] ** 2 + q[2] ** 2)) }
  let settled = -1; for (let n = 199; n > 24; n--) { const p = locomotionWorld(t, n).pelvis.p, p2 = locomotionWorld(t, n - 1).pelvis.p; if (Math.hypot(p[0] - p2[0], p[2] - p2[2]) * 24 > 0.02 || Math.abs(yaw(n) - yaw(n - 1)) * 24 > 0.05) { settled = n; break } }
  console.log('dx', dx, 'arrived frame', t.arrivals[0].frame.toFixed(1), 'err', t.arrivals[0].error.toFixed(3), 'settled', settled, 'yaw at end', yaw(199).toFixed(3), 'max yaw', Math.max(...Array.from({ length: 170 }, (_, i) => Math.abs(yaw(24 + i)))).toFixed(2))
}
