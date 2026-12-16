import fs from 'node:fs'
import { character, evaluateShot, shot, performance, shopCamera, standPoint } from '../../src/index.ts'
import { handlingPerformance } from '../../src/locomotion/index.ts'
const scene = JSON.parse(fs.readFileSync('examples/handling/pak-arif/scene.json', 'utf8'))
const rig = evaluateShot(shot({ fps: 24, frames: 384, size: [960, 650], seed: 23, cast: { lead: character(scene.character) }, camera: shopCamera(), performance: performance('lead', [], { frames: 384 }) })).plans.lead.rig
const box = scene.objects.filter((o: any) => o.id === 'kotak')
const alt = standPoint(rig, box, 'L', [0, 1.44], scene.table)
console.log('alt', alt)
const P = handlingPerformance(rig, { fps: 24, frames: 384, start: [0, 0], objects: scene.objects, actions: [scene.actions[2]], supports: [scene.table], stand: alt.position as any, corrective: false, walkAt: 0 })
console.log(P.diagnostics.map(d => `${d.code}:${d.target}:${d.observed}`), P.plan.actions.map(a => [a.grasp.yaw, a.lean, a.poleUp, a.arcUp, a.arcBack, a.pre]))
