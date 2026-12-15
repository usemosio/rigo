// Opt-in object handling path: grasp geometry, contact, ordering rules, random access, determinism,
// variation and unreachable targets. Uses the Pak Arif fixture data (examples/handling/pak-arif/scene.json).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { character, evaluateShot, shot, performance, shopCamera, sdf, sdfWorld, graspFrame, handModel, solveHand, handPoints, supportDistance, type CharacterSpec, type HandledObject, type HandleAction, type Support, type Rig } from '../src/index.ts'
import { handlingPerformance, bakeLocomotion, locomotionWorld } from '../src/locomotion/index.ts'

const scene = JSON.parse(fs.readFileSync(new URL('../examples/handling/pak-arif/scene.json', import.meta.url), 'utf8'))
const variant = (name: string) => JSON.parse(fs.readFileSync(new URL(`../examples/handling/pak-arif/variants/${name}.json`, import.meta.url), 'utf8'))
const spec = scene.character as CharacterSpec
const rigOf = (s: CharacterSpec): Rig => evaluateShot(shot({ fps: 24, frames: 384, size: [960, 650], seed: 23, cast: { lead: character(s) }, camera: shopCamera(), performance: performance('lead', [], { frames: 384 }) })).plans.lead.rig
const rig = rigOf(spec)
const run = (objects: HandledObject[], actions: HandleAction[], table: Support, stand?: [number, number]) => handlingPerformance(rig, { fps: 24, frames: 384, start: [0, 0], objects, actions, supports: [table], stand })

function audit(P: ReturnType<typeof run>, objects: HandledObject[], table: Support) {
  const out: Record<string, { pen: number; gap: number; ik: number; restBefore: number; liftOpen: number; ret: number; table: number; held: number }> = {}
  let prevHeld = false
  for (let n = 0; n < 384; n++) {
    const s = P.sample(n), m = s.metrics
    if (!m.object) continue
    const o = objects.find(x => x.id === m.object)!
    const r = (out[o.id] ??= { pen: Infinity, gap: 0, ik: 0, restBefore: 0, liftOpen: 0, ret: 0, table: Infinity, held: 0 })
    const pts = handPoints(P.plan.hands.L, s.world['wrist.L'], s.hands.L)
    let near = Infinity
    for (const p of pts) { near = Math.min(near, sdfWorld(o.shape, s.props[o.id], p)); r.table = Math.min(r.table, supportDistance(table, p)) }
    r.pen = Math.min(r.pen, near)
    if (m.lift > 0) { r.held++; r.gap = Math.max(r.gap, near); r.ik = Math.max(r.ik, m.ikMiss); if (m.gripMin < 0.999) r.liftOpen++ }
    if (m.lift === 0 && !prevHeld && r.held === 0) r.restBefore = Math.max(r.restBefore, m.offset)
    r.ret = m.offset
    prevHeld = m.lift > 0
  }
  return out
}

test('signed distances of the three solids', () => {
  assert.equal(sdf({ kind: 'sphere', radius: 0.05 }, [0.08, 0, 0]).toFixed(6), '0.030000')
  assert.ok(sdf({ kind: 'cylinder', radius: 0.026, height: 0.126 }, [0, 0, 0]) < 0)
  assert.equal(sdf({ kind: 'cylinder', radius: 0.026, height: 0.126 }, [0.03, 0, 0]).toFixed(6), '0.004000')
  assert.ok(Math.abs(sdf({ kind: 'box', size: [0.084, 0.12, 0.074] }, [0.052, 0, 0]) - 0.01) < 1e-9)
})

test('a box is gripped on the face closest to the approach, a cylinder on its radius', () => {
  const m = handModel(rig.dims, 'L')
  const g = graspFrame({ kind: 'box', size: [0.084, 0.12, 0.074] }, -0.88, -0.485, m)
  assert.ok(Math.abs(g.yaw - -0.88) < 1e-9); assert.equal(g.reach, 0.042)
  const c = graspFrame({ kind: 'cylinder', radius: 0.026, height: 0.126 }, 0, 0.374, m)
  assert.ok(Math.abs(c.yaw - (0.374 - 0.31)) < 1e-9); assert.equal(c.reach, 0.026)
})

