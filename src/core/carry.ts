// Object interaction beyond a single grip: take, carry (one or two hands, body-relative poses), place, hand over.
// A prop's held/static state is a timeline of segments; each segment's influence lasts until the next one starts.
// Props are never moved toward a hand to hide a miss: when held, the prop follows the hands that actually reached.
import { type Anchor, type Q, type V3, add, anchor, compose, lerp3, qMul, qNorm, qRotate, qSlerp, qX, qY, scale, smoother, sub, transformPoint, inverseTransformPoint, norm, len, dist } from './math.ts'
import { parseSide, sideSign } from './rig.ts'
import type { Diagnostic, PropDef, Rig, Side, Track, WorldTargets } from './types.ts'

export type CarryFacing = 'upright' | 'actor' | 'away'
export type HeldSeg = {
  readonly kind: 'carry' | 'place' | 'take'
  readonly track: string
  readonly prop: string
  readonly hands: readonly Side[]
  readonly t0: number; readonly t1: number
  readonly at?: V3 // chest-space centre (meters) for carry
  readonly tilt: number
  readonly facing: CarryFacing
  readonly target?: Anchor // world anchor for place
  readonly attached: boolean // carry that starts with the prop already in hand
  readonly blendIn: number
}
export type PropTimeline = { readonly prop: string; readonly segs: readonly HeldSeg[] }
export type HoldInterval = { readonly prop: string; readonly t0: number; readonly t1: number }

/** Named carry poses in chest space, scaled to the actor's reach and kept reachable. */
export function carryPose(rig: Rig, name: string | V3, hand: Side | 'both'): { at: V3; tilt: number; facing: CarryFacing } {
  const d = rig.dims, R = d.upperArm + d.forearm + d.gripDistance
  const sy = d.shoulderHeight, headY = d.neck + d.headPivot + d.headCenter
  const s = hand === 'both' ? 0 : sideSign(hand)
  if (Array.isArray(name)) return { at: name as unknown as V3, tilt: 0, facing: 'upright' }
  const table: Record<string, { at: V3; tilt: number; facing: CarryFacing }> = {
    read: { at: [0, Math.min(headY - d.headRadius * 0.55, sy + 0.55 * R), 0.6 * R], tilt: 0.28, facing: 'actor' },
    chest: { at: [s * 0.15 * R, sy - 0.3 * R, 0.5 * R], tilt: 0.1, facing: 'upright' },
    tray: { at: [0, sy - 0.45 * R, 0.55 * R], tilt: 0, facing: 'upright' },
    lap: { at: [0, -(d.chest + d.spine) * 0.6, 0.45 * R], tilt: -1.2, facing: 'actor' },
    present: { at: [s * 0.3 * R, sy - 0.05 * R, 0.78 * R], tilt: 0, facing: 'actor' },
    offer: { at: [s * 0.12 * R, sy - 0.2 * R, 0.85 * R], tilt: 0, facing: 'upright' },
    side: { at: [s * (d.shoulderWidth + 0.12 * R), sy - 0.86 * R, 0.08 * R], tilt: 0, facing: 'upright' },
  }
  const p = table[name as string]
  if (!p) throw new Error(`Unknown carry pose "${name}". Use ${Object.keys(table).join(' | ')} or a chest-space [x, y, z].`)
  // Keep the centre within reach of the shoulders.
  const sh: V3 = [s * d.shoulderWidth, sy, 0]
  const v = sub(p.at, sh), L = len(v)
  return L > 0.9 * R ? { ...p, at: add(sh, scale(v, (0.9 * R) / L)) } : p
}

const handsOf = (x: unknown): Side[] => (x === 'both' ? ['L', 'R'] : [parseSide(x)])

