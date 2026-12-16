import fs from 'node:fs'
import { character, evaluateShot, shot, performance, shopCamera } from '../../src/index.ts'
import { handlingPerformance } from '../../src/locomotion/index.ts'
const scene = JSON.parse(fs.readFileSync('examples/handling/pak-arif/scene.json', 'utf8'))
const merge = (a: any, b: any): any => (b && typeof b === 'object' && !Array.isArray(b) ? Object.fromEntries([...new Set([...Object.keys(a ?? {}), ...Object.keys(b)])].map(k => [k, k in b ? merge(a?.[k], b[k]) : a[k]])) : b === undefined ? a : b)
for (const name of process.argv.slice(2)) {
  const patch = JSON.parse(fs.readFileSync(`examples/handling/pak-arif/variants/matrix/${name}.json`, 'utf8')).character ?? {}
  const rig = evaluateShot(shot({ fps: 24, frames: 384, size: [960, 650], seed: 23, cast: { lead: character(merge(scene.character, patch)) }, camera: shopCamera(), performance: performance('lead', [], { frames: 384 }) })).plans.lead.rig
  const t0 = Date.now()
  const P = handlingPerformance(rig, { fps: 24, frames: 384, start: [0, 0], objects: scene.objects, actions: scene.actions, supports: [scene.table] })
  const t1 = Date.now()
  for (let n = 0; n < 384; n++) P.sample(n)
  console.log(name, 'plan+bake', ((t1 - t0) / 1000).toFixed(1), 's; sample 384 frames', ((Date.now() - t1) / 1000).toFixed(1), 's')
}
