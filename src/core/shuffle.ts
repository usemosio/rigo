// Short repositioning steps (a shuffle to the side or a little forward) layered on a standing base pose.
// The leading foot steps first, the trailing foot follows; the pelvis glides between them; knees are solved
// with two-bone IK so the feet never slide. Used for corrective steps the walking simulation is too coarse
// for (it turns to walk and turns back even for 20 cm). Pure maths.
import { type Anchor, type Q, type V3, add, cross, dot, lerp, norm, qMul, qNorm, scale, smoother, sub } from './math.ts'
import { solveTwoBone } from './ik.ts'
import type { Rig } from './types.ts'

export type Shuffle = { readonly start: number; readonly end: number; readonly from: readonly [number, number]; readonly to: readonly [number, number] }

/** Duration (s) for a shuffle of `distance` metres, scaled with the actor's size. */
export const shuffleDuration = (distance: number, height: number): number => Math.min(1.5, Math.max(0.7, (0.55 + 2.2 * distance) * Math.sqrt(height / 1.5)))

const qFromTo = (a: V3, b: V3): Q => { const d = dot(a, b), c = cross(a, b); return qNorm([c[0], c[1], c[2], 1 + d]) }
const ARM_AND_TRUNK = (id: string) => !id.startsWith('ankle.') && !id.startsWith('knee.') && !id.startsWith('hip.')

/** The base world moved by the shuffles up to `frame` (feet stepping during a shuffle). */
export function shuffleWorld(rig: Rig, base: Readonly<Record<string, Anchor>>, shuffles: readonly Shuffle[], frame: number, fps: number): { world: Record<string, Anchor>; moving: number; active: boolean } {
  const t = frame / fps, d = rig.dims
  let done: V3 = [0, 0, 0], cur: { delta: V3; p: number; dur: number } | undefined
  for (const s of shuffles) {
    const t0 = s.start / fps, t1 = s.end / fps, delta: V3 = [s.to[0] - s.from[0], 0, s.to[1] - s.from[1]]
    if (t >= t1) done = add(done, delta)
    else if (t > t0) cur = { delta, p: (t - t0) / (t1 - t0), dur: t1 - t0 }
  }
  if (!cur && done[0] === 0 && done[2] === 0) return { world: { ...base }, moving: 0, active: false }
  const world: Record<string, Anchor> = {}
  const p = cur?.p ?? 0, delta = cur?.delta ?? [0, 0, 0]
  const pelvisOff = add(done, scale(delta, smoother(p)))
  const bob = cur ? -0.012 * (d.height / 1.5) * Math.sin(Math.PI * p) ** 2 : 0
  for (const [id, a] of Object.entries(base)) if (ARM_AND_TRUNK(id)) world[id] = { p: add(add(a.p, pelvisOff), [0, bob, 0]), q: a.q }
  // Feet: the one on the side of travel leads.
  const pelvis = base.pelvis
  const leftDir: V3 = norm(sub(base['hip.L']?.p ?? add(pelvis.p, [0.1, 0, 0]), base['hip.R']?.p ?? pelvis.p))
  const leadL = dot(delta, leftDir) >= 0
  let moving = 0
  for (const side of ['L', 'R'] as const) {
    const hip = base[`hip.${side}`], knee = base[`knee.${side}`], ankle = base[`ankle.${side}`]
    if (!hip || !knee || !ankle) continue
    const lead = (side === 'L') === leadL
    const a0 = lead ? 0.04 : 0.5, a1 = lead ? 0.5 : 0.96
    const u = Math.min(1, Math.max(0, (p - a0) / (a1 - a0)))
    const lift = cur ? 0.035 * (d.height / 1.5) * 16 * u * u * (1 - u) * (1 - u) : 0
    const A: V3 = add(add(ankle.p, add(done, scale(delta, smoother(u)))), [0, lift, 0])
    const H: V3 = add(add(hip.p, pelvisOff), [0, bob, 0])
    const pole = norm(sub(knee.p, lerp3v(hip.p, ankle.p, 0.5)))
    const sol = solveTwoBone(H, A, d.thigh, d.shin, pole)
    world[`hip.${side}`] = { p: H, q: qNorm(qMul(qFromTo(norm(sub(knee.p, hip.p)), norm(sub(sol.mid, H))), hip.q)) }
    world[`knee.${side}`] = { p: sol.mid, q: qNorm(qMul(qFromTo(norm(sub(ankle.p, knee.p)), norm(sub(sol.end, sol.mid))), knee.q)) }
    world[`ankle.${side}`] = { p: sol.end, q: ankle.q }
    if (cur) moving = Math.max(moving, Math.hypot(delta[0], delta[2]) / cur.dur)
  }
  return { world, moving: cur ? moving : 0, active: !!cur }
}

const lerp3v = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