test('closing fingers stop at the surface (no phalanx inside the object)', () => {
  const m = handModel(rig.dims, 'L')
  const wrist = { p: [0, 1, 0] as const, q: [-Math.SQRT1_2, 0, 0, Math.SQRT1_2] as const }
  const g = graspFrame({ kind: 'cylinder', radius: 0.026, height: 0.126 }, 0, 0.31, m)
  // Object centre relative to the wrist (inverse of the grasp offset) in this frame.
  const obj = { shape: { kind: 'cylinder', radius: 0.026, height: 0.126 } as const, pose: { p: [-g.wristOffset[0], 1, -g.wristOffset[2]] as const, q: [0, 0, 0, 1] as const } }
  const hand = solveHand(m, wrist, 0, () => 1, obj)
  const pts = handPoints(m, wrist, hand)
  const min = Math.min(...pts.map(p => sdfWorld(obj.shape, obj.pose, p)))
  assert.ok(min >= -1e-5, `penetration ${min}`)
  assert.ok(min < 0.001, `fingers do not reach the object (${min})`)
  assert.ok(hand.curls.every(c => c[0] > 0.2), 'fingers wrap')
})

test('Pak Arif fixture: grasp derived from shape, size, transform and approach (matches V5 within tolerance)', () => {
  const P = run(scene.objects, scene.actions, scene.table)
  assert.deepEqual(P.diagnostics, [])
  const [b, j, k] = P.plan.actions
  // V5 hand-tuned yaws: 0.06, -0.42, -0.88; body yaws 0.085, -0.155, -0.36.
  assert.ok(Math.abs(b.grasp.yaw - 0.06) < 0.05 && Math.abs(j.grasp.yaw - -0.42) < 0.05 && Math.abs(k.grasp.yaw - -0.88) < 0.01)
  assert.ok(Math.abs(b.yawBody - 0.085) < 0.04 && Math.abs(j.yawBody - -0.155) < 0.04 && Math.abs(k.yawBody - -0.36) < 0.04)
  assert.ok(P.track.arrival && P.track.arrival.error < 0.005, `arrival error ${P.track.arrival?.error}`)
})

test('Pak Arif fixture: rest before grip, fingers closed before lift, no penetration, held gap and IK ≤ 1 mm, exact return', () => {
  const P = run(scene.objects, scene.actions, scene.table)
  const a = audit(P, scene.objects, scene.table)
  assert.deepEqual(Object.keys(a), ['botol', 'jeruk', 'kotak'])
  for (const [id, r] of Object.entries(a)) {
    assert.ok(r.held > 20, `${id} held`)
    assert.equal(r.restBefore, 0, `${id} moved before the grip`)
    assert.equal(r.liftOpen, 0, `${id} lifted before the fingers closed`)
    assert.ok(r.pen >= 0, `${id} penetration ${r.pen}`)
    assert.ok(r.gap <= 0.001, `${id} held gap ${r.gap}`)
    assert.ok(r.ik <= 0.001, `${id} IK error ${r.ik}`)
    assert.ok(r.ret <= 0.001, `${id} return error ${r.ret}`)
    assert.ok(r.table >= 0, `${id} hand inside the table`)
  }
})

test('random access: forward, backward and a fresh bake give identical poses', () => {
  const P = run(scene.objects, scene.actions, scene.table), Q = run(scene.objects, scene.actions, scene.table)
  const frames = [0, 37, 71, 104, 199, 287, 320, 383]
  const fwd = frames.map(n => JSON.stringify(P.sample(n).pose))
  const back = [...frames].reverse().map(n => JSON.stringify(P.sample(n).pose)).reverse()
  const fresh = frames.map(n => JSON.stringify(Q.sample(n).pose))
  assert.deepEqual(back, fwd); assert.deepEqual(fresh, fwd)
  assert.deepEqual(Array.from(P.track.data), Array.from(Q.track.data))
})

