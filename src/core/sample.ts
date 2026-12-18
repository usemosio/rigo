// sample(plan, frame) → pose + diagnostics. Pure: no globals, no history, no DOM, no renderer.
// Order per DESIGN.md: root path → gait/contacts → base pose → torso/gesture layers → head & gaze
// → limits and contact solve (legs, arms) → socket-bound props → face → (adapter, outside).
import {
  type Anchor, type Q, type V3, QI, add, addScaled, clamp, compose, dist, lerp, lerp3, norm, qAimDown, qConj, qMul, qNorm,
  qRotate, qSlerp, qX, qY, qZ, ramp, scale, smoother, sub, transformPoint, inverseTransformPoint, PI, TAU,
} from './math.ts'
import { EXPRESSIONS, NEUTRAL, blinkAt, clampFace, resolveExpression, type Face } from './face.ts'
import { footAt, rootAt, travelAt, type FootState } from './locomotion.ts'
import { solveTwoBone } from './ik.ts'
import type { ArmGoal, BodyDelta, GestureCtx } from './registry.ts'
import { sideSign } from './rig.ts'
import { frameAt, seconds, rand01 } from './score.ts'
import { motionFactors } from './personality.ts'
import { faceGroup, idleShift, locoNuance, overshootWeight, shapeWeight } from './nuance.ts'
import { propGoal, propSocket, heldAnchor, staticAnchor, type PropGoal } from './carry.ts'
import { handQuat } from './gestures.ts'
import type { CompiledTrack, Plan } from './compile.ts'
import type { Diagnostic, JointDef, Pose, Rig, Side } from './types.ts'

export type Sample = {
  readonly pose: Pose
  readonly diagnostics: readonly Diagnostic[]
  /** World positions of every rig socket. */
  readonly sockets: Readonly<Record<string, V3>>
  /** World transforms of every joint. */
  readonly world: Readonly<Record<string, Anchor>>
}
export type SampleOptions = { readonly probe?: boolean; readonly forceGrip?: string }

const jointCache = new WeakMap<Rig, Record<string, JointDef>>()
const joints = (rig: Rig) => {
  let j = jointCache.get(rig)
  if (!j) { j = Object.fromEntries(rig.joints.map(d => [d.id, d])); jointCache.set(rig, j) }
  return j
}

/** Push a chest-space hand target out of the torso (an elliptic cylinder from the hips to the shoulders). */
function outOfTorso(p: V3, d: Rig['dims']): V3 {
  const r = d.torsoDepth!, hand = 0.022 * d.height
  const top = d.chest + 0.02, bottom = -d.spine - 0.06
  if (p[1] > top || p[1] < bottom) return p
  const rx = r * 1.02 + hand, rz = r * 0.9 + hand
  const e = (p[0] / rx) ** 2 + (p[2] / rz) ** 2
  if (e >= 1) return p
  if (e < 1e-6) return [p[0], p[1], rz]
  const k = 1 / Math.sqrt(e)
  return [p[0] * k, p[1], p[2] * k]
}

export function sample(plan: Plan, frame: number): Sample {
  // Stop-motion style: hold each pose for `steps` frames (deterministic: depends only on the frame number).
  if (plan.motion && plan.motion.steps > 1) frame = Math.floor(frame / plan.motion.steps) * plan.motion.steps
  return sampleAt(plan, seconds(frame, plan))
}

type Act = { tr: CompiledTrack; w: number; local: number; u: number }
const MASK_ALIAS: Record<string, string[]> = { arms: ['arm.L', 'arm.R'], 'arm.left': ['arm.L'], 'arm.right': ['arm.R'] }
/** Does this track drive this body part? (verb parts ∩ track mask) */
const allowed = (a: Act, part: string) => {
  const m = a.tr.mask?.flatMap(x => MASK_ALIAS[x] ?? [x])
  return (!a.tr.def.parts || a.tr.def.parts.includes(part as never)) && (!m || m.includes(part))
}
const factorCache = new WeakMap<Plan, ReturnType<typeof motionFactors>>()

/** Seated weight (0 standing … 1 seated), the seat point, and the transition phase for anticipation. */
function seatState(plan: Plan, t: number): { w: number; seat?: V3; moving: number } {
  let w = 0, seat: V3 | undefined, moving = 0
  for (const s of plan.seats) {
    if (t < s.t0) break
    const dur = s.t1 - s.t0
    if (s.kind === 'sit') {
      const down = s.t0 === 0 ? 0 : Math.min(1.1, 0.6 * dur), u = down > 0 ? (t - s.t0) / down : 1
      w = smoother(u); seat = s.seat; moving = u < 1 ? Math.sin(PI * clamp(u)) : 0
    } else {
      const u = clamp((t - s.t0) / Math.max(1e-6, Math.min(dur, 1.2)))
      // Stand: lean forward first (anticipation), then rise.
      w = 1 - smoother((u - 0.2) / 0.8); seat = s.seat; moving = u < 1 ? Math.sin(PI * u) : 0
    }
  }
  return { w, seat, moving }
}

