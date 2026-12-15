// Object handling (opt-in): reach for a solid on a surface, close the fingers, lift it, present it, put it
// back exactly where it was, release, retract. Works on top of any base body pose (a world joint map), so
// it can follow Rigo's own sampler or a baked locomotion track.
//
// Everything specific to a scene (which objects, when, how they are presented) comes in as data. The grasp,
// the reach, the lean, the shoulder shift, the wrist and the fingers are derived from the object's shape,
// size and transform, the actor's measurements and the approach direction. The sub-phase timing is the
// Pak Arif V5 reference's, expressed as fractions of each action's duration, with ordering enforced:
// fingers close before anything lifts, the object is home before the fingers open.
import { type Anchor, type Q, type V3, add, addScaled, clamp, compose, cross, dist, dot, invert, lerp3, norm, qConj, qMul, qNorm, qRotate, qSlerp, qY, scale, smooth, smoother, sub, transformPoint, wrap, yawOf } from './math.ts'
import { solveTwoBone } from './ik.ts'
import { sideSign } from './rig.ts'
import type { Diagnostic, Rig, Side } from './types.ts'
import { type HandModel, type HandPose, handModel, handPoseToChannels, handSurface, qEulerXYZ, relaxedHand } from './handmodel.ts'
import { type GraspFrame, type Shape, graspFrame, graspFrameQ, sdfWorld, solveHand, wristFromFrame, wristTarget } from './grasp.ts'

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
  /** Presentation turn of the object while shown (radians, world Euler YXZ about the object). */
  readonly present?: Presentation
}
export type HandlingInput = {
  readonly fps: number
  readonly objects: readonly HandledObject[]
  readonly actions: readonly HandleAction[]
  readonly supports?: readonly Support[]
  /** Actor heading (world yaw) while handling; default: from the base pose's pelvis. */
  readonly heading?: number
}

type ActionPlan = HandleAction & {
  readonly hand: Side
  readonly t0: number; readonly t1: number; readonly k: number
  readonly obj: HandledObject
  readonly grasp: GraspFrame
  readonly lean: number
  readonly yawBody: number
  readonly arcUp: number
  readonly arcBack: number
  /** Unreachable fallback: how far short of the grasp the hand stops (metres, towards the shoulder). */
  readonly shortfall: number
  readonly reachable: boolean
  readonly predictedMiss: number
}
export type HandlingPlan = {
  readonly rig: Rig
  readonly fps: number
  readonly objects: readonly HandledObject[]
  readonly supports: readonly Support[]
  readonly actions: readonly ActionPlan[]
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
  /** Angle between the forearm axis and the palm's long axis (degrees). */
  readonly wristDeg: number
  readonly reachable: boolean
  /** Attentive lean envelope 0..1 of the active action. */
  readonly lean: number
}

// --------------------------------------------------------------------------- timing
const GATE = (u: number, a: number, b: number, c: number, d: number) => smoother((u - a) / (b - a)) - smoother((u - c) / (d - c))
const SM = (u: number, a: number, b: number) => smooth((u - a) / (b - a))
/** Reference slot length (seconds) the sub-phase marks below are expressed in. */
const SLOT = 4.5
const PHASE = { contact: [0.02, 0.93, 4.0, 4.5], grip: [0.93, 1.26, 3.7, 3.99], lift: [1.32, 2.23, 2.82, 3.65], show: [1.69, 2.26, 2.6, 3.45], roll: [1.96, 2.52, 2.65, 3.17], wrist: [0.056, 0.738, 4.17, 4.5], open: [0.04, 0.82, 4.05, 4.49] } as const
const FINGER_DELAY = { close: 0.021, release: 0.019 }

