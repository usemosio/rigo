// Upper-body performance layer (opt-in): object handling (take, present or drink, put back, release), arm
// gestures (wave, point, open palm, fist), gaze, posture and weight shift, on top of any base body pose (a
// world joint map), so it can follow Rigo's own sampler or a baked locomotion track.
//
// Everything specific to a scene (which objects, when, how they are presented, where to look) comes in as
// data. The grasp, reach, lean, clavicle, elbow, wrist, fingers and thumb are derived from the object's shape,
// size and transform, the actor's measurements and the approach direction. The handling sub-phase timing is
// the Pak Arif V5 reference's, as fractions of each action's duration, with ordering enforced: fingers close
// before anything lifts; the object is home before the fingers open.
import { type Anchor, type Q, type V3, add, addScaled, clamp, compose, cross, dist, dot, invert, len, lerp, lerp3, norm, qConj, qMul, qNorm, qRotate, qSlerp, qX, qY, scale, smooth, smoother, sub, transformPoint, wrap, yawOf } from './math.ts'
import { solveTwoBone } from './ik.ts'
import { sideSign } from './rig.ts'
import type { Diagnostic, Rig, Side } from './types.ts'
import { type HandModel, type HandPose, handModel, handPoseToChannels, handShape, handSurface, qEulerXYZ, relaxedHand, sleeveRadius } from './handmodel.ts'
import { type GraspFrame, type Shape, graspFrame, graspFrameQ, halfHeight, mixHand, sdfFn, sdfWorld, solveHand, wristFromFrame, wristTarget } from './grasp.ts'

export type World = Readonly<Record<string, Anchor>>
export type HandledObject = { readonly id: string; readonly shape: Shape; /** Centre of the solid at rest, world space. */ readonly rest: Anchor }
export type Support = { readonly id: string; /** Centre of the slab (e.g. a table top). */ readonly center: V3; readonly size: V3; readonly yaw?: number }
export type Presentation = { readonly pitch?: number; readonly yaw?: number; readonly roll?: number; /** Offset of the presentation point in the actor's frame (x to the actor's left, y up, z forward), metres. */ readonly offset?: V3 }
export type HandleAction = {
  readonly object: string
  readonly hand?: Side
  /** First and last frame (exclusive) of the whole take–present–return, on the score clock. */
  readonly start: number
  readonly end: number
  /** 'show' (default): lift and present. 'drink': bring the rim to the lips, sip, put back. */
  readonly use?: 'show' | 'drink'
  /** Keep the object upright while it is held (only its heading turns with the hand). */
  readonly level?: boolean
  /** Presentation turn of the object while shown (radians, world Euler YXZ about the object). */
  readonly present?: Presentation
  /** Handover (multi-actor scenes): where the object is when the action starts (default: its rest), e.g. in another actor's hand. */
  readonly from?: Anchor
  /** Where the object is left at the end (default: where it was taken from). With `give`, the handover point. */
  readonly to?: Anchor
  /** Give: the object is carried to `to` and held there upright until the fingers open (no presentation, no lowering). */
  readonly give?: boolean
  /** Receive: seconds the closed grip waits before lifting (the giver's fingers open meanwhile). */
  readonly pause?: number
  /** Height of the grip on the object relative to its centre (metres, + up). */
  readonly grip?: number
  /** Something the fingers must not close into while gripping (seconds → signed distance), e.g. the giver's hand in a handover. */
  readonly avoid?: (seconds: number) => ((p: V3) => number) | undefined
}
/** Slot time at which a receiving grip has closed and waits (`pause`) before the lift. */
export const RECEIVE_HOLD_U = 1.29
/** Real time (s, from the action's start) of slot time `u`, with a receive pause. */
export function actionTime(w: Warp, u: number, pause = 0): number { return realTime(w, u) + (pause > 0 && u > RECEIVE_HOLD_U ? pause : 0) }
/** Slot time of real time `dt` since the action's start, with a receive pause (the slot clock stops during it). */
export function actionSlot(w: Warp, dt: number, pause = 0): number {
  if (pause > 0) { const tg = realTime(w, RECEIVE_HOLD_U); if (dt > tg) dt = dt < tg + pause ? tg : dt - pause }
  return slotTime(w, dt)
}
export type GestureName = 'wave' | 'point' | 'palm' | 'fist'
export type GestureAction = {
  readonly gesture: GestureName
  readonly hand?: Side
  readonly start: number
  readonly end: number
  /** World point the gesture is aimed at (pointing target; the viewer for a wave or an open palm). */
  readonly target?: V3
  /** Waves or fist closings in the hold. */
  readonly cycles?: number
}
export type ArmAction = HandleAction | GestureAction
/** Scene gaze cue: look at a world point (e.g. the camera) for a while; eyes lead, the head follows. */
/** A gaze cue in frames. `track` (seconds → point) follows a moving target, e.g. another actor's head; `at` is used otherwise. */
export type LookCue = { readonly at: V3; readonly start: number; readonly end: number; readonly track?: (seconds: number) => V3 }
export type HandlingInput = {
  readonly fps: number
  readonly objects: readonly HandledObject[]
  readonly actions: readonly ArmAction[]
  readonly supports?: readonly Support[]
  readonly looks?: readonly LookCue[]
  /** Actor heading (world yaw) while handling; default: from the base pose's pelvis. */
  readonly heading?: number
  /** Per handle action (same order as the handle actions): extra seconds before the reach starts (a corrective step). */
  readonly delays?: readonly number[]
}

export const isGesture = (a: ArmAction): a is GestureAction => 'gesture' in a

type ActionPlan = HandleAction & {
  readonly hand: Side
  readonly t0: number; readonly t1: number; readonly k: number
  /** Real durations (s) of the reach (slot 0–1.32), the lift-present-return (1.32–3.65) and the release-retract (3.65–4.5). */
  readonly warp: Warp
  readonly obj: HandledObject
  readonly grasp: GraspFrame
  readonly lean: number
  readonly yawBody: number
  readonly arcUp: number
  readonly arcBack: number
  /** Arc height on the way back (may differ from the reach's). */
  readonly arcUpOut: number
  /** On the way back, how much the hand also draws back towards the body as it leaves along the palm normal (0: straight out). */
  readonly exitBack: number
  /** Distance the hand comes in along the palm normal at the end of the reach (pre-grasp), metres. */
  readonly pre: number
  /** 0: elbow down and out (default); 1: elbow raised and out, the forearm comes down onto the object. */
  readonly poleUp: number
  /** Unreachable fallback: how far short of the object the hand stops (metres, towards the shoulder). */
  readonly shortfall: number
  readonly reachable: boolean
  readonly predictedMiss: number
  /** Index of the run of back-to-back handle actions this action belongs to (shared ready pose). */
  readonly group: number
}
type GesturePlan = GestureAction & { readonly hand: Side; readonly t0: number; readonly t1: number }
export type HandlingPlan = {
  readonly rig: Rig
  readonly fps: number
  readonly objects: readonly HandledObject[]
  readonly supports: readonly Support[]
  /** Handle actions, in time order. */
  readonly actions: readonly ActionPlan[]
  readonly gestures: readonly GesturePlan[]
  readonly looks: readonly LookCue[]
  readonly groups: readonly { readonly hand: Side; readonly t0: number; readonly t1: number }[]
  readonly hands: Readonly<Record<Side, HandModel>>
  readonly handlingHands: readonly Side[]
  readonly diagnostics: readonly Diagnostic[]
  readonly sizeScale: number
}

export type HandlingFrame = {
  readonly world: Record<string, Anchor>
  readonly props: Record<string, Anchor>
  readonly face: Record<string, number>
  readonly gaze?: V3
  readonly hands: Readonly<Record<Side, HandPose>>
  readonly metrics: HandlingMetrics
  /** Which layer wrote each joint in this frame. */
  readonly owners: Readonly<Record<string, 'base' | 'handling'>>
}
export type HandlingMetrics = {
  readonly frame: number
  readonly action: number
  readonly object?: string
  readonly hand?: Side
  readonly contact: number
  readonly grip: number
  readonly gripMin: number
  readonly lift: number
  /** IK miss (metres) between the requested wrist target and the reached wrist. */
  readonly ikMiss: number
  /** Distance of the handled object's centre from its rest position (metres). */
  readonly offset: number
  /** Angle between the forearm axis and the palm's long axis (degrees), handling hand. */
  readonly wristDeg: number
  readonly reachable: boolean
  /** Attentive lean envelope 0..1 of the active action. */
  readonly lean: number
  /** Drinking: 0..1 while the rim is at the lips. */
  readonly sip: number
  /** Active gestures per hand with their envelope. */
  readonly gesture: Readonly<Partial<Record<Side, { name: GestureName; weight: number }>>>
  /** Per hand: largest wrist bend (deg) and the IK miss, for every arm the layer drives. */
  /** Per arm: wrist bend (deg), IK miss (m), weight of the upper-body layer, and how far (m) the planned hand
   *  went inside the clearance margin before the surface reflex corrected it (planning keeps this ≤ 0). */
  readonly arms: Readonly<Partial<Record<Side, { wristDeg: number; ikMiss: number; weight: number; reflex: number }>>>
}

// --------------------------------------------------------------------------- timing
const GATE = (u: number, a: number, b: number, c: number, d: number) => smoother((u - a) / (b - a)) - smoother((u - c) / (d - c))
const SM = (u: number, a: number, b: number) => smooth((u - a) / (b - a))
/** Reference slot length (seconds) the sub-phase marks below are expressed in. */
const SLOT = 4.5
const PHASE = { contact: [0.02, 0.93, 4.0, 4.5], grip: [0.93, 1.26, 3.7, 3.99], lift: [1.32, 2.23, 2.82, 3.65], show: [1.69, 2.26, 2.6, 3.45], roll: [1.96, 2.52, 2.65, 3.17], wrist: [0.056, 0.738, 4.17, 4.5], open: [0.04, 0.82, 4.05, 4.49] } as const
/** Unreachable: reach out, hold briefly, withdraw early. */
const ATTEMPT = { contact: [0.02, 0.93, 1.55, 2.45] } as const
const FINGER_DELAY = { close: 0.021, release: 0.019 }
const SEG = [1.32, 2.33, 0.85] as const
/** Slot segments of the time warp: reach, rise to the presentation, hold, lower, return (sum = SLOT). */
const SEGS = [1.32, 0.94, 0.34, 1.05, 0.85] as const
/** Real durations of the warp's segments (seconds). */
export type Warp = readonly number[]
/** Actions longer than this hold the object longer instead of moving slower. */
const HOLD_FROM = 6
/**
 * Real durations of the sub-phase blocks. Up to 6 s a short action loses presentation time first and a longer one
 * scales evenly (the V5.1 timing). Beyond 6 s the reach, the rise, the lowering and the return keep the pace of a
 * 6 s action and the presentation hold takes the rest, so "hold it for 9 s" reads as a hold, not slow motion.
 */
