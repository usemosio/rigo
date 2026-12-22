// Two-handed work: carrying a box with both hands, and pulling a rope hand over hand.
// Pure functions of time on top of any motion (seekable, deterministic). Both arms are re-solved with a two-bone IK
// to targets on the object; a carried object's pose is part of the frame (it rides with the body while walking).
import type { Pose, Rig } from '../core/types.ts'
import type { Anchor } from '../core/math.ts'
import { type Q, type V3, add, cross, dot, lerp3, norm, qConj, qMul, qNorm, qRotate, qSlerp, qY, scale, smoother, sub, yawOf } from '../core/math.ts'
import { worldJoints } from '../core/rig.ts'
import { solveTwoBone } from '../core/ik.ts'
import { applyPosture, type PostureCue } from './posture.ts'

const qFromTo = (a: V3, b: V3): Q => { const u = norm(a), v = norm(b), d = dot(u, v); if (d < -0.9999) return [1, 0, 0, 0]; const c = cross(u, v); return qNorm([c[0], c[1], c[2], 1 + d]) }

export type CarryCue = {
  /** A scene object (box or cylinder) picked up with both hands. */
  readonly object: string
  /** Pick it up at `start` (about 1.3 s), carry it (walks may happen meanwhile), put it down to be free at `end`. */
  readonly start: number
  readonly end: number
  /** Where to put it down (its centre; default: in front of the feet, on the floor). */
  /** Keep holding through the final frame instead of setting down. */
  readonly holdToEnd?: boolean
  readonly place?: V3
}
export type PullCue = {
  /** A vertical cylinder object: the rope. */
  readonly rope: string
  readonly start: number
  readonly end: number
  /** Hand-over-hand cycles per second (default 0.8). */
  readonly rate?: number
}
type Shape = { kind: 'box'; size: readonly number[] } | { kind: 'cylinder'; radius: number; height: number } | { kind: 'sphere'; radius: number }
export type TwoHandObject = { readonly id: string; readonly shape: Shape; readonly at: V3; readonly yaw?: number }

export function twoHandProblems(carries: readonly CarryCue[], pulls: readonly PullCue[], objects: readonly TwoHandObject[], duration: number): string[] {
  const out: string[] = []
  const obj = (id: string) => objects.find(o => o.id === id)
  carries.forEach((c, i) => {
    const o = obj(c.object)
    if (!o) out.push(`carries[${i}].object "${c.object}" is not one of the scene objects`)
    if (c.holdToEnd && (c.end !== duration || c.place)) out.push('holdToEnd requires end equal to duration and no place')
    if (!(c.start >= 0 && c.end <= duration + 1e-9 && c.end - c.start >= 2.6)) out.push(`carries[${i}]: needs at least 2.6 s inside the scene (pick up ~1.3 s, put down ~1.2 s); got ${c.start}–${c.end}`)
  })
  pulls.forEach((p, i) => {
    const o = obj(p.rope)
    if (!o || o.shape.kind !== 'cylinder') out.push(`pulls[${i}].rope "${p.rope}" must be a cylinder scene object (a vertical rope)`)
    if (!(p.start >= 0 && p.end > p.start + 0.8 && p.end <= duration + 1e-9)) out.push(`pulls[${i}]: start ${p.start} / end ${p.end} must be inside the scene and at least 0.8 s long`)
  })
  const spans = [...carries.map(c => [c.start, c.end, `carries`] as const), ...pulls.map(p => [p.start, p.end, 'pulls'] as const)].sort((a, b) => a[0] - b[0])
  for (let i = 1; i < spans.length; i++) if (spans[i][0] < spans[i - 1][1]) out.push(`${spans[i - 1][2]} and ${spans[i][2]} overlap (${spans[i][0]}–${spans[i - 1][1]} s): both use both hands`)
  return out
}

const halfWidth = (s: Shape) => s.kind === 'box' ? s.size[0] / 2 : s.radius
const halfHeight = (s: Shape) => s.kind === 'box' ? s.size[1] / 2 : s.kind === 'cylinder' ? s.height / 2 : s.radius