export function phases(u: number, reachable = true) {
  const g = (p: readonly number[]) => GATE(u, p[0], p[1], p[2], p[3])
  const on = reachable ? 1 : 0
  return {
    contact: g(PHASE.contact), grip: on * g(PHASE.grip), lift: on * g(PHASE.lift), show: on * g(PHASE.show), roll: on * g(PHASE.roll), wrist: g(PHASE.wrist), open: g(PHASE.open),
    lean: GATE(u, -0.05, 0.86, 1.32, 2.32) + GATE(u, 2.73, 3.64, 4.02, 4.5),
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
const UPPER = ['spine', 'chest', 'neck', 'head', 'shoulder.L', 'shoulder.R', 'elbow.L', 'elbow.R', 'wrist.L', 'wrist.R'] as const
const LEAN_BASE = 0.129, LEAN_MAX = 0.36

// --------------------------------------------------------------------------- plan
export function planHandling(rig: Rig, input: HandlingInput, base: (frame: number) => World): HandlingPlan {
  const d = rig.dims, fps = input.fps
  const sizeScale = (d.upperArm + d.forearm) / 0.4716
  const objects = new Map(input.objects.map(o => [o.id, o]))
  const diags: Diagnostic[] = []
  const hands = { L: handModel(d, 'L'), R: handModel(d, 'R') }
  const actions: ActionPlan[] = []
  const sorted = [...input.actions].sort((a, b) => a.start - b.start)
  for (const a of sorted) {
    const obj = objects.get(a.object)
    if (!obj) { diags.push({ code: 'UNKNOWN_PROP', actor: rig.id, frame: a.start, target: a.object, severity: 'error', suggestion: `Handle action names object "${a.object}" which is not in the handling objects.` }); continue }
    const hand: Side = a.hand ?? 'L'
    const prev = actions.filter(x => x.hand === hand).at(-1)
    if (prev && a.start < prev.end) diags.push({ code: 'OVERLAPPING_ACTIONS', actor: rig.id, frame: a.start, target: a.object, severity: 'error', suggestion: `Hand ${hand} is still busy with "${prev.object}" until frame ${prev.end}.` })
    const t0 = a.start / fps, t1 = a.end / fps, k = (t1 - t0) / SLOT
    const w = base(Math.round(a.start + 1.0 * k * fps))
    const h = input.heading ?? headingOf(w)
    const sh = w[`shoulder.${hand}`].p, s = sideSign(hand)
    const objYaw = yawOf(qRotate(obj.rest.q, [0, 0, 1]))
    const approach = yawOf(sub(obj.rest.p, sh))
    const grasp = graspFrame(obj.shape, objYaw, approach, hands[hand])
    const rel = wrap(approach - h)
    const yawBody = clamp(0.5 * rel - s * 0.1, -0.5, 0.5)
    const draft: ActionPlan = { ...a, hand, t0, t1, k, obj, grasp, lean: LEAN_BASE, yawBody, arcUp: 0.08 * sizeScale, arcBack: -0.041 * sizeScale, shortfall: 0, reachable: true, predictedMiss: 0 }
    // Lean only as much as the reach needs (never less than the attentive base lean).
    const missAt = (lean: number) => {
      const p = { ...draft, lean }
      let worst = 0
      for (const u of [1.0, 1.3, 2.4, 3.66]) {
        const fr = a.start + u * k * fps
        const r = poseHandlingWith({ rig, fps, objects: input.objects, supports: input.supports ?? [], actions: [...actions, p], hands, handlingHands: [hand], diagnostics: [], sizeScale }, base(Math.round(fr)), fr)
        worst = Math.max(worst, r.metrics.ikMiss)
      }
      return worst
    }
    let lean = LEAN_BASE, miss = missAt(lean)
    if (miss > 0.0005) {
      let lo = LEAN_BASE, hi = LEAN_MAX
      if (missAt(hi) <= 0.0005) { for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (missAt(mid) <= 0.0005) hi = mid; else lo = mid } lean = hi; miss = missAt(lean) } else { lean = LEAN_MAX; miss = missAt(lean) }
    }
    const reachable = miss <= 0.0005
    if (!reachable) diags.push({ code: 'UNREACHABLE_TARGET', actor: rig.id, frame: a.start, target: a.object, observed: +(miss * 1000).toFixed(1), limit: 0.5, unit: 'mm', severity: 'warning', suggestion: `"${a.object}" is ${(miss * 1000).toFixed(0)} mm beyond the ${hand} hand even with a ${LEAN_MAX.toFixed(2)} rad lean. The hand reaches towards it and stays open; the object is not moved. Move the actor or the object closer.` })
    let plan: ActionPlan = { ...draft, lean, reachable, predictedMiss: miss }
    if (!reachable) {
      // Measured fallback: the open hand reaches towards the object and stops 10 mm short of it.
      for (let sf = 0; sf <= 0.3; sf += 0.005) {
        const p = { ...plan, shortfall: sf * sizeScale }
        let clear = Infinity
        for (const u of [0.6, 0.8, 0.93, 1.5, 2.5, 3.5, 4.0, 4.1]) {
          const fr = a.start + u * k * fps
          const r = poseHandlingWith({ rig, fps, objects: input.objects, supports: input.supports ?? [], actions: [...actions, p], hands, handlingHands: [hand], diagnostics: [], sizeScale }, base(Math.round(fr)), fr)
          for (const q of handPoints(hands[hand], r.world[`wrist.${hand}`], r.hands[hand])) clear = Math.min(clear, sdfWorld(obj.shape, obj.rest, q))
        }
        plan = p
        if (clear >= 0.01) break
      }
    }
    // Approach arc: the lowest of a few candidate arcs (from behind, then from the front) along which the
    // open hand clears the neighbouring objects by 8 mm and does not enter the target before touching it.
    const candidates: [number, number][] = []
    for (const up of [0.08, 0.1, 0.124, 0.15, 0.18, 0.22]) for (const back of [-0.041, 0.043]) candidates.push([up * sizeScale, back * sizeScale])
    let chosen: ActionPlan | undefined, bestScore = -Infinity, bestPlan = plan
    for (const [up, back] of candidates) {
      const p = { ...plan, arcUp: up, arcBack: back }
      let other = Infinity, self = Infinity, surface = Infinity
      for (const u of [...Array.from({ length: 18 }, (_, i) => 0.05 + i * 0.047), ...Array.from({ length: 12 }, (_, i) => 4.0 + i * 0.04)]) {
        const fr = a.start + u * k * fps
        const r = poseHandlingWith({ rig, fps, objects: input.objects, supports: input.supports ?? [], actions: [...actions, p], hands, handlingHands: [hand], diagnostics: [], sizeScale }, base(Math.round(fr)), fr)
        const pts = handPoints(hands[hand], r.world[`wrist.${hand}`], r.hands[hand])
        for (const o of input.objects) for (const q of pts) { const v = sdfWorld(o.shape, r.props[o.id], q); if (o.id === a.object) self = Math.min(self, v); else other = Math.min(other, v) }
        for (const sp of input.supports ?? []) for (const q of pts) surface = Math.min(surface, supportDistance(sp, q))
      }
      const score = Math.min(other - 0.008, self, surface - 0.005)
      if (score >= 0) { chosen = p; break }
      if (score > bestScore) { bestScore = score; bestPlan = p }
    }
    plan = chosen ?? bestPlan
    if (!chosen) diags.push({ code: 'APPROACH_CLEARANCE', actor: rig.id, frame: a.start, target: a.object, observed: +(bestScore * 1000).toFixed(1), unit: 'mm', severity: 'warning', suggestion: 'No candidate approach arc keeps the open hand clear of the objects; give the objects more room.' })
    actions.push(plan)
  }
  return { rig, fps, objects: input.objects, supports: input.supports ?? [], actions, hands, handlingHands: [...new Set(actions.map(a => a.hand))], diagnostics: diags, sizeScale }
}

/** Signed distance from a world point to a support slab. */
export function supportDistance(sp: Support, p: V3): number {
  return sdfWorld({ kind: 'box', size: sp.size, round: 0.0001 }, { p: sp.center, q: qY(sp.yaw ?? 0) }, p)
}

/** World-space surface samples of a posed hand. */
export function handPoints(m: HandModel, wrist: Anchor, pose: HandPose): V3[] {
  return handSurface(m, pose).map(p => transformPoint(wrist, p))
}

// --------------------------------------------------------------------------- per frame
export function poseHandling(plan: HandlingPlan, base: World, frame: number): HandlingFrame {
  return poseHandlingWith(plan, base, frame)
}

function poseHandlingWith(plan: HandlingPlan, base: World, frame: number): HandlingFrame {
  const { rig, fps } = plan, d = rig.dims, t = frame / fps
  const world: Record<string, Anchor> = {}
  for (const [k, v] of Object.entries(base)) world[k] = v
  const owners: Record<string, 'base' | 'handling'> = {}
  for (const k of Object.keys(base)) owners[k] = 'base'
  const props: Record<string, Anchor> = {}
  for (const o of plan.objects) props[o.id] = o.rest
  const face: Record<string, number> = {}
  const acts = plan.actions
  const hands: Record<Side, HandPose> = { L: relaxedHand('L', t), R: relaxedHand('R', t) }
  const empty: HandlingMetrics = { frame, action: -1, contact: 0, grip: 0, gripMin: 0, lift: 0, ikMiss: 0, offset: 0, wristDeg: 0, reachable: true, lean: 0 }
  if (!acts.length) { for (const s of ['L', 'R'] as const) handPoseToChannels(s, hands[s], face); return { world, props, face, hands, metrics: empty, owners } }

  const h = headingOf(base), qH = qY(h)
  const first = acts[0], last = acts[acts.length - 1]
  const ready = smoother((t - (first.t0 - 0.01)) / 0.56) - smoother((t - (last.t1 - 0.54)) / 0.93)
  // Active action: the one whose span holds t, else the last one that ended (all its gates are then 0).
  let ai = acts.findIndex(a => t >= a.t0 && t < a.t1)
  if (ai < 0) { ai = -1; for (let i = 0; i < acts.length; i++) if (acts[i].t0 <= t) ai = i }
  const a = ai >= 0 ? acts[ai] : first
  const u = ai >= 0 ? (t - a.t0) / a.k : -10
  const ph = phases(u, a.reachable)
  const s = sideSign(a.hand)
  const hs = plan.sizeScale

  // 1. Body: attentive forward lean while reaching and returning, a turn towards the object, breathing sway.
  const lean = ai >= 0 ? ph.lean : 0
  const contact = ai >= 0 ? ph.contact : 0, lift = ai >= 0 ? ph.lift : 0
  const pitch = a.lean * lean + 0.027 * ready + 0.011 * Math.sin(3.6 * t)
  const qBodyLocal = qEulerXYZ(pitch, a.yawBody * contact, -s * (0.042 * lean * (a.lean / LEAN_BASE)) + s * 0.029 * lift)
  const qBody = qMul(qMul(qH, qBodyLocal), qConj(qH))
  const pivot = base.pelvis.p
  for (const id of UPPER) {
    const b = world[id]; if (!b) continue
    world[id] = { p: add(pivot, qRotate(qBody, sub(b.p, pivot))), q: qNorm(qMul(qBody, b.q)) }
    owners[id] = 'handling'
  }

  // 2. Objects and the handling arm.
  let ikMiss = 0, offset = 0, wristDeg = 0, gripMin = 0
  const handPoses: Partial<Record<Side, HandPose>> = {}
  for (const side of plan.handlingHands) {
    const sd = sideSign(side)
    const mine = side === a.hand && ai >= 0
    const c = mine ? ph.contact : 0, lf = mine ? ph.lift : 0
    const sh = world[`shoulder.${side}`]
    const shP = add(sh.p, inHeading(h, [-sd * 0.026 * c * hs, (0.033 * lf - 0.012 * (mine ? lean : 0)) * hs, (0.044 * c + 0.014 * (mine ? lean : 0)) * hs]))
    world[`shoulder.${side}`] = { p: shP, q: sh.q }
    const E0 = world[`elbow.${side}`], B0 = world[`wrist.${side}`]
    const A = shP
    const act = mine ? a : acts.filter(x => x.hand === side && x.t0 <= t).at(-1) ?? acts.find(x => x.hand === side)!
    const obj = act.obj
    // Object pose: rest, or lifted towards the presentation point and turned.
    const pr = act.present ?? {}
    const show = mine ? ph.show : 0, roll = mine ? ph.roll : 0
    const qShowLocal = qEulerYXZ((pr.pitch ?? -0.37) * show, (pr.yaw ?? sd * 0.35) * show, (pr.roll ?? 0) * roll)
    const qShow = qMul(qMul(qH, qShowLocal), qConj(qH))
    const frameQ = graspFrameQ(act.grasp, qShow)
    let objP = obj.rest.p, objQ = obj.rest.q
    if (lf > 0) {
      // Presentation point: in front of the shoulder, about chin height, scaled to the arm.
      const shoulderRest = base[`shoulder.${side}`].p
      const off = pr.offset ?? [0, 0, 0]
      const at = add([shoulderRest[0], shoulderRest[1] + 0.012 * d.height, shoulderRest[2]], inHeading(h, [sd * 0.01 + off[0], off[1], 0.74 * (d.upperArm + d.forearm) + off[2]]))
      objP = lerp3(obj.rest.p, at, lf)
      objP = add(objP, [0, (0.027 * Math.sin(lf * Math.PI) + 0.014 * roll) * hs, 0])
      objQ = qNorm(qMul(qShow, obj.rest.q))
    }
    let grab = wristTarget(act.grasp, frameQ, objP)
    if (act.shortfall > 0) grab = addScaled(grab, norm(sub(A, grab)), act.shortfall)
    const homeTarget = add(base.pelvis.p, inHeading(h, [sd * (d.shoulderWidth + 0.35 * (d.upperArm + d.forearm)), (base[`shoulder.${side}`].p[1] - base.pelvis.p[1]) - 0.35 * (d.upperArm + d.forearm), 0.29 * (d.upperArm + d.forearm)]))
    const home = lerp3(B0.p, homeTarget, ready)
    const arc = inHeading(h, [sd * 0.061 * hs, act.arcUp, act.arcBack])
    const target = addScaled(lerp3(home, grab, c), arc, Math.sin(c * Math.PI))
    const restElbow = norm(sub(E0.p, A))
    const poleIdeal = inHeading(h, [sd * 0.58, -1, -0.36])
    const pole = norm(lerp3(restElbow, poleIdeal, ready))
    const sol = solveTwoBone(A, target, d.upperArm, d.forearm, pole)
    if (mine) ikMiss = sol.miss
    const E = sol.mid, B = sol.end
    // Wrist orientation: from the base pose, to a neutral reaching pose, to the grasp frame.
    const neutral = qMul(qH, qEulerYXZ(-1.39, -sd * 0.34, sd * 0.07))
    const graspQ = wristFromFrame(frameQ)
    let wq = qSlerp(qSlerp(B0.q, neutral, ready), graspQ, mine ? ph.wrist : 0)
    // Share the wrist bend with the forearm (and with the carried object, about the wrist).
    const fingersDir = qRotate(wq, [0, -1, 0]), fore = norm(sub(B, E))
    const carry = smoother((lf - 0.07) / 0.45)
    const free = (1 - smoother(((mine ? c : 0) - 0.49) / 0.465)) * ready
    const turn = qSlerp([0, 0, 0, 1], qFromTo(fingersDir, fore), 0.53 * carry + 0.66 * free)
    wq = qNorm(qMul(turn, wq))
    if (carry > 0 && mine) {
      objP = add(B, qRotate(turn, sub(objP, B)))
      objQ = qNorm(qMul(turn, objQ))
      // Grab point moved with the object: the wrist is the pivot, so it stays where IK put it.
    }
    if (mine) props[obj.id] = { p: objP, q: objQ }
    // Upper arm and forearm orientations follow their segments (minimal swing from the base pose).
    const swing = (q: Q, from: V3, to: V3) => qNorm(qMul(qFromTo(norm(from), norm(to)), q))
    world[`shoulder.${side}`] = { p: A, q: swing(world[`shoulder.${side}`].q, qRotate(world[`shoulder.${side}`].q, [0, -1, 0]), sub(E, A)) }
    world[`elbow.${side}`] = { p: E, q: swing(E0.q, qRotate(E0.q, [0, -1, 0]), sub(B, E)) }
    world[`wrist.${side}`] = { p: B, q: wq }
    for (const j of ['shoulder', 'elbow', 'wrist']) owners[`${j}.${side}`] = 'handling'
    // Fingers.
    const grip = mine ? ph.grip : 0
    const open = 0.38 + 0.23 * ready + 0.38 * (mine ? ph.open : 0) - 0.94 * grip
    const gripAt = (i: number) => (mine ? ph.finger(i) : 0)
    const near = mine && act.reachable && c > 0.5 ? { shape: obj.shape, pose: props[obj.id] } : undefined
    const hp = solveHand(plan.hands[side], world[`wrist.${side}`], clamp(open), gripAt, near)
    face[`hand.${side}.open`] = clamp(open)
    handPoses[side] = hp
    if (mine) {
      gripMin = Math.min(gripAt(0), gripAt(1), gripAt(2), gripAt(3))
      offset = dist(props[obj.id].p, obj.rest.p)
      const palmLong = qRotate(wq, [0, -1, 0])
      wristDeg = (Math.acos(clamp(dot(fore, palmLong), -1, 1)) * 180) / Math.PI
    }
  }
  for (const side of ['L', 'R'] as const) hands[side] = handPoses[side] ?? hands[side]

  // 3. Gaze: look at the next object shortly before reaching for it, follow it while it is shown.
  let gaze: V3 | undefined
  const lookW = smoother((t - (first.t0 - 0.82)) / 0.77) - smoother((t - (last.t1 - 0.83)) / 0.72)
  if (lookW > 0) {
    const focusAt = (i: number): V3 => { const ac = acts[i]; return props[ac.obj.id]?.p ?? ac.obj.rest.p }
    let idx = Math.max(0, ai)
    let g = focusAt(idx)
    const next = acts[idx + 1]
    if (next) { const w = smoother((t - (next.t0 - 0.67)) / 0.68); if (w > 0) g = lerp3(g, focusAt(idx + 1), w) }
    if (ai < 0) g = focusAt(0)
    gaze = g
    const head = world.head
    const eye = add(head.p, qRotate(head.q, [0, d.headCenter, 0.5 * d.headRadius]))
    const to = qRotate(qConj(qH), sub(g, eye))
    const yaw = Math.atan2(to[0], to[2]), pit = Math.atan2(-to[1], Math.hypot(to[0], to[2]))
    // While presenting an object the head turns only part of the way to it and the eyes do the rest, so the
    // face stays towards the viewer (showing, not inspecting).
    const sw = ai >= 0 ? ph.show : 0
    const yawLim = 1.1 - (1.1 - 0.36) * sw, pitchLim = 0.62 - (0.62 - 0.2) * sw
    const hy = clamp(0.7 * yaw, -yawLim, yawLim), hp = clamp(0.8 * pit, -0.6, pitchLim)
    const wHead = lookW * smoother((t - (first.t0 - 1.04)) / 0.55)
    const target = qMul(qH, qEulerYXZ(hp, hy, 0))
    world.head = { p: head.p, q: qNorm(qSlerp(head.q, target, wHead)) }
    owners.head = 'handling'
    face['eye.x'] = clamp((yaw - hy) / 0.35, -1, 1) * lookW
    face['eye.y'] = clamp(-(pit - hp) / 0.3, -1, 1) * lookW
  }
  for (const side of ['L', 'R'] as const) handPoseToChannels(side, hands[side], face)
  const metrics: HandlingMetrics = { frame, action: ai, object: ai >= 0 ? a.obj.id : undefined, hand: ai >= 0 ? a.hand : undefined, contact: ai >= 0 ? ph.contact : 0, grip: ai >= 0 ? ph.grip : 0, gripMin, lift, ikMiss, offset, wristDeg, reachable: a.reachable, lean }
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
 * A standing spot for handling objects on a support: the handling shoulder in line with the objects, the
 * front of the torso a hand-width from the support's near edge. Derived only from the actor's measurements,
 * the objects and the support. Returns the floor point and the heading (facing the support).
 */
export function standPoint(rig: Rig, objects: readonly HandledObject[], hand: Side, from: readonly [number, number], support?: Support): { position: [number, number]; heading: number } {
  const d = rig.dims, s = sideSign(hand)
  const c = objects.reduce<V3>((acc, o) => add(acc, o.rest.p), [0, 0, 0]).map(x => x / Math.max(1, objects.length)) as unknown as V3
  let heading = Math.atan2(c[0] - from[0], c[2] - from[1])
  if (support) { const sy = support.yaw ?? 0; let best = heading, e = Infinity; for (let k = 0; k < 4; k++) { const y = sy + (k * Math.PI) / 2, err = Math.abs(wrap(y - heading)); if (err < e) { e = err; best = wrap(y) } } heading = best }
  const fwd: V3 = [Math.sin(heading), 0, Math.cos(heading)], left: V3 = [Math.cos(heading), 0, -Math.sin(heading)] // +X at heading 0 is the actor's left
  const torsoFront = (d.torsoDepth ?? 0.15) * 0.88, gap = 0.7 * (d.torsoDepth ?? 0.15)
  let depth: number
  if (support) {
    // Near edge of the support along the facing direction.
    const half = [support.size[0] / 2, support.size[2] / 2], sy = support.yaw ?? 0
    const ax: V3 = [Math.cos(sy), 0, -Math.sin(sy)], az: V3 = [Math.sin(sy), 0, Math.cos(sy)]
    const extent = Math.abs(dot(ax, fwd)) * half[0] + Math.abs(dot(az, fwd)) * half[1]
    depth = dot(sub(support.center, [0, 0, 0]), fwd) - extent - torsoFront - gap
  } else depth = Math.min(...objects.map(o => dot(o.rest.p, fwd))) - 0.85 * (d.upperArm + d.forearm)
  const lateral = dot(c, left) - s * 0.79 * d.shoulderWidth
  const p = add(scale(fwd, depth), scale(left, lateral))
  return { position: [p[0], p[2]], heading }
}