test('locomotion cache: the part of the foot on the floor does not slide', () => {
  const t = bakeLocomotion(rig, { fps: 24, frames: 120, start: { position: [0, 0], heading: 0 }, walk: { to: [0, 1.44] } })
  const d = rig.dims, rot = (q: readonly number[], v: number[]) => { const [x, y, z, w] = q, [a, b, c] = v; const ix = w * a + y * c - z * b, iy = w * b + z * a - x * c, iz = w * c + x * b - y * a, iw = -x * a - y * b - z * c; return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x] }
  // Contact points of the simulated foot: the heel under the ankle and the toe joint the simulation pivots on.
  let worst = 0
  for (const s of ['L', 'R']) for (const [down, along] of [[d.ankleHeight, 0], [0.8 * d.ankleHeight, 0.64 * d.footLength]]) {
    let anchor: number[] | undefined, ticks = 0
    for (let n = 0; n < 120 * 5; n++) {
      const a = locomotionWorld(t, n / 5)[`ankle.${s}`], o = rot(a.q, [0, -down, along]), p = [a.p[0] + o[0], a.p[1] + o[1], a.p[2] + o[2]]
      if (p[1] < 0.001) { ticks++; if (ticks === 2) anchor = p; else if (anchor) worst = Math.max(worst, Math.hypot(p[0] - anchor[0], p[2] - anchor[2])) } else { ticks = 0; anchor = undefined }
    }
  }
  assert.ok(worst < 0.002, `a planted heel or toe drifted ${worst} m`)
})

test('variation (sizes and positions changed, same character, no engine edits) keeps every rule', () => {
  const v = variant('variation')
  const P = run(v.objects, v.actions, v.table)
  for (const [id, r] of Object.entries(audit(P, v.objects, v.table))) {
    assert.equal(r.restBefore, 0, id); assert.equal(r.liftOpen, 0, id); assert.ok(r.pen >= 0, `${id} ${r.pen}`)
    assert.ok(r.gap <= 0.001 && r.ik <= 0.001 && r.ret <= 0.001, `${id} ${JSON.stringify(r)}`)
  }
})

test('unreachable target: reported, measured, never moved, the open hand stops short', () => {
  const v = variant('unreachable')
  const P = run(v.objects, v.actions, v.table, v.stand)
  const d = P.diagnostics.find(x => x.code === 'UNREACHABLE_TARGET')
  assert.ok(d && d.target === 'kotak' && (d.observed ?? 0) > 1)
  const a = audit(P, v.objects, v.table)
  assert.equal(a.kotak.held, 0); assert.equal(a.kotak.ret, 0)
  assert.ok(a.kotak.pen >= 0.009, `hand comes within ${a.kotak.pen} m`)
  assert.equal(a.botol.held > 0 && a.jeruk.held > 0, true)
})

test('scene direction may not drive a joint the handling layer holds', () => {
  const P = run(scene.objects, scene.actions, scene.table)
  assert.doesNotThrow(() => P.sample(104, w => { w.head = { p: w.head.p, q: [0, 0, 0, 1] } }))
  assert.throws(() => P.sample(104, w => { w['wrist.L'] = { p: [0, 0, 0], q: [0, 0, 0, 1] } }), /handling layer drives/)
})

test('the default figure is unchanged unless articulated hands are asked for', () => {
  const fig = (r: ReturnType<typeof character>) => (r.style as any).figure
  const plain = character({ ...spec, hands: undefined, top: { ...spec.top, collar: undefined, buttons: undefined }, face: { ...spec.face, mouth: undefined } } as CharacterSpec)
  assert.equal(fig(plain).arms.hand, 'cartoon')
  assert.equal(fig(plain).arms.handSize, Math.max(0.045, plain.proportions.headRadius * 0.3))
  assert.equal(fig(plain).torso.collar, undefined); assert.equal(fig(plain).torso.buttons, undefined)
  assert.ok(Math.abs(fig(character(spec)).arms.handSize - 0.1428) < 0.001)
})
