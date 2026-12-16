import fs from 'node:fs'
import { character, evaluateShot, shot, performance, shopCamera, trunkDistance, sleeveRadius, lerp3 } from '../../src/index.ts'
import { handlingPerformance } from '../../src/locomotion/index.ts'
const sc = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
const rig = evaluateShot(shot({ fps: 24, frames: sc.frames, size: [960, 650], seed: 23, cast: { lead: character(sc.character) }, camera: shopCamera(), performance: performance('lead', [], { frames: sc.frames }) })).plans.lead.rig
const P = handlingPerformance(rig, { fps: 24, frames: sc.frames, start: sc.start ?? [0, 0], walkAt: sc.walkAt, objects: sc.objects, actions: sc.actions, supports: [sc.table], looks: sc.looks })
const sr = sleeveRadius(rig.dims); let worst = { v: Infinity, n: -1, side: '' }
for (let n = 0; n < sc.frames; n++) { const s = P.sample(n); for (const side of ['L', 'R']) { const E = s.world[`elbow.${side}`].p, B = s.world[`wrist.${side}`].p; for (const f of [0.35, 0.65, 0.95]) { const v = trunkDistance(rig.dims, s.world, lerp3(E, B, f), sr.at(0.55 + 0.45 * f)); if (v < worst.v) worst = { v, n, side } } } }
console.log('core trunk check: forearm vs trunk min', (worst.v * 1000).toFixed(1), 'mm at', worst.n, worst.side, 'steps', JSON.stringify(P.steps.map(s => [s.action, s.to.map(x => +x.toFixed(3))])))
