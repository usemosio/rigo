import fs from 'node:fs'
import { character, evaluateShot, shot, performance, shopCamera } from '../../src/index.ts'
import { handlingPerformance } from '../../src/locomotion/index.ts'
const scene = JSON.parse(fs.readFileSync('examples/handling/pak-arif/scene.json', 'utf8'))
const merge = (a: any, b: any): any => (b && typeof b === 'object' && !Array.isArray(b) ? Object.fromEntries([...new Set([...Object.keys(a ?? {}), ...Object.keys(b)])].map(k => [k, k in b ? merge(a?.[k], b[k]) : a[k]])) : b === undefined ? a : b)
const patch = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).character ?? {}
const rig = evaluateShot(shot({ fps: 24, frames: 384, size: [960, 650], seed: 23, cast: { lead: character(merge(scene.character, patch)) }, camera: shopCamera(), performance: performance('lead', [], { frames: 384 }) })).plans.lead.rig
const P = handlingPerformance(rig, { fps: 24, frames: 384, start: [0, 0], objects: scene.objects, actions: scene.actions, supports: [scene.table] })
for (const n of process.argv.slice(3).map(Number)) { const s = P.sample(n); const f = (k: string) => s.world[k].p.map(x => x.toFixed(3)).join(','); console.log(n, 'pel', f('pelvis'), 'sh', f('shoulder.L'), 'el', f('elbow.L'), 'wr', f('wrist.L'), 'c', s.metrics.contact.toFixed(2), JSON.stringify(s.metrics.arms)) }