/** Solve one arm so the wrist reaches `target` (elbow towards `pole`); returns new local rotations. */
function armTo(rig: Rig, world: Record<string, Anchor>, local: Record<string, Anchor>, side: 'L' | 'R', target: V3, pole: V3, w: number) {
  const S = world[`shoulder.${side}`], E = world[`elbow.${side}`], Wr = world[`wrist.${side}`]
  if (!S || !E || !Wr || w <= 0) return
  const d = rig.dims, sol = solveTwoBone(S.p, target, d.upperArm, d.forearm, pole)
  const mid = lerp3(E.p, sol.mid, w), end = lerp3(Wr.p, sol.end, w)
  const sQ = qNorm(qMul(qFromTo(sub(E.p, S.p), sub(mid, S.p)), S.q))
  const eQa = qNorm(qMul(qNorm(qMul(sQ, qConj(S.q))), E.q))
  const foreNow = qRotate(eQa, qRotate(qConj(E.q), sub(Wr.p, E.p)))
  const eQ2 = qNorm(qMul(qFromTo(foreNow, sub(end, mid)), eQa))
  const parent = (id: string) => world[rig.joints.find(j => j.id === id)!.parent ?? 'chest'] ?? world.chest
  local[`shoulder.${side}`] = { p: local[`shoulder.${side}`].p, q: qNorm(qMul(qConj(parent(`shoulder.${side}`).q), sQ)) }
  local[`elbow.${side}`] = { p: local[`elbow.${side}`].p, q: qNorm(qMul(qConj(sQ), eQ2)) }
}

function bodyFrame(world: Readonly<Record<string, Anchor>>) {
  const f = qRotate(world.pelvis.q, [0, 0, 1]), yaw = yawOf(f), fwd: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  // "right" points from the left shoulder to the right one (whatever the rig's handedness).
  const sl = world['shoulder.L']?.p, sr = world['shoulder.R']?.p
  const right: V3 = sl && sr ? norm([sr[0] - sl[0], 0, sr[2] - sl[2]]) : [-Math.cos(yaw), 0, Math.sin(yaw)]
  return { yaw, fwd, right, pel: world.pelvis.p }
}

export type TwoHandResult = { pose: Pose; world: Record<string, Anchor>; props: Record<string, Anchor> }

/**
 * Apply carries and pulls at time t. `restOf` gives each object's rest pose; `frameAt` the motion's world at another
 * time (to fix the put-down point where the put-down starts).
 */