export function compileCarry(tracks: readonly (Track & { t0: number; t1: number })[], props: Readonly<Record<string, PropDef>>, world: WorldTargets, rig: Rig, actor: string): { timelines: Record<string, PropTimeline>; holds: HoldInterval[]; diags: Diagnostic[] } {
  const diags: Diagnostic[] = []
  const segs: HeldSeg[] = []
  const lastHands: Record<string, Side[]> = {}
  for (const tr of [...tracks].sort((a, b) => a.t0 - b.t0)) {
    if (tr.verb !== 'carry' && tr.verb !== 'place' && tr.verb !== 'take') continue
    const propId = String(tr.opts.prop ?? '')
    if (!props[propId]) { diags.push({ code: 'UNKNOWN_PROP', actor, frame: tr.start, severity: 'error', target: propId, suggestion: `Track ${tr.id} "${tr.verb}" names prop "${propId}" which is not in the scene's props.` }); continue }
    // Without explicit hands, continue with the hands already holding this prop.
    const hands = tr.opts.hands !== undefined || tr.opts.hand !== undefined ? handsOf(tr.opts.hands ?? tr.opts.hand) : (lastHands[propId] ?? ['R'])
    lastHands[propId] = hands
    const missing = hands.filter(s => !rig.joints.some(j => j.id === `shoulder.${s}`))
    if (missing.length) { diags.push({ code: 'UNSUPPORTED_CAPABILITY', actor, frame: tr.start, severity: 'warning', target: missing.map(s => `arm.${s === 'L' ? 'left' : 'right'}`).join(','), suggestion: `Track ${tr.id} "${tr.verb}" needs hands this rig does not have; declare a fallback or remove the track.` }); continue }
    const blendIn = typeof tr.opts.in === 'number' ? tr.opts.in : Math.min(0.45, 0.4 * (tr.t1 - tr.t0))
    if (tr.verb === 'carry') {
      const pose = carryPose(rig, (tr.opts.at as string | V3) ?? 'chest', hands.length === 2 ? 'both' : hands[0])
      segs.push({ kind: 'carry', track: tr.id, prop: propId, hands, t0: tr.t0, t1: tr.t1, at: pose.at, tilt: typeof tr.opts.tilt === 'number' ? tr.opts.tilt : pose.tilt, facing: (tr.opts.facing as CarryFacing) ?? pose.facing, attached: tr.opts.attached === true, blendIn })
    } else if (tr.verb === 'place') {
      const id = tr.opts.target
      const p = Array.isArray(id) ? (id as unknown as V3) : world[String(id)]
      if (!p) { diags.push({ code: 'UNKNOWN_TARGET', actor, frame: tr.start, severity: 'error', target: String(id), suggestion: 'Add the place target to the world targets.' }); continue }
      const yaw = typeof tr.opts.yaw === 'number' ? tr.opts.yaw : 0
      segs.push({ kind: 'place', track: tr.id, prop: propId, hands, t0: tr.t0, t1: tr.t1, tilt: 0, facing: 'upright', target: anchor(p, qY(yaw)), attached: false, blendIn })
    } else segs.push({ kind: 'take', track: tr.id, prop: propId, hands, t0: tr.t0, t1: tr.t1, tilt: 0, facing: 'upright', attached: false, blendIn })
  }
  const timelines: Record<string, PropTimeline> = {}
  const holds: HoldInterval[] = []
  for (const id of new Set(segs.map(s => s.prop))) {
    const list = segs.filter(s => s.prop === id).sort((a, b) => a.t0 - b.t0)
    let held = false, since = 0
    for (const s of list) {
      if (s.kind === 'take') { if (held) diags.push({ code: 'ALREADY_HELD', actor, frame: Math.round(s.t0 * 24), severity: 'warning', target: id, suggestion: `"${id}" is already in hand when take starts.` }); held = true; since = s.t0 + 0.6 * (s.t1 - s.t0) }
      else if (s.kind === 'carry' && !held) {
        if (!s.attached) diags.push({ code: 'CARRY_WITHOUT_TAKE', actor, frame: Math.round(s.t0 * 24), severity: 'warning', target: id, suggestion: `Carry of "${id}" starts without a take; add take before it or pass attached:true if the prop starts in hand.` })
        held = true; since = s.t0
      } else if (s.kind === 'place') { if (held) holds.push({ prop: id, t0: since, t1: s.t0 + 0.75 * (s.t1 - s.t0) }); held = false }
    }
    if (held) holds.push({ prop: id, t0: since, t1: Infinity })
    timelines[id] = { prop: id, segs: list }
  }
  return { timelines, holds, diags }
}

/** Static anchor of a prop at time t (rest, or where the last place released it). */
export function staticAnchor(tl: PropTimeline | undefined, prop: PropDef, t: number): Anchor {
  let a: Anchor = prop.rest
  for (const s of tl?.segs ?? []) if (s.kind === 'place' && s.target && t >= s.t0 + 0.75 * (s.t1 - s.t0)) a = s.target
  return a
}

