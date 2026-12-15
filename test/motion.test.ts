// M11 · Natural motion: measurable properties of anticipation, gaze lead, aperiodic idle and stillness, object
// approach and arcs, obstacle detours, hands kept out of the torso, staggered facial onsets and limb fillets.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { character, compile, rigFromRecipe, sample, scoreFromTuples, anchor, worldJoints, inverseTransformPoint, type TrackTuple, type PropDef, type Obstacle, type V3 } from '../src/index.ts'
import { limbPath } from '../src/model/limb.ts'

const ana = character({ id: 'ana', personality: 'neutral' })
const rig = rigFromRecipe(ana)
const plan = (tracks: TrackTuple[], frames: number, o: { world?: Record<string, V3>; props?: PropDef[]; obstacles?: Obstacle[]; recipe?: typeof ana } = {}) =>
  compile({ rig: o.recipe ? rigFromRecipe(o.recipe) : rig, score: scoreFromTuples({ fpsNum: 24, fpsDen: 1, durationFrames: frames }, tracks), world: o.world ?? {}, seed: 3, recipe: o.recipe ?? ana, props: o.props, obstacles: o.obstacles })
const yawOf = (q: readonly number[]) => Math.atan2(2 * (q[3] * q[1] + q[0] * q[2]), 1 - 2 * (q[1] * q[1] + q[0] * q[0]))

test('gaze leads the body: the head turns toward the destination before the root turns or moves', () => {
  const p = plan([['walkTo', 48, 96, { target: 'side' }]], 120, { world: { side: [2, 0, 0] } })
  const before = sample(p, 30), lead = sample(p, 46)
  assert.equal(yawOf(lead.pose.root.q), yawOf(before.pose.root.q), 'root has not turned yet')
  const headYaw = (s: typeof lead) => { const w = worldJoints(p.rig, s.pose); return yawOf(w.head.q) }
  assert.ok(headYaw(lead) - headYaw(before) > 0.25, `head turned toward +X before the walk (${(headYaw(lead) - headYaw(before)).toFixed(2)} rad)`)
})

test('anticipation: the pelvis dips just before a walk starts and the body leans into the first steps', () => {
  const p = plan([['walkTo', 48, 96, { target: 'fwd' }]], 120, { world: { fwd: [0, 0, 1.5] } })
  const y = (f: number) => sample(p, f).pose.local.pelvis.p[1]
  assert.ok(y(45) < y(30) - 0.003, `dip ${(y(30) - y(45)).toFixed(4)} m`) // standing legs are near full extension, so part of the dip is absorbed
  const pitch = (f: number) => { const q = sample(p, f).pose.local.spine.q; return Math.asin(2 * (q[3] * q[0] - q[1] * q[2])) }
  assert.ok(pitch(54) > pitch(30) + 0.02, 'leans forward when accelerating')
})

test('idle is aperiodic with holds, and a hold track keeps the actor still', () => {
  const free = plan([], 24 * 20), held = plan([['hold', 0, 24 * 20, {}]], 24 * 20)
  const xs = (p: typeof free) => Array.from({ length: 24 * 20 }, (_, f) => sample(p, f).pose.local.pelvis.p[0])
  const a = xs(free), b = xs(held).slice(12) // after the hold has ramped in
  const range = (v: number[]) => Math.max(...v) - Math.min(...v)
  assert.ok(range(a) > 0.004, 'weight shifts happen')
  // Holds: many consecutive frames with (almost) no change.
  let still = 0; for (let i = 1; i < a.length; i++) if (Math.abs(a[i] - a[i - 1]) < 1e-5) still++
  assert.ok(still > a.length * 0.3, `holds between shifts (${still} still frames)`)
  // Not a sine: shifts differ in size and timing.
  const changes: number[] = []; let last = 0
  for (let i = 1; i < a.length; i++) if (Math.abs(a[i] - a[i - 1]) >= 1e-5 && Math.abs(a[i - 1] - a[Math.max(0, i - 2)]) < 1e-5) { changes.push(i - last); last = i }
  assert.ok(new Set(changes.map(c => Math.round(c / 6))).size > 2, `irregular intervals ${changes.join(',')}`)
  assert.ok(range(b) < range(a) * 0.3, 'hold suppresses idle shifts')
})

test('take: an out-of-reach prop triggers an approach step, the hand arrives from above and grips it', () => {
  const glass: PropDef = { id: 'glass', model: 'glass', handle: [-0.035, 0.05, 0], rest: anchor([-0.15, 0.8, 0.9]) }
  const p = plan([['take', 24, 60, { prop: 'glass', hand: 'right' }], ['carry', 60, 96, { prop: 'glass', hand: 'right', at: 'chest' }]], 96, { props: [glass] })
  assert.ok(p.diagnostics.some(d => d.code === 'REACH_APPROACH'), JSON.stringify(p.diagnostics.map(d => d.code)))
  assert.ok(!p.diagnostics.some(d => d.code === 'UNREACHABLE_TARGET'))
  const grip = sample(p, 46), handle: V3 = [glass.rest.p[0] - 0.035, 0.85, 0.9]
  const s = grip.sockets['grip.R']
  assert.ok(Math.hypot(s[0] - handle[0], s[1] - handle[1], s[2] - handle[2]) < 0.04, `grip within 4 cm (${s.map(x => x.toFixed(2))})`)
  assert.ok(sample(p, 80).pose.holding?.includes('glass'), 'held after the take')
  // Mid-approach the hand is above the straight line between its start and the handle.
  const start = sample(p, 24).sockets['grip.R'], mid = sample(p, 36).sockets['grip.R']
  assert.ok(mid[1] > Math.min(start[1], handle[1]) + 0.02, 'arc above the straight path')
})

