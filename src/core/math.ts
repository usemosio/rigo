// Small, allocation-light vector/quaternion math. Pure functions, no DOM, no Three.js.
// Conventions: right-handed, Y up, meters, radians. Quaternions are [x, y, z, w].
export type V3 = readonly [number, number, number]
export type Q = readonly [number, number, number, number]
export type Anchor = { readonly p: V3; readonly q: Q }

export const PI = Math.PI
export const TAU = 2 * Math.PI
export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x)
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const smooth = (t: number): number => { t = clamp(t); return t * t * (3 - 2 * t) }
export const smoother = (t: number): number => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10) }
/** Ramp 0→1 across [a, b] in absolute units, smoothed. */
export const ramp = (x: number, a: number, b: number): number => (b <= a ? (x >= b ? 1 : 0) : smoother((x - a) / (b - a)))
/** Overshoot then settle (back easing), t in [0,1]. */
/** Attack curve: starts at rest (zero speed), reaches 1 at u = 1, overshoots softly and settles by u = 1.6. */
export const attack = (u: number, overshoot = 1): number => smoother(Math.min(1, u)) + 0.12 * overshoot * (u > 0.6 && u < 1.6 ? Math.sin(Math.PI * (u - 0.6)) ** 2 : 0)
export const back = (t: number, s = 1.6): number => { t = clamp(t) - 1; return t * t * ((s + 1) * t + s) + 1 }
/** Damped settle used for secondary motion: analytic in t, never integrated. */
export const settle = (t: number, freq = 2.2, damp = 6): number => (t <= 0 ? 0 : 1 - Math.exp(-damp * t) * Math.cos(TAU * freq * t))

export const v3 = (x = 0, y = 0, z = 0): V3 => [x, y, z]
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
export const addScaled = (a: V3, b: V3, s: number): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a: V3): number => Math.hypot(a[0], a[1], a[2])
export const dist = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
export const norm = (a: V3, fallback: V3 = [0, 1, 0]): V3 => { const l = len(a); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : fallback }
export const lerp3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
/** Remove the component of v along unit n. */
export const reject = (v: V3, n: V3): V3 => addScaled(v, n, -dot(v, n))

export const QI: Q = [0, 0, 0, 1]
export const qAxisAngle = (axis: V3, a: number): Q => { const n = norm(axis), s = Math.sin(a / 2); return [n[0] * s, n[1] * s, n[2] * s, Math.cos(a / 2)] }
export const qX = (a: number): Q => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)]
export const qY = (a: number): Q => [0, Math.sin(a / 2), 0, Math.cos(a / 2)]
export const qZ = (a: number): Q => [0, 0, Math.sin(a / 2), Math.cos(a / 2)]
/** a ∘ b : apply b first, then a. */
export const qMul = (a: Q, b: Q): Q => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]
export const qConj = (q: Q): Q => [-q[0], -q[1], -q[2], q[3]]
export const qNorm = (q: Q): Q => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l] }
export const qDot = (a: Q, b: Q): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]
/** Canonical sign: w >= 0 (ties broken by first non-zero component) so equal rotations compare equal. */
export const qCanon = (q: Q): Q => {
  const n = qNorm(q)
  for (const k of [3, 0, 1, 2]) { if (Math.abs(n[k]) > 1e-15) return n[k] < 0 ? [-n[0], -n[1], -n[2], -n[3]] : n }
  return QI
}
export const qRotate = (q: Q, v: V3): V3 => {
  const [x, y, z, w] = q
  const ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2]
  const iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2]
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x]
}
/** Shortest-path slerp. */
export const qSlerp = (a: Q, b: Q, t: number): Q => {
  let d = qDot(a, b), bb: Q = b
  if (d < 0) { d = -d; bb = [-b[0], -b[1], -b[2], -b[3]] }
  if (d > 0.9995) return qNorm([lerp(a[0], bb[0], t), lerp(a[1], bb[1], t), lerp(a[2], bb[2], t), lerp(a[3], bb[3], t)])
  const th = Math.acos(clamp(d, -1, 1)), s = Math.sin(th), wa = Math.sin((1 - t) * th) / s, wb = Math.sin(t * th) / s
  return [a[0] * wa + bb[0] * wb, a[1] * wa + bb[1] * wb, a[2] * wa + bb[2] * wb, a[3] * wa + bb[3] * wb]
}
/** Rotation whose columns are the given orthonormal axes (right-handed). */
export const qFromBasis = (x: V3, y: V3, z: V3): Q => {
  const m00 = x[0], m10 = x[1], m20 = x[2], m01 = y[0], m11 = y[1], m21 = y[2], m02 = z[0], m12 = z[1], m22 = z[2]
  const tr = m00 + m11 + m22
  let q: Q
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); q = [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s] }
  else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); q = [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s] }
  else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); q = [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s] }
  else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); q = [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s] }
  return qNorm(q)
}
/** Orientation whose local -Y points along `dir` and local +Z leans toward `zHint`. Rest bones hang along -Y. */
export const qAimDown = (dir: V3, zHint: V3, altHint: V3 = [0, 1, 0]): Q => {
  const y = scale(norm(dir), -1)
  let z = reject(zHint, y)
  if (len(z) < 1e-6) z = reject(altHint, y)
  if (len(z) < 1e-6) z = reject([1, 0, 0], y)
  const zn = norm(z), x = cross(y, zn)
  return qFromBasis(x, y, zn)
}
/** Angular distance used by REVIEW.md: 2·acos(|dot|). */
export const qAngle = (a: Q, b: Q): number => 2 * Math.acos(clamp(Math.abs(qDot(qNorm(a), qNorm(b))), 0, 1))
/** Yaw (about +Y) of a forward vector; yaw 0 faces +Z. */
export const yawOf = (d: V3): number => Math.atan2(d[0], d[2])
/** Wrap angle into (-π, π]. */
export const wrap = (a: number): number => { a = (a + PI) % TAU; if (a <= 0) a += TAU; return a - PI }
export const lerpAngle = (a: number, b: number, t: number): number => a + wrap(b - a) * t

export const anchor = (p: V3 = [0, 0, 0], q: Q = QI): Anchor => ({ p, q })
/** World = parent × local. */
export const compose = (parent: Anchor, local: Anchor): Anchor => ({ p: add(parent.p, qRotate(parent.q, local.p)), q: qNorm(qMul(parent.q, local.q)) })
export const invert = (a: Anchor): Anchor => { const qi = qConj(a.q); return { p: scale(qRotate(qi, a.p), -1), q: qi } }
export const transformPoint = (a: Anchor, p: V3): V3 => add(a.p, qRotate(a.q, p))
export const inverseTransformPoint = (a: Anchor, p: V3): V3 => qRotate(qConj(a.q), sub(p, a.p))
