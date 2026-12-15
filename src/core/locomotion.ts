// Root path and world-space footstep plan. Planned once at compile time; queried analytically per frame.
import { type V3, TAU, PI, add, clamp, lerp, lerp3, lerpAngle, qRotate, qY, smoother, sub, len, wrap, yawOf } from './math.ts'
import type { Side } from './types.ts'

export type Placement = { readonly p: V3; readonly yaw: number }
export type RootSeg = {
  readonly kind: 'walk' | 'run' | 'turn' | 'approach' | 'march'
  readonly track: string
  readonly t0: number; readonly t1: number
  readonly p0: V3; readonly p1: V3
  readonly yaw0: number; readonly yaw1: number
  /** Time at which the yaw transition completes (walks turn to face travel early). */
  readonly yawT0: number; readonly yawT1: number
  /** Optional point the path bends through (obstacle detour): a quadratic curve from p0 through via to p1. */
  readonly via?: V3
}
export type RootPath = { readonly start: Placement; readonly segs: readonly RootSeg[] }

export type Step = {
  readonly foot: Side
  readonly t0: number; readonly t1: number
  readonly from: Placement; readonly to: Placement
  readonly height: number
  readonly pitch: number
  readonly seg: string
}
export type FootPlan = { readonly initial: Readonly<Record<Side, Placement>>; readonly steps: readonly Step[] }

/** Trapezoidal velocity profile: accelerate over fraction r, cruise, decelerate. s(0)=0, s(1)=1, monotone. */
export function trapezoid(u: number, r = 0.18): number {
  u = clamp(u)
  const v = 1 / (1 - r)
  if (u < r) return (v * u * u) / (2 * r)
  if (u > 1 - r) return 1 - (v * (1 - u) * (1 - u)) / (2 * r)
  return v * (u - r / 2)
}

/** Control point of the quadratic curve that passes through `via` at its middle. */
const ctrlOf = (s: RootSeg): V3 => [2 * s.via![0] - 0.5 * (s.p0[0] + s.p1[0]), 0, 2 * s.via![2] - 0.5 * (s.p0[2] + s.p1[2])]
const bez = (a: V3, c: V3, b: V3, u: number): V3 => [(1 - u) * (1 - u) * a[0] + 2 * u * (1 - u) * c[0] + u * u * b[0], 0, (1 - u) * (1 - u) * a[2] + 2 * u * (1 - u) * c[2] + u * u * b[2]]
/** Path length of a segment (curve length for detours). */
export function segLength(s: RootSeg): number {
  if (!s.via) return len(sub(s.p1, s.p0))
  const c = ctrlOf(s); let L = 0, prev = s.p0
  for (let i = 1; i <= 16; i++) { const p = bez(s.p0, c, s.p1, i / 16); L += len(sub(p, prev)); prev = p }
  return L
}

export function rootAt(path: RootPath, t: number): Placement {
  let cur: Placement = path.start
  for (const s of path.segs) {
    if (t < s.t0) break
    if (t >= s.t1) { cur = { p: s.p1, yaw: s.yaw1 }; continue }
    const u = (t - s.t0) / (s.t1 - s.t0)
    const pu = s.kind === 'walk' || s.kind === 'run' ? trapezoid(u, s.kind === 'run' ? 0.12 : 0.18) : s.kind === 'march' ? 0 : smoother(u)
    const yu = s.yawT1 > s.yawT0 ? smoother((t - s.yawT0) / (s.yawT1 - s.yawT0)) : 1
    if (s.via) {
      // Detour: position on the curve, facing its tangent (blended in from the starting yaw).
      const c = ctrlOf(s), d: V3 = [2 * (1 - pu) * (c[0] - s.p0[0]) + 2 * pu * (s.p1[0] - c[0]), 0, 2 * (1 - pu) * (c[2] - s.p0[2]) + 2 * pu * (s.p1[2] - c[2])]
      return { p: bez(s.p0, c, s.p1, pu), yaw: lerpAngle(s.yaw0, Math.atan2(d[0], d[2]), yu) }
    }
    return { p: lerp3(s.p0, s.p1, pu), yaw: lerpAngle(s.yaw0, s.yaw1, yu) }
  }
  return cur
}

/** Arc length travelled along the (piecewise straight) root path at time t. */
export function travelAt(path: RootPath, t: number): number {
  let d = 0
  for (const s of path.segs) {
    if (t < s.t0) break
    if (t >= s.t1) { d += segLength(s); continue }
    d += len(sub(rootAt(path, t).p, s.p0)); break
  }
  return d
}

export const footPlacement = (root: Placement, side: Side, stanceWidth: number): Placement => {
  const x = side === 'L' ? stanceWidth : -stanceWidth
  return { p: add(root.p, qRotate(qY(root.yaw), [x, 0, 0])), yaw: root.yaw }
}

export type GaitParams = { legLength: number; stanceWidth: number; footLength: number; stride?: number; tempo?: number }

