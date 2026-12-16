// Dev diagnostic: constraint breakdown along one handle action for a plan variant.
import fs from 'node:fs'
import { character, evaluateShot, shot, performance, shopCamera, sdfWorld, handPoints, armPoints, supportDistance, standPoint, reachDeficit, poseHandling, graspFrame, handModel } from '../../src/index.ts'
import { handlingPerformance, locomotionWorld } from '../../src/locomotion/index.ts'
const scene = JSON.parse(fs.readFileSync('examples/handling/pak-arif/scene.json', 'utf8'))
const patch = process.argv[2] && process.argv[2] !== '-' ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).character ?? {} : {}
const which = process.argv[3] ?? 'kotak'
const merge = (a: any, b: any): any => (b && typeof b === 'object' && !Array.isArray(b) ? Object.fromEntries([...new Set([...Object.keys(a ?? {}), ...Object.keys(b)])].map(k => [k, k in b ? merge(a?.[k], b[k]) : a[k]])) : b === undefined ? a : b)
const spec = merge(scene.character, patch)
const rig = evaluateShot(shot({ fps: 24, frames: 384, size: [960, 650], seed: 23, cast: { lead: character(spec) }, camera: shopCamera(), performance: performance('lead', [], { frames: 384 }) })).plans.lead.rig
const sp = standPoint(rig, scene.objects, 'L', [0, 0], scene.table)
console.log('stand', sp, 'deficit per object at comfort:', scene.objects.map((o: any) => [o.id, reachDeficit(rig, [o], 'L', sp.position, 0).toFixed(3)]))
const P = handlingPerformance(rig, { fps: 24, frames: 384, start: [0, 0], objects: scene.objects, actions: scene.actions, supports: [scene.table], stand: process.env.STAND ? JSON.parse(process.env.STAND) : undefined, corrective: false })
const ai = P.plan.actions.findIndex(a => a.object === which), A0 = P.plan.actions[ai]
const d = rig.dims
const variants: [string, any][] = [['chosen', {}], ['v5like', { grasp: graspFrame(A0.obj.shape, Math.atan2(2 * A0.obj.rest.q[1] * A0.obj.rest.q[3], 1 - 2 * A0.obj.rest.q[1] ** 2), Math.atan2(A0.obj.rest.p[0] - locomotionWorld(P.track, A0.start + 24)['shoulder.L'].p[0], A0.obj.rest.p[2] - locomotionWorld(P.track, A0.start + 24)['shoulder.L'].p[2]), handModel(d, 'L')), poleUp: 0, arcUp: 0.124, arcBack: 0.043, pre: 0.035 }]]
for (const [name, mod] of variants) {
  const plan = { ...P.plan, actions: P.plan.actions.map((a, i) => i === ai ? { ...a, ...mod } : a) }
  const rows: any[] = []
  for (let u = 0.05; u < 4.5; u += 0.05) {
    const fr = (A0.t0 + u * A0.k) * 24
    const r = poseHandling(plan as any, locomotionWorld(P.track, fr), fr)
    const hp = handPoints(P.plan.hands.L, r.world['wrist.L'], r.hands.L), ap = armPoints(r.world, 'L', d)
    const rec: any = { u: +u.toFixed(2) }
    for (const o of scene.objects) { rec['hand>' + o.id] = Math.min(...hp.map(q => sdfWorld(o.shape, r.props[o.id], q))); rec['arm>' + o.id] = Math.min(...ap.map(q => sdfWorld(o.shape, r.props[o.id], q))) }
    rec.handTable = Math.min(...hp.map(q => supportDistance(scene.table, q))); rec.armTable = Math.min(...ap.map(q => supportDistance(scene.table, q)))
    rows.push(rec)
  }
  if (process.env.PROFILE) console.log(rows.filter((_, i) => i % 3 === 0).map(r => `${r.u}:${(r[process.env.PROFILE!] * 1000).toFixed(0)}`).join(' '))
  const keys = Object.keys(rows[0]).filter(k => k !== 'u')
  console.log('==', name, 'yaw', (mod.grasp ?? A0.grasp).yaw.toFixed(3), 'poleUp', mod.poleUp ?? A0.poleUp, 'arc', mod.arcUp ?? A0.arcUp, mod.arcBack ?? A0.arcBack, 'pre', mod.pre ?? A0.pre)
  for (const k of keys) { const w = rows.reduce((m, r) => r[k] < m[k] ? r : m); console.log('  ', k.padEnd(12), (w[k] * 1000).toFixed(1).padStart(8), 'mm at u', w.u) }
}
