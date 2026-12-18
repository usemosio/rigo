// Walk style: how a walk is performed, on top of the motion systems (legs, feet and contacts stay theirs).
//
// The procedural walk is physically plausible but reads like a robot: the trunk stays upright and rigid, the arms
// swing a little in step, and a turn rotates head, chest and hips together, as one block. Animators do it the other
// way (Richard Williams, The Animator's Survival Kit; Preston Blair, Cartoon Animation):
//  - a turn is led by the eyes and head, the chest follows, the hips and feet come last (successive breaking of joints);
//  - the body banks into a curve and leans into its speed;
//  - shoulders counter-rotate against the hips on every step, and the arms swing opposite the legs;
//  - the arms drag behind the step (overlap) and the elbow bends on the forward swing;
//  - the head bobs a little with the passing position and settles at the contact.
// This layer adds those, as a pure function of time (seekable, deterministic, frame-rate independent): it reads the
// motion system's own pose at nearby times (speed, heading ahead, step phase), changes the upper body's local
// rotations, and recomputes forward kinematics.
import type { Pose, Rig } from '../core/types.ts'
import type { Anchor } from '../core/math.ts'
import { type Q, type V3, add, clamp, cross, dot, len, norm, qConj, qMul, qNorm, qRotate, qX, qY, qZ, smooth, sub, wrap } from '../core/math.ts'
import { worldJoints } from '../core/rig.ts'
import { solveTwoBone } from '../core/ik.ts'

/** Parameters of a walk style (radians unless noted). */
export type WalkStyle = {
  /** Forward lean of the trunk at walking speed. */
  readonly lean: number
  /** Shoulder counter-rotation against the step (chest yaw at full stride). */
  readonly counter: number
  /** Extra arm swing at full stride (shoulder flexion), and how far it lags behind the step (seconds). */
  readonly armSwing: number
  readonly armDrag: number
  /** Extra elbow bend on the forward swing. */
  readonly elbow: number
  /** How much of the coming turn the head and the chest take early (0–1), and how early (seconds). */
  readonly headLead: number
  readonly chestLead: number
  readonly lookAhead: number
  /** Bank into a curve: roll per (rad/s of turn × m/s of speed), capped at 0.2 rad. */
  readonly bank: number
  /** Head nod down at each contact (counter-bob). */
  readonly bob: number
  /** Chest roll towards the stance side at each step. */
  readonly sway: number
  /** Body drop at the down position (fraction of leg length): the knees bend as each foot lands. */
  readonly bounce: number
  /** Squash at the down position, stretch at the up position (body scale, ±). */
  readonly stretch: number
  /** Hip drop on the swing side (pelvis roll at full stride). */
  readonly hipRoll: number
  /** Arms swing out in an arc at the ends of their swing (abduction at full swing). */
  readonly armArc: number
}

export const WALK_STYLES = {
  /** A lively, readable walk (default for the stylized foundation). */
  natural: { lean: 0.08, counter: 0.14, armSwing: 0.3, armDrag: 0.08, elbow: 0.25, headLead: 0.55, chestLead: 0.3, lookAhead: 0.4, bank: 0.14, bob: 0.06, sway: 0.05, bounce: 0.07, stretch: 0.02, hipRoll: 0.07, armArc: 0.1 },
  /** A cartoon walk: deep knee bend at each landing, squash and stretch, big arcs (default for cartoon, stickman, blocky). */
  cartoon: { lean: 0.12, counter: 0.22, armSwing: 0.4, armDrag: 0.1, elbow: 0.6, headLead: 0.7, chestLead: 0.4, lookAhead: 0.45, bank: 0.25, bob: 0.12, sway: 0.1, bounce: 0.14, stretch: 0.045, hipRoll: 0.14, armArc: 0.22 },
  /** Chest out, head up, wide controlled swing. */
  proud: { lean: -0.08, counter: 0.18, armSwing: 0.4, armDrag: 0.05, elbow: 0.2, headLead: 0.45, chestLead: 0.25, lookAhead: 0.35, bank: 0.08, bob: 0.04, sway: 0.08, bounce: 0.06, stretch: 0.03, hipRoll: 0.1, armArc: 0.12 },
  /** Heavy, slumped, arms hanging and dragging late. */
  tired: { lean: 0.2, counter: 0.06, armSwing: 0.1, armDrag: 0.15, elbow: 0.05, headLead: 0.35, chestLead: 0.2, lookAhead: 0.3, bank: 0.06, bob: 0.12, sway: 0.1, bounce: 0.09, stretch: 0.02, hipRoll: 0.08, armArc: 0 },
} as const satisfies Record<string, WalkStyle>
export type WalkStyleName = keyof typeof WALK_STYLES

