// Dev diagnostic: per-frame worst hand part against each object for one character patch.
import fs from 'node:fs'
import { character, evaluateShot, shot, performance, shopCamera, sdfWorld, transformPoint, ellipsoidPoints, capsulePoints, fingerChain, thumbFrames, qRotate, add } from '../../src/index.ts'
import { handlingPerformance } from '../../src/locomotion/index.ts'
const scene = JSON.parse(fs.readFileSync('examples/handling/pak-arif/scene.json', 'utf8'))
const patch = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).character ?? {} : {}
const merge = (a: any, b: any): any => (b && typeof b === 'object' && !Array.isArray(b) ? Object.fromEntries([...new Set([...Object.keys(a ?? {}), ...Object.keys(b)])].map(k => [k, k in b ? merge(a?.[k], b[k]) : a[k]])) : b === undefined ? a : b)
const spec = merge(scene.character, patch)
const rig = evaluateShot(shot({ fps: 24, frames: 384, size: [960, 650], seed: 23, cast: { lead: character(spec) }, camera: shopCamera(), performance: performance('lead', [], { frames: 384 }) })).plans.lead.rig
const P = handlingPerformance(rig, { fps: 24, frames: 384, start: [0, 0], objects: scene.objects, actions: scene.actions, supports: [scene.table] })
console.log('dims arm', (rig.dims.upperArm + rig.dims.forearm).toFixed(3), 'H', rig.dims.height, 'shoulderY', P.sample(100).world['shoulder.L'].p.map((x: number) => x.toFixed(3)), 'diag', JSON.stringify(P.diagnostics))
for (const a of P.plan.actions) console.log(a.object, 'yaw', a.grasp.yaw.toFixed(3), 'lean', a.lean.toFixed(3), 'arc', a.arcUp.toFixed(3), a.arcBack.toFixed(3), 'reach', a.reachable, 'miss', (a.predictedMiss * 1000).toFixed(2))
const m = P.plan.hands.L
const only = process.argv[3]
for (let n = 0; n < 384; n++) {
  const s = P.sample(n)
  const W = s.world['wrist.L'], hp = s.hands.L
  for (const o of [...scene.objects, { id: 'table', shape: { kind: 'box', size: scene.table.size, round: 0.0001 }, table: true }]) {
    if (only && o.id !== only) continue
    const pose: any = (o as any).table ? { p: scene.table.center, q: [0, 0, 0, 1] } : s.props[o.id]
    const parts: Record<string, number> = {}
    const test = (name: string, pts: any[]) => { let v = Infinity; for (const p of pts) v = Math.min(v, sdfWorld(o.shape, pose, transformPoint(W, p))); parts[name] = +(v * 1000).toFixed(2) }
    m.palm.forEach((e: any, i: number) => test('palm' + i, ellipsoidPoints(e)))
    m.fingers.forEach((f: any, i: number) => fingerChain(m, f, hp.spread, hp.curls[i]).forEach((c: any, j: number) => test(`f${i}${j}`, capsulePoints(c.start, c.end, c.q, c.radius, c.length))))
    const th = thumbFrames(m, hp.thumb)
    test('th0', ellipsoidPoints(m.thumb.proximal).map((v: any) => add(th.proximal.origin, qRotate(th.proximal.q, v))))
    test('th1', ellipsoidPoints(m.thumb.distal).map((v: any) => add(th.distal.origin, qRotate(th.distal.q, v))))
    const bad = Object.entries(parts).filter(([, v]) => v < 0)
    if (bad.length) console.log(n, s.metrics.object, 'u', s.metrics.action >= 0 ? ((n / 24 - P.plan.actions[s.metrics.action].t0) / P.plan.actions[s.metrics.action].k).toFixed(2) : '-', 'vs', o.id, 'c', s.metrics.contact.toFixed(2), 'g', s.metrics.grip.toFixed(2), 'l', s.metrics.lift.toFixed(2), JSON.stringify(bad))
  }
}
