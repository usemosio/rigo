// Articulated hand model: palm, four fingers with three phalanges each, a two-part thumb.
// Pure geometry in metres, shared by the core contact solver, the audit and the Three.js renderer, so the
// fingers that are checked against an object are exactly the fingers that are drawn.
// Proportions follow the clothed-arm study of the Pak Arif V5 reference (hand length b, fingers along −Y,
// palm facing −s·X, thumb towards +Z); the articulation idea is from procedural-arm-rig (no code copied).
import { type Anchor, type Q, type V3, add, dot, len, qConj, qMul, qRotate, qX, qZ, scale, sub, transformPoint } from './math.ts'
import { sideSign } from './rig.ts'
import type { Rig, Side } from './types.ts'

export type Ellipsoid = { readonly center: V3; readonly radii: V3 }
export type Phalanx = { readonly length: number; readonly radius: number }
export type FingerDef = { readonly index: number; readonly base: V3; readonly lateral: number; readonly sections: readonly Phalanx[] }
export type ThumbDef = { readonly base: V3; readonly proximal: Ellipsoid; readonly tipJoint: V3; readonly distal: Ellipsoid }
export type HandModel = { readonly side: Side; readonly s: number; readonly length: number; readonly palm: readonly Ellipsoid[]; readonly fingers: readonly FingerDef[]; readonly thumb: ThumbDef }

/** Hand length (wrist to fingertip, metres) for an adult-proportioned figure: ~10% of height, bounded by arm length. */
export function handLength(dims: Rig['dims']): number {
  const H = dims.height, L = dims.upperArm + dims.forearm
  return Math.min(0.129 * H, Math.max(0.095 * H, 0.5 * (0.115 * H + 0.24 * L)))
}

const FINGER_LATERAL = [0.202, 0.067, -0.068, -0.202] // index … little, along +Z (thumb side)
const FINGER_LENGTH = [0.425, 0.47, 0.431, 0.355]
const SECTION_SHARE = [0.45, 0.31, 0.24]
const SECTION_RADIUS = [0.069, 0.063, 0.055]

export function handModel(dims: Rig['dims'], side: Side, length = handLength(dims)): HandModel {
  const b = length, s = sideSign(side)
  const fingers = FINGER_LATERAL.map((z, i): FingerDef => ({
    index: i,
    base: [0, -b * (i === 3 ? 0.5 : 0.535), z * b],
    lateral: z,
    sections: SECTION_SHARE.map((w, j) => ({ length: FINGER_LENGTH[i] * w * b, radius: SECTION_RADIUS[j] * b })),
  }))
  return {
    side, s, length: b,
    palm: [{ center: [0, -0.05 * b, 0], radii: [0.156 * b, 0.21 * b, 0.2 * b] }, { center: [0, -0.322 * b, 0], radii: [0.155 * b, 0.338 * b, 0.29 * b] }],
    fingers,
    thumb: { base: [-s * 0.042 * b, -0.225 * b, 0.194 * b], proximal: { center: [0, -0.125 * b, 0], radii: [0.098 * b, 0.214 * b, 0.093 * b] }, tipJoint: [0, -0.23 * b, 0], distal: { center: [0, -0.082 * b, 0], radii: [0.079 * b, 0.154 * b, 0.079 * b] } },
  }
}

/** Joint angles of one hand. curls[i][j]: flexion of phalanx j of finger i (radians, towards the palm). */
export type HandPose = {
  readonly spread: number
  readonly curls: readonly (readonly [number, number, number])[]
  /** Thumb base rotation (Euler XYZ, x and z) and distal flexion, already signed for the side. */
  readonly thumb: { readonly x: number; readonly z: number; readonly tip: number }
}

/** Euler XYZ (Three.js default order) as a quaternion. */
export const qEulerXYZ = (x: number, y: number, z: number): Q => qMul(qMul(qX(x), [0, Math.sin(y / 2), 0, Math.cos(y / 2)]), qZ(z))

/** Hand-local frames of every phalanx (start point, orientation) for a pose. */
export function fingerChain(m: HandModel, f: FingerDef, spread: number, curls: readonly number[]): { start: V3; end: V3; q: Q; radius: number; length: number }[] {
  let q: Q = qX(-f.lateral * spread), p = f.base
  const out: { start: V3; end: V3; q: Q; radius: number; length: number }[] = []
  for (let j = 0; j < f.sections.length; j++) {
    q = qMul(q, qZ(-m.s * curls[j]))
    const sec = f.sections[j], end = add(p, qRotate(q, [0, -sec.length, 0]))
    out.push({ start: p, end, q, radius: sec.radius, length: sec.length })
    p = end
  }
  return out
}

export function thumbFrames(m: HandModel, pose: HandPose['thumb']): { proximal: { origin: V3; q: Q }; distal: { origin: V3; q: Q } } {
  const q1 = qEulerXYZ(pose.x, 0, pose.z)
  const o2 = add(m.thumb.base, qRotate(q1, m.thumb.tipJoint)), q2 = qMul(q1, qZ(pose.tip))
  return { proximal: { origin: m.thumb.base, q: q1 }, distal: { origin: o2, q: q2 } }
}