export function warpFor(duration: number): Warp {
  let w: [number, number, number]
  if (duration > HOLD_FROM) { const k = HOLD_FROM / SLOT, fixed = (SEGS[0] + SEGS[1] + SEGS[3] + SEGS[4]) * k; return [SEGS[0] * k, SEGS[1] * k, duration - fixed, SEGS[3] * k, SEGS[4] * k] }
  if (duration >= SLOT) { const k = duration / SLOT; w = [SEG[0] * k, SEG[1] * k, SEG[2] * k] }
  else { const e = clamp((duration - 0.5 * SEG[1]) / (SEG[0] + SEG[2]), duration / SLOT, 1); w = [SEG[0] * e, duration - (SEG[0] + SEG[2]) * e, SEG[2] * e] }
  return w
}
/** Slot time (the reference 4.5 s scale) of real time `dt` since the action started, and back. */
export function slotTime(w: Warp, dt: number): number {
  if (w.length === 3) { // the V5.1 three-block warp, unchanged
    if (dt < 0) return dt * (SEG[0] / w[0])
    if (dt < w[0]) return (dt / w[0]) * SEG[0]
    if (dt < w[0] + w[1]) return SEG[0] + ((dt - w[0]) / w[1]) * SEG[1]
    return SEG[0] + SEG[1] + ((dt - w[0] - w[1]) / w[2]) * SEG[2]
  }
  if (dt < 0) return dt * (SEGS[0] / w[0])
  let acc = 0, slot = 0
  for (let i = 0; i < SEGS.length; i++) { if (dt < acc + w[i] || i === SEGS.length - 1) return slot + ((dt - acc) / w[i]) * SEGS[i]; acc += w[i]; slot += SEGS[i] }
  return slot
}
export function realTime(w: Warp, u: number): number {
  if (w.length === 3) {
    if (u < 0) return u * (w[0] / SEG[0])
    if (u < SEG[0]) return (u / SEG[0]) * w[0]
    if (u < SEG[0] + SEG[1]) return w[0] + ((u - SEG[0]) / SEG[1]) * w[1]
    return w[0] + w[1] + ((u - SEG[0] - SEG[1]) / SEG[2]) * w[2]
  }
  if (u < 0) return u * (w[0] / SEGS[0])
  let acc = 0, slot = 0
  for (let i = 0; i < SEGS.length; i++) { if (u < slot + SEGS[i] || i === SEGS.length - 1) return acc + ((u - slot) / SEGS[i]) * w[i]; acc += w[i]; slot += SEGS[i] }
  return acc
}

export function phases(u: number, reachable = true) {
  const g = (p: readonly number[]) => GATE(u, p[0], p[1], p[2], p[3])
  const on = reachable ? 1 : 0
  const contact = reachable ? g(PHASE.contact) : g(ATTEMPT.contact)
  return {
    contact, grip: on * g(PHASE.grip), lift: on * g(PHASE.lift), show: on * g(PHASE.show), roll: on * g(PHASE.roll), wrist: reachable ? g(PHASE.wrist) : 0,
    open: reachable ? g(PHASE.open) : GATE(u, 0.04, 0.82, 1.6, 2.4),
    // Thumb opposition: swings over as the hand opens on the way in, back alongside the palm on the way out.
    oppose: reachable ? GATE(u, 0.1, 0.8, 4.05, 4.5) : 0,
    lean: reachable ? GATE(u, -0.05, 0.86, 1.32, 2.32) + GATE(u, 2.73, 3.64, 4.02, 4.5) : GATE(u, -0.05, 0.86, 1.4, 2.3),
    finger: (i: number) => on * (SM(u - FINGER_DELAY.close * i, 0.93, 1.23) - SM(u - FINGER_DELAY.release * i, 3.7, 3.93)),
  }
}

// --------------------------------------------------------------------------- helpers
const qFromTo = (a: V3, b: V3): Q => {
  const d = dot(a, b)
  if (d < -0.999999) { const ax = norm(Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0])); return [ax[0], ax[1], ax[2], 0] }
  const c = cross(a, b); return qNorm([c[0], c[1], c[2], 1 + d])
}
const qEulerYXZ = (x: number, y: number, z: number): Q => qMul(qMul(qY(y), [Math.sin(x / 2), 0, 0, Math.cos(x / 2)]), [0, 0, Math.sin(z / 2), Math.cos(z / 2)])
const inHeading = (h: number, v: V3): V3 => qRotate(qY(h), v)
const headingOf = (w: World): number => yawOf(qRotate(w.pelvis.q, [0, 0, 1]))
/** Wrist orientation from where the fingers point and where the palm faces (hand frame: fingers −Y, palm −s·X). */
function wristFrom(fingers: V3, palm: V3, s: number): Q {
  const y = scale(norm(fingers), -1)
  let x = sub(scale(palm, -s), scale(y, dot(scale(palm, -s), y)))
  if (len(x) < 1e-6) x = cross(y, [0, 0, 1])
  const xn = norm(x), z = cross(xn, y)
  // Rotation matrix with columns x, y, z → quaternion.
  const m00 = xn[0], m01 = y[0], m02 = z[0], m10 = xn[1], m11 = y[1], m12 = z[1], m20 = xn[2], m21 = y[2], m22 = z[2]
  const tr = m00 + m11 + m22
  let q: Q
  if (tr > 0) { const S = Math.sqrt(tr + 1) * 2; q = [(m21 - m12) / S, (m02 - m20) / S, (m10 - m01) / S, 0.25 * S] }
  else if (m00 > m11 && m00 > m22) { const S = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [0.25 * S, (m01 + m10) / S, (m02 + m20) / S, (m21 - m12) / S] }
  else if (m11 > m22) { const S = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(m01 + m10) / S, 0.25 * S, (m12 + m21) / S, (m02 - m20) / S] }
  else { const S = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(m02 + m20) / S, (m12 + m21) / S, 0.25 * S, (m10 - m01) / S] }
  return qNorm(q)
}
const bezier = (p0: V3, p1: V3, p2: V3, p3: V3, t: number): V3 => {
  const a = (1 - t) ** 3, b = 3 * (1 - t) ** 2 * t, c = 3 * (1 - t) * t * t, d = t ** 3
  return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1], a * p0[2] + b * p1[2] + c * p2[2] + d * p3[2]]
}
/** Smallest elbow lift (swivel about the shoulder→wrist axis, up/out) that keeps the sleeve 3 mm clear of objects and supports. */
function swivelClear(plan: HandlingPlan, world: Record<string, Anchor>, props: Record<string, Anchor>, side: Side, A: V3, E0: V3, B: V3): V3 {
  if (!plan.objects.length && !plan.supports.length) return E0
  const d = plan.rig.dims, margin = 0.003
  const axis = norm(sub(B, A))
  const rot = (phi: number): V3 => { const v = sub(E0, A); const c = Math.cos(phi), s = Math.sin(phi); const k = axis; const kv = cross(k, v), kd = dot(k, v); return add(A, add(add(scale(v, c), scale(kv, s)), scale(k, kd * (1 - c)))) }
  // Only what could touch the arm: objects within reach of the shoulder, supports as given.
  const reachR = d.upperArm + d.forearm + 0.15
  const nearF = [...plan.objects.filter(o => dist((props[o.id] ?? o.rest).p, A) < reachR).map(o => sdfFn(o.shape, props[o.id] ?? o.rest)), ...plan.supports.map(supportFn)]
  const clearance = (E: V3) => {
    const w = { ...world, [`shoulder.${side}`]: { p: A, q: world[`shoulder.${side}`].q }, [`elbow.${side}`]: { p: E, q: world[`elbow.${side}`].q }, [`wrist.${side}`]: { p: B, q: world[`wrist.${side}`].q } }
    let m = Infinity
    const pts = armPoints(w, side, d)
    for (const f of nearF) for (const q of pts) m = Math.min(m, f(q))
    return m
  }
  const c0 = clearance(E0)
  if (c0 >= margin) return E0
  // Prefer the side that lifts the elbow; try the other side if that does not clear; keep the smallest turn.
  const up = rot(0.1)[1] >= rot(-0.1)[1] ? 1 : -1
  const solve = (sign: number) => {
    const steps = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9]
    let prev = 0
    for (const s of steps) {
      if (clearance(rot(sign * s)) >= margin) { let lo = prev, hi = s; for (let i = 0; i < 10; i++) { const mid = (lo + hi) / 2; if (clearance(rot(sign * mid)) >= margin) hi = mid; else lo = mid } return hi }
      prev = s
    }
    return Infinity
  }
  // Always the lifting side: switching to the other side when lifting falls short makes the elbow jump
  // across in one frame. If nothing clears, the lift that comes closest (the audit reports what is left).
  const a = solve(up)
  if (a < Infinity) return rot(up * a)
  let best = 0, bestC = c0
  for (let k = 1; k <= 12; k++) { const phi = (0.9 * k) / 12, cl = clearance(rot(up * phi)); if (cl > bestC + 1e-4) { bestC = cl; best = phi } }
  return rot(up * best)
}

/**
 * Keeps an arm out of the trunk: if the hand or the forearm sleeve would be inside an elliptic trunk around
 * the spine (radius from the actor's torso), the arm swings out about the shoulder by the smallest angle that
 * clears it. Returns the new elbow and wrist, or undefined when nothing is needed.
 */
/** Approximate signed distance (metres, < 0 inside) from a point with radius r to the trunk around the spine. */
export function trunkDistance(d: Rig['dims'], world: Readonly<Record<string, Anchor>>, p: V3, r = 0): number {
  const pel = world.pelvis?.p, top = world.neck?.p
  if (!pel || !top) return Infinity
  const axis = norm(sub(top, pel)), H = len(sub(top, pel))
  const fwdT = norm(qRotate(world.chest?.q ?? world.pelvis.q, [0, 0, 1])), lat = norm(cross(axis, fwdT))
  const rx = d.torsoDepth ?? 0.15, rz = rx * 0.88
  const v = sub(p, pel), h = dot(v, axis)
  if (h < 0.15 * H || h > 0.95 * H) return Infinity
  const x = dot(v, lat), z = dot(v, fwdT), e = Math.hypot(x / rx, z / rz)
  return (e - 1) * Math.min(rx, rz) - r
}

/**
 * Where the hand is between the ready pose (u = 1) and the resting hand (u = 0). Straight, unless that line would pass
 * through a support beside the body (a crate at the hip): then the hand goes over its edge to a point above the
 * resting hand and comes down outside it. The detour fades in with how close the straight line comes to the support,
 * and only when the resting hand is outside the support's footprint, so the path never switches abruptly.
 */
