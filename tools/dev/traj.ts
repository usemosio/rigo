import fs from 'node:fs'
import { character, evaluateShot, shot, performance, shopCamera } from '../../src/index.ts'
import { handlingPerformance } from '../../src/locomotion/index.ts'
const scene = JSON.parse(fs.readFileSync('examples/handling/pak-arif/scene.json', 'utf8'))
const rig = evaluateShot(shot({ fps: 24, frames: 384, size: [960, 650], seed: 23, cast: { lead: character(scene.character) }, camera: shopCamera(), performance: performance('lead', [], { frames: 384 }) })).plans.lead.rig
const P = handlingPerformance(rig, { fps: 24, frames: 384, start: [0, 0], objects: scene.objects, actions: scene.actions, supports: [scene.table] })
const a = P.plan.actions[2]; console.log('kotak t0', a.t0.toFixed(3), 't1', a.t1, 'warp', a.warp.map(x => x.toFixed(2)))
let prev: any
for (let n = +process.argv[2]; n <= +process.argv[3]; n++) {
  const s = P.sample(n), w = s.world['wrist.L'].p
  const v = prev ? Math.hypot(w[0] - prev[0], w[1] - prev[1], w[2] - prev[2]) * 24 : 0
  console.log(n, 'c', s.metrics.contact.toFixed(2), 'w', w.map(x => x.toFixed(3)).join(','), 'v', v.toFixed(2), JSON.stringify(s.metrics.arms.L ? +s.metrics.arms.L.weight.toFixed(2) : '-'))
  prev = w
}