export function applyTwoHands(rig: Rig, t: number, pose: Pose, world0: Readonly<Record<string, Anchor>>, props0: Readonly<Record<string, Anchor>>, carries: readonly CarryCue[], pulls: readonly PullCue[], objects: readonly TwoHandObject[], frameAt: (t: number) => {pose: Pose; world: Readonly<Record<string, Anchor>>}, depths: Map<CarryCue, number>, energy?: number, protectFace=false): TwoHandResult | undefined {
  const props: Record<string, Anchor> = { ...props0 }
  const objOf = (id: string) => objects.find(o => o.id === id)!
  const restOf = (o: TwoHandObject): Anchor => ({ p: o.at, q: qY(o.yaw ?? 0) })
  const h = rig.dims.height
  let changed = false
  // Objects already put down by an earlier carry stay where they were put.
  for (const c of carries) if (!c.holdToEnd && t >= c.end) { props[c.object] = placeOf(c); changed = true }
  function carryPose(c: CarryCue, w: Readonly<Record<string, Anchor>>): Anchor {
    const o = objOf(c.object), b = bodyFrame(w), y = Math.max(h * 0.52, rig.dims.pelvisHeight + 0.18) + .02 - (protectFace ? .032*smoother((1.5-h)/.18) : 0)
    const reach = (energy === undefined ? .16 : .095) + (protectFace ? Math.min(.105, halfWidth(o.shape)*.6) : halfWidth(o.shape)*.6) + (rig.dims.torsoDepth ?? 0.15)
    return { p: [b.pel[0] + b.fwd[0] * reach, y, b.pel[2] + b.fwd[2] * reach], q: qY(b.yaw) }
  }
  function placeOf(c: CarryCue): Anchor {
    const o = objOf(c.object), w = frameAt(c.end - 1.2).world, b = bodyFrame(w)
    if (c.place) return { p: c.place, q: qY(b.yaw) }
    const reach = 0.3 + halfWidth(o.shape)
    return { p: [b.pel[0] + b.fwd[0] * reach, halfHeight(o.shape), b.pel[2] + b.fwd[2] * reach], q: qY(b.yaw) }
  }
  const active = carries.find(c => t > c.start - 0.05 && t < c.end + 0.6)
  const pull = pulls.find(p => t > p.start - 0.4 && t < p.end + 0.5)
  if (!active && !pull) return changed ? { pose, world: { ...world0 }, props } : undefined

  // Crouch for a low pick-up or put-down (the feet stay planted).
  const posture: PostureCue[] = []
  let targets: { L: V3; R: V3; w: number } | undefined
  let open = 0.55
  if (active) {
    const c = active, o = objOf(c.object), rest = restOf(o), place = placeOf(c)
    const tGrip = c.start + 0.7, tUp = c.start + 1.3, tDown = c.holdToEnd ? c.end + 1 : c.end - 1.2, tLet = tDown + .75
    // Deep enough that the shoulders come within arm's reach of the grip: a crude model of the crouch (pelvis drops and
    // moves back, the trunk leans forward), searched for the smallest depth that reaches.
    const arm = (rig.dims.upperArm + rig.dims.forearm) * 0.9, leg = rig.dims.pelvisHeight
    const LEAN = energy === undefined ? 1.3 : .88 + (protectFace ? .28*smoother((.15-halfHeight(o.shape))/.05) : 0)
    const low = (p: Anchor, at: number) => {
      const w = frameAt(at).world, b = bodyFrame(w), trunk = Math.max(0.2, w['shoulder.R'].p[1] - w.pelvis.p[1])
      const ahead = dot(sub(p.p, b.pel), b.fwd), gy = p.p[1] + halfHeight(o.shape) * 0.35
      for (let depth = 0; depth <= 0.8001; depth += 0.04) {
        const drop = depth * leg, L = LEAN * Math.min(1, depth / 0.42) * 0.85
        const sy = w.pelvis.p[1] - drop + trunk * Math.cos(L), sz = -0.25 * drop + trunk * Math.sin(L)
        if (Math.hypot(sy - gy, ahead - sz) <= arm) return depth < 0.04 ? 0 : depth
      }
      return 0.8
    }
    // Probe actual shoulders at contact once per cue. Both hands must reach even on a turn.
    let dUp = depths.get(c)
    if (o.shape.kind !== 'box') dUp = low(rest, c.start)
    if (dUp === undefined) {
      const base = frameAt(tGrip)
      const reach = (rig.dims.upperArm + rig.dims.forearm) * .98
      dUp = .8
      for (let step = 0; step <= 40; step++) {
        const depth = step / 50
        const trial = applyPosture(rig, [{kind:'crouch', start:c.start, end:tUp+.05, depth, lean:LEAN, blend:.55}], tGrip, base.pose, base.world)
        const candidate = trial?.world ?? base.world
        const ok = (['L','R'] as const).every(side => {
          const sign = side === 'L' ? 1 : -1
          const goal = add(rest.p,qRotate(rest.q,[sign*(halfWidth(o.shape)+.003),halfHeight(o.shape)*.35,0]))
          return Math.hypot(...sub(candidate['shoulder.'+side].p,goal)) <= reach
        })
        if (ok) { dUp = depth; break }
      }
      depths.set(c,dUp)
    }
    const dDown = c.holdToEnd ? 0 : low(place, tDown)
    if (dUp > 0) posture.push({ kind: 'crouch', start: c.start, end: tUp + (protectFace ? -.025 + .035*smoother((.15-halfHeight(o.shape))/.05) : .05), depth: dUp, lean: LEAN, blend: 0.55 })
    if (dDown > 0) posture.push({ kind: 'crouch', start: tDown - 0.05, end: c.end + 0.3, depth: dDown, lean: LEAN, blend: 0.55 })
    const lifted = carryPose(c, world0)
    let at: Anchor
    if (t < tGrip) at = rest
    else if (t < tUp) { const phase=(t-tGrip)/(tUp-tGrip), u=smoother(phase+((energy??.5)-.5)*phase*(1-phase)); at = { p: lerp3(rest.p, lifted.p, u), q: qSlerp(rest.q, lifted.q, u) } }
    else if (t < tDown) at = lifted
    else if (t < tLet) { const u = smoother((t - tDown) / (tLet - tDown)); at = { p: lerp3(lifted.p, place.p, u), q: qSlerp(lifted.q, place.q, u) } }
    else at = place
    if (t > c.start - 0.05 && t < c.end + 0.05 || t >= c.end) { props[c.object] = at; changed = true }
    const reachIn = smoother((t - c.start) / (tGrip - c.start)), letGo = c.holdToEnd ? 1 : 1 - smoother((t - tLet) / (c.end + 0.5 - tLet))
    const right = o.shape.kind === 'box' ? qRotate(at.q, [-1, 0, 0]) : bodyFrame(world0).right, hw = halfWidth(o.shape) + 0.003
    const gp = add(at.p, [0, halfHeight(o.shape) * 0.35, 0])
    targets = { L: add(gp, scale(right, -hw)), R: add(gp, scale(right, hw)), w: Math.min(reachIn, letGo) }
    open = t > tGrip - 0.1 && t < tLet + 0.1 ? 0.18 : 0.75
  } else if (pull) {
    const p = pull, rope = objOf(p.rope), rate = p.rate ?? 0.8, b = bodyFrame(world0)
    posture.push({ kind: 'crouch', start: p.start - 0.3, end: p.end + 0.4, depth: 0.14, lean: -0.22, blend: 0.4 })
    const top = rope.at[1] + halfHeight(rope.shape), bot = rope.at[1] - halfHeight(rope.shape)
    const sh = world0['shoulder.R'].p[1], hi = Math.min(top - 0.05, sh + 0.32), lo = Math.max(bot + 0.05, sh - 0.42)
    const rx = rope.at[0], rz = rope.at[2]
    // Hand over hand: each hand reaches up, grips, pulls down to the chest, lets go and goes up again, half a cycle apart.
    const handAt = (ph: number, side: 1 | -1): V3 => {
      const f = ((ph % 1) + 1) % 1
      const y = f < 0.6 ? hi + (lo - hi) * smoother(f / 0.6) : lo + (hi - lo) * smoother((f - 0.6) / 0.4)
      const off = f < 0.6 ? 0 : 0.05 * Math.sin(Math.PI * (f - 0.6) / 0.4) // off the rope on the way up
      return [rx + b.right[0] * side * (0.025 + off), y, rz + b.right[2] * side * (0.025 + off) - b.fwd[2] * off * 0.5]
    }
    const ph = Math.max(0, t - p.start) * rate
    const w = Math.min(smoother((t - p.start + 0.4) / 0.5), 1 - smoother((t - p.end) / 0.5))
    targets = { L: handAt(ph, -1), R: handAt(ph + 0.5, 1), w }
    open = 0.2
  }

  let cur: Pose = pose, world: Record<string, Anchor> = { ...world0 }
  if (posture.length) { const r = applyPosture(rig, posture, t, cur, world); if (r) { cur = r.pose; world = r.world } }
  // Counter the forward crouch during pickup, then fade back to directed gaze.
  if (active && protectFace && world.head && world.neck) {
    const w=smoother((t-active.start)/.52)*(1-smoother((t-active.start-1.86)/.44))
    if(w>0){
      const upright=qY(bodyFrame(world).yaw)
      const head=cur.local.head
      const q=qSlerp(head.q,qMul(qConj(world.neck.q),upright),.96*w)
      cur={...cur,local:{...cur.local,head:{...head,q}}}
      world=worldJoints(rig,cur)
    }
  }
  if (targets && targets.w > 0) {
    const local: Record<string, Anchor> = { ...cur.local }
    const b = bodyFrame(world)
    for (const side of ['L', 'R'] as const) {
      const out = side === 'L' ? -1 : 1
      // Elbows down and a little out; the wrist sits just outside the grip point.
      const pole: V3 = norm([b.right[0] * out * 0.6, -0.8, b.right[2] * out * 0.6])
      const tgt = targets[side], gripBack = scale(norm(sub(world[`shoulder.${side}`].p, tgt)), rig.dims.gripDistance * 0.6)
      armTo(rig, world, local, side, add(tgt, gripBack), pole, targets.w)
    }
    cur = { ...cur, local, face: { ...cur.face, 'hand.L.open': open, 'hand.R.open': open } }
    world = worldJoints(rig, cur)
  }
  return { pose: cur, world, props }
}