export type PropGoal = { anchor: Anchor; hands: readonly Side[]; weight: number; held: boolean; seg: HeldSeg }

/** Desired prop anchor (before IK) and arm-override weight at time t, given the chest transform at t. */
export function propGoal(tl: PropTimeline, prop: PropDef, t: number, chestW: Anchor): PropGoal | null {
  const segs = tl.segs
  let i = -1
  for (let k = 0; k < segs.length; k++) if (segs[k].t0 <= t) i = k
  if (i < 0) return null
  const carryAnchor = (s: HeldSeg): Anchor => {
    const yaw = Math.atan2(qRotate(chestW.q, [0, 0, 1])[0], qRotate(chestW.q, [0, 0, 1])[2])
    const q: Q = s.facing === 'upright' ? qNorm(qMul(qY(yaw), prop.rest.q)) : qNorm(qMul(chestW.q, qMul(qY(s.facing === 'actor' ? Math.PI : 0), qX(s.tilt))))
    return { p: transformPoint(chestW, s.at!), q }
  }
  const at = (k: number, time: number): { a: Anchor; w: number; held: boolean } => {
    const s = segs[k], dur = Math.max(1e-6, s.t1 - s.t0), u = (time - s.t0) / dur
    const prev = () => (k > 0 ? at(k - 1, time) : { a: staticAnchor(tl, prop, s.t0), w: 0, held: false })
    if (s.kind === 'take') {
      const a = staticAnchor(tl, prop, s.t0)
      return { a, w: u < 0.6 ? smoother(u / 0.6) : 1, held: u >= 0.6 }
    }
    if (s.kind === 'carry') {
      const target = carryAnchor(s)
      const b = s.attached && k === 0 ? 1 : smoother((time - s.t0) / Math.max(1e-6, s.blendIn))
      if (b >= 1) return { a: target, w: 1, held: true }
      const p = prev()
      return { a: { p: lerp3(p.a.p, target.p, b), q: qSlerp(p.a.q, target.q, b) }, w: Math.max(p.w, b), held: true }
    }
    // place
    const p = u < 1 ? prev() : { a: s.target!, w: 0, held: false }
    if (u >= 1) return { a: s.target!, w: 0, held: false }
    const m = smoother(u / 0.7)
    // Set down on a low arc: lifted slightly, then lowered onto the target (no sliding through the surface).
    const lift = 0.05 * Math.sin(Math.PI * Math.min(1, m * 1.15))
    const lp = lerp3(p.a.p, s.target!.p, m)
    const a = { p: [lp[0], lp[1] + lift, lp[2]] as V3, q: qSlerp(p.a.q, s.target!.q, m) }
    return { a, w: u < 0.75 ? 1 : 1 - smoother((u - 0.75) / 0.25), held: u < 0.75 }
  }
  const r = at(i, t)
  if (r.w <= 0 && !r.held) return null
  return { anchor: r.a, hands: segs[i].hands, weight: r.w, held: r.held, seg: segs[i] }
}

/** Grip point on the prop for a hand, in prop space. Two-handed props use sockets "left"/"right". */
export function propSocket(prop: PropDef, side: Side, twoHands: boolean): V3 {
  if (!twoHands) return prop.handle
  return (side === 'L' ? prop.sockets?.left : prop.sockets?.right) ?? add(prop.handle, [sideSign(side) * 0.1, 0, 0])
}

/** Prop anchor from the hands that actually reached (after IK). */
export function heldAnchor(goal: PropGoal, prop: PropDef, grips: Partial<Record<Side, V3>>): Anchor {
  const two = goal.hands.length === 2
  const pts = goal.hands.map(s => ({ g: grips[s], local: propSocket(prop, s, two) })).filter(x => x.g)
  if (!pts.length) return goal.anchor
  const g = scale(pts.reduce((acc, x) => add(acc, x.g!), [0, 0, 0] as V3), 1 / pts.length)
  const l = scale(pts.reduce((acc, x) => add(acc, x.local), [0, 0, 0] as V3), 1 / pts.length)
  return { p: sub(g, qRotate(goal.anchor.q, l)), q: goal.anchor.q }
}

export const _keep = { compose, inverseTransformPoint, norm, dist }
