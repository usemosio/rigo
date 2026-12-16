import fs from 'node:fs'
import { character, evaluateShot, shot, performance, shopCamera, sdfWorld, transformPoint, ellipsoidPoints, wristTarget, graspFrameQ, wristFromFrame, qAngle } from '../../src/index.ts'
import { handlingPerformance } from '../../src/locomotion/index.ts'
const scene = JSON.parse(fs.readFileSync('examples/handling/pak-arif/scene.json', 'utf8'))
const merge = (a: any, b: any): any => (b && typeof b === 'object' && !Array.isArray(b) ? Object.fromEntries([...new Set([...Object.keys(a ?? {}), ...Object.keys(b)])].map(k => [k, k in b ? merge(a?.[k], b[k]) : a[k]])) : b === undefined ? a : b)
const rig = evaluateShot(shot({ fps: 24, frames: 384, size: [960, 650], seed: 23, cast: { lead: character(merge(scene.character, { proportions: { height: 1.77 } })) }, camera: shopCamera(), performance: performance('lead', [], { frames: 384 }) })).plans.lead.rig
const P = handlingPerformance(rig, { fps: 24, frames: 384, start: [0, 0], objects: scene.objects, actions: scene.actions, supports: [scene.table] })
const a = P.plan.actions[0], m = P.plan.hands.L
for (const n of [66, 69, 72, 80]) {
  const s = P.sample(n), W = s.world['wrist.L']
  const fq = graspFrameQ(a.grasp, [0, 0, 0, 1]), want = wristTarget(a.grasp, fq, a.obj.rest.p)
  const palm = m.palm.flatMap(e => ellipsoidPoints(e)).map(v => sdfWorld(a.obj.shape, s.props.botol, transformPoint(W, v)))
  console.log(n, 'wrist err mm', (Math.hypot(...W.p.map((x, i) => x - want[i])) * 1000).toFixed(3), 'q err deg', (qAngle(W.q, wristFromFrame(fq)) * 57.3).toFixed(3), 'palm min mm', (Math.min(...palm) * 1000).toFixed(3), 'contact', s.metrics.contact.toFixed(3), 'ik', s.metrics.ikMiss)
}