function homePath(supports: readonly Support[], rest: V3, ready: V3, u: number, hand: number): V3 {
  const direct = lerp3(rest, ready, u)
  let k = 0, top = -Infinity
  for (const sp of supports) {
    const f = supportFn(sp)
    let minD = Infinity
    for (let i = 0; i <= 12; i++) minD = Math.min(minD, f(lerp3(rest, ready, i / 12)))
    // Horizontal distance from the resting wrist to the support's footprint (positive outside).
    const yaw = sp.yaw ?? 0, dx = rest[0] - sp.center[0], dz = rest[2] - sp.center[2]
    const lx = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) - sp.size[0] / 2, lz = Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) - sp.size[2] / 2
    const out = Math.max(lx, lz) > 0 ? Math.hypot(Math.max(0, lx), Math.max(0, lz)) : Math.max(lx, lz)
    const kk = (1 - smoother((minD - 1.1 * hand) / (0.7 * hand))) * smoother((out + 0.005) / 0.03)
    if (kk > k) { k = kk; top = sp.center[1] + sp.size[1] / 2 }
  }
  if (k <= 0) return direct
  const W: V3 = [rest[0], Math.max(rest[1], top + 1.15 * hand), rest[2]]
  const via = u > 0.45 ? lerp3(W, ready, (u - 0.45) / 0.55) : lerp3(rest, W, u / 0.45)
  return lerp3(direct, via, k)
}
/** Is a resting wrist close to a support or an object (so the surface reflex may have to hold the hand clear)? */
function restNearSurface(plan: { supports: readonly Support[]; objects: readonly { id: string; rest: Anchor }[] }, wrist: V3, props: Readonly<Record<string, Anchor>>): boolean {
  for (const sp of plan.supports) if (supportFn(sp)(wrist) < 0.2) return true
  for (const o of plan.objects) if (dist((props[o.id] ?? o.rest).p, wrist) < 0.2) return true
  return false
}
function torsoClear(d: Rig['dims'], world: Record<string, Anchor>, side: Side, A: V3, E: V3, B: V3, wq: Q, handLen: number, weight = 1): { E: V3; B: V3; wq: Q } | undefined {
  const pel = world.pelvis?.p, top = world.neck?.p
  if (!pel || !top) return undefined
  const axis = norm(sub(top, pel)), H = len(sub(top, pel))
  const fwdT = norm(qRotate(world.chest?.q ?? world.pelvis.q, [0, 0, 1])), lat = norm(cross(axis, fwdT))
  const rx = d.torsoDepth ?? 0.15, rz = rx * 0.88, sleeve = sleeveRadius(d)
  const inside = (Ev: V3, Bv: V3, q: Q) => {
    let worst = -Infinity
    const probe = (p: V3, r: number) => {
      const v = sub(p, pel), h = dot(v, axis)
      if (h < 0.15 * H || h > 0.95 * H) return
      const x = dot(v, lat), z = dot(v, fwdT), e = Math.hypot(x / (rx + r), z / (rz + r))
      worst = Math.max(worst, 1 - e)
    }
    for (const f of [0.35, 0.65, 0.95]) probe(lerp3(Ev, Bv, f), sleeve.at(0.55 + 0.45 * f))
    probe(add(Bv, qRotate(q, [0, -0.32 * handLen, 0])), 0.16 * handLen)
    return worst
  }
  if (inside(E, B, wq) <= 0) return undefined
  const s = sideSign(side), out = scale(lat, s), rotAxis = norm(cross(axis, out))
  const swing = (phi: number) => { const qq = qAxisAngleL(rotAxis, phi * -1); return { E: add(A, qRotate(qq, sub(E, A))), B: add(A, qRotate(qq, sub(B, A))), wq: qNorm(qMul(qq, wq)) } }
  // Pick the swing direction that moves the hand outwards.
  const sign = dot(sub(swing(0.1).B, B), out) >= 0 ? 1 : -1
  let lo = 0, hi = 0.6
  if (inside(swing(sign * hi).E, swing(sign * hi).B, swing(sign * hi).wq) > 0) return swing(sign * hi * weight)
  for (let i = 0; i < 10; i++) { const mid = (lo + hi) / 2, r = swing(sign * mid); if (inside(r.E, r.B, r.wq) > 0) lo = mid; else hi = mid }
  // `weight` fades the correction out as the hand takes over towards an object (no jump at the hand-over).
  return swing(sign * hi * weight)
}
const qAxisAngleL = (axis: V3, a: number): Q => { const n = norm(axis), s2 = Math.sin(a / 2); return [n[0] * s2, n[1] * s2, n[2] * s2, Math.cos(a / 2)] }

/** Lift clear first, then carry: the height leads the horizontal travel (and trails it on the way back). */
function liftPath(rest: V3, at: V3, lf: number, bump: number): V3 {
  const up = smoother(lf / 0.6), across = smoother((lf - 0.25) / 0.75)
  return [lerp(rest[0], at[0], across), lerp(rest[1], at[1], up) + bump * Math.sin(lf * Math.PI), lerp(rest[2], at[2], across)]
}
const UPPER = ['spine', 'chest', 'neck', 'head', 'shoulder.L', 'shoulder.R', 'elbow.L', 'elbow.R', 'wrist.L', 'wrist.R'] as const
const LEAN_BASE = 0.129, LEAN_MAX = 0.3
export const LEAN_LIMITS = { base: LEAN_BASE, max: LEAN_MAX } as const
const IK_TOL = 0.00002
const PLAN: PoseOptions = { planning: true }