type World = Readonly<Record<string, Anchor>>
/** Shortest rotation taking direction a to direction b. */
const qFromTo = (a: V3, b: V3): Q => { const u = norm(a), v = norm(b), d = dot(u, v); if (d < -0.9999) return [1, 0, 0, 0]; const c = cross(u, v); return qNorm([c[0], c[1], c[2], 1 + d]) }
const yawOf = (q: Q): number => { const f = qRotate(q, [0, 0, 1]); return Math.atan2(f[0], f[2]) }

/**
 * Build the walk style layer. `motion(t)` returns the motion system's world joints at any time in seconds (it is
 * called at nearby times, memoized here on a 1/120 s grid and interpolated). `free(side, t)` is 1 when the arm is
 * free to swing, 0 when an action or a held object owns it. Returns a function giving the changed local pose.
 */
export function walkStyleLayer(rig: Rig, style: WalkStyle, motion: (t: number) => World, free: (side: 'L' | 'R', t: number) => number) {
  const d = rig.dims, leg = d.thigh + d.shin
  const has = (id: string) => rig.joints.some(j => j.id === id)
  const memo = new Map<number, { p: V3; yaw: number; zL: number; zR: number }>()
  const HZ = 120
  const at = (k: number) => {
    let m = memo.get(k)
    if (!m) {
      const w = motion(k / HZ), pel = w.pelvis, yaw = yawOf(pel.q), f: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
      const z = (id: string) => (w[id] ? (w[id].p[0] - pel.p[0]) * f[0] + (w[id].p[2] - pel.p[2]) * f[2] : 0)
      m = { p: pel.p, yaw, zL: z('ankle.L'), zR: z('ankle.R') }
      if (memo.size > 256) memo.delete(memo.keys().next().value!)
      memo.set(k, m)
    }
    return m
  }
  // Interpolated signals (linear between grid samples: continuous in t).
  const sig = (t: number) => {
    const x = Math.max(0, t) * HZ, k = Math.floor(x), u = x - k, a = at(k), b = at(k + 1)
    return { p: [a.p[0] + (b.p[0] - a.p[0]) * u, a.p[1] + (b.p[1] - a.p[1]) * u, a.p[2] + (b.p[2] - a.p[2]) * u] as V3, yaw: a.yaw + wrap(b.yaw - a.yaw) * u, zL: a.zL + (b.zL - a.zL) * u, zR: a.zR + (b.zR - a.zR) * u }
  }
  // Heading smoothed over a short window, so the hips' own twist on every step does not read as turning.
  // (±0.24 s, triangular weights: the walk's settling wobble after a corner does not make the head look away.)
  const heading = (t: number) => { let sx = 0, sz = 0; for (let k = -4; k <= 4; k++) { const y = sig(t + k * 0.06).yaw, w = 1 - Math.abs(k) / 5; sx += w * Math.sin(y); sz += w * Math.cos(y) } return Math.atan2(sx, sz) }
  const phase = (t: number) => { const s = sig(t); return clamp((s.zL - s.zR) / (0.55 * leg), -1, 1) }

  return (t: number, pose: Pose, base: World): { pose: Pose; world: Record<string, Anchor> } | undefined => {
    const a = sig(t - 0.1), b = sig(t + 0.1)
    const speed = Math.hypot(b.p[0] - a.p[0], b.p[2] - a.p[2]) / 0.2
    const h = heading(t), omega = wrap(heading(t + 0.1) - heading(t - 0.1)) / 0.2
    const walkW = smooth((speed - 0.08) / 0.3)
    const headAhead = clamp(wrap(heading(t + style.lookAhead) - h), -1.2, 1.2)
    const chestAhead = clamp(wrap(heading(t + style.lookAhead * 0.5) - h), -1.2, 1.2)
    const turnW = Math.min(1, Math.abs(headAhead) / 0.05)
    if (walkW < 1e-3 && turnW < 1e-3) return undefined
    const s = phase(t) * walkW, sDrag = phase(t - style.armDrag) * walkW
    const local: Record<string, Anchor> = { ...pose.local }
    const rot = (id: string, q: Q) => { const j = local[id]; if (j && has(id)) local[id] = { p: j.p, q: qNorm(qMul(j.q, q)) } }
    // Trunk: lean into the speed, bank into the curve, counter-rotate against the step, sway to the stance side,
    // and take part of the coming turn (the chest before the hips).
    const bank = clamp(style.bank * omega * (0.3 + speed), -0.2, 0.2)
    const sway = style.sway * Math.abs(s) * Math.sign(s)
    rot('spine', qMul(qMul(qX(style.lean * walkW * 0.6), qZ(bank * 0.6)), qY(chestAhead * style.chestLead * 0.4)))
    rot('chest', qMul(qMul(qX(style.lean * walkW * 0.4), qZ(bank * 0.4 - sway)), qY(style.counter * s + chestAhead * style.chestLead * 0.6)))
    // Head: leads the turn (the eyes go first), counters the trunk's lean and counter-rotation so it stays steady,
    // and nods a little at each contact (|s| largest when the feet are furthest apart).
    const nod = style.bob * (Math.abs(s) - 0.5) * 2 * walkW
    const headYaw = headAhead * style.headLead - style.counter * s * 0.8 - chestAhead * style.chestLead
    rot('neck', qMul(qX(-style.lean * walkW * 0.5 + nod * 0.4), qY(headYaw * 0.4)))
    rot('head', qMul(qMul(qX(nod * 0.6), qY(headYaw * 0.6)), qZ(-bank * 0.5)))
    // Arms: swing opposite the legs, lagging behind the step; the forward swing bends the elbow.
    for (const side of ['L', 'R'] as const) {
      const w = free(side, t); if (w <= 0) continue
      const sg = side === 'L' ? 1 : -1, swing = -sg * sDrag
      rot(`shoulder.${side}`, qX(-style.armSwing * swing * w))
      rot(`elbow.${side}`, qX(-style.elbow * Math.max(0, swing) * w))
      // Arc: the hand swings out at the ends of its swing instead of on a straight line.
      rot(`shoulder.${side}`, qZ(sg * style.armArc * Math.abs(swing) * w))
    }
    // Bounce: the body drops at the down position, just after each foot lands (largest stride), and rises through
    // the passing position; the hips drop on the swing side. The legs are re-solved to the motion system's ankles,
    // so the knees bend and the feet stay where they were.
    const contact = smooth(Math.min(1, Math.abs(phase(t - 0.05)) / 0.7)) * walkW
    const drop = style.bounce * leg * Math.pow(contact, 1.5)
    const pel = local.pelvis
    if (pel && drop > 1e-5) local.pelvis = { p: [pel.p[0], pel.p[1] - drop, pel.p[2]], q: qNorm(qMul(pel.q, qZ(-style.hipRoll * s))) }
    else if (pel && style.hipRoll) local.pelvis = { p: pel.p, q: qNorm(qMul(pel.q, qZ(-style.hipRoll * s))) }
    // Squash on the way down, stretch on the way up (the adapter scales the body about its ground point).
    const face = style.stretch ? { ...pose.face, 'body.stretch': (pose.face['body.stretch'] ?? 0) + style.stretch * (0.5 - contact) * 2 * walkW } : pose.face
    let out: Pose = { ...pose, local, face }
    let world = worldJoints(rig, out)
    if (local.pelvis !== pose.local.pelvis) {
      const fixed: Record<string, Anchor> = { ...local }
      for (const side of ['L', 'R'] as const) {
        const hip = world[`hip.${side}`], knee = world[`knee.${side}`], ankle = world[`ankle.${side}`], A0 = base[`ankle.${side}`], K0 = base[`knee.${side}`], H0 = base[`hip.${side}`]
        if (!hip || !knee || !ankle || !A0 || !K0 || !H0) continue
        const pole = norm(sub(K0.p, [(H0.p[0] + A0.p[0]) / 2, (H0.p[1] + A0.p[1]) / 2, (H0.p[2] + A0.p[2]) / 2]), qRotate(base.pelvis.q, [0, 0, 1]))
        const sol = solveTwoBone(hip.p, A0.p, d.thigh, d.shin, pole)
        const hipQ = qNorm(qMul(qFromTo(sub(knee.p, hip.p), sub(sol.mid, hip.p)), hip.q))
        const kneeDir = qRotate(qConj(knee.q), sub(ankle.p, knee.p))
        const kneeQ0 = qNorm(qMul(hipQ, qConj(hip.q))) // where the knee's frame went with the thigh
        const kneeQa = qNorm(qMul(kneeQ0, knee.q))
        const kneeQ = qNorm(qMul(qFromTo(qRotate(kneeQa, kneeDir), sub(sol.end, sol.mid)), kneeQa))
        const parent = world[rig.joints.find(j => j.id === `hip.${side}`)!.parent ?? 'pelvis'] ?? world.pelvis
        fixed[`hip.${side}`] = { p: local[`hip.${side}`].p, q: qNorm(qMul(qConj(parent.q), hipQ)) }
        fixed[`knee.${side}`] = { p: local[`knee.${side}`].p, q: qNorm(qMul(qConj(hipQ), kneeQ)) }
        fixed[`ankle.${side}`] = { p: local[`ankle.${side}`].p, q: qNorm(qMul(qConj(kneeQ), A0.q)) }
      }
      out = { ...out, local: fixed }
      world = worldJoints(rig, out)
    }
    void add; void len
    return { pose: out, world }
  }
}
