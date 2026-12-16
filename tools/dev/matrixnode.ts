// Dev: whole-matrix check in Node (core hand + sleeve proxy vs objects/table) with compact output.
import fs from 'node:fs'
import { character, evaluateShot, shot, performance, shopCamera, sdfWorld, handPoints, armPoints, supportDistance } from '../../src/index.ts'
import { handlingPerformance } from '../../src/locomotion/index.ts'
const scene = JSON.parse(fs.readFileSync('examples/handling/pak-arif/scene.json', 'utf8'))
const merge = (a: any, b: any): any => (b && typeof b === 'object' && !Array.isArray(b) ? Object.fromEntries([...new Set([...Object.keys(a ?? {}), ...Object.keys(b)])].map(k => [k, k in b ? merge(a?.[k], b[k]) : a[k]])) : b === undefined ? a : b)
for (const name of process.argv.slice(2)) {
  const t0 = Date.now()
  const patch = JSON.parse(fs.readFileSync(`examples/handling/pak-arif/variants/matrix/${name}.json`, 'utf8')).character ?? {}
  const rig = evaluateShot(shot({ fps: 24, frames: 384, size: [960, 650], seed: 23, cast: { lead: character(merge(scene.character, patch)) }, camera: shopCamera(), performance: performance('lead', [], { frames: 384 }) })).plans.lead.rig
  const P = handlingPerformance(rig, { fps: 24, frames: 384, start: [0, 0], objects: scene.objects, actions: scene.actions, supports: [scene.table] })
  const res: any = {}
  for (let n = 0; n < 384; n++) {
    const s = P.sample(n)
    const hp = handPoints(P.plan.hands.L, s.world['wrist.L'], s.hands.L), ap = armPoints(s.world, 'L', rig.dims)
    for (const o of scene.objects) {
      const r = (res[o.id] ??= { hand: Infinity, handF: -1, arm: Infinity, armF: -1, gapHeld: 0, ik: 0, ret: 0 })
      const hv = Math.min(...hp.map(q => sdfWorld(o.shape, s.props[o.id], q))), av = Math.min(...ap.map(q => sdfWorld(o.shape, s.props[o.id], q)))
      if (hv < r.hand) { r.hand = hv; r.handF = n } if (av < r.arm) { r.arm = av; r.armF = n }
      if (s.metrics.object === o.id) { if (s.metrics.lift > 0) { r.gapHeld = Math.max(r.gapHeld, hv); r.ik = Math.max(r.ik, s.metrics.ikMiss) } r.ret = s.metrics.offset }
    }
    const tb = (res.table ??= { hand: Infinity, handF: -1, arm: Infinity, armF: -1 })
    const th = Math.min(...hp.map(q => supportDistance(scene.table, q))), ta = Math.min(...ap.map(q => supportDistance(scene.table, q)))
    if (th < tb.hand) { tb.hand = th; tb.handF = n } if (ta < tb.arm) { tb.arm = ta; tb.armF = n }
  }
  const mm = (x: number) => (x * 1000).toFixed(2)
  console.log(`== ${name} (${((Date.now() - t0) / 1000).toFixed(0)} s) stand ${P.stand.position.map(x => x.toFixed(3))} steps ${JSON.stringify(P.steps.map(s => [s.action, s.to.map(x => +x.toFixed(3)), +s.arrived.toFixed(1)]))}`)
  console.log('   diags', P.diagnostics.map(d => `${d.code}:${d.target}:${d.observed}`).join(' | '))
  console.log('   plan', P.plan.actions.map(a => `${a.object} yaw ${a.grasp.yaw.toFixed(2)} lean ${a.lean.toFixed(3)} pole ${a.poleUp} arc ${a.arcUp.toFixed(3)}/${a.arcBack.toFixed(3)} pre ${a.pre.toFixed(3)}`).join(' | '))
  for (const [k, r] of Object.entries<any>(res)) console.log('  ', k.padEnd(6), 'hand', mm(r.hand), '@', r.handF, ' arm', mm(r.arm), '@', r.armF, r.gapHeld !== undefined ? ` heldGap ${mm(r.gapHeld)} ik ${mm(r.ik)} ret ${mm(r.ret)}` : '')
}
