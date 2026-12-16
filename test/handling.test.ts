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
const merge = (a: any, b: any): any => (b && typeof b === 'object' && !Array.isArray(b) ? Object.fromEntries([...new Set([...Object.keys(a ?? {}), ...Object.keys(b)])].map(k => [k, k in b ? merge(a?.[k], b[k]) : a[k]])) : b === undefined ? a : b)
const run = (objects: HandledObject[], actions: HandleAction[], table: Support, stand?: [number, number], r: Rig = rig) => handlingPerformance(r, { fps: 24, frames: 384, start: [0, 0], objects, actions, supports: [table], stand })
const serious = (P: ReturnType<typeof run>) => P.diagnostics.filter(d => d.severity !== 'info')

function audit(P: ReturnType<typeof run>, objects: HandledObject[], table: Support, fault?: 'release' | 'penetrate') {
  const out: Record<string, { pen: number; gap: number; ik: number; restBefore: number; liftOpen: number; ret: number; table: number; held: number; slide: number; ref?: number[] }> = {}
  let prevHeld = false
  for (let n = 0; n < 384; n++) {
    const s0 = P.sample(n), m = s0.metrics
    if (!m.object) continue
    const o = objects.find(x => x.id === m.object)!
    let s = s0
    if (fault && m.lift > 0.2) {
      // Deliberate faults the audit must catch: the object slips down out of the hand, or is pushed into the palm.
      const a = s0.props[o.id], w = s0.world['wrist.L'].p, to = [w[0] - a.p[0], w[1] - a.p[1], w[2] - a.p[2]], L = Math.hypot(to[0], to[1], to[2])
      const dlt = fault === 'release' ? [0, -0.006, 0] : to.map(x => (x / L) * 0.003)
      s = { ...s0, props: { ...s0.props, [o.id]: { p: [a.p[0] + dlt[0], a.p[1] + dlt[1], a.p[2] + dlt[2]] as [number, number, number], q: a.q } } }
    }
    const r = (out[o.id] ??= { pen: Infinity, gap: 0, ik: 0, restBefore: 0, liftOpen: 0, ret: 0, table: Infinity, held: 0, slide: 0 })
    const pts = handPoints(P.plan.hands.L, s.world['wrist.L'], s.hands.L)
    let near = Infinity
    for (const p of pts) { near = Math.min(near, sdfWorld(o.shape, s.props[o.id], p)); r.table = Math.min(r.table, supportDistance(table, p)) }
    r.pen = Math.min(r.pen, near)
    if (m.lift > 0) {
      r.held++; r.gap = Math.max(r.gap, near); r.ik = Math.max(r.ik, m.ikMiss); if (m.gripMin < 0.999) r.liftOpen++
      // The object's position in the wrist frame must not change while carried (no sliding in the hand).
      const w = s.world['wrist.L'], q = w.q, v = [s.props[o.id].p[0] - w.p[0], s.props[o.id].p[1] - w.p[1], s.props[o.id].p[2] - w.p[2]]
      const [x, y, z, ww] = [-q[0], -q[1], -q[2], q[3]], ix = ww * v[0] + y * v[2] - z * v[1], iy = ww * v[1] + z * v[0] - x * v[2], iz = ww * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2]
      const loc = [ix * ww + iw * -x + iy * -z - iz * -y, iy * ww + iw * -y + iz * -x - ix * -z, iz * ww + iw * -z + ix * -y - iy * -x]
      if (!r.ref) r.ref = loc; else r.slide = Math.max(r.slide, Math.hypot(loc[0] - r.ref[0], loc[1] - r.ref[1], loc[2] - r.ref[2]))
    }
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
  assert.deepEqual(serious(P), [])
  const [b, j, k] = P.plan.actions
  // V5 hand-tuned yaws: 0.06, -0.42, -0.88; body yaws 0.085, -0.155, -0.36.
  assert.ok(Math.abs(b.grasp.yaw - 0.06) < 0.05 && Math.abs(j.grasp.yaw - -0.42) < 0.05 && Math.abs(k.grasp.yaw - -0.88) < 0.01)
  assert.ok(Math.abs(b.yawBody - 0.085) < 0.04 && Math.abs(j.yawBody - -0.155) < 0.04)
  // The box: V5 turned the trunk -0.36 rad and its sleeve passed through the orange; the engine steps 21 cm to
  // the box first (then only a small turn is needed) — the reach is otherwise the same grasp.
  assert.ok(P.steps.some(st => st.action === 2) && Math.abs(k.yawBody) < 0.25)
  assert.ok(P.track.arrivals[0] && P.track.arrivals[0].error < 0.005, `arrival error ${P.track.arrivals[0]?.error}`)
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
    assert.ok(r.slide <= 0.0001, `${id} slid ${r.slide} m in the hand`)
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

test('target out of reach from the stand point: a corrective step, then a normal grasp', () => {
  const v = variant('unreachable')
  const P = run(v.objects, v.actions, v.table, v.stand)
  assert.ok(P.steps.some(st => st.action === 2), 'stepped before the box')
  const a = audit(P, v.objects, v.table)
  assert.ok(a.kotak.held > 10 && a.kotak.pen >= 0 && a.kotak.gap <= 0.001 && a.kotak.ret <= 0.001, JSON.stringify(a.kotak))
})

test('target out of reach even after stepping: reported, never moved, the hand stops short with a relaxed wrist', () => {
  const v = variant('unreachable-far')
  const P = run(v.objects, v.actions, v.table)
  const d = P.diagnostics.find(x => x.code === 'UNREACHABLE_TARGET')
  assert.ok(d && d.target === 'kotak' && (d.observed ?? 0) > 1)
  const a = audit(P, v.objects, v.table)
  assert.equal(a.kotak.held, 0); assert.equal(a.kotak.ret, 0)
  assert.ok(a.kotak.pen >= 0.01, `hand comes within ${a.kotak.pen} m`)
  let wrist = 0
  for (let n = 260; n < 384; n++) wrist = Math.max(wrist, P.sample(n).metrics.arms.L?.wristDeg ?? 0)
  assert.ok(wrist <= 41, `wrist bent ${wrist}°`)
})

test('negative: a slipping or a penetrating carried object is detected', () => {
  const P = run(scene.objects, scene.actions, scene.table)
  const slip = audit(P, scene.objects, scene.table, 'release'), push = audit(P, scene.objects, scene.table, 'penetrate')
  for (const id of ['botol', 'jeruk', 'kotak']) {
    assert.ok(slip[id].slide > 0.001, `${id}: slip not detected (slide ${slip[id].slide})`)
    assert.ok(push[id].pen < -0.001, `${id}: penetration not detected (${push[id].pen})`)
  }
})

for (const name of ['control', 'short', 'shortArm']) test(`V5.1 matrix "${name}" (only the character changes): hand gate passes`, () => {
  const patch = JSON.parse(fs.readFileSync(new URL(`../examples/handling/pak-arif/variants/matrix/${name}.json`, import.meta.url), 'utf8')).character
  const r = rigOf(merge(spec, patch))
  const P = run(scene.objects, scene.actions, scene.table, undefined, r)
  assert.ok(!P.diagnostics.some(d => d.code === 'UNREACHABLE_TARGET'))
  const a = (() => { const out: any = {}; for (let n = 0; n < 384; n++) { const s = P.sample(n), m = s.metrics; const pts = handPoints(P.plan.hands.L, s.world['wrist.L'], s.hands.L); for (const o of scene.objects) { const v = Math.min(...pts.map((q: any) => sdfWorld(o.shape, s.props[o.id], q))); const k = (out[o.id] ??= { pen: Infinity, gap: 0, ik: 0, ret: 0 }); k.pen = Math.min(k.pen, v); if (m.object === o.id) { if (m.lift > 0) { k.gap = Math.max(k.gap, v); k.ik = Math.max(k.ik, m.ikMiss) } k.ret = m.offset } } } return out })()
  for (const [id, k] of Object.entries<any>(a)) assert.ok(k.pen >= -0.00001 && k.gap <= 0.001 && k.ik <= 0.001 && k.ret <= 0.001, `${name}/${id} ${JSON.stringify(k)}`)
})

test('no way to take an object without the hand entering a neighbour: reported as blocked, not lifted, hand clear', () => {
  // A very large head (outside the supported range) leaves no clean path to the box past the orange.
  const r = rigOf(merge(spec, { proportions: { headRatio: 0.45 } }))
  const P = run(scene.objects, scene.actions, scene.table, undefined, r)
  const d = P.diagnostics.find(x => x.code === 'BLOCKED_APPROACH')
  assert.ok(d && d.target === 'kotak' && d.severity === 'warning', JSON.stringify(P.diagnostics))
  let held = 0, pen = Infinity, table = Infinity
  for (let n = 0; n < 384; n++) {
    const s = P.sample(n), pts = handPoints(P.plan.hands.L, s.world['wrist.L'], s.hands.L)
    if (s.metrics.object === 'kotak' && s.metrics.lift > 0) held++
    for (const o of scene.objects) pen = Math.min(pen, ...pts.map((q: any) => sdfWorld(o.shape, s.props[o.id], q)))
    table = Math.min(table, ...pts.map((q: any) => supportDistance(scene.table, q)))
  }
  assert.equal(held, 0)
  assert.ok(pen >= -0.00001 && table >= -0.00001, `hand ${pen} m into an object, ${table} m into the table`)
})

test('a table at shoulder height: reported, no reach, nothing lifted, hand clear of the table', () => {
  const r = rigOf(merge(spec, { proportions: { height: 1.1 } }))
  const P = run(scene.objects, scene.actions, scene.table, undefined, r)
  for (const id of ['botol', 'jeruk', 'kotak']) assert.ok(P.diagnostics.some(d => d.code === 'SUPPORT_TOO_HIGH' && d.target === id), JSON.stringify(P.diagnostics.map(d => d.code)))
  let held = 0, table = Infinity
  for (let n = 0; n < 384; n += 2) {
    const s = P.sample(n)
    if (s.metrics.lift > 0) held++
    table = Math.min(table, ...handPoints(P.plan.hands.L, s.world['wrist.L'], s.hands.L).map((q: any) => supportDistance(scene.table, q)))
  }
  assert.equal(held, 0)
  assert.ok(table >= 0, `hand ${table} m into the table`)
})

test('gestures and drinking with the right hand: shapes, no penetration, head clear', () => {
  const sc = JSON.parse(fs.readFileSync(new URL('../examples/handling/pak-arif-benchmark/scene.json', import.meta.url), 'utf8'))
  const P = handlingPerformance(rig, { fps: 24, frames: sc.frames, start: sc.start, walkAt: sc.walkAt, objects: sc.objects, actions: sc.actions, supports: [sc.table], looks: sc.looks })
  assert.deepEqual(serious(P as any), [])
  let fist = 0, open = 0, sip = 0, cupGap = 0, minR = Infinity
  for (let n = 290; n < 350; n++) { const c = P.sample(n).hands.R.curls[1][0]; fist = Math.max(fist, c); open = Math.max(open, c < 0.3 ? 1 : 0) }
  for (let n = 680; n < 804; n++) {
    const s = P.sample(n), m = s.metrics
    sip = Math.max(sip, m.sip)
    const pts = handPoints(P.plan.hands.R, s.world['wrist.R'], s.hands.R)
    const cup = sc.objects.find((o: any) => o.id === 'cangkir')
    const v = Math.min(...pts.map((q: any) => sdfWorld(cup.shape, s.props.cangkir, q)))
    minR = Math.min(minR, v)
    if (m.object === 'cangkir' && m.lift > 0) cupGap = Math.max(cupGap, v)
  }
  assert.ok(fist > 1.3 && open === 1, 'the fist closes and opens')
  assert.ok(sip > 0.9, 'the cup reaches the lips and tips')
  assert.ok(minR >= -0.00001 && cupGap <= 0.001, `right hand on the cup: min ${minR}, gap ${cupGap}`)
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