/** Plan alternating steps for one locomotion segment, continuing from the current planted feet. */
export function planSteps(path: RootPath, seg: RootSeg, feet: Record<Side, Placement>, g: GaitParams): Step[] {
  const dur = seg.t1 - seg.t0
  const distance = segLength(seg)
  const turn = Math.abs(wrap(seg.yaw1 - seg.yaw0)) + (seg.via ? 0.6 : 0)
  const run = seg.kind === 'run'
  const maxStep = (run ? 0.95 : 0.62) * g.legLength * (g.stride ?? 1)
  let n: number
  if (seg.kind === 'march') n = Math.max(2, Math.round(dur * 2.1 * (g.tempo ?? 1)))
  // Steps follow the preferred stride (personality, leg length); a minimum cadence keeps slow walks stepping.
  else n = Math.max(2, Math.ceil(distance / maxStep), Math.ceil(distance / ((run ? 0.8 : 0.5) * g.legLength * (g.stride ?? 1))), Math.ceil(turn / 0.7), seg.kind === 'walk' ? Math.ceil(dur * 1.0 * (g.tempo ?? 1)) : run ? Math.ceil(dur * 2.6) : 0)
  // Running swings overlap (> 1 step interval): both feet leave the ground (flight phase).
  const swingFrac = run ? 1.3 : 0.8
  // Turning in place: never shuffle faster than ~0.18 s per step (fewer, larger pivots when time is short).
  if (seg.kind === 'turn') n = Math.max(2, Math.min(n, Math.floor(dur / 0.18 - swingFrac + 1)))
  const delta = dur / (n - 1 + swingFrac)
  const swing = delta * swingFrac
  // Lead with the foot that trails relative to the direction of travel (ties → right).
  const travel = sub(seg.p1, seg.p0)
  const behind = (s: Side) => (feet[s].p[0] - seg.p0[0]) * travel[0] + (feet[s].p[2] - seg.p0[2]) * travel[2]
  let foot: Side = len(travel) > 1e-6 && behind('L') < behind('R') - 1e-9 ? 'L' : 'R'
  if (seg.kind === 'turn' && wrap(seg.yaw1 - seg.yaw0) < 0) foot = 'R'
  if (seg.kind === 'turn' && wrap(seg.yaw1 - seg.yaw0) > 0) foot = 'L'
  const steps: Step[] = []
  const stride = distance / n
  for (let k = 0; k < n; k++) {
    const t0 = seg.t0 + k * delta, t1 = t0 + swing
    const tau = k >= n - 2 ? seg.t1 : Math.min(seg.t1, t1 + 0.5 * delta)
    const to = footPlacement(rootAt(path, tau), foot, g.stanceWidth)
    const from = feet[foot]
    const travelLen = len(sub(to.p, from.p))
    const height = seg.kind === 'march' ? 0.16 * g.legLength : run ? Math.min(0.2 * g.legLength + 0.25 * travelLen, 0.32 * g.legLength) : Math.min(0.12 * g.legLength + 0.25 * travelLen, 0.22 * g.legLength) * (0.75 + 0.25 * (g.tempo ?? 1))
    const pitch = seg.kind === 'march' ? 0.25 : clamp(0.15 + 0.9 * (stride / g.legLength), 0, 0.45)
    steps.push({ foot, t0, t1, from, to, height, pitch, seg: seg.track })
    feet[foot] = to
    foot = foot === 'L' ? 'R' : 'L'
  }
  return steps
}

export type FootState = {
  p: V3 // sole marker world position (centre of sole on the floor when planted)
  yaw: number
  pitch: number // + = toe down
  planted: boolean
  swing: number // 0..1 while swinging, -1 when planted
  step?: Step
}

export function footAt(plan: FootPlan, side: Side, t: number, footLength: number): FootState {
  let last: Placement = plan.initial[side]
  let lastStep: Step | undefined
  for (const s of plan.steps) {
    if (s.foot !== side) continue
    if (t < s.t0) break
    if (t >= s.t1) { last = s.to; lastStep = s; continue }
    const u = (t - s.t0) / (s.t1 - s.t0)
    const h = smoother(u)
    const pxz = lerp3(s.from.p, s.to.p, h)
    const pitch = s.pitch * Math.sin(TAU * u)
    // Lift with zero vertical speed at take-off and landing (sin(πu) planted the foot at full speed: a visible slam).
    let y = s.height * 16 * u * u * (1 - u) * (1 - u)
    // Keep heel and toe above the floor while the foot rolls.
    const toeY = y - Math.sin(pitch) * 0.7 * footLength
    const heelY = y + Math.sin(pitch) * 0.3 * footLength
    const low = Math.min(toeY, heelY)
    if (low < 0) y -= low
    return { p: [pxz[0], y, pxz[2]], yaw: lerpAngle(s.from.yaw, s.to.yaw, h), pitch, planted: false, swing: u, step: s }
  }
  return { p: last.p, yaw: last.yaw, pitch: 0, planted: true, swing: -1, step: lastStep }
}

/** Stance windows per foot (half-open, seconds) between t0 and t1, for tests and diagnostics. */
export function stanceWindows(plan: FootPlan, side: Side, t0: number, t1: number): [number, number][] {
  const out: [number, number][] = []
  let cursor = t0
  for (const s of plan.steps) {
    if (s.foot !== side || s.t1 <= t0 || s.t0 >= t1) continue
    if (s.t0 > cursor) out.push([cursor, s.t0])
    cursor = Math.max(cursor, s.t1)
  }
  if (cursor < t1) out.push([cursor, t1])
  return out
}

export const travelYaw = (from: V3, to: V3, fallback: number): number => {
  const d = sub(to, from)
  return Math.hypot(d[0], d[2]) > 1e-6 ? yawOf(d) : fallback
}

export const mixYaw = (a: number, b: number, t: number) => lerp(a, a + wrap(b - a), t)