// --------------------------------------------------------------------------- plan
export function planHandling(rig: Rig, input: HandlingInput, base: (frame: number) => World): HandlingPlan {
  const d = rig.dims, fps = input.fps
  const sizeScale = (d.upperArm + d.forearm) / 0.4716
  const objects = new Map(input.objects.map(o => [o.id, o]))
  const diags: Diagnostic[] = []
  const hands = { L: handModel(d, 'L'), R: handModel(d, 'R') }
  const gestures: GesturePlan[] = input.actions.filter(isGesture).map(g => ({ ...g, hand: g.hand ?? 'R', t0: g.start / fps, t1: g.end / fps })).sort((a, b) => a.t0 - b.t0)
  const handleIn = input.actions.filter((a): a is HandleAction => !isGesture(a)).sort((a, b) => a.start - b.start)
  // Runs of back-to-back handle actions on one hand share one ready pose (V5: one run for the whole film).
  const groups: { hand: Side; t0: number; t1: number }[] = []
  const groupOf: number[] = []
  handleIn.forEach((a, ix) => {
    const hand = a.hand ?? 'L', t0 = a.start / fps + (input.delays?.[ix] ?? 0), t1 = a.end / fps
    const g = groups.findIndex(x => x.hand === hand && Math.abs(x.t1 - t0) < 0.3 && !gestures.some(ge => ge.hand === hand && ge.t0 < t0 && ge.t1 > x.t1 - 0.3))
    if (g >= 0) { groups[g].t1 = t1; groupOf.push(g) } else { groups.push({ hand, t0, t1 }); groupOf.push(groups.length - 1) }
  })
  const actions: ActionPlan[] = []
  const planOf = (acts: ActionPlan[], hand: Side): HandlingPlan => ({ rig, fps, objects: input.objects, supports: input.supports ?? [], actions: acts, gestures: [], looks: [], groups, hands, handlingHands: [hand], diagnostics: [], sizeScale })
  handleIn.forEach((a, ix) => {
    const obj = objects.get(a.object)
    if (!obj) { diags.push({ code: 'UNKNOWN_PROP', actor: rig.id, frame: a.start, target: a.object, severity: 'error', suggestion: `Handle action names object "${a.object}" which is not in the handling objects.` }); return }
    const hand: Side = a.hand ?? 'L'
    const prev = actions.filter(x => x.hand === hand).at(-1)
    if (prev && a.start < prev.end) diags.push({ code: 'OVERLAPPING_ACTIONS', actor: rig.id, frame: a.start, target: a.object, severity: 'error', suggestion: `Hand ${hand} is still busy with "${prev.object}" until frame ${prev.end}.` })
    const delay = input.delays?.[ix] ?? 0, pause = a.pause ?? 0
    const t0 = a.start / fps + delay, t1 = a.end / fps, k = (t1 - t0 - pause) / SLOT, warp = warpFor(t1 - t0 - pause)
    const RT = (u: number) => actionTime(warp, u, pause)
    const restA = a.from ?? obj.rest
    if (k < 0.55) diags.push({ code: 'ACTION_TOO_SHORT', actor: rig.id, frame: a.start, target: a.object, observed: +(t1 - t0).toFixed(2), unit: 's', severity: 'warning', suggestion: 'Less than 2.5 s for a take, present and return; motion will be hurried.' })
    const w = base(Math.round((t0 + RT(1.0)) * fps))
    const h = input.heading ?? headingOf(w)
    const sh = w[`shoulder.${hand}`].p, s = sideSign(hand)
    const objYaw = yawOf(qRotate(restA.q, [0, 0, 1]))
    const approach = yawOf(sub(restA.p, sh))
    const gripAt = (gf: GraspFrame): GraspFrame => a.grip ? { ...gf, wristOffset: [gf.wristOffset[0], gf.wristOffset[1] + a.grip, gf.wristOffset[2]] } : gf
    const grasp = gripAt(graspFrame(obj.shape, objYaw, approach, hands[hand]))
    const rel = wrap(approach - h)
    const yawBody = clamp(0.5 * rel - s * 0.1, -0.5, 0.5)
    const draft: ActionPlan = { ...a, hand, t0, t1, k, warp, obj, grasp, lean: LEAN_BASE, yawBody, arcUp: 0.08 * sizeScale, arcBack: -0.041 * sizeScale, arcUpOut: 0.08 * sizeScale, exitBack: 0, pre: 0.035 * sizeScale, poleUp: 0, shortfall: 0, reachable: true, predictedMiss: 0, group: groupOf[ix] }
    // Lean only as much as the reach needs (never less than the attentive base lean).
    const missAt = (lean: number) => {
      const p = { ...draft, lean }
      let worst = 0
      // Every few frames of the contact, carry and return (breathing and posture move the shoulder).
      for (let u = 0.93; u <= 4.0; u += 0.055) {
        const fr = (t0 + RT(u)) * fps
        const r = poseHandlingWith(planOf([...actions, p], hand), base(fr), fr, PLAN)
        worst = Math.max(worst, r.metrics.ikMiss)
      }
      return worst
    }
    let lean = LEAN_BASE, miss = missAt(lean)
    if (miss > IK_TOL) {
      let lo = LEAN_BASE, hi = LEAN_MAX
      if (missAt(hi) <= IK_TOL) { for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; if (missAt(mid) <= IK_TOL) hi = mid; else lo = mid } lean = Math.min(LEAN_MAX, hi + 0.01); miss = missAt(lean) } else { lean = LEAN_BASE + 0.06; miss = missAt(LEAN_MAX) }
    }
    // A support at or above shoulder height (a very short actor at a tall table): no natural reach exists
    // over its edge. Reported; the actor looks at the object and keeps the hand at its side.
    const top = Math.max(-Infinity, ...(input.supports ?? []).map(sp => sp.center[1] + sp.size[1] / 2))
    if (sh[1] < top + 0.04 * sizeScale) {
      diags.push({ code: 'SUPPORT_TOO_HIGH', actor: rig.id, frame: a.start, target: a.object, observed: +((sh[1] - top) * 1000).toFixed(0), unit: 'mm', severity: 'warning', suggestion: `The ${hand} shoulder is ${((sh[1] - top) * 1000).toFixed(0)} mm from the top of the support; reaching over its edge is not supported. The actor looks at "${a.object}" and does not reach; the object is not moved. Use a lower support or a taller actor.` })
      actions.push({ ...draft, reachable: false, shortfall: Infinity, lean: LEAN_BASE, predictedMiss: miss })
      return
    }
    const reachable = miss <= IK_TOL
    if (!reachable) diags.push({ code: 'UNREACHABLE_TARGET', actor: rig.id, frame: a.start, target: a.object, observed: +(miss * 1000).toFixed(1), limit: 0.02, unit: 'mm', severity: 'warning', suggestion: `"${a.object}" is ${(miss * 1000).toFixed(0)} mm beyond the ${hand} hand even leaning ${LEAN_MAX.toFixed(2)} rad from where the actor stands. The actor reaches towards it only as far as the hand stays clear of everything (not at all if no reach is clear), with a relaxed wrist, and withdraws; the object is not moved. Move the actor or the object closer (handlingPerformance steps closer on its own when the floor allows).` })
    let plan: ActionPlan = { ...draft, lean, reachable, predictedMiss: miss }
    if (!reachable) {
      // Measured fallback: the open hand reaches towards the object and stops 10 mm short of its surface.
      let clear = -Infinity
      for (let sf = 0; sf <= 0.3; sf += 0.005) {
        const p = { ...plan, shortfall: sf * sizeScale }
        clear = Infinity
        for (const u of [0.3, 0.5, 0.7, 0.85, 0.93, 1.2, 1.5]) {
          const fr = (t0 + RT(u)) * fps
          const r = poseHandlingWith(planOf([...actions, p], hand), base(fr), fr, PLAN)
          const pts = handPoints(hands[hand], r.world[`wrist.${hand}`], r.hands[hand], true)
          const f = sdfFn(obj.shape, restA)
          for (const q of pts) clear = Math.min(clear, f(q))
          // Neighbours and the support must stay clear too (no margin: only the target gets the 12 mm).
          for (const o of input.objects) if (o.id !== a.object) { const g = sdfFn(o.shape, r.props[o.id]); for (const q of pts) clear = Math.min(clear, g(q) + 0.012) }
          for (const sp of input.supports ?? []) for (const q of pts) clear = Math.min(clear, supportDistance(sp, q) + 0.012)
        }
        plan = p
        if (clear >= 0.012) break
      }
      // No reach towards it stays clear of everything: the hand stays at the actor's side.
      if (clear < 0) plan = { ...plan, shortfall: Infinity }
    }
    // Approach and carry: the first candidate (in order of preference) along which the open hand and the
    // sleeve clear the neighbouring objects (8 mm hand, 5 mm sleeve), the hand clears the support by 5 mm, and
    // nothing enters the target before the palm touches it. Candidates vary the grasp side, the elbow height,
    // the arc and the final pre-grasp distance.
    const sides: GraspFrame[] = []
    for (const bias of [0.31, 0.0, 0.62, -0.3, 0.95]) { const gf = gripAt(graspFrame(obj.shape, objYaw, approach, hands[hand], bias)); if (!sides.some(x => Math.abs(wrap(x.yaw - gf.yaw)) < 0.05)) sides.push(gf) }
    const arcs: [number, number, number][] = []
    for (const up of [0.08, 0.124, 0.18, 0.24]) for (const back of [-0.041, 0.043]) for (const pre of [0.035, 0.055]) arcs.push([up * sizeScale, back * sizeScale, pre * sizeScale])
    const us = reachable
      ? [...Array.from({ length: 14 }, (_, i) => 0.05 + i * 0.063), ...Array.from({ length: 8 }, (_, i) => 1.3 + i * 0.3), ...Array.from({ length: 10 }, (_, i) => 3.99 + i * 0.05)]
      : Array.from({ length: 30 }, (_, i) => 0.05 + i * 0.08)
    const score = (p: ActionPlan, bound = -Infinity) => {
      let other = Infinity, self = Infinity, surface = Infinity, sleeve = Infinity, handSurf = Infinity
      for (const u of us) {
        // Stop as soon as this candidate cannot beat the best one so far.
        if (Math.min(other - 0.008, self - (reachable ? 0 : 0.01), surface - 0.005, sleeve - 0.005) < bound) break
        const fr = (t0 + RT(u)) * fps
        const r = poseHandlingWith(planOf([...actions, p], hand), base(fr), fr, PLAN)
        const touching = reachable && u > 0.9 && u < 4.02
        const pts = handPoints(hands[hand], r.world[`wrist.${hand}`], r.hands[hand], true)
        const arm = armPoints(r.world, hand, d)
        for (const o of input.objects) {
          const f = sdfFn(o.shape, r.props[o.id])
          for (const q of pts) { const v = f(q); if (o.id === a.object) { if (!touching) self = Math.min(self, v) } else other = Math.min(other, v) }
          for (const q of arm) sleeve = Math.min(sleeve, f(q))
        }
        for (const sp of input.supports ?? []) { for (const q of pts) { const v = supportDistance(sp, q); surface = Math.min(surface, v); handSurf = Math.min(handSurf, v) } for (const q of arm) surface = Math.min(surface, supportDistance(sp, q) + 0.003) }
        // The forearm and the hand must not cross through the trunk to get there.
        const E = r.world[`elbow.${hand}`].p, B = r.world[`wrist.${hand}`].p, sr = sleeveRadius(d)
        for (const f of [0.35, 0.65, 0.95]) sleeve = Math.min(sleeve, trunkDistance(d, r.world, lerp3(E, B, f), sr.at(0.55 + 0.45 * f)) + 0.005)
      }
      lastRaw = Math.min(other, self - (reachable ? 0 : 0.01), surface, sleeve)
      lastHand = Math.min(other, handSurf)
      return Math.min(other - 0.008, self - (reachable ? 0 : 0.01), surface - 0.005, sleeve - 0.005)
    }
    let lastRaw = 0, bestRaw = -Infinity, lastHand = 0, bestHand = -Infinity
    let chosen: ActionPlan | undefined, bestScore = -Infinity, bestPlan = plan
    const sideOk = (gf: GraspFrame) => {
      if (Math.abs(wrap(gf.yaw - draft.grasp.yaw)) < 1e-6) return true
      const p = { ...plan, grasp: gf }
      for (const u of [1.0, 1.3, 2.4, 3.66]) {
        const fr = (t0 + RT(u)) * fps, r = poseHandlingWith(planOf([...actions, p], hand), base(fr), fr, PLAN)
        if (r.metrics.ikMiss > IK_TOL || r.metrics.wristDeg > 50) return false
      }
      return true
    }
    // Another grasp side only if the natural one cannot avoid touching something (margins are preferences).
    search: for (const gf of reachable ? sides.slice(0, 3).filter(sideOk) : [draft.grasp]) {
      if (gf !== sides[0] && reachable && bestRaw >= 0) break
      for (const poleUp of [0, 1]) for (const [up, back, pre] of arcs) {
        const p = { ...plan, grasp: gf, poleUp, arcUp: up, arcUpOut: up, arcBack: back, pre }
        const sc = score(p, bestScore)
        if (sc >= 0) { chosen = p; break search }
        if (sc > bestScore) { bestScore = sc; bestPlan = p; bestRaw = lastRaw; bestHand = lastHand }
      }
    }
    plan = chosen ?? bestPlan
    // No candidate keeps the hand itself out of a neighbouring object or the support: the take is not done.
    // The actor reaches towards the object only as far as the hand stays clear of everything, and withdraws;
    // nothing is lifted (a corrective step may still make it possible: handlingPerformance tries one).
    const blocked = reachable && !chosen && bestHand < 0
    if (blocked) {
      diags.push({ code: 'BLOCKED_APPROACH', actor: rig.id, frame: a.start, target: a.object, observed: +(bestHand * 1000).toFixed(1), unit: 'mm', severity: 'warning', suggestion: `Every way to take "${a.object}" puts the ${hand} hand ${(-bestHand * 1000).toFixed(1)} mm into a neighbouring object or the support. The actor reaches towards it only as far as the hand stays clear (not at all if no reach is clear) and withdraws; the object is not moved. Give the objects more room or place the actor elsewhere.${2 * halfHeight(obj.shape) < 0.08 * sizeScale ? ` "${a.object}" is only ${(200 * halfHeight(obj.shape)).toFixed(0)} cm tall: a side grip needs about ${(8 * sizeScale).toFixed(0)} cm; make it taller or use a cylinder.` : ''}` })
      plan = { ...plan, reachable: false, lean: LEAN_BASE + 0.06 }
      const attempt = Array.from({ length: 16 }, (_, i) => 0.3 + i * 0.13)
      let lastClear = -Infinity
      for (let sf = 0.02; sf <= 0.4; sf += 0.01) {
        const p = { ...plan, shortfall: sf * sizeScale }
        let clear = Infinity
        for (const u of attempt) {
          const fr = (t0 + RT(u)) * fps, r = poseHandlingWith(planOf([...actions, p], hand), base(fr), fr, PLAN)
          const pts = handPoints(hands[hand], r.world[`wrist.${hand}`], r.hands[hand], true)
          for (const o of input.objects) { const f = sdfFn(o.shape, r.props[o.id]); for (const q of pts) clear = Math.min(clear, f(q)) }
          for (const sp of input.supports ?? []) for (const q of pts) clear = Math.min(clear, supportDistance(sp, q))
        }
        lastClear = clear
        plan = p
        if (clear >= 0.012) break
      }
      if (lastClear < 0) plan = { ...plan, shortfall: Infinity }
    }
    // The way back gets its own arc: raise it until the hand and sleeve clear everything on the retract.
    if (reachable && !blocked) {
      const retract = Array.from({ length: 16 }, (_, i) => 3.99 + i * 0.033)
      // Hand first (its own path clear of everything, no reflex rescue), the sleeve second.
      const clearOut = (p: ActionPlan) => {
        let hm = Infinity, sm = Infinity
        for (const u of retract) {
          const fr = (t0 + RT(u)) * fps, r = poseHandlingWith(planOf([...actions, p], hand), base(fr), fr, PLAN)
          const hp = handPoints(hands[hand], r.world[`wrist.${hand}`], r.hands[hand], true), ap = armPoints(r.world, hand, d)
          // The path itself must be clear: a hand the surface reflex has to pull out of something jerks.
          hm = Math.min(hm, 0.003 - 2 * (r.metrics.arms[hand]?.reflex ?? 0))
          for (const o of input.objects) { const f = sdfFn(o.shape, r.props[o.id]), off = o.id === a.object ? -0.002 : 0.003; for (const q of hp) hm = Math.min(hm, f(q) - off); for (const q of ap) sm = Math.min(sm, f(q) - off) }
          for (const sp of input.supports ?? []) { for (const q of hp) hm = Math.min(hm, supportDistance(sp, q) - 0.003); for (const q of ap) sm = Math.min(sm, supportDistance(sp, q) - 0.003) }
        }
        return Math.min(hm, sm + 0.004)
      }
      // Smallest change first: straight out with the reach's arc, then drawing back, then higher arcs.
      let best = { p: plan, m: clearOut(plan) }
      if (best.m < 0) search: for (const f of [1, 1.4, 1.8, 2.4]) for (const eb of [0, 0.7, 1.4]) {
        if (f === 1 && eb === 0) continue
        const p = { ...plan, arcUpOut: plan.arcUp * f + 0.02 * sizeScale * (f - 1), exitBack: eb }
        const m = clearOut(p); if (m > best.m + 1e-4) best = { p, m }; if (m >= 0) break search
      }
      plan = best.p
    }
    if (!chosen && bestRaw >= 0) diags.push({ code: 'APPROACH_MARGIN', actor: rig.id, frame: a.start, target: a.object, observed: +(bestRaw * 1000).toFixed(1), unit: 'mm', severity: 'info', suggestion: 'Clear of everything, but closer than the preferred margins (hand 8 mm from other objects, 5 mm from the support and for the sleeve).' })
    else if (!chosen && !blocked) diags.push({ code: 'APPROACH_CLEARANCE', actor: rig.id, frame: a.start, target: a.object, observed: +(bestRaw * 1000).toFixed(1), unit: 'mm', severity: 'warning', suggestion: 'No candidate keeps the open hand and the sleeve clear of the other objects and the support by the margins (hand 8 mm, sleeve 5 mm); give the objects more room.' })
    actions.push(plan)
  })
  for (const g of gestures) if (g.t1 - g.t0 < 0.6) diags.push({ code: 'ACTION_TOO_SHORT', actor: rig.id, frame: g.start, target: g.gesture, observed: +(g.t1 - g.t0).toFixed(2), unit: 's', severity: 'warning', suggestion: 'A gesture needs at least 0.6 s to raise and lower the arm.' })
  return { rig, fps, objects: input.objects, supports: input.supports ?? [], actions, gestures, looks: input.looks ?? [], groups, hands, handlingHands: [...new Set([...actions.map(a => a.hand), ...gestures.map(g => g.hand)])], diagnostics: diags, sizeScale }
}

