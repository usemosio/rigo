// Postures: crouch and sit as timed cues, on top of any motion (pure function of time, seekable).
//
// The pelvis drops (and moves back for a seat), the trunk leans to keep the balance over the feet, the neck keeps the
// head level, and both legs are re-solved to where the feet already were: the feet stay planted, the knees bend.
// Arms keep their joint angles relative to the chest, so a held object goes down with the hand.
import type { Pose, Rig } from '../core/types.ts'
import type { Anchor } from '../core/math.ts'
import { type Q, type V3, cross, dot, norm, qConj, qMul, qNorm, qRotate, qX, smooth, sub } from '../core/math.ts'
import { worldJoints } from '../core/rig.ts'
import { solveTwoBone } from '../core/ik.ts'

const qFromTo = (a: V3, b: V3): Q => { const u = norm(a), v = norm(b), d = dot(u, v); if (d < -0.9999) return [1, 0, 0, 0]; const c = cross(u, v); return qNorm([c[0], c[1], c[2], 1 + d]) }

export type PostureCue = {
  readonly kind: 'crouch' | 'sit'
  readonly start: number
  readonly end: number
  /** Crouch depth, 0…1 of the leg length (default 0.42). */
  readonly depth?: number
  /** Seat height in metres for 'sit' (default 0.45 of the leg length above the floor). */
  readonly seat?: number
  /** Extra forward lean of the trunk in radians (default: crouch 0.45, sit 0.05). */
  readonly lean?: number
  /** Ramp in and out, seconds (default 0.4). */
  readonly blend?: number
}

export const POSTURE_KINDS = ['crouch', 'sit'] as const

export function postureProblems(cues: readonly PostureCue[], duration: number): string[] {
  const out: string[] = []
  cues.forEach((c, i) => {
    if (!POSTURE_KINDS.includes(c.kind)) out.push(`postures[${i}].kind must be ${POSTURE_KINDS.join(' or ')} (got ${JSON.stringify(c.kind)})`)
    if (!(c.start >= 0 && c.end > c.start && c.end <= duration + 1e-9)) out.push(`postures[${i}]: start ${c.start} / end ${c.end} must satisfy 0 ≤ start < end ≤ duration (${duration} s)`)
    if (c.depth !== undefined && !(c.depth >= 0 && c.depth <= 0.8)) out.push(`postures[${i}].depth must be 0…0.8`)
    if (c.seat !== undefined && !(c.seat > 0)) out.push(`postures[${i}].seat must be a positive height in metres`)
  })
  return out
}

/** Weight of the strongest cue at t and the cue itself. */
function active(cues: readonly PostureCue[], t: number): { c: PostureCue; w: number } | undefined {
  let best: { c: PostureCue; w: number } | undefined
  for (const c of cues) {
    const b = c.blend ?? 0.4
    const w = Math.min(smooth(Math.min(1, Math.max(0, (t - c.start) / b))), smooth(Math.min(1, Math.max(0, (c.end - t) / b))))
    if (w > 0 && (!best || w > best.w)) best = { c, w }
  }
  return best
}

export function applyPosture(rig: Rig, cues: readonly PostureCue[], t: number, pose: Pose, world: Readonly<Record<string, Anchor>>): { pose: Pose; world: Record<string, Anchor> } | undefined {
  const a = active(cues, t)
  if (!a) return undefined
  const { c, w } = a, d = rig.dims
  const leg = d.thigh + d.shin
  const local: Record<string, Anchor> = { ...pose.local }
  const rot = (id: string, x: number) => { const b = local[id]; if (b) local[id] = { p: b.p, q: qNorm(qMul(b.q, qX(x))) } }
  let drop: number, back: number, lean: number
  if (c.kind === 'sit') {
    const seat = c.seat ?? 0.45 * leg + d.ankleHeight
    drop = Math.max(0, d.pelvisHeight - seat - 0.02) * w; back = d.thigh * 0.75 * w; lean = (c.lean ?? 0.05) * w
  } else {
    drop = (c.depth ?? 0.42) * leg * w; back = 0.25 * drop; lean = (c.lean ?? 0.45) * w * Math.min(1, (c.depth ?? 0.42) / 0.42)
  }
  // Pelvis down and back, in the body's own heading.
  const pel = local.pelvis
  if (pel) {
    const fwd = qRotate(world.pelvis.q, [0, 0, 1]), f2 = norm([fwd[0], 0, fwd[2]], [0, 0, 1])
    const parent = rig.joints.find(j => j.id === 'pelvis')?.parent
    const pq = parent ? world[parent].q : [0, 0, 0, 1] as const
    const delta = qRotate(qConj(pq as never), [-f2[0] * back, -drop, -f2[2] * back])
    local.pelvis = { p: [pel.p[0] + delta[0], pel.p[1] + delta[1], pel.p[2] + delta[2]], q: pel.q }
  }
  rot('spine', lean * 0.6); rot('chest', lean * 0.4); rot('neck', -lean * 0.5); rot('head', -lean * 0.35)
  let out: Pose = { ...pose, local }
  let wNew = worldJoints(rig, out)
  // Legs back to the feet they had.
  const fixed: Record<string, Anchor> = { ...local }
  for (const side of ['L', 'R'] as const) {
    const hip = wNew[`hip.${side}`], knee = wNew[`knee.${side}`], ankle = wNew[`ankle.${side}`], A0 = world[`ankle.${side}`]
    if (!hip || !knee || !ankle || !A0) continue
    const fwd = qRotate(world.pelvis.q, [0, 0, 1])
    const pole: V3 = norm([fwd[0], 0.15, fwd[2]], [0, 0, 1])
    const sol = solveTwoBone(hip.p, A0.p, d.thigh, d.shin, pole)
    const hipQ = qNorm(qMul(qFromTo(sub(knee.p, hip.p), sub(sol.mid, hip.p)), hip.q))
    const kneeDir = qRotate(qConj(knee.q), sub(ankle.p, knee.p))
    const kneeQa = qNorm(qMul(qNorm(qMul(hipQ, qConj(hip.q))), knee.q))
    const kneeQ = qNorm(qMul(qFromTo(qRotate(kneeQa, kneeDir), sub(sol.end, sol.mid)), kneeQa))
    const parent = wNew[rig.joints.find(j => j.id === `hip.${side}`)!.parent ?? 'pelvis'] ?? wNew.pelvis
    fixed[`hip.${side}`] = { p: local[`hip.${side}`].p, q: qNorm(qMul(qConj(parent.q), hipQ)) }
    fixed[`knee.${side}`] = { p: local[`knee.${side}`].p, q: qNorm(qMul(qConj(hipQ), kneeQ)) }
    fixed[`ankle.${side}`] = { p: local[`ankle.${side}`].p, q: qNorm(qMul(qConj(kneeQ), A0.q)) }
  }
  out = { ...out, local: fixed }
  wNew = worldJoints(rig, out)
  return { pose: out, world: wNew }
}
