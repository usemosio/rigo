import fs from 'node:fs'
import { character, evaluateShot, shot, performance, shopCamera, armPoints, supportDistance, poseHandling } from '../../src/index.ts'
import { handlingPerformance, locomotionWorld } from '../../src/locomotion/index.ts'
const scene = JSON.parse(fs.readFileSync('examples/handling/pak-arif/scene.json', 'utf8'))
const rig = evaluateShot(shot({ fps: 24, frames: 384, size: [960, 650], seed: 23, cast: { lead: character(scene.character) }, camera: shopCamera(), performance: performance('lead', [], { frames: 384 }) })).plans.lead.rig
const P = handlingPerformance(rig, { fps: 24, frames: 384, start: [0, 0], objects: scene.objects, actions: scene.actions, supports: [scene.table], stand: [-0.0009, 1.4436] })
for (const fr of [62, 80, 100, 170, 200, 280, 300, 346, 360]) {
  const s = P.sample(fr)
  const ap = armPoints(s.world, 'L', rig.dims)
  let best = { v: Infinity, i: -1 }
  ap.forEach((q, i) => { const v = supportDistance(scene.table, q); if (v < best.v) best = { v, i } })
  const ring = Math.floor(best.i / 16), seg = ring < 5 ? `upper f${[0.35, 0.5, 0.65, 0.8, 0.92][ring]}` : `fore f${[0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 0.95][ring - 5]}`
  const w = s.world
  console.log(fr, 'armTable', (best.v * 1000).toFixed(1), seg, 'pt', ap[best.i].map(x => x.toFixed(3)).join(','), 'E', w['elbow.L'].p.map(x => x.toFixed(3)).join(','), 'B', w['wrist.L'].p.map(x => x.toFixed(3)).join(','), 'obj', s.metrics.object)
}
