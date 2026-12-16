// Validates the character in character.json (or the file given) through the public API only: the Pak Arif
// take–show–return of three objects, every frame. Prints a JSON report; exits 1 if the hand gate fails.
// Usage: node validate.ts [character.json] [out.json]
import fs from 'node:fs'
import path from 'node:path'
import { character, evaluateShot, shot, performance, shopCamera, sdfWorld, handPoints, type CharacterSpec, type HandledObject, type HandleAction, type Support } from '@usemosio/rigo'
import { handlingPerformance } from '@usemosio/rigo/locomotion'

const spec = JSON.parse(fs.readFileSync(process.argv[2] ?? 'character.json', 'utf8')) as CharacterSpec
const scene = JSON.parse(fs.readFileSync(new URL('./scene.json', import.meta.url), 'utf8')) as { table: Support; objects: HandledObject[]; actions: HandleAction[] }
const actor = character(spec)
const rig = evaluateShot(shot({ fps: 24, frames: 384, size: [320, 240], seed: 23, cast: { lead: actor }, camera: shopCamera(), performance: performance('lead', [], { frames: 384 }) })).plans.lead.rig
const t0 = Date.now()
const perf = handlingPerformance(rig, { fps: 24, frames: 384, start: [0, 0], objects: scene.objects, actions: scene.actions, supports: [scene.table] })
const planSeconds = (Date.now() - t0) / 1000
const res: Record<string, { minHand: number; heldGap: number; ik: number; final: number; held: number; liftBeforeClosed: number; movedBeforeGrip: number }> = {}
let firstLift: Record<string, boolean> = {}
for (let n = 0; n < 384; n++) {
  const s = perf.sample(n), m = s.metrics
  const pts = handPoints(perf.plan.hands.L, s.world['wrist.L'], s.hands.L)
  for (const o of scene.objects) {
    const r = (res[o.id] ??= { minHand: Infinity, heldGap: 0, ik: 0, final: 0, held: 0, liftBeforeClosed: 0, movedBeforeGrip: 0 })
    const v = Math.min(...pts.map(q => sdfWorld(o.shape, s.props[o.id], q)))
    r.minHand = Math.min(r.minHand, v)
    if (m.object !== o.id) continue
    if (m.lift > 0) { firstLift[o.id] = true; r.held++; r.heldGap = Math.max(r.heldGap, v); r.ik = Math.max(r.ik, m.ikMiss); if (m.gripMin < 0.999) r.liftBeforeClosed++ }
    else if (!firstLift[o.id]) r.movedBeforeGrip = Math.max(r.movedBeforeGrip, m.offset)
    r.final = m.offset
  }
}
const mm = (x: number) => +(x * 1000).toFixed(3)
const objects = Object.fromEntries(Object.entries(res).map(([k, r]) => {
  const reachable = !perf.diagnostics.some((d: { code: string; target?: string }) => d.code === 'UNREACHABLE_TARGET' && d.target === k)
  const pass = reachable ? r.minHand >= -0.00001 && r.heldGap <= 0.001 && r.ik <= 0.001 && r.final <= 0.001 && r.liftBeforeClosed === 0 && r.movedBeforeGrip === 0 : r.held === 0 && r.final === 0 && r.minHand >= -0.00001
  return [k, { reachable, pass, min_hand_mm: mm(r.minHand), max_held_gap_mm: mm(r.heldGap), max_ik_mm: mm(r.ik), final_offset_mm: mm(r.final), held_frames: r.held }]
}))
const report = { character: spec.id, proportions: spec.proportions, planSeconds, stand: perf.stand, steps: perf.steps.map((s: { action: number; to: readonly number[] }) => ({ action: s.action, to: s.to })), diagnostics: perf.diagnostics.map((d: { code: string; target?: string; observed?: number; severity: string }) => ({ code: d.code, target: d.target, observed: d.observed, severity: d.severity })), objects, pass: Object.values(objects).every(o => o.pass) }
if (process.argv[3]) fs.mkdirSync(path.dirname(process.argv[3]), { recursive: true }), fs.writeFileSync(process.argv[3], JSON.stringify(report, null, 2))
console.log(JSON.stringify(report))
process.exitCode = report.pass ? 0 : 1
