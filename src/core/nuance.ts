// Motion nuance shared by every rig: anticipation and settle around locomotion, gaze that leads the body, aperiodic
// idle weight shifts, gesture overshoot, wrist/finger follow-through and staggered facial onsets.
// Everything is an analytic function of time (no state, no integration), so random-access sampling is preserved.
import { clamp, smoother, type V3 } from './math.ts'
import type { RootSeg } from './locomotion.ts'
import type { MotionFactors } from './personality.ts'
import { rand01 } from './score.ts'

/** Smooth bump: 0 outside [a, b], 1 at the middle. */
export const bump = (t: number, a: number, b: number) => (t <= a || t >= b ? 0 : Math.sin(Math.PI * ((t - a) / (b - a))) ** 2)
/** Damped oscillation that starts at 0 (for settles and overshoots): x ≥ 0 in seconds. */
export const settle = (x: number, freq = 9, decay = 6) => (x <= 0 ? 0 : Math.exp(-decay * x) * Math.sin(freq * x))

export type LocoNuance = { pelvisY: number; spinePitch: number; chestPitch: number; chestYaw: number; headPitch: number; gaze?: { p: V3; w: number } }

/**
 * Anticipation, acceleration lean, deceleration settle and a gaze lead for each root segment.
 * `legLength` scales the dip; personality scales amplitude (energy, expressiveness) and timing (age).
 */
export function locoNuance(segs: readonly RootSeg[], t: number, mf: MotionFactors, legLength: number, headHeight: number): LocoNuance {
  const out: LocoNuance = { pelvisY: 0, spinePitch: 0, chestPitch: 0, chestYaw: 0, headPitch: 0 }
  const amp = mf.amplitude, lead = 0.25 + 1.5 * mf.onsetLag
  let best = 0
  for (const s of segs) {
    if (s.kind === 'march') continue
    const moving = s.kind === 'walk' || s.kind === 'run' || s.kind === 'approach'
    const run = s.kind === 'run' ? 1.6 : 1
    if (moving) {
      // Anticipation: a small dip and a lean back against the coming push-off.
      const pre = bump(t, s.t0 - 0.28, s.t0 + 0.06)
      out.pelvisY -= 0.014 * legLength * amp * pre
      out.spinePitch -= 0.025 * amp * pre
      // Acceleration: lean into the first steps, release once at speed.
      out.spinePitch += 0.05 * run * amp * bump(t, s.t0, s.t0 + 0.7)
      out.chestPitch += 0.03 * run * amp * bump(t, s.t0 + 0.05, s.t0 + 0.6)
      // Deceleration and settle: the body overshoots forward at the stop and settles back.
      const x = t - (s.t1 - 0.05)
      out.chestPitch += 0.06 * amp * mf.overshoot * settle(x, 8, 5)
      out.headPitch -= 0.04 * amp * mf.overshoot * settle(x - 0.06, 8, 5)
      out.pelvisY -= 0.01 * legLength * amp * bump(t, s.t1 - 0.12, s.t1 + 0.22)
    } else if (s.kind === 'turn') {
      // Shoulders lead the hips into a turn and settle after it.
      const dy = Math.atan2(Math.sin(s.yaw1 - s.yaw0), Math.cos(s.yaw1 - s.yaw0))
      out.chestYaw += 0.22 * dy * bump(t, s.t0 - 0.1, s.t0 + 0.5 * (s.t1 - s.t0)) - 0.06 * dy * mf.overshoot * settle(t - s.t1, 7, 5)
    }
    // Gaze lead: the eyes and head find the destination before the body moves.
    const target: V3 | undefined = moving
      ? [s.p1[0], headHeight, s.p1[2]]
      : s.kind === 'turn' ? [s.p0[0] + 2 * Math.sin(s.yaw1), headHeight, s.p0[2] + 2 * Math.cos(s.yaw1)] : undefined
    if (target) {
      const w = smoother(clamp((t - (s.t0 - lead - 0.2)) / 0.25)) * (1 - smoother(clamp((t - (s.t0 + (moving ? 0.45 : 0.6 * (s.t1 - s.t0)))) / 0.35)))
      if (w > best) { best = w; out.gaze = { p: target, w: 0.75 * w } }
    }
  }
  return out
}

export type IdleShift = { pelvisX: number; spineRoll: number; headRoll: number; headYaw: number }
/**
 * Aperiodic idle: the weight moves between seeded poses at irregular times and holds in between.
 * Slot k spans [k·P, (k+1)·P); its transition starts at a seeded time inside the slot and lasts 0.5–1.1 s.
 */
export function idleShift(seed: number, actor: string, t: number, mf: MotionFactors, legLength: number): IdleShift {
  const P = 3.6 - 1.6 * mf.fidget
  const k = Math.floor(t / P)
  const pose = (i: number): IdleShift => {
    const r = (c: string) => rand01(seed, `${actor}/idle/${c}`, i) * 2 - 1
    const side = r('side')
    return { pelvisX: (0.008 + 0.01 * mf.fidget) * legLength * side, spineRoll: -0.025 * side, headRoll: 0.035 * r('roll'), headYaw: 0.06 * r('yaw') }
  }
  const start = (i: number) => i * P + (0.15 + 0.45 * rand01(seed, `${actor}/idle/at`, i)) * P
  const durOf = (i: number) => 0.5 + 0.6 * rand01(seed, `${actor}/idle/dur`, i)
  // Current transition is the latest one that has started.
  let i = k
  if (t < start(k)) i = k - 1
  const a = pose(i - 1), b = pose(i), u = smoother(clamp((t - start(i)) / durOf(i)))
  return { pelvisX: a.pelvisX + (b.pelvisX - a.pelvisX) * u, spineRoll: a.spineRoll + (b.spineRoll - a.spineRoll) * u, headRoll: a.headRoll + (b.headRoll - a.headRoll) * u, headYaw: a.headYaw + (b.headYaw - a.headYaw) * u }
}

/** Gesture weight with a small overshoot after the ramp-in (personality: overshoot). */
export function overshootWeight(w: number, t: number, t0: number, envIn: number, mf: MotionFactors): number {
  const x = t - (t0 + envIn)
  return x > 0 ? w * (1 + 0.12 * mf.overshoot * settle(x, 10, 7)) : w
}

/**
 * Lead/lag a layer weight without time shifting (so the result stays 0 outside the track and continuous):
 * on the way in w^pIn, on the way out w^pOut. pIn > 1 lags the onset, pOut < 1 lingers on release.
 */
export function shapeWeight(w: number, t: number, t0: number, t1: number, pIn: number, pOut: number): number {
  if (w <= 0) return 0
  return Math.pow(Math.min(1, w), t < (t0 + t1) / 2 ? pIn : pOut) * (w > 1 ? w : 1)
}
/** Face channel groups: brows and eyes lead an expression, the mouth and cheeks follow. */
export function faceGroup(channel: string): 'lead' | 'lag' | 'none' {
  if (channel.startsWith('brow') || channel === 'squint' || channel.startsWith('lid') || channel === 'pupil') return 'lead'
  if (channel.startsWith('mouth') || channel === 'smile' || channel === 'cheek') return 'lag'
  return 'none'
}