test('walks curve around declared obstacles and still arrive', () => {
  const obstacle: Obstacle = { id: 'table', at: [0, 0, 1], r: 0.3 }
  const p = plan([['walkTo', 0, 72, { target: 'far' }]], 96, { world: { far: [0, 0, 2] }, obstacles: [obstacle] })
  assert.ok(p.diagnostics.some(d => d.code === 'PATH_DETOUR'))
  let minD = Infinity
  for (let f = 0; f < 96; f++) { const r = sample(p, f).pose.root.p; minD = Math.min(minD, Math.hypot(r[0] - 0, r[2] - 1)) }
  assert.ok(minD > obstacle.r + 0.1, `clearance ${minD.toFixed(2)} m`)
  const end = sample(p, 90).pose.root.p
  assert.ok(Math.hypot(end[0], end[2] - 2) < 0.01, 'arrives at the target')
  const straight = plan([['walkTo', 0, 72, { target: 'far', avoid: false }]], 96, { world: { far: [0, 0, 2] }, obstacles: [obstacle] })
  assert.ok(Math.abs(sample(straight, 36).pose.root.p[0]) < 1e-6, 'avoid:false walks straight')
})

test('hands stay out of the torso while gesturing across the body', () => {
  const p = plan([['shrug', 0, 30, {}], ['think', 30, 60, {}], ['speak', 60, 96, { text: 'halo halo halo' }]], 96)
  for (let f = 0; f < 96; f += 2) {
    const s = sample(p, f), w = s.world
    for (const side of ['L', 'R'] as const) {
      const g = inverseTransformPoint(w.chest, s.sockets[`grip.${side}`])
      if (g[1] > rig.dims.chest || g[1] < -rig.dims.spine) continue
      const e = (g[0] / rig.dims.torsoDepth!) ** 2 + (g[2] / (rig.dims.torsoDepth! * 0.9)) ** 2
      assert.ok(e >= 0.98, `frame ${f} hand ${side} inside torso (e=${e.toFixed(2)})`)
    }
  }
})

test('facial overlap: brows lead and the mouth follows at the onset of a reaction', () => {
  const p = plan([['react', 24, 72, { emotion: 'surprise', weight: 1 }]], 96)
  const f = sample(p, 28).pose.face, peak = sample(p, 40).pose.face, rest = sample(p, 10).pose.face
  const frac = (ch: string) => (f[ch] - rest[ch]) / Math.max(1e-6, peak[ch] - rest[ch])
  assert.ok(frac('brow.L') > frac('mouth.open') + 0.1, `brow ${frac('brow.L').toFixed(2)} vs mouth ${frac('mouth.open').toFixed(2)}`)
})

test('different personalities perform the same walk differently (timing, posture)', () => {
  const tr: TrackTuple[] = [['walkTo', 24, 96, { target: 'fwd' }]]
  const elder = character({ id: 'ana', personality: 'elderly' }), lively = character({ id: 'ana', personality: 'energetic' })
  const a = plan(tr, 120, { world: { fwd: [0, 0, 2] }, recipe: elder }), b = plan(tr, 120, { world: { fwd: [0, 0, 2] }, recipe: lively })
  const steps = (p: typeof a) => p.feet!.steps.length
  assert.notEqual(steps(a), steps(b))
  const spineA = sample(a, 60).pose.local.spine.q, spineB = sample(b, 60).pose.local.spine.q
  assert.ok(Math.abs(spineA[0] - spineB[0]) > 0.02, 'posture differs')
})

const minCurvature = (S: THREE.Vector3, E: THREE.Vector3, W: THREE.Vector3, rf: number) => {
  const along = limbPath(S, E, W, rf)
  const pts = Array.from({ length: 401 }, (_, i) => along(i / 400))
  let minR = Infinity
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], b = pts[i], c = pts[i + 1]
    const ab = a.distanceTo(b), bc = b.distanceTo(c), ca = c.distanceTo(a)
    const area = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).length() / 2
    if (area > 1e-12) minR = Math.min(minR, (ab * bc * ca) / (4 * area))
  }
  assert.ok(along(0).distanceTo(S) < 1e-9 && along(1).distanceTo(W) < 1e-9)
  return minR
}
test('limb fillet: bent elbows keep a curvature radius near the tube radius (no fold)', () => {
  const S = new THREE.Vector3(0, 0, 0), E = new THREE.Vector3(0, -0.25, 0), rf = 0.05
  const r120 = minCurvature(S, E, new THREE.Vector3(0, -0.25 + 0.234 * Math.cos(Math.PI / 3), 0.234 * Math.sin(Math.PI / 3)), rf) // 120° bend
  assert.ok(r120 >= rf * 0.95, `120°: ${r120.toFixed(4)}`)
  const r150 = minCurvature(S, E, new THREE.Vector3(0, -0.25 + 0.234 * Math.cos(Math.PI / 6), 0.234 * Math.sin(Math.PI / 6)), rf) // 150° bend
  assert.ok(r150 >= rf * 0.75, `150°: ${r150.toFixed(4)}`)
})