/** Signed distance from a world point to a support slab. */
export function supportDistance(sp: Support, p: V3): number {
  return supportFn(sp)(p)
}
const supportCache = new WeakMap<Support, (p: V3) => number>()
/** Cached signed-distance function of a support slab. */
export function supportFn(sp: Support): (p: V3) => number {
  let f = supportCache.get(sp)
  if (!f) { f = sdfFn({ kind: 'box', size: sp.size, round: 0.0001 }, { p: sp.center, q: qY(sp.yaw ?? 0) }); supportCache.set(sp, f) }
  return f
}

/** World-space surface samples of a posed hand. */
export function handPoints(m: HandModel, wrist: Anchor, pose: HandPose, coarse = false): V3[] {
  return handSurface(m, pose, coarse).map(p => transformPoint(wrist, p))
}

/**
 * Surface samples of the clothed upper arm and forearm (same radius and taper as the drawn sleeve), from
 * just outside the torso to the wrist. Used by planning and by the full-arm collision audit.
 */
export function armPoints(w: World, side: Side, d: Rig['dims'], coarse = false): V3[] {
  const A = w[`shoulder.${side}`].p, E = w[`elbow.${side}`].p, B = w[`wrist.${side}`].p
  const rad = sleeveRadius(d)
  const out: V3[] = []
  const ring = (c: V3, ax: V3, r: number, n: number) => { const u = norm(cross(ax, Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v = cross(ax, u); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; out.push(add(c, add(scale(u, r * Math.cos(a)), scale(v, r * Math.sin(a))))) } }
  const n = coarse ? 8 : 16
  const upper = norm(sub(E, A)), fore = norm(sub(B, E))
  for (const f of coarse ? [0.45, 0.8] : [0.35, 0.5, 0.65, 0.8, 0.92]) ring(lerp3(A, E, f), upper, rad.at(0.18 + 0.32 * f), n)
  for (const f of coarse ? [0.25, 0.55, 0.85] : [0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 0.95]) ring(lerp3(E, B, f), fore, rad.at(0.55 + 0.45 * f), n)
  return out
}

// --------------------------------------------------------------------------- per frame
export type PoseOptions = { /** Horizontal speed of the base body (m/s): idle motion fades out while walking. */ readonly speed?: number; /** Planning searches: coarser contact sampling. */ readonly planning?: boolean }
export function poseHandling(plan: HandlingPlan, base: World, frame: number, opt: PoseOptions = {}): HandlingFrame {
  return poseHandlingWith(plan, base, frame, opt)
}

type HandState = {
  side: Side; s: number
  act?: ActionPlan; ai: number; u: number; ph: ReturnType<typeof phases>; mine: boolean
  ready: number
  gest?: GesturePlan; gw: number
}

function handState(plan: HandlingPlan, side: Side, t: number): HandState {
  const s = sideSign(side)
  const list = plan.actions.map((a, i) => ({ a, i })).filter(x => x.a.hand === side)
  let cur = list.find(x => t >= x.a.t0 && t < x.a.t1)
  const mine = !!cur
  if (!cur) cur = [...list].reverse().find(x => x.a.t0 <= t) ?? list[0]
  const act = cur?.a, ai = cur ? cur.i : -1
  const u = act && mine ? actionSlot(act.warp, t - act.t0, act.pause) : -10
  const ph = phases(u, act?.reachable ?? true)
  let ready = 0
  // The ready pose comes up as the first reach starts and goes down once the last retract is done.
  for (const g of plan.groups) if (g.hand === side) ready = Math.max(ready, smoother((t - (g.t0 - 0.01)) / 0.56) - smoother((t - (g.t1 - 0.25)) / 0.95))
  let gest: GesturePlan | undefined, gw = 0
  for (const g of plan.gestures) {
    if (g.hand !== side) continue
    const dur = g.t1 - g.t0, rise = Math.min(0.5, 0.3 * dur), fall = Math.min(0.55, 0.3 * dur)
    const w = smoother((t - g.t0) / rise) - smoother((t - (g.t1 - fall)) / fall)
    if (w > gw) { gw = w; gest = g }
  }
  return { side, s, act, ai, u, ph, mine, ready, gest, gw }
}

function poseHandlingWith(plan: HandlingPlan, base: World, frame: number, opt: PoseOptions = {}): HandlingFrame {
  const { rig, fps } = plan, d = rig.dims, t = frame / fps, armLen = d.upperArm + d.forearm, hs = plan.sizeScale
  const world: Record<string, Anchor> = {}
  for (const [k, v] of Object.entries(base)) world[k] = v
  const owners: Record<string, 'base' | 'handling'> = {}
  for (const k of Object.keys(base)) owners[k] = 'base'
  const props: Record<string, Anchor> = {}
  for (const o of plan.objects) props[o.id] = o.rest
  // An object a finished action left somewhere else (a handover, a new place) stays there.
  for (const a of plan.actions) if (a.to && a.t1 <= t) props[a.obj.id] = a.to
  const face: Record<string, number> = {}
  const hands: Record<Side, HandPose> = { L: relaxedHand('L', t), R: relaxedHand('R', t) }
  const h = headingOf(base), qH = qY(h)
  const fwd = inHeading(h, [0, 0, 1]), leftV = inHeading(h, [1, 0, 0])
  const st: Record<Side, HandState> = { L: handState(plan, 'L', t), R: handState(plan, 'R', t) }
  // The hand whose handle action is running drives the body; otherwise the most active gesture.
  const lead = st.L.mine && (!st.R.mine || st.L.ph.contact >= st.R.ph.contact) ? st.L : st.R.mine ? st.R : undefined
  const idle = clamp(1 - (opt.speed ?? 0) / 0.25)

  // 1. Posture: attentive lean while reaching and returning, a turn towards the object, breathing, and the
  //    hips moving back as the trunk leans forward (weight stays over the feet).
  const lean = lead ? lead.ph.lean : 0
  const contact = lead ? lead.ph.contact : 0, lift = lead ? lead.ph.lift : 0
  const la = lead?.act
  const readyAny = Math.max(st.L.ready, st.R.ready)
  const breath = 0.011 * Math.sin(3.6 * t)
  const pitch = (la ? la.lean * lean : 0) + 0.027 * readyAny + breath
  const ls = lead ? lead.s : 1
  let yawB = la ? la.yawBody * contact : 0
  // Gestures turn the chest a little towards their target.
  for (const side of ['L', 'R'] as const) { const g = st[side]; if (g.gest?.target && g.gw > 0) { const to = sub(g.gest.target, base.pelvis.p); yawB += clamp(0.35 * wrap(yawOf(to) - h), -0.3, 0.3) * g.gw * (1 - contact) } }
  const roll = la ? -ls * (0.042 * lean * (la.lean / LEAN_BASE)) + ls * 0.029 * lift : 0
  const qBody = qMul(qMul(qH, qEulerXYZ(pitch, yawB, roll)), qConj(qH))
  const torsoH = base.chest.p[1] - base.pelvis.p[1]
  const sway = idle * 0.006 * hs * Math.sin(2 * Math.PI * 0.11 * t + 0.7) * (1 - readyAny)
  const shift = add(scale(fwd, -0.42 * Math.sin(Math.max(0, pitch - breath)) * torsoH), scale(leftV, sway + (lead ? ls * 0.01 * hs * lean : 0)))
  const pivot = base.pelvis.p
  for (const id of ['pelvis', ...UPPER] as const) {
    const b = world[id]; if (!b) continue
    world[id] = id === 'pelvis' ? { p: add(b.p, shift), q: b.q } : { p: add(add(pivot, qRotate(qBody, sub(b.p, pivot))), shift), q: qNorm(qMul(qBody, b.q)) }
    owners[id] = 'handling'
  }
  // Legs follow the hips, feet stay planted (two-bone IK to the base ankles).
  if (len(shift) > 1e-7) for (const s of ['L', 'R'] as const) {
    const hip = world[`hip.${s}`], knee = world[`knee.${s}`], ankle = world[`ankle.${s}`]
    if (!hip || !knee || !ankle) continue
    const H2 = add(hip.p, shift), pole = norm(sub(knee.p, lerp3(hip.p, ankle.p, 0.5)), fwd)
    const sol = solveTwoBone(H2, ankle.p, d.thigh, d.shin, pole)
    const swing = (q: Q, from: V3, to: V3) => qNorm(qMul(qFromTo(norm(from), norm(to)), q))
    world[`hip.${s}`] = { p: H2, q: swing(hip.q, sub(knee.p, hip.p), sub(sol.mid, H2)) }
    world[`knee.${s}`] = { p: sol.mid, q: swing(knee.q, sub(ankle.p, knee.p), sub(sol.end, sol.mid)) }
    owners[`hip.${s}`] = 'handling'; owners[`knee.${s}`] = 'handling'
  }

  // 2. Arms.
  let ikMiss = 0, offset = 0, wristDeg = 0, gripMin = 0, sip = 0
  const arms: Partial<Record<Side, { wristDeg: number; ikMiss: number; weight: number; reflex: number }>> = {}
  const gestureOut: Partial<Record<Side, { name: GestureName; weight: number }>> = {}
  const swing = (q: Q, from: V3, to: V3) => qNorm(qMul(qFromTo(norm(from), norm(to)), q))
  for (const side of plan.handlingHands) {
    const S = st[side], sd = S.s, act = S.act
    const mine = S.mine && !!act
    const ph = S.ph, c = mine ? ph.contact : 0, lf = mine ? ph.lift : 0
    const ready = S.ready, gw = S.gw, g = S.gest
    const weight = Math.max(ready, gw, c)
    // A resting arm is left to the motion system, unless its hand rests near a support or an object: the surface
    // reflex must keep holding it clear (stopping it when the action's weight runs out drops the hand into the table).
    if (weight <= 1e-6 && !restNearSurface(plan, world[`wrist.${side}`].p, props)) continue
    const sh0 = world[`shoulder.${side}`], E0 = world[`elbow.${side}`], B0 = world[`wrist.${side}`]
    // ---- handling target
    let target = B0.p, wq = B0.q, objP: V3 | undefined, objQ: Q | undefined, frameQ: Q | undefined, near: { shape: Shape; pose: Anchor } | undefined
    if (act && (ready > 0 || c > 0)) {
      const obj = act.obj, pr = act.present ?? {}
      const show = mine ? ph.show : 0, rl = mine ? ph.roll : 0
      let qShow: Q
      // Where the object rests before the lift (its rest, or `from` in a handover) and after it (`to`, if set).
      const fromA = act.from ?? obj.rest, toA = act.to && (mine ? S.u >= 2.6 : t >= act.t1) ? act.to : undefined
      const restA = toA ?? fromA, bumpK = act.to ? Math.min(1, dist(restA.p, act.give ? act.to.p : restA.p) / 0.1) : 1
      objP = restA.p; objQ = restA.q
      if (act.use === 'drink') {
        // Rim to the lips, then tip the cup towards the face (pivot at the rim).
        sip = mine ? rl : 0
        const tip = 0.12 * show + 0.58 * sip
        qShow = qMul(qMul(qH, qX(-tip)), qConj(qH))
        if (lf > 0) {
          const head = world.head, hc = add(head.p, qRotate(qH, [0, d.headCenter, 0]))
          const lips = add(hc, inHeading(h, [0, -0.45 * d.headRadius, 0.97 * d.headRadius + 0.004]))
          const r = obj.shape.kind === 'box' ? obj.shape.size[2] / 2 : obj.shape.radius
          const rim = add(scale([0, 1, 0], halfHeight(obj.shape)), scale(fwd, -0.92 * r))
          const atMouth = sub(lips, qRotate(qShow, rim))
          const shoulderRest = base[`shoulder.${side}`].p
          const before = add(shoulderRest, inHeading(h, [sd * 0.01, 0.012 * d.height, 0.74 * armLen]))
          const at = lerp3(before, atMouth, show)
          objP = liftPath(restA.p, at, lf, 0.027 * hs)
          objQ = qNorm(qMul(qShow, restA.q))
        }
      } else if (act.give && act.to) {
        // Give: carried upright to the handover point and held there, still, until the fingers open.
        qShow = [0, 0, 0, 1]
        if (lf > 0) { objP = liftPath(restA.p, act.to.p, lf, 0.027 * hs * bumpK); objQ = restA.q }
      } else {
        qShow = qMul(qMul(qH, qEulerYXZ((pr.pitch ?? -0.37) * show, (pr.yaw ?? sd * 0.35) * show, (pr.roll ?? 0) * rl)), qConj(qH))
        if (lf > 0) {
          const shoulderRest = base[`shoulder.${side}`].p, off = pr.offset ?? [0, 0, 0]
          const at = add([shoulderRest[0], shoulderRest[1] + 0.012 * d.height, shoulderRest[2]], inHeading(h, [sd * 0.01 + off[0], off[1], 0.74 * armLen + off[2]]))
          objP = add(liftPath(restA.p, at, lf, 0.027 * hs), [0, 0.014 * rl * hs, 0])
          objQ = qNorm(qMul(qShow, restA.q))
        }
      }
      frameQ = graspFrameQ(act.grasp, qShow)
      const grab = wristTarget(act.grasp, frameQ, objP)
      const homeTarget = add(base.pelvis.p, inHeading(h, [sd * (d.shoulderWidth + 0.35 * armLen), (base[`shoulder.${side}`].p[1] - base.pelvis.p[1]) - 0.35 * armLen, 0.29 * armLen]))
      // The ready pose stays behind the near edge of a support in front by about a hand length.
      let homeT = add(homeTarget, shift)
      for (const sp of plan.supports) {
        const rel = sub(homeT, sp.center), depth = dot(rel, fwd), half = Math.abs(dot([Math.sin(sp.yaw ?? 0), 0, Math.cos(sp.yaw ?? 0)], fwd)) * sp.size[2] / 2 + Math.abs(dot([Math.cos(sp.yaw ?? 0), 0, -Math.sin(sp.yaw ?? 0)], fwd)) * sp.size[0] / 2
        const limit = -half - 0.7 * plan.hands[side].length
        if (depth > limit) homeT = add(homeT, scale(fwd, limit - depth))
      }
      const home = homePath(plan.supports, B0.p, homeT, ready, plan.hands[side].length)
      // Reach path: lift out of the ready pose, come in along the palm normal for the last few centimetres.
      const palmOut = qRotate(frameQ, [sd, 0, 0])
      const reachGoal = act.reachable ? grab : !Number.isFinite(act.shortfall) ? home : (() => { const v = sub(grab, sh0.p), L = len(v); return add(sh0.p, scale(v, Math.max(0.3 * armLen, Math.min(L, 0.9 * armLen) - act.shortfall) / L)) })()
      const P1 = add(home, add(inHeading(h, [sd * 0.061 * hs * 1.3, act.arcUp * 1.3, act.arcBack * 1.3]), scale(sub(reachGoal, home), 0.2)))
      // Reach path in two parts joined with matching velocity: a curve out of the ready pose that ends moving
      // along the palm normal at the pre-grasp point, then a straight move in along that normal to the grasp
      // (and the same way back), so the palm never sweeps across the object.
      const leaving = mine && S.u > 2
      const pre = act.pre * (leaving ? 1.6 : 1), CP = 0.8
      // Leaving, the palm still separates along its normal, drawn back towards the body as much as planned.
      const toHome = sub(home, reachGoal), backDir = norm([toHome[0], 0, toHome[2]], fwd)
      const outDir = leaving && act.exitBack > 0 ? norm(add(palmOut, scale(backDir, act.exitBack))) : palmOut
      const PRE = add(reachGoal, scale(outDir, pre))
      const Q1 = add(home, add(inHeading(h, [sd * 0.061 * hs * 1.3, (leaving ? act.arcUpOut : act.arcUp) * 1.3, act.arcBack * 1.3]), scale(sub(PRE, home), 0.2)))
      const Q2 = add(PRE, scale(outDir, (pre * CP) / (3 * (1 - CP))))
      // Anticipation: a slight draw-back before the reach.
      const ce = c < 0.2 ? c - 0.035 * Math.sin(Math.PI * c / 0.2) : c
      // Evenly in distance: the smoothed contact progress maps to arc length along the whole path (slow at
      // both ends, no burst where the curve covers most of the distance).
      const path: V3[] = []
      for (let i = 0; i <= 24; i++) path.push(bezier(home, Q1, Q2, PRE, i / 24))
      path.push(lerp3(PRE, reachGoal, 0.5), reachGoal)
      const cum = [0]
      for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + dist(path[i], path[i - 1]))
      const L = cum[cum.length - 1]
      const at = (f: number): V3 => {
        if (f <= 0) return f < 0 ? add(home, scale(sub(path[1], home), f * L / Math.max(1e-9, cum[1]))) : home
        const dd = Math.min(1, f) * L
        let i = 1; while (i < cum.length - 1 && cum[i] < dd) i++
        const seg = cum[i] - cum[i - 1]
        return lerp3(path[i - 1], path[i], seg > 1e-9 ? (dd - cum[i - 1]) / seg : 0)
      }
      target = c <= 0 ? home : at(ce)
      void CP
      // Wrist: from the base pose, to a neutral reaching pose, to the grasp frame (lagging the arm a little).
      const neutral = qMul(qH, qEulerYXZ(-1.39, -sd * 0.34, sd * 0.07))
      const wristGate = mine ? Math.max(phases(actionSlot(act.warp, t - 0.05 - act.t0, act.pause), act.reachable).wrist, S.u > 2 && act.reachable ? smoother((c - 0.4) / 0.35) : 0) : 0
      wq = qSlerp(qSlerp(B0.q, neutral, ready), wristFromFrame(frameQ), wristGate)
    }
    // ---- gesture target (blended over the handling/rest target)
    let shape: HandPose | undefined
    if (g && gw > 0) {
      gestureOut[side] = { name: g.gesture, weight: gw }
      const shR = base[`shoulder.${side}`].p
      const gu = clamp((t - g.t0) / Math.max(0.01, g.t1 - g.t0)), cycles = g.cycles ?? (g.gesture === 'wave' ? 3 : 2)
      const hold = smoother((gu - 0.15) / 0.12) - smoother((gu - 0.75) / 0.12)
      const view = g.target ? norm(sub(g.target, shR)) : fwd
      let gt: V3, gq: Q, gs: HandPose
      if (g.gesture === 'wave') {
        const osc = Math.sin(2 * Math.PI * cycles * (gu - 0.15) / 0.6) * hold
        gt = add(shR, inHeading(h, [sd * (Math.max(0.3 * armLen, d.headRadius * 0.8) + 0.06 * armLen * osc), 0.46 * armLen, Math.max(0.22 * armLen, 0.5 * d.headRadius)]))
        const fingers = norm(add([0, 1, 0], scale(leftV, sd * 0.18 * osc)))
        gq = wristFrom(fingers, view, sd)
        gs = mixHand(handShape(side, 'open'), handShape(side, 'spread'), 0.5 + 0.3 * hold)
      } else if (g.gesture === 'point') {
        const tg = g.target ?? add(shR, scale(fwd, 3))
        const dir = norm(sub(tg, shR))
        gt = add(shR, scale(dir, 0.8 * armLen))
        gq = wristFrom(dir, norm(sub(scale(leftV, -sd), scale(dir, dot(scale(leftV, -sd), dir)))), sd)
        gs = handShape(side, 'point')
      } else if (g.gesture === 'palm') {
        gt = add(shR, inHeading(h, [sd * 0.2 * armLen, -0.36 * armLen, 0.58 * armLen]))
        gq = wristFrom(norm(add(fwd, scale(leftV, sd * 0.25))), [0, 1, 0], sd)
        gs = handShape(side, 'open')
      } else {
        const close = 0.5 - 0.5 * Math.cos(2 * Math.PI * cycles * clamp((gu - 0.2) / 0.55))
        gt = add(shR, inHeading(h, [sd * 0.12 * armLen, -0.24 * armLen, 0.45 * armLen]))
        gq = wristFrom(norm(add(scale([0, 1, 0], 0.75), scale(fwd, 0.66))), scale(fwd, -1), sd)
        gs = mixHand(handShape(side, 'open'), handShape(side, 'fist'), close * hold + 0.15)
      }
      // Keep the hand clear of the head (big heads included): push the target out of a sphere around it.
      const headC = add(world.head.p, qRotate(world.head.q, [0, d.headCenter, 0])), keep = d.headRadius * 1.15 + 0.13 * (armLen / 0.4716)
      const off = sub(gt, headC), dl = len(off)
      // Faded in over the outer 4 cm of the sphere: the push direction leans sideways, so applying it all at once
      // as the target crossed the surface made the hand jump (a visible pop mid-wave).
      if (dl < keep) { const outDir = norm(add(off, scale(leftV, sd * 0.05)), scale(leftV, sd)); gt = lerp3(gt, add(headC, scale(outDir, keep)), smooth((keep - dl) / 0.04)) }
      target = lerp3(target, add(gt, shift), gw)
      wq = qSlerp(wq, qNorm(qMul(qBody, gq)), gw)
      shape = gs
    }
    // ---- clavicle: the shoulder girdle protracts on long forward reaches and elevates with the arm,
    //      leading the hand slightly (computed from where the hand is going).
    const v = qRotate(qConj(qH), sub(target, sh0.p)), vl = len(v)
    const rf = smooth((vl / armLen - 0.55) / 0.45), dirZ = Math.max(0, v[2] / Math.max(vl, 1e-6))
    const elev = Math.acos(clamp(-v[1] / Math.max(vl, 1e-6), -1, 1))
    const clav: V3 = [-sd * 0.03 * hs * rf * dirZ, (0.05 * smooth((elev - 0.8) / 1.3) - 0.012 * (mine ? lean : 0)) * hs, (0.05 * rf * dirZ + 0.014 * (mine ? lean : 0)) * hs]
    const A = add(sh0.p, scale(inHeading(h, clav), weight))
    // ---- elbow: down and out while reaching; from the base pose otherwise.
    const restElbow = norm(sub(E0.p, sh0.p))
    const poleIdeal = norm(lerp3(norm(inHeading(h, [sd * 0.58, -1, -0.36])), norm(inHeading(h, [sd * 0.85, -0.15, -0.5])), mine ? act!.poleUp * smoother(c / 0.6) : 0))
    const pole = norm(lerp3(restElbow, poleIdeal, Math.max(ready, gw * 0.7)))
    // A give settles the object exactly on the handover point (no turn with the wrist) before the receiver arrives.
    const carry = smoother((lf - 0.07) / 0.45) * (mine && act!.give ? 1 - smoother((S.u - 2.2) / 0.35) : 1)
    // Wrist straightening with the forearm: fades in V5's way on the reach; on the way back only once the hand
    // has drawn away from the object (it would swing the palm into it otherwise).
    const back = mine && S.u > 2
    const free = (back ? 1 - smoother((c - 0.15) / 0.35) : 1 - smoother((c - 0.49) / 0.465)) * ready * (1 - gw)
    const wq0 = wq
    // Soft reach limit for a free hand: near full extension the two-bone elbow moves without bound for a tiny
    // change in reach (it flicks as the hand passes the limit). Away from contact the reach is eased into the
    // limit instead (the hand lags at most ~5 mm); gripping or carrying, the hand goes exactly where it must.
    const hardW = mine && act!.reachable ? (S.u > 2 ? smoother((c - 0.97) / 0.03) : smoother((c - 0.85) / 0.1)) : 0
    const softReach = (tgt: V3): V3 => {
      const D = d.upperArm + d.forearm, sft = 0.03 * D, ds = D - sft, v = sub(tgt, A), L = len(v)
      if (hardW >= 1 || L <= ds) return tgt
      const Ls = ds + sft * (1 - Math.exp(-(L - ds) / sft))
      return add(A, scale(v, (L + (Ls - L) * (1 - hardW)) / L))
    }
    const solveArm = (tgt: V3) => {
      const sl = solveTwoBone(A, softReach(tgt), d.upperArm, d.forearm, pole)
      const Bp = sl.end
      // Elbow swivel: if the sleeve would pass through an object or the support, turn the elbow up and out
      // about the shoulder–wrist line by the smallest angle that clears it (the hand does not move).
      const Ep = swivelClear(plan, world, props, side, A, sl.mid, Bp)
      // Wrist: share the bend with the forearm; carried objects turn with the hand about the wrist.
      const fore = norm(sub(Bp, Ep))
      const trn = qSlerp([0, 0, 0, 1], qFromTo(qRotate(wq0, [0, -1, 0]), fore), 0.53 * carry + 0.66 * free)
      let q = qNorm(qMul(trn, wq0)), turnAll = trn
      if (act && !act.reachable && c > 0) q = qSlerp(q, wristFrom(fore, norm(sub((act.from ?? act.obj.rest).p, Bp)), sd), c)
      // Natural wrist range: away from contact the bend stays within 40°; while carrying within 45° (the
      // object turns with the hand); gripping an object at rest the grasp frame is kept as it is.
      // The grasp frame takes over gradually as the palm arrives (lifting the limit at once snaps the hand).
      const pinW = mine && act!.reachable && carry <= 0 ? (back ? smoother((c - 0.95) / 0.04) : smoother((c - 0.8) / 0.14)) : 0
      const limit = (carry > 0 ? 0.785 : 0.7) + 3 * pinW
      const fdir = qRotate(q, [0, -1, 0]), bend = Math.acos(clamp(dot(fdir, fore), -1, 1))
      if (bend > limit) { const extra = qSlerp([0, 0, 0, 1], qFromTo(fdir, fore), 1 - limit / bend); q = qNorm(qMul(extra, q)); turnAll = qNorm(qMul(extra, trn)) }
      return { sol: sl, E: Ep, B: Bp, wq: q, turn: turnAll, fore }
    }
    let arm = solveArm(target)
    let reflexRaw = 0
    // Surface reflex: away from contact, keep the drawn hand 3 mm above the support and clear of the other
    // objects by lifting the wrist (fingers hanging loose would otherwise brush the table edge).
    if (!(mine && act!.reachable && c > 0.9)) for (let it = 0; it < 4; it++) {
      const openNow = clamp(0.38 + 0.23 * ready + 0.38 * (mine ? Math.max(ph.open, ph.grip > 0 ? 0 : smoother((c - 0.3) / 0.45)) : 0) - 0.94 * (mine ? ph.grip : 0))
      const hpNow = solveHand(plan.hands[side], { p: arm.B, q: arm.wq }, openNow, i => (mine ? ph.finger(i) : 0), undefined, 0.001, mine ? ph.oppose : 0, relaxedHand(side, t, openNow))
      // The object in hand is left out while held; around the hand-over its clearance margin ramps up from
      // zero (switching it on at once would kick the hand away by the full margin in one frame).
      const targetMargin = !(mine && act) ? 0.003 : S.u > 2 ? (ph.grip > 0 ? 0 : 0.003 * smoother((0.985 - c) / 0.2)) : 0.003 * (1 - smoother((c - 0.3) / 0.2))
      const reflexObjs = plan.objects.filter(o => !(mine && o.id === act!.obj.id && targetMargin <= 0) && dist((props[o.id] ?? o.rest).p, arm.B) < 0.4).map(o => [sdfFn(o.shape, props[o.id] ?? o.rest), mine && o.id === act!.obj.id ? targetMargin : 0.003] as const)
      // Every hand point inside a margin pushes along its surface's distance gradient, weighted by how deep it is.
      // (Following only the single worst point flips the push between faces near an edge or a corner, which makes
      // the wrist jump from one frame to the next; the weighted sum turns smoothly from one face to the other.)
      let need = 0
      const push: [number, number, number] = [0, 0, 0], e = 0.0005
      const along = (f: (p: V3) => number, q: V3, v: number) => {
        const gr = norm([f(add(q, [e, 0, 0])) - f(add(q, [-e, 0, 0])), f(add(q, [0, e, 0])) - f(add(q, [0, -e, 0])), f(add(q, [0, 0, e])) - f(add(q, [0, 0, -e]))], [0, 1, 0])
        push[0] += gr[0] * v; push[1] += gr[1] * v; push[2] += gr[2] * v
      }
      for (const q of handPoints(plan.hands[side], { p: arm.B, q: arm.wq }, shape ? mixHand(hpNow, shape, gw) : hpNow)) {
        for (const sp of plan.supports) { const f = supportFn(sp), v = 0.003 - f(q); if (v > 0) { need = Math.max(need, v); along(f, q, v) } }
        for (const [f, mg] of reflexObjs) { const v = mg - f(q); if (v > 0) { need = Math.max(need, v); along(f, q, v) } }
      }
      if (it === 0) reflexRaw = need
      if (need <= 0) break
      target = add(target, scale(norm(push, [0, 1, 0]), 1.3 * need + 0.0005)); arm = solveArm(target)
    }
    let sol = arm.sol, E = arm.E, B = arm.B
    const turn = arm.turn, fore = arm.fore
    wq = arm.wq
    const trunkW = mine ? 1 - smoother((c - 0.35) / 0.3) : 1
    if (trunkW > 0) { const tc = torsoClear(d, world, side, A, E, B, wq, plan.hands[side].length, trunkW); if (tc) { E = tc.E; B = tc.B; wq = tc.wq; sol = { ...sol, miss: sol.miss } } }
    if (mine && objP && objQ) {
      if (carry > 0) { objP = add(B, qRotate(turn, sub(objP, B))); objQ = qNorm(qMul(turn, objQ)) }
      // A level object keeps only its heading: the tilt the hand and the presentation would give it is removed.
      if (act!.level) { const up = qRotate(objQ, [0, 1, 0]); objQ = qNorm(qMul(qFromTo(up, [0, 1, 0]), objQ)) }
      props[act!.obj.id] = { p: objP, q: objQ }
    }
    world[`shoulder.${side}`] = { p: A, q: swing(sh0.q, qRotate(sh0.q, [0, -1, 0]), sub(E, A)) }
    world[`elbow.${side}`] = { p: E, q: swing(E0.q, qRotate(E0.q, [0, -1, 0]), sub(B, E)) }
    world[`wrist.${side}`] = { p: B, q: wq }
    for (const j of ['shoulder', 'elbow', 'wrist']) owners[`${j}.${side}`] = 'handling'
    // ---- fingers and thumb
    const grip = mine ? ph.grip : 0
    // Recovery: after the release the fingers stay open until the hand has drawn away, then relax.
    const openGate = mine ? Math.max(ph.open, ph.grip > 0 ? 0 : smoother((c - 0.3) / 0.45)) : 0
    const open = clamp(0.38 + 0.23 * ready + 0.38 * openGate - 0.94 * grip)
    const gripAt = (i: number) => (mine ? ph.finger(i) : 0)
    near = mine && act!.reachable && c > 0.5 ? { shape: act!.obj.shape, pose: props[act!.obj.id] } : undefined
    const rel = relaxedHand(side, t, open)
    let hp = solveHand(plan.hands[side], world[`wrist.${side}`], open, gripAt, near, 0.001 * plan.hands[side].length, mine ? ph.oppose : 0, rel, !!opt.planning, near && act!.avoid ? act!.avoid(t) : undefined)
    if (shape) hp = mixHand(hp, shape, gw)
    face[`hand.${side}.open`] = open
    hands[side] = hp
    const deg = (Math.acos(clamp(dot(fore, qRotate(wq, [0, -1, 0])), -1, 1)) * 180) / Math.PI
    arms[side] = { wristDeg: deg, ikMiss: sol.miss, weight, reflex: reflexRaw }
    if (mine) {
      ikMiss = sol.miss
      gripMin = Math.min(gripAt(0), gripAt(1), gripAt(2), gripAt(3))
      offset = dist(props[act!.obj.id].p, (act!.from ?? act!.obj.rest).p)
      wristDeg = deg
    }
  }

  // Free arms (driven by the base pose, e.g. the walk's arm swing) are kept out of the trunk too.
  for (const side of ['L', 'R'] as const) {
    if (owners[`wrist.${side}`] === 'handling' && arms[side]) continue
    const sh = world[`shoulder.${side}`], el = world[`elbow.${side}`], wr = world[`wrist.${side}`]
    if (!sh || !el || !wr) continue
    const tc = torsoClear(d, world, side, sh.p, el.p, wr.p, wr.q, plan.hands[side].length)
    if (!tc) continue
    const swingQ = (q: Q, from: V3, to: V3) => qNorm(qMul(qFromTo(norm(from), norm(to)), q))
    world[`shoulder.${side}`] = { p: sh.p, q: swingQ(sh.q, sub(el.p, sh.p), sub(tc.E, sh.p)) }
    world[`elbow.${side}`] = { p: tc.E, q: swingQ(el.q, sub(wr.p, el.p), sub(tc.B, tc.E)) }
    world[`wrist.${side}`] = { p: tc.B, q: tc.wq }
    for (const j of ['shoulder', 'elbow', 'wrist']) owners[`${j}.${side}`] = 'handling'
  }

  // 3. Gaze: the eyes go first, the head follows ~0.15 s later. Targets: scene cues, else the next object
  //    shortly before reaching for it and the object while it is shown.
  let gaze: V3 | undefined
  const focus = (tt: number): { at: V3; w: number } | undefined => {
    let best: { at: V3; w: number } | undefined
    for (const lc of plan.looks) {
      const t0 = lc.start / fps, t1 = lc.end / fps, w = smoother((tt - t0) / 0.3) - smoother((tt - (t1 - 0.3)) / 0.3)
      if (w > 0 && (!best || w > best.w)) best = { at: lc.track ? lc.track(tt) : lc.at, w }
    }
    const acts = plan.actions
    if (acts.length) {
      const first = acts[0], last = acts[acts.length - 1]
      const w = smoother((tt - (first.t0 - 0.82)) / 0.77) - smoother((tt - (last.t1 - 0.83)) / 0.72)
      if (w > 0) {
        let idx = acts.findIndex(a => tt >= a.t0 && tt < a.t1)
        if (idx < 0) { idx = 0; for (let i = 0; i < acts.length; i++) if (acts[i].t0 <= tt) idx = i }
        const at = (i: number) => props[acts[i].obj.id]?.p ?? acts[i].obj.rest.p
        let g = at(idx)
        const next = acts[idx + 1]
        if (next) { const wn = smoother((tt - (next.t0 - 0.67)) / 0.68); if (wn > 0) g = lerp3(g, at(idx + 1), wn) }
        // While sipping the gaze rests ahead instead of on the cup.
        const cue = best ? best.w : 0
        if (w * (1 - cue) > 0) best = best ? { at: lerp3(g, best.at, cue), w: Math.max(w, cue) } : { at: g, w }
      }
    }
    return best
  }
  const now = focus(t), late = focus(t - 0.15)
  if (now || late) {
    const head = world.head
    const eye = add(head.p, qRotate(head.q, [0, d.headCenter, 0.5 * d.headRadius]))
    const angles = (p: V3) => { const to = qRotate(qConj(qH), sub(p, eye)); return { yaw: Math.atan2(to[0], to[2]), pit: Math.atan2(-to[1], Math.hypot(to[0], to[2])) } }
    const showW = lead?.mine ? lead.ph.show : 0
    const yawLim = 1.1 - (1.1 - 0.36) * showW, pitchLim = 0.62 - (0.62 - 0.2) * showW
    const wNow = (now?.w ?? 0) * (1 - sip), wLate = (late?.w ?? 0) * (1 - sip)
    const a1 = now ? angles(now.at) : { yaw: 0, pit: 0 }, a2 = late ? angles(late.at) : a1
    gaze = now?.at
    const hy = clamp(0.7 * a2.yaw, -yawLim, yawLim), hp = clamp(0.8 * a2.pit, -0.6, pitchLim)
    const wHead = wLate * (plan.actions.length ? smoother((t - (plan.actions[0].t0 - 1.04)) / 0.55) : 1) || wLate
    const targetQ = qMul(qH, qEulerYXZ(hp - 0.16 * sip, hy, 0))
    world.head = { p: head.p, q: qNorm(qSlerp(head.q, targetQ, Math.max(wHead, sip))) }
    owners.head = 'handling'
    face['eye.x'] = clamp((a1.yaw - hy * (wHead > 0 ? 1 : 0)) / 0.35, -1, 1) * wNow
    face['eye.y'] = clamp(-(a1.pit - hp * (wHead > 0 ? 1 : 0)) / 0.3, -1, 1) * wNow
  } else if (sip > 0) {
    world.head = { p: world.head.p, q: qNorm(qMul(qMul(qMul(qH, qX(-0.16 * sip)), qConj(qH)), world.head.q)) }
  }
  // Head steadiness: idle micro-motion when standing still.
  if (idle > 0) {
    const n = idle * (1 - readyAny * 0.6)
    const q = qMul(qMul(qH, qEulerYXZ(0.012 * n * Math.sin(2 * Math.PI * 0.21 * t + 1.3), 0.018 * n * Math.sin(2 * Math.PI * 0.13 * t + 0.4), 0)), qConj(qH))
    world.head = { p: world.head.p, q: qNorm(qMul(q, world.head.q)) }
  }
  for (const side of ['L', 'R'] as const) handPoseToChannels(side, hands[side], face)
  const L = lead
  const metrics: HandlingMetrics = {
    frame, action: L?.mine ? L.ai : (st.L.ai >= 0 && st.L.mine ? st.L.ai : st.R.mine ? st.R.ai : -1), object: L?.mine ? L.act?.obj.id : undefined, hand: L?.mine ? L.side : undefined,
    contact: L?.mine ? L.ph.contact : 0, grip: L?.mine ? L.ph.grip : 0, gripMin, lift, ikMiss, offset, wristDeg, reachable: L?.act?.reachable ?? true, lean, sip, gesture: gestureOut, arms,
  }
  return { world, props, face, gaze, hands, metrics, owners }
}

