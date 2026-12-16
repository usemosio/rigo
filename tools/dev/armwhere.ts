import fs from 'node:fs'
import { character, evaluateShot, shot, performance, shopCamera, armPoints, sdfWorld, supportDistance } from '../../src/index.ts'
import { handlingPerformance } from '../../src/locomotion/index.ts'
const scene = JSON.parse(fs.readFileSync('examples/handling/pak-arif/scene.json', 'utf8'))
const rig = evaluateShot(shot({ fps: 24, frames: 384, size: [960, 650], seed: 23, cast: { lead: character(scene.character) }, camera: shopCamera(), performance: performance('lead', [], { frames: 384 }) })).plans.lead.rig
const P = handlingPerformance(rig, { fps: 24, frames: 384, start: [0, 0], objects: scene.objects, actions: scene.actions, supports: [scene.table] })
const RINGS = ['up.35', 'up.5', 'up.65', 'up.8', 'up.92', 'fo.1', 'fo.25', 'fo.4', 'fo.55', 'fo.7', 'fo.85', 'fo.95']
for (let n = 240; n < 384; n += 3) {
  const s = P.sample(n), ap = armPoints(s.world, 'L', rig.dims)
  const out: string[] = []
  for (const o of [...scene.objects.map((x: any) => ({ id: x.id, f: (q: any) => sdfWorld(x.shape, s.props[x.id], q) })), { id: 'table', f: (q: any) => supportDistance(scene.table, q) }]) {
    let best = { v: Infinity, i: -1 }; ap.forEach((q, i) => { const v = o.f(q); if (v < best.v) best = { v, i } })
    if (best.v < 0.002) out.push(`${o.id} ${(best.v * 1000).toFixed(1)} ${RINGS[Math.floor(best.i / 16)]}`)
  }
  if (out.length) console.log(n, 'c', s.metrics.contact.toFixed(2), 'l', s.metrics.lift.toFixed(2), out.join(' | '))
}
