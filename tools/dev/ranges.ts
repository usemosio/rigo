// Single-parameter sweeps from the Pak Arif control through the public handling path: does the hand gate pass?
import fs from 'node:fs'
import { character, evaluateShot, shot, performance, shopCamera, sdfWorld, handPoints, armPoints, supportDistance } from '../../src/index.ts'
import { handlingPerformance } from '../../src/locomotion/index.ts'
const scene = JSON.parse(fs.readFileSync('examples/handling/pak-arif/scene.json', 'utf8'))
const merge = (a: any, b: any): any => (b && typeof b === 'object' && !Array.isArray(b) ? Object.fromEntries([...new Set([...Object.keys(a ?? {}), ...Object.keys(b)])].map(k => [k, k in b ? merge(a?.[k], b[k]) : a[k]])) : b === undefined ? a : b)
const sweeps: [string, number[]][] = [...(process.env.ONLY ? JSON.parse(process.env.ONLY) : [['height', [1.0, 1.1, 1.2, 1.25, 1.28, 1.4, 1.6, 1.77, 1.9, 2.0]], ['headRatio', [0.18, 0.22, 0.3, 0.38, 0.42, 0.45, 0.5]], ['armRatio', [0.22, 0.24, 0.26, 0.28, 0.32, 0.36, 0.4]], ['shoulders', [0, 0.5, 1]], ['belly', [0, 0.42, 0.8]], ['build', [0, 0.44, 1]], ['legRatio', [0.3, 0.38, 0.45, 0.55]]])]
const out: any[] = []
for (const [key, values] of sweeps) for (const v of values) {
  const spec = merge(scene.character, { proportions: { [key]: v } })
  const t0 = Date.now()
  let row: any = { key, value: v }
  try {
    const rig = evaluateShot(shot({ fps: 24, frames: 384, size: [320, 240], seed: 23, cast: { lead: character(spec) }, camera: shopCamera(), performance: performance('lead', [], { frames: 384 }) })).plans.lead.rig
    const P = handlingPerformance(rig, { fps: 24, frames: 384, start: [0, 0], objects: scene.objects, actions: scene.actions, supports: [scene.table] })
    let minHand = Infinity, gap = 0, ik = 0, fin = 0, minArm = Infinity, held = 0, table = Infinity
    for (let n = 0; n < 384; n++) {
      const s = P.sample(n), m = s.metrics, pts = handPoints(P.plan.hands.L, s.world['wrist.L'], s.hands.L), ap = armPoints(s.world, 'L', rig.dims)
      for (const o of scene.objects) { const d = Math.min(...pts.map((q: any) => sdfWorld(o.shape, s.props[o.id], q))); minHand = Math.min(minHand, d); minArm = Math.min(minArm, ...ap.map((q: any) => sdfWorld(o.shape, s.props[o.id], q))); if (m.object === o.id) { if (m.lift > 0) { held++; gap = Math.max(gap, d); ik = Math.max(ik, m.ikMiss) } fin = Math.max(fin, n === 383 ? m.offset : 0) } }
      table = Math.min(table, ...pts.map((q: any) => supportDistance(scene.table, q)))
    }
    const unreachable = P.diagnostics.filter(d => d.code === 'UNREACHABLE_TARGET' || d.code === 'BLOCKED_APPROACH' || d.code === 'SUPPORT_TOO_HIGH').map(d => d.target)
    row = { ...row, armLength: +(rig.dims.upperArm + rig.dims.forearm).toFixed(3), headRadius: +rig.dims.headRadius.toFixed(3), shoulderY: +(rig.dims.pelvisHeight + rig.dims.spine + rig.dims.chest + rig.dims.shoulderHeight).toFixed(3), minHand_mm: +(minHand * 1000).toFixed(3), table_mm: +(table * 1000).toFixed(2), heldGap_mm: +(gap * 1000).toFixed(3), ik_mm: +(ik * 1000).toFixed(3), heldFrames: held, minSleeve_mm: +(minArm * 1000).toFixed(2), steps: P.steps.length, unreachable, warnings: P.diagnostics.filter(d => d.severity !== 'info').map(d => d.code + ':' + d.target), seconds: (Date.now() - t0) / 1000 }
    row.handGate = unreachable.length ? 'partial' : minHand >= -0.00001 && table >= -0.00001 && gap <= 0.001 && ik <= 0.001 ? 'pass' : 'fail'
  } catch (e) { row.error = String(e).slice(0, 200) }
  out.push(row); console.log(JSON.stringify(row))
}
fs.writeFileSync(process.argv[2] ?? 'out/v51/ranges.json', JSON.stringify(out, null, 1))