/**
 * Approximate signed distance (metres, < 0 inside) from a world point to a posed hand: finger capsules, palm and
 * thumb ellipsoids. Used to keep one hand's fingers out of another hand (a handover).
 */
export function handSdf(m: HandModel, wrist: Anchor, p: HandPose): (q: V3) => number {
  const caps: { a: V3; b: V3; r: number }[] = []
  m.fingers.forEach((f, i) => { for (const c of fingerChain(m, f, p.spread, p.curls[i])) caps.push({ a: transformPoint(wrist, c.start), b: transformPoint(wrist, c.end), r: c.radius }) })
  const th = thumbFrames(m, p.thumb)
  const ells: { c: V3; q: Q; r: V3 }[] = [...m.palm.map(e => ({ c: transformPoint(wrist, e.center), q: wrist.q, r: e.radii }))]
  for (const [fr, e] of [[th.proximal, m.thumb.proximal], [th.distal, m.thumb.distal]] as const) ells.push({ c: transformPoint(wrist, add(fr.origin, qRotate(fr.q, e.center))), q: qMul(wrist.q, fr.q), r: e.radii })
  return (x: V3) => {
    let d = Infinity
    for (const c of caps) { const ab = sub(c.b, c.a), t = Math.max(0, Math.min(1, dot(sub(x, c.a), ab) / Math.max(1e-12, dot(ab, ab)))); d = Math.min(d, len(sub(x, add(c.a, scale(ab, t)))) - c.r) }
    for (const e of ells) { const l = qRotate(qConj(e.q), sub(x, e.c)), k = Math.hypot(l[0] / e.r[0], l[1] / e.r[1], l[2] / e.r[2]); d = Math.min(d, (k - 1) * Math.min(e.r[0], e.r[1], e.r[2])) }
    return d
  }
}

/** Channel names for one hand's articulated pose in Pose.face. */
export const handChannel = (side: Side, finger: number, joint: number): string => `hand.${side}.f${finger}${joint}`
export const HAND_EXTRA = (side: Side) => ({ spread: `hand.${side}.spread`, thumbX: `hand.${side}.thumbX`, thumbZ: `hand.${side}.thumbZ`, thumbTip: `hand.${side}.thumbTip` })

export function handPoseToChannels(side: Side, p: HandPose, out: Record<string, number>): void {
  p.curls.forEach((c, i) => c.forEach((v, j) => { out[handChannel(side, i, j)] = v }))
  const k = HAND_EXTRA(side)
  out[k.spread] = p.spread; out[k.thumbX] = p.thumb.x; out[k.thumbZ] = p.thumb.z; out[k.thumbTip] = p.thumb.tip
}

/** Reads an articulated pose from channels, or undefined if the channels are absent. */
export function handPoseFromChannels(side: Side, f: Readonly<Record<string, number>>): HandPose | undefined {
  if (f[handChannel(side, 0, 0)] === undefined) return undefined
  const k = HAND_EXTRA(side)
  return {
    spread: f[k.spread] ?? 0.38,
    curls: [0, 1, 2, 3].map(i => [f[handChannel(side, i, 0)] ?? 0, f[handChannel(side, i, 1)] ?? 0, f[handChannel(side, i, 2)] ?? 0] as [number, number, number]),
    thumb: { x: f[k.thumbX] ?? -0.8, z: f[k.thumbZ] ?? 0, tip: f[k.thumbTip] ?? 0 },
  }
}

/** Relaxed resting hand (fingers loosely curled, thumb alongside), with a slow deterministic breathing of the curl. */
export function relaxedHand(side: Side, t: number, open = 0.55): HandPose {
  const s = sideSign(side)
  return {
    spread: 0.38,
    curls: [0, 1, 2, 3].map(i => { const flex = 0.39 + 0.046 * i + 0.038 * Math.sin(t * 3.45 - i * 0.3); return [0.86 * flex, 1.09 * flex, 0.82 * flex] as [number, number, number] }),
    thumb: { x: -0.48 - 0.48 * open, z: -s * (0.25 + 0.44 * (1 - open)), tip: -s * (0.16 + 0.51 * (1 - open)) },
  }
}

export type HandShapeName = 'relaxed' | 'open' | 'spread' | 'point' | 'fist'
/**
 * Named hand shapes for gestures (independent fingers, thumb included). `relaxed` breathes slowly with t.
 * Curls are per phalanx; the thumb is signed for the side.
 */