/** Effective ramp-in length (envelopes shrink for short tracks). */
const envInOf = (tr: CompiledTrack) => tr.envIn * Math.min(1, (tr.t1 - tr.t0) / Math.max(1e-9, tr.envIn + tr.envOut))

function envelope(tr: CompiledTrack, t: number): number {
  if (t < tr.t0 || t >= tr.t1) return 0
  const dur = tr.t1 - tr.t0
  const k = Math.min(1, dur / Math.max(1e-9, tr.envIn + tr.envOut))
  const a = tr.envIn * k, b = tr.envOut * k
  return (a > 0 ? ramp(t, tr.t0, tr.t0 + a) : 1) * (b > 0 ? 1 - ramp(t, tr.t1 - b, tr.t1) : 1)
}

function liftDelta(plan: Plan, t: number): V3 {
  let d: V3 = [0, 0, 0]
  for (const l of plan.lifts) if (t >= l.t0) d = addScaled(d, l.delta, smoother((t - l.t0) / (l.t1 - l.t0)))
  return d
}

type Contact = { w: number; target: V3; grasp: Q; gripping: boolean; grip?: Plan['grips'][number] }
function contactFor(plan: Plan, side: Side, t: number, forceGrip?: string): Contact | null {
  for (const g of plan.grips) {
    if (g.side !== side) continue
    const inside = (t >= g.t0 && t < g.t1) || forceGrip === g.track
    if (inside) return { w: 1, target: add(plan.world[g.targetId], g.valid ? liftDelta(plan, t) : [0, 0, 0]), grasp: g.grasp, gripping: g.valid, grip: g }
    const rel = plan.releases.find(r => r.side === side && r.t0 === g.t1)
    if (rel && t >= rel.t0 && t < rel.t1) {
      const u = (t - rel.t0) / (rel.t1 - rel.t0)
      return { w: 1 - smoother(u), target: add(plan.world[g.targetId], g.valid ? liftDelta(plan, g.t1) : [0, 0, 0]), grasp: g.grasp, gripping: false }
    }
  }
  for (const r of plan.reaches) {
    if (r.side !== side || t < r.t0 || t >= r.t1) continue
    const dur = r.t1 - r.t0
    let w = smoother((t - r.t0) / dur)
    if (!r.followedByGrip) w *= 1 - ramp(t, r.t1 - Math.min(0.35, 0.3 * dur), r.t1)
    return { w, target: r.target, grasp: r.grasp, gripping: false }
  }
  return null
}

const yawPitchRoll = (yaw: number, pitch: number, roll: number): Q => qNorm(qMul(qY(yaw), qMul(qX(pitch), qZ(roll))))