/** Local transforms and sockets consistent with a world joint map (one source of truth for a final pose). */
export function finalizeWorld(rig: Rig, root: Anchor, world: World): { local: Record<string, Anchor>; sockets: Record<string, V3> } {
  const local: Record<string, Anchor> = {}
  for (const j of rig.joints) { const parent = j.parent ? world[j.parent] : root; local[j.id] = compose(invert(parent), world[j.id]) }
  const sockets: Record<string, V3> = {}
  for (const [id, s] of Object.entries(rig.sockets)) if (world[s.joint]) sockets[id] = transformPoint(world[s.joint], s.local.p)
  return { local, sockets }
}

/**
 * A standing spot for handling objects on a support, derived only from the actor's measurements, the objects
 * and the support: facing the support, the handling shoulder in line with the objects, the front of the torso
 * a comfortable gap from the near edge, and closer (down to a minimal gap) or shifted sideways when that is
 * what it takes to keep every object within the arm's reach with the attentive lean.
 */
export function standPoint(rig: Rig, objects: readonly HandledObject[], hand: Side, from: readonly [number, number], support?: Support): { position: [number, number]; heading: number; deficit: number } {
  const d = rig.dims, s = sideSign(hand), armLen = d.upperArm + d.forearm
  const c = objects.reduce<V3>((acc, o) => add(acc, o.rest.p), [0, 0, 0]).map(x => x / Math.max(1, objects.length)) as unknown as V3
  let heading = Math.atan2(c[0] - from[0], c[2] - from[1])
  // Stand at one of the table's sides, facing across it; at a long side when the table is clearly longer than deep.
  if (support) { const sy = support.yaw ?? 0, longSides = support.size[0] >= 1.5 * support.size[2]; let best = heading, e = Infinity; for (let k = 0; k < 4; k += longSides ? 2 : 1) { const y = sy + (k * Math.PI) / 2, err = Math.abs(wrap(y - heading)); if (err < e) { e = err; best = wrap(y) } } heading = best }
  const fwd: V3 = [Math.sin(heading), 0, Math.cos(heading)], left: V3 = [Math.cos(heading), 0, -Math.sin(heading)] // +X at heading 0 is the actor's left
  // The hanging arm swings in front of the torso: never closer than that to the support's edge.
  const torsoFront = (d.torsoDepth ?? 0.15) * 0.88, gap = 0.7 * (d.torsoDepth ?? 0.15), minGap = Math.max(0.06, 0.45 * (d.torsoDepth ?? 0.15))
  let maxDepth: number, comfort: number
  if (support) {
    const half = [support.size[0] / 2, support.size[2] / 2], sy = support.yaw ?? 0
    const ax: V3 = [Math.cos(sy), 0, -Math.sin(sy)], az: V3 = [Math.sin(sy), 0, Math.cos(sy)]
    const extent = Math.abs(dot(ax, fwd)) * half[0] + Math.abs(dot(az, fwd)) * half[1]
    const edge = dot(support.center, fwd) - extent
    comfort = edge - torsoFront - gap; maxDepth = edge - torsoFront - minGap
  } else { comfort = Math.min(...objects.map(o => dot(o.rest.p, fwd))) - 0.85 * armLen; maxDepth = comfort + 0.15 }
  const lateral0 = dot(c, left) - s * 0.79 * d.shoulderWidth
  const deficitAt = (depth: number, lateral: number, lean = LEAN_BASE) => reachDeficit(rig, objects, hand, add(scale(fwd, depth), scale(left, lateral)), heading, lean)
  let best = { depth: comfort, lateral: lateral0, deficit: deficitAt(comfort, lateral0, LEAN_MAX) }
  // Leaning further covers what the base lean does not; move only when even the full lean falls short.
  if (best.deficit > 0) {
    search: for (let depth = comfort; depth <= maxDepth + 1e-9; depth += 0.005) for (const dl of [0, 0.01, -0.01, 0.02, -0.02, 0.03, -0.03, 0.05, -0.05, 0.08, -0.08, 0.12, -0.12]) {
      const df = deficitAt(depth, lateral0 + dl, LEAN_MAX)
      if (df <= -0.01) { best = { depth, lateral: lateral0 + dl, deficit: df }; break search }
      if (df < best.deficit) best = { depth, lateral: lateral0 + dl, deficit: df }
    }
  }
  if (best.deficit > 0 && objects.length > 1) {
    // No single spot reaches everything: stand for the first object; later ones get corrective steps.
    const first = standPoint(rig, [objects[0]], hand, from, support)
    return { ...first, deficit: best.deficit }
  }
  const p = add(scale(fwd, best.depth), scale(left, best.lateral))
  return { position: [p[0], p[2]], heading, deficit: best.deficit }
}