export function handShape(side: Side, name: HandShapeName, t = 0): HandPose {
  const s = sideSign(side)
  const four = (a: number, b: number, c: number, step = 0): [number, number, number][] => [0, 1, 2, 3].map(i => [a + step * i, b + step * i, c + step * i] as [number, number, number])
  switch (name) {
    case 'open': return { spread: 0.22, curls: four(0.06, 0.08, 0.05, 0.02), thumb: { x: -1.0, z: -s * 0.12, tip: -s * 0.08 } }
    case 'spread': return { spread: 0.75, curls: four(0.03, 0.04, 0.03), thumb: { x: -1.25, z: s * 0.08, tip: -s * 0.02 } }
    case 'point': return { spread: 0.18, curls: [[0.02, 0.03, 0.02], [1.45, 1.65, 1.1], [1.5, 1.7, 1.1], [1.5, 1.65, 1.05]], thumb: { x: -1.35, z: -s * 0.78, tip: -s * 0.55 } }
    case 'fist': return { spread: 0.12, curls: four(1.45, 1.7, 1.15, 0.03), thumb: { x: -1.45, z: -s * 0.95, tip: -s * 0.62 } }
    default: return relaxedHand(side, t)
  }
}

// ---------------------------------------------------------------- surface samples (audit)
/** Points on an ellipsoid surface (latitude × longitude grid, like a UV sphere mesh). */
export function ellipsoidPoints(e: Ellipsoid, lon = 22, lat = 16): V3[] {
  const out: V3[] = []
  for (let a = 0; a <= lat; a++) {
    const th = (a / lat) * Math.PI
    for (let b = 0; b < lon; b++) {
      const ph = (b / lon) * 2 * Math.PI
      out.push([e.center[0] + e.radii[0] * Math.sin(th) * Math.cos(ph), e.center[1] + e.radii[1] * Math.cos(th), e.center[2] + e.radii[2] * Math.sin(th) * Math.sin(ph)])
      if (a === 0 || a === lat) break
    }
  }
  return out
}

/** Points on a capsule from `start` to `end` (radius r). */
export function capsulePoints(start: V3, _end: V3, q: Q, r: number, len: number, rings = 6, radial = 14): V3[] {
  const out: V3[] = []
  const local = (x: number, y: number, z: number): V3 => add(start, qRotate(q, [x, y, z]))
  for (let k = 0; k <= rings; k++) {
    const y = -(k / rings) * len
    for (let j = 0; j < radial; j++) { const a = (j / radial) * 2 * Math.PI; out.push(local(r * Math.cos(a), y, r * Math.sin(a))) }
  }
  for (const [cy, dir] of [[0, 1], [-len, -1]] as const) for (let k = 1; k <= 3; k++) {
    const th = (k / 3) * (Math.PI / 2), rr = r * Math.cos(th), yy = cy + dir * r * Math.sin(th)
    if (k === 3) { out.push(local(0, yy, 0)); continue }
    for (let j = 0; j < radial; j++) { const a = (j / radial) * 2 * Math.PI; out.push(local(rr * Math.cos(a), yy, rr * Math.sin(a))) }
  }
  return out
}

/** Every surface sample of the hand in hand-local space (wrist frame). `coarse` for planning searches. */
export function handSurface(m: HandModel, p: HandPose, coarse = false): V3[] {
  const pts: V3[] = []
  const E = (e: Ellipsoid) => coarse ? ellipsoidPoints(e, 10, 7) : ellipsoidPoints(e)
  for (const e of m.palm) pts.push(...E(e))
  m.fingers.forEach((f, i) => { for (const c of fingerChain(m, f, p.spread, p.curls[i])) pts.push(...(coarse ? capsulePoints(c.start, c.end, c.q, c.radius, c.length, 2, 8) : capsulePoints(c.start, c.end, c.q, c.radius, c.length))) })
  const th = thumbFrames(m, p.thumb)
  for (const [fr, e] of [[th.proximal, m.thumb.proximal], [th.distal, m.thumb.distal]] as const) for (const v of E(e)) pts.push(add(fr.origin, qRotate(fr.q, v)))
  return pts
}

/**
 * Clothed-arm (sleeve) radius shared by the renderer and the collision checks: base radius from the arm
 * length, height and torso, and the taper along the sleeve (u = 0 at the seat in the torso, 1 at the wrist).
 */
export function sleeveRadius(dims: Rig['dims'], torsoRadius = dims.torsoDepth ?? 0.15): { base: number; wrist: number; at: (u: number) => number } {
  const L = dims.upperArm + dims.forearm, H = dims.height
  const base = Math.min(0.134 * L, Math.max(0.034 * H, 0.26 * torsoRadius))
  // The cuff closes in towards the wrist (a little wider than the wrist itself), so a gripping hand does not
  // push its sleeve into the object it holds.
  const wrist = Math.min(base * 0.66, 0.2 * handLength(dims))
  const s = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c) }
  return { base, wrist, at: (u: number) => { const r = base * (1.22 - 0.56 * u + 0.084 * Math.sin(Math.PI * u * 2) ** 2); return r + (wrist - r) * s((u - 0.74) / 0.26) } }
}