export function sampleAt(plan: Plan, t: number, opt: SampleOptions = {}): Sample {
  const rig = plan.rig, d = rig.dims, J = joints(rig)
  const frame = frameAt(t, plan)
  const diags: Diagnostic[] = []
  const diag = (x: Omit<Diagnostic, 'actor' | 'frame'>) => diags.push({ ...x, actor: plan.actor, frame })
  const has = (c: string) => rig.capabilities.includes(c)
  const local: Record<string, Anchor> = {}
  for (const j of rig.joints) local[j.id] = j.rest

  // 1. Root path.
  const rp = rootAt(plan.root, t)
  const root: Anchor = { p: rp.p, q: qY(rp.yaw) }

  // 2. Active tracks, weights from analytic envelopes.
  const acts: Act[] = []
  for (const tr of plan.tracks) {
    const w = envelope(tr, t)
    if (w <= 0) continue
    const dur = tr.t1 - tr.t0
    const lt = Math.max(0, t - tr.t0 - (tr.def.core ? 0 : plan.timingOffset))
    acts.push({ tr, w, local: lt, u: clamp(lt / dur) })
  }
  acts.sort((a, b) => a.tr.priority - b.tr.priority || (a.tr.id < b.tr.id ? -1 : 1))
  let mf = factorCache.get(plan); if (!mf) { const m0 = motionFactors(plan.personality); mf = { ...m0, overshoot: m0.overshoot * (1 - (plan.motion?.snap ?? 0)) }; factorCache.set(plan, mf) }
  const seatS = seatState(plan, t)

  // 3. Gait: feet from the world-space plan.
  const feet: Partial<Record<Side, FootState>> = {}
  if (plan.feet) for (const s of ['L', 'R'] as const) feet[s] = footAt(plan.feet, s, t, d.footLength)
  let loco = 0, runW = 0
  // loco: any root motion (suppresses idle); walkW: travelling steps only — arm swing, hip twist and bob come from
  // walking, not from turning in place (turn steps swung the arms erratically).
  let walkW = 0
  for (const s of plan.root.segs) if (t >= s.t0 && t < s.t1) { const w = ramp(t, s.t0, s.t0 + 0.15) * (1 - ramp(t, s.t1 - 0.15, s.t1)); loco = Math.max(loco, w); if (s.kind === 'run') runW = Math.max(runW, w); if (s.kind === 'walk' || s.kind === 'run' || s.kind === 'approach') walkW = Math.max(walkW, w) }
  let sMax = 0, sway = 0, zL = 0, zR = 0
  if (feet.L && feet.R) {
    for (const s of ['L', 'R'] as const) {
      const f = feet[s]!
      if (!f.planted) { const k = Math.sin(PI * f.swing); sMax = Math.max(sMax, k); sway += (s === 'L' ? -1 : 1) * k }
    }
    zL = inverseTransformPoint(root, feet.L.p)[2]; zR = inverseTransformPoint(root, feet.R.p)[2]
  }
  const stepScale = Math.max(0.05, 0.62 * d.legLength)
  const twist = -0.18 * clamp((zL - zR) / stepScale, -1.2, 1.2) * walkW

  // 4. Gesture context helpers (rest arms include gait swing).
  const sh: Partial<Record<Side, V3>> = {}
  for (const s of ['L', 'R'] as const) if (J[`shoulder.${s}`]) sh[s] = add(J[`shoulder.${s}`].rest.p, [0, 0, 0])
  const reach = d.upperArm + d.forearm + d.gripDistance
  const rest: Partial<Record<Side, ArmGoal>> = {}
  for (const s of ['L', 'R'] as const) {
    if (!sh[s]) continue
    const k = sideSign(s)
    const zOpp = s === 'L' ? zR : zL, zSame = s === 'L' ? zL : zR
    const swing = 0.42 * mf.armSwing * (1 + 0.6 * runW) * clamp((zOpp - zSame) / stepScale, -1.2, 1.2) * walkW
    const base = norm([k * Math.sin(d.armSpread), -Math.cos(d.armSpread), 0.05])
    const dir = qRotate(qX(-swing), base)
    rest[s] = { target: add(sh[s]!, scale(dir, (0.965 - 0.2 * runW) * reach)), pole: [k * 0.35, -0.1, -1], hand: handQuat(dir, [-k, 0, 0.15], s), open: NEUTRAL[`hand.${s}.open`], point: 0 }
  }
  const ctxFor = (a: Act, toChest: (p: V3) => V3): GestureCtx => ({
    t, local: a.local, start: a.tr.t0, dur: a.tr.t1 - a.tr.t0, u: a.u, weight: a.w, opts: a.tr.opts, side: a.tr.side, rig, actor: plan.actor, seed: plan.seed,
    shoulder: sh, reach, rest, prior: rest, toChest, target: id => plan.world[id], personality: plan.personality,
    expression: name => { const k = resolveExpression(name, plan.expressions); return k ? plan.expressions[k] ?? EXPRESSIONS[k] : undefined },
  })

  // 5. Body layers.
  const body: Required<BodyDelta> = { pelvisX: 0, pelvisY: 0, spinePitch: 0, spineRoll: 0, spineYaw: 0, chestPitch: 0, chestRoll: 0, chestYaw: 0, headPitch: 0, headYaw: 0, headRoll: 0 }
  const restChest = compose(compose(compose(root, J.pelvis.rest), J.spine.rest), J.chest.rest)
  const toRestChest = (p: V3) => inverseTransformPoint(restChest, p)
  for (const a of acts) {
    const b = a.tr.def.body?.(ctxFor(a, toRestChest))
    if (b) for (const k of Object.keys(b) as (keyof BodyDelta)[]) if (allowed(a, k.startsWith('head') ? 'head' : 'body')) body[k] += (b[k] ?? 0) * a.w
  }
  // Breathing on the chest only (a 'hold' quiets it a little). Weight shifts are aperiodic: seeded poses held between
  // irregular transitions, not a constant sine. A 'hold' track or locomotion suppresses them (intentional stillness).
  const holdW = acts.reduce((m, a) => (a.tr.verb === 'hold' ? Math.max(m, a.w) : m), 0)
  const breath = Math.sin(TAU * (t / (3.7 / (0.8 + 0.4 * mf.tempo))) + 0.4 * (plan.seed % 7))
  body.chestPitch += 0.012 * breath * (1 - 0.5 * holdW)
  const idle = idleShift(plan.seed, plan.actor, t, mf, d.legLength)
  const idleW = (1 - loco) * (1 - holdW), standW = idleW * (1 - seatS.w)
  body.pelvisX += idle.pelvisX * standW; body.spineRoll += idle.spineRoll * standW
  body.headRoll += idle.headRoll * idleW; body.headYaw += idle.headYaw * idleW * 0.6
  // Locomotion nuance: anticipation dip, acceleration lean, stop settle, shoulders leading turns, gaze lead.
  const ln = locoNuance(plan.root.segs, t, mf, d.legLength, rig.height - d.headRadius)
  body.pelvisY += ln.pelvisY; body.spinePitch += ln.spinePitch; body.chestPitch += ln.chestPitch; body.chestYaw += ln.chestYaw; body.headPitch += ln.headPitch
  // Posture from personality (stoop for elderly/timid), lean into a run, anticipation when sitting down or standing up.
  body.spinePitch += 0.55 * mf.stoop + 0.06 * runW; body.chestPitch += 0.35 * mf.stoop + 0.1 * runW; body.headPitch -= 0.5 * mf.stoop
  body.chestPitch += 0.42 * seatS.moving; body.spinePitch += 0.18 * seatS.moving; body.headPitch -= 0.25 * seatS.moving

  // 6. Contact targets (reach/grip) are known before the torso so the torso can lean toward them.
  const contacts: Partial<Record<Side, Contact>> = {}
  for (const s of ['L', 'R'] as const) { const c = sh[s] ? contactFor(plan, s, t, opt.forceGrip) : null; if (c && c.w > 0) contacts[s] = c }

  // 7. Pelvis and spine, with leg reach constraint (pelvis drops instead of legs hyper-extending).
  const pelvisQ = yawPitchRoll(twist, 0, 0.05 * sway * loco)
  let pelvisY = J.pelvis.rest.p[1] + body.pelvisY + walkW * 0.022 * d.legLength * mf.bob * (1 + runW) * (sMax - 0.35)
  let pelvisX = body.pelvisX + 0.12 * d.stanceWidth * sway * loco, pelvisZ = 0
  if (feet.L && feet.R && plan.feet) {
    const L = (d.thigh + d.shin) * 0.995
    const pel: Anchor = compose(root, { p: [pelvisX, pelvisY, 0], q: pelvisQ })
    // How far the pelvis must drop so both legs reach their feet at time τ (feet at τ, pelvis as now).
    const dropAt = (tau: number, report: boolean): number => {
      let drop = 0
      for (const s of ['L', 'R'] as const) {
        const f = tau === t ? feet[s]! : footAt(plan.feet!, s, tau, d.footLength)
        const ankle = add(f.p, qRotate(yawPitchRoll(f.yaw, f.pitch, 0), [0, d.ankleHeight, 0]))
        const hip = transformPoint(pel, J[`hip.${s}`].rest.p)
        const dxz = Math.hypot(hip[0] - ankle[0], hip[2] - ankle[2])
        if (dxz >= L) { if (report) diag({ code: 'STRIDE_TOO_LONG', joint: `hip.${s}`, observed: dxz, limit: L, unit: 'm', severity: 'warning', suggestion: 'Lengthen the walk duration or shorten the travel.' }); continue }
        drop = Math.max(drop, hip[1] - (ankle[1] + Math.sqrt(L * L - dxz * dxz)))
      }
      return drop
    }
    // The drop is smoothed over ±0.12 s (triangular weights) and never less than what this instant needs: the pelvis
    // lowers before a long step lands and rises gradually after the trailing foot leaves. (A weighted maximum of a few
    // samples still let the pelvis jump up several mm in one 120 Hz tick at toe-off, where the trailing leg's need
    // vanishes at once.) Gated by nearness to a move, so standing still costs one evaluation. Still analytic in t.
    let drop = dropAt(t, true)
    const nearMove = plan.root.segs.some(sg => t > sg.t0 - 0.13 && t < sg.t1 + 0.13)
    if (nearMove) {
      let sum = 0, wsum = 0
      for (let k = -4; k <= 4; k++) { const dt = k * 0.03, w = 1 - Math.abs(k) / 5; sum += w * (k === 0 ? drop : dropAt(t + dt, false)); wsum += w }
      drop = Math.max(drop, sum / wsum)
    }
    if (drop > 0) pelvisY -= drop
  }
  if (seatS.seat && seatS.w > 0) {
    // Seated: the pelvis moves back and down onto the seat; planted feet keep the legs folded through IK.
    const onSeat = inverseTransformPoint(root, add(seatS.seat, [0, d.hipDrop + 0.03 * d.height, 0]))
    pelvisX = lerp(pelvisX, onSeat[0], seatS.w); pelvisY = lerp(pelvisY, onSeat[1], seatS.w); pelvisZ = lerp(0, onSeat[2], seatS.w)
  }
  local.pelvis = { p: [pelvisX, pelvisY, pelvisZ], q: pelvisQ }

  let lean = 0
  const leanFor = (lam: number) => {
    const pel = compose(root, local.pelvis)
    const sp = compose(pel, { p: J.spine.rest.p, q: yawPitchRoll(body.spineYaw, body.spinePitch + 0.4 * lam, body.spineRoll) })
    return compose(sp, { p: J.chest.rest.p, q: yawPitchRoll(body.chestYaw - 0.8 * twist, body.chestPitch + 0.6 * lam, body.chestRoll) })
  }
  for (const s of ['L', 'R'] as const) {
    const c = contacts[s]
    if (!c) continue
    const wrist = sub(c.target, qRotate(c.grasp, [0, -d.gripDistance, 0]))
    const ok = (lam: number) => dist(transformPoint(leanFor(lam), sh[s]!), wrist) <= (d.upperArm + d.forearm) * 0.995
    let need = 0
    if (!ok(0)) {
      if (!ok(plan.maxLean)) need = plan.maxLean
      else { let lo = 0, hi = plan.maxLean; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m } need = hi }
    }
    lean = Math.max(lean, need * c.w)
  }
  local.spine = { p: J.spine.rest.p, q: yawPitchRoll(body.spineYaw, body.spinePitch + 0.4 * lean, body.spineRoll) }
  local.chest = { p: J.chest.rest.p, q: yawPitchRoll(body.chestYaw - 0.8 * twist, body.chestPitch + 0.6 * lean, body.chestRoll) }
  const pelvisW = compose(root, local.pelvis)
  const chestW = compose(compose(pelvisW, local.spine), local.chest)
  const toChest = (p: V3) => inverseTransformPoint(chestW, p)

  // 8. Head and gaze: gaze leads, head follows within limits, eyes take the remainder.
  let gazeWorld: V3 | undefined
  let eyeX = 0, eyeY = 0
  {
    const neckW0 = compose(chestW, J.neck.rest)
    const headCenter = transformPoint(compose(neckW0, J.head.rest), [0, d.headCenter, 0])
    const fwd = qRotate(chestW.q, [0, 0, 1])
    const sources: { dir: V3; w: number; p: V3 }[] = []
    const addSource = (tgt: V3 | string | null | undefined, w: number) => {
      const p = typeof tgt === 'string' ? plan.world[tgt] : tgt
      if (p) sources.push({ dir: norm(sub(p, headCenter)), w, p })
    }
    for (const a of acts) {
      if (a.tr.verb === 'lookAt') addSource(String(a.tr.opts.target ?? ''), a.w)
      else if (a.tr.def.gaze && allowed(a, 'gaze')) addSource(a.tr.def.gaze(ctxFor(a, toChest)), a.w)
    }
    // Eyes go to an object before and while the hand takes or sets it down.
    for (const [id, tl] of Object.entries(plan.carry)) {
      const prop = plan.props[id]; if (!prop) continue
      const seg = tl.segs.find(sg => (sg.kind === 'take' || sg.kind === 'place') && t >= sg.t0 - 0.3 && t < sg.t1)
      if (!seg) continue
      const u = (t - seg.t0) / Math.max(1e-6, seg.t1 - seg.t0)
      const w = 0.85 * smoother(clamp((t - (seg.t0 - 0.3)) / 0.3)) * (1 - smoother(clamp((u - (seg.kind === 'take' ? 0.65 : 0.8)) / 0.3)))
      const at = seg.kind === 'place' && seg.target ? seg.target.p : transformPoint(staticAnchor(tl, prop, seg.t0), prop.handle)
      if (w > 0) addSource(at, w)
    }
    // Gaze lead toward the next destination fills in where nothing else directs the eyes.
    if (ln.gaze) { const explicit = sources.reduce((s, x) => s + x.w, 0); addSource(ln.gaze.p, ln.gaze.w * (1 - clamp(explicit))) }
    let tw = sources.reduce((s, x) => s + x.w, 0)
    const k = tw > 1 ? 1 / tw : 1
    let dir: V3 = scale(fwd, Math.max(0, 1 - tw * k))
    for (const s of sources) dir = addScaled(dir, s.dir, s.w * k)
    dir = norm(dir, fwd)
    if (sources.length) gazeWorld = sources.reduce((best, s) => (s.w > best.w ? s : best)).p
    const dl = qRotate(qConj(chestW.q), dir)
    const yaw = Math.atan2(dl[0], dl[2]), pitch = Math.atan2(-dl[1], Math.hypot(dl[0], dl[2]))
    const hy = 0.85 * clamp(yaw, -1.05, 1.05), hp = 0.85 * clamp(pitch, -0.45, 0.55)
    const ry = yaw - hy, rpitch = pitch - hp
    eyeX = clamp(ry / 0.38, -1, 1); eyeY = clamp(-rpitch / 0.3, -1, 1)
    if (!sources.length) {
      // Idle saccades: brief, seeded glances so a still face is not dead (no randomness at sample time).
      const period = 2.2 - 0.9 * mf.fidget, k = Math.floor(t / period), u = t / period - k
      const hold = u > 0.05 && u < 0.05 + 0.35 * rand01(plan.seed, plan.actor + '/sacc/len', k)
      if (hold) { eyeX += 0.35 * (rand01(plan.seed, plan.actor + '/sacc/x', k) - 0.5); eyeY += 0.2 * (rand01(plan.seed, plan.actor + '/sacc/y', k) - 0.5) }
    }
    if (Math.abs(ry) > 0.38 + 1e-3 || Math.abs(rpitch) > 0.3 + 1e-3)
      diag({ code: 'GAZE_LIMIT', joint: 'head', observed: Math.max(Math.abs(ry) - 0.38, Math.abs(rpitch) - 0.3), limit: 0, unit: 'rad', severity: 'info', suggestion: 'Gaze target is outside head + eye range; turn the body toward it.' })
    tw = 0
    local.neck = { p: J.neck.rest.p, q: yawPitchRoll(0.35 * hy, 0.35 * hp, 0) }
    local.head = { p: J.head.rest.p, q: yawPitchRoll(0.65 * hy + body.headYaw, 0.65 * hp + body.headPitch, body.headRoll) }
  }

  // 9. Legs: analytic two-bone IK to the planned feet, stable forward knee pole.
  if (feet.L && feet.R) {
    const fwd = qRotate(root.q, [0, 0, 1])
    for (const s of ['L', 'R'] as const) {
      const f = feet[s]!
      const footQ = yawPitchRoll(f.yaw, f.pitch, 0)
      const ankleT = add(f.p, qRotate(footQ, [0, d.ankleHeight, 0]))
      const hipW = compose(pelvisW, J[`hip.${s}`].rest)
      const pole = norm(add(fwd, scale(qRotate(root.q, [1, 0, 0]), sideSign(s) * 0.12)))
      const ik = solveTwoBone(hipW.p, ankleT, d.thigh, d.shin, pole, 0.9995)
      if (ik.miss > 1e-3) diag({ code: 'FOOT_UNREACHABLE', joint: `ankle.${s}`, observed: ik.miss, limit: 1e-3, unit: 'm', severity: 'warning', suggestion: 'Foot target is out of leg reach; check stride and pelvis height.' })
      const thighQ = qAimDown(sub(ik.mid, hipW.p), ik.bend)
      const shinQ = qAimDown(sub(ik.end, ik.mid), ik.bend)
      local[`hip.${s}`] = { p: J[`hip.${s}`].rest.p, q: qNorm(qMul(qConj(pelvisW.q), thighQ)) }
      local[`knee.${s}`] = { p: J[`knee.${s}`].rest.p, q: qNorm(qMul(qConj(thighQ), shinQ)) }
      local[`ankle.${s}`] = { p: J[`ankle.${s}`].rest.p, q: qNorm(qMul(qConj(shinQ), footQ)) }
    }
  }

  // 10. Arms: blend gesture goals in chest space by priority; contacts (reach/grip) override last.
  const handOpen: Partial<Record<Side, number>> = {}, handPoint: Partial<Record<Side, number>> = {}
  const goals: Partial<Record<Side, { target: V3; pole: V3; hand: Q; open: number; point: number }>> = {}
  for (const s of ['L', 'R'] as const) if (rest[s]) { const r = rest[s]!; goals[s] = { target: r.target, pole: r.pole, hand: r.hand ?? QI, open: r.open ?? 0.55, point: 0 } }
  // Seated: hands rest on the thighs near the knees.
  if (seatS.w > 0 && feet.L) for (const s of ['L', 'R'] as const) {
    const gl = goals[s]; if (!gl || !J[`hip.${s}`]) continue
    const fwd = qRotate(root.q, [0, 0, 1]), hipW = transformPoint(compose(root, local.pelvis), J[`hip.${s}`].rest.p)
    const thigh = add(add(hipW, scale(fwd, d.thigh * 0.75)), [0, 0.02 * d.height, 0])
    const k = sideSign(s)
    goals[s] = { ...gl, target: lerp3(gl.target, toChest(thigh), seatS.w * (1 - seatS.moving * 0.5)), pole: lerp3(gl.pole, [k * 0.8, -0.3, -0.6], seatS.w), hand: qSlerp(gl.hand, handQuat([0, -0.4, 1], [-k, -0.5, 0], s), seatS.w), open: lerp(gl.open, 0.7, seatS.w) }
  }
  for (const a of acts) {
    const prior: Partial<Record<Side, ArmGoal>> = {}
    for (const sd of ['L', 'R'] as const) if (goals[sd]) prior[sd] = goals[sd]
    const g = a.tr.def.arms?.({ ...ctxFor(a, toChest), prior })
    if (!g) continue
    // The arm overshoots slightly and settles; the wrist follows the arm and the fingers follow the wrist.
    const wArm = overshootWeight(a.w, t, a.tr.t0, envInOf(a.tr), mf)
    const wWrist = shapeWeight(a.w, t, a.tr.t0, a.tr.t1, 1.7, 0.6), wFingers = shapeWeight(a.w, t, a.tr.t0, a.tr.t1, 2.4, 0.45)
    for (const s of ['L', 'R'] as const) {
      const x = g[s], cur = goals[s]
      if (!x || !cur || !allowed(a, `arm.${s}`)) continue
      goals[s] = { target: lerp3(cur.target, x.target, wArm), pole: lerp3(cur.pole, x.pole, a.w), hand: x.hand ? qSlerp(cur.hand, x.hand, wWrist) : cur.hand, open: lerp(cur.open, x.open ?? cur.open, wFingers), point: lerp(cur.point, x.point ?? 0, wFingers) }
    }
  }
  // Carried props drive the hands (above gestures, below explicit reach/grip contacts).
  const carryGoals: { id: string; goal: PropGoal }[] = []
  for (const [id, tl] of Object.entries(plan.carry)) {
    const prop = plan.props[id]; if (!prop) continue
    const goal = propGoal(tl, prop, t, chestW); if (!goal) continue
    carryGoals.push({ id, goal })
    const two = goal.hands.length === 2
    for (const s of goal.hands) {
      const cur = goals[s]; if (!cur || !sh[s]) continue
      const k = sideSign(s), tw = transformPoint(goal.anchor, propSocket(prop, s, two)), tc = toChest(tw)
      const fingers = norm([tc[0] - sh[s]![0] * 0.3, (tc[1] - sh[s]![1]) * 0.25, Math.max(0.3, tc[2])])
      const hand = two ? handQuat(fingers, [-k, 0, 0], s) : handQuat(fingers, [-k * 0.6, 0.5, 0], s)
      // Taking: the hand travels on an arc that arrives from above (it does not cut through the surface the prop is on).
      let target = lerp3(cur.target, tc, goal.weight)
      if (goal.seg.kind === 'take' && !goal.held) {
        const p0 = cur.target, w = goal.weight, span = dist(p0, tc)
        const ctrl: V3 = [(p0[0] + tc[0]) / 2, Math.max(p0[1], tc[1]) + Math.max(0.05, 0.4 * span), (p0[2] + tc[2]) / 2 + 0.25 * span]
        target = add(add(scale(p0, (1 - w) * (1 - w)), scale(ctrl, 2 * w * (1 - w))), scale(tc, w * w))
      }
      goals[s] = { target, pole: lerp3(cur.pole, [k * 0.9, -1, -0.4], goal.weight), hand: qSlerp(cur.hand, hand, goal.weight), open: lerp(cur.open, goal.held ? 0.12 : 0.9, goal.weight), point: lerp(cur.point, 0, goal.weight) }
    }
  }
  const handW: Partial<Record<Side, Q>> = {}
  for (const s of ['L', 'R'] as const) {
    const gl = goals[s]
    if (!gl) continue
    const k = sideSign(s)
    let target = gl.target, pole = gl.pole, hand = gl.hand, open = gl.open, point = gl.point
    const c = contacts[s]
    if (c) {
      const tC = toChest(c.target), gC = qNorm(qMul(qConj(chestW.q), c.grasp))
      target = lerp3(target, tC, c.w); pole = lerp3(pole, [k * 0.8, -1, -0.5], c.w); hand = qSlerp(hand, gC, c.w)
      open = lerp(open, c.gripping ? 0.12 : 0.95, c.w); point = lerp(point, 0, c.w)
    }
    // Keep hands out of the torso (gestures and carries; contacts with external targets are left alone).
    if (!c && d.torsoDepth) target = outOfTorso(target, d)
    // Soft reach limit for gestures: approach full extension smoothly (an overshooting target past reach snapped the arm straight).
    if (!c && sh[s]) {
      const R = d.upperArm + d.forearm + d.gripDistance, v = sub(target, sh[s]!), L0 = Math.hypot(v[0], v[1], v[2]), knee = 0.88 * R, band = 0.1 * R
      if (L0 > knee) target = add(sh[s]!, scale(v, (knee + band * Math.tanh((L0 - knee) / band)) / L0))
    }
    const shW = compose(chestW, J[`shoulder.${s}`].rest)
    const hq = qNorm(qMul(chestW.q, hand))
    const gripW = transformPoint(chestW, target)
    const wristT = sub(gripW, qRotate(hq, [0, -d.gripDistance, 0]))
    const ik = solveTwoBone(shW.p, wristT, d.upperArm, d.forearm, qRotate(chestW.q, norm(pole)), 0.9995)
    if (c && c.w > 0.999 && ik.miss > 0.01 * rig.height)
      diag({ code: 'REACH_SHORT', joint: `wrist.${s}`, observed: ik.miss, limit: 0.01 * rig.height, unit: 'm', severity: 'warning', suggestion: 'Hand cannot reach the contact target; see UNREACHABLE_TARGET in the plan diagnostics.' })
    const bendBack = scale(ik.bend, -1)
    const upperQ = qAimDown(sub(ik.mid, shW.p), bendBack)
    const foreQ = qAimDown(sub(ik.end, ik.mid), bendBack)
    local[`shoulder.${s}`] = { p: J[`shoulder.${s}`].rest.p, q: qNorm(qMul(qConj(chestW.q), upperQ)) }
    local[`elbow.${s}`] = { p: J[`elbow.${s}`].rest.p, q: qNorm(qMul(qConj(upperQ), foreQ)) }
    local[`wrist.${s}`] = { p: J[`wrist.${s}`].rest.p, q: qNorm(qMul(qConj(foreQ), hq)) }
    handOpen[s] = open; handPoint[s] = point; handW[s] = hq
  }

  // 11. World transforms and sockets.
  const pose0: Pose = { root, local, face: {}, contacts: [], props: {} }
  const world: Record<string, Anchor> = {}
  for (const j of rig.joints) world[j.id] = compose(j.parent ? world[j.parent] : pose0.root, local[j.id])
  const sockets: Record<string, V3> = {}
  for (const [id, s] of Object.entries(rig.sockets)) if (world[s.joint]) sockets[id] = transformPoint(world[s.joint], s.local.p)

  // 12. Props bound to sockets (attach/release without pops; invalid grips never move the prop).
  const props: Record<string, Anchor> = {}
  const holding: string[] = []
  for (const p of Object.values(plan.props)) {
    let a: Anchor = plan.carry[p.id] ? staticAnchor(plan.carry[p.id], p, t) : p.rest
    const cg = carryGoals.find(c => c.id === p.id)
    if (cg?.goal.held) {
      a = heldAnchor(cg.goal, p, { L: sockets['grip.L'], R: sockets['grip.R'] }); holding.push(p.id)
      // Collision diagnostic: a carried prop should not sit inside the torso.
      const sp = world.spine?.p, ne = world.neck?.p
      if (sp && ne) {
        const ax = sub(ne, sp), L2 = Math.max(1e-9, ax[0] ** 2 + ax[1] ** 2 + ax[2] ** 2), v = sub(a.p, sp)
        const c = add(sp, scale(ax, clamp((v[0] * ax[0] + v[1] * ax[1] + v[2] * ax[2]) / L2))), lim = (d.torsoDepth ?? 0.12) * 0.55
        if (dist(c, a.p) < lim) diag({ code: 'PROP_IN_BODY', target: p.id, observed: dist(c, a.p), limit: lim, unit: 'm', severity: 'warning', suggestion: `Prop ${p.id} is inside the torso; carry it further forward (at: 'offer') or use a smaller prop.` })
      }
    }
    for (const g of plan.grips) {
      if (g.prop !== p.id || !g.valid) continue
      if ((t >= g.t0 && t < g.t1) || opt.forceGrip === g.track) a = { p: add(sockets[`grip.${g.side}`], g.offset), q: p.rest.q }
      else if (t >= g.t1) a = g.release
    }
    props[p.id] = a
  }
  for (const g of plan.grips) if (g.valid && ((t >= g.t0 && t < g.t1) || opt.forceGrip === g.track) && !holding.includes(g.prop)) holding.push(g.prop)

  // 13. Face: baseline expression, acting deltas, gaze, blinks, hands.
  const face: Face = { ...NEUTRAL }
  let replace = 0
  for (const a of acts) if (a.tr.def.replacesBaseline && a.tr.def.face) replace += a.w
  const baseline = plan.expressions[plan.baseline] ?? EXPRESSIONS[plan.baseline] ?? {}
  for (const [ch, v] of Object.entries(baseline)) face[ch] = (face[ch] ?? 0) + v * (1 - clamp(replace))
  for (const a of acts) {
    if (!allowed(a, 'face')) continue
    const ctx = ctxFor(a, toChest)
    const f = a.tr.def.face?.(ctx)
    if (!f) continue
    // Overlapping action in the face: brows and eyes lead, mouth and cheeks follow and release last — both in the
    // verb's own animation time (verbs that animate internally) and in the layer weight (verbs that rely on the envelope).
    const shifted = (dt: number) => { const local = Math.max(0, a.local + dt); return a.tr.def.face!({ ...ctx, local, u: clamp(local / Math.max(1e-6, ctx.dur)) }) }
    const fLead = shifted(0.06), fLag = shifted(-0.08)
    const wLead = shapeWeight(a.w, t, a.tr.t0, a.tr.t1, 0.6, 1.6), wLag = shapeWeight(a.w, t, a.tr.t0, a.tr.t1, 1.6, 0.6)
    for (const [ch, v] of Object.entries(f)) {
      const g = faceGroup(ch)
      face[ch] = (face[ch] ?? 0) + (g === 'lead' ? (fLead[ch] ?? v) * wLead : g === 'lag' ? (fLag[ch] ?? v) * wLag : v * a.w)
    }
  }
  face['eye.x'] += eyeX; face['eye.y'] += eyeY
  const blink = blinkAt(plan.blinks, t) * (1 - clamp(face.squint * 1.5))
  face['lid.L'] = face['lid.L'] + (1 - face['lid.L']) * blink
  face['lid.R'] = face['lid.R'] + (1 - face['lid.R']) * blink
  for (const s of ['L', 'R'] as const) { if (handOpen[s] !== undefined) face[`hand.${s}.open`] = handOpen[s]!; if (handPoint[s] !== undefined) face[`hand.${s}.point`] = handPoint[s]! }

  const contactList: { socket: string; target: string; weight: number }[] = []
  for (const s of ['L', 'R'] as const) if (feet[s]?.planted) contactList.push({ socket: `sole.${s}`, target: 'floor', weight: 1 })
  for (const s of ['L', 'R'] as const) { const c = contacts[s]; if (c?.gripping && c.grip) contactList.push({ socket: `grip.${s}`, target: c.grip.targetId, weight: 1 }) }

  const pose: Pose = { root, local, face: clampFace(face), gazeWorld, contacts: contactList, props, travel: travelAt(plan.root, t), holding }
  return { pose, diagnostics: diags, sockets, world }
}