/**
 * How far (metres) the farthest of `objects` is beyond comfortable reach (arm length plus the attentive lean
 * and the shoulder girdle) for an actor standing at `position` facing `heading`. ≤ 0: all within reach.
 */
export function reachDeficit(rig: Rig, objects: readonly HandledObject[], hand: Side, position: V3 | readonly [number, number], heading: number, lean = LEAN_BASE): number {
  const d = rig.dims, s = sideSign(hand), armLen = d.upperArm + d.forearm
  const P: V3 = position.length === 2 ? [position[0], 0, position[1]] : position as V3
  const left: V3 = [Math.cos(heading), 0, -Math.sin(heading)]
  const m = handModel(d, hand)
  const shoulderY = d.pelvisHeight + d.spine + d.chest + d.shoulderHeight
  const leanGain = Math.sin(lean) * (shoulderY - d.pelvisHeight) * 0.58 + 0.05 * (armLen / 0.4716)
  const sh: V3 = add(add([P[0], 0, P[2]], scale(left, s * d.shoulderWidth)), [0, shoulderY, 0])
  let worst = -Infinity
  for (const o of objects) {
    const g = graspFrame(o.shape, yawOf(qRotate(o.rest.q, [0, 0, 1])), yawOf(sub(o.rest.p, sh)), m)
    worst = Math.max(worst, dist(sh, wristTarget(g, qY(g.yaw), o.rest.p)) - (0.97 * armLen + leanGain))
  }
  return worst
}

export const _lerp = lerp
