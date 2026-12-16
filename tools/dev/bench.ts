import fs from 'node:fs'
import { character, evaluateShot, shot, performance, shopCamera, sdfWorld, handPoints } from '../../src/index.ts'
import { handlingPerformance } from '../../src/locomotion/index.ts'
const sc = JSON.parse(fs.readFileSync('examples/handling/pak-arif-benchmark/scene.json', 'utf8'))
const rig = evaluateShot(shot({ fps: 24, frames: sc.frames, size: [960, 650], seed: 23, cast: { lead: character(sc.character) }, camera: shopCamera(), performance: performance('lead', [], { frames: sc.frames }) })).plans.lead.rig
const t0 = Date.now()
const P = handlingPerformance(rig, { fps: 24, frames: sc.frames, start: sc.start, walkAt: sc.walkAt, objects: sc.objects, actions: sc.actions, supports: [sc.table], looks: sc.looks })
console.log('plan s', (Date.now() - t0) / 1000, 'stand', P.stand, 'arrival', P.track.arrivals.map(a => [a.frame.toFixed(1), a.error.toFixed(3)]))
console.log('diags', P.diagnostics.map(d => `${d.code}:${d.target}:${d.observed}`).join(' | '))
console.log('steps', JSON.stringify(P.steps))
const res: any = {}
for (let n = 0; n < sc.frames; n++) {
  const s = P.sample(n), m = s.metrics
  for (const side of ['L', 'R'] as const) {
    const hp = handPoints(P.plan.hands[side], s.world[`wrist.${side}`], s.hands[side])
    for (const o of sc.objects) { const v = Math.min(...hp.map((q: any) => sdfWorld(o.shape, s.props[o.id], q))); const k = side + '>' + o.id; if (!(v >= (res[k]?.v ?? Infinity))) res[k] = { v, n } }
  }
  if (m.object) { const k = 'held:' + m.object; const r = (res[k] ??= { gap: 0, ik: 0, ret: 0, wrist: 0 }); if (m.lift > 0) { const hp = handPoints(P.plan.hands[m.hand!], s.world[`wrist.${m.hand}`], s.hands[m.hand!]); const o = sc.objects.find((x: any) => x.id === m.object); r.gap = Math.max(r.gap, Math.min(...hp.map((q: any) => sdfWorld(o.shape, s.props[o.id], q)))); r.ik = Math.max(r.ik, m.ikMiss) } r.ret = m.offset; r.wrist = Math.max(r.wrist, m.wristDeg) }
  for (const side of ['L', 'R'] as const) { const a = m.arms[side]; if (a) { const k = 'arm' + side; const r = (res[k] ??= { wrist: 0, n: 0, ik: 0 }); if (a.wristDeg > r.wrist) { r.wrist = a.wristDeg; r.n = n } } }
}
for (const [k, v] of Object.entries<any>(res)) console.log(k, JSON.stringify(v, (_, x) => typeof x === 'number' ? +x.toFixed(4) : x))
