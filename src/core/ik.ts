// Analytic two-bone IK. Preserves rest lengths exactly; never flips through a straight chain.
import { type V3, add, addScaled, clamp, dist, dot, norm, reject, len, scale, sub, cross } from './math.ts'

export type TwoBone = {
  /** Mid joint (elbow/knee) world position. */
  mid: V3
  /** End effector world position actually reached (equals target when reachable). */
  end: V3
  /** Distance from the requested target to the reached end (0 when reachable). */
  miss: number
  /** Requested distance / maximum reach. */
  stretch: number
  /** Unit direction (perpendicular to root→end) the mid joint bends toward. Stable twist reference. */
  bend: V3
}

/**
 * Solve root→mid→end with bone lengths a, b so that end reaches `target`.
 * `pole` is a world direction the mid joint bends toward. The chain is kept at most
 * `maxStraight` of full extension so the bend plane stays defined (no knee/elbow flip).
 */
export function solveTwoBone(root: V3, target: V3, a: number, b: number, pole: V3, maxStraight = 0.9995): TwoBone {
  const toT = sub(target, root)
  const d0 = len(toT)
  const n = norm(toT, [0, -1, 0])
  const dMax = (a + b) * maxStraight
  const dMin = Math.abs(a - b) + 1e-6
  const d = clamp(d0, dMin, dMax)
  const x = (a * a - b * b + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, a * a - x * x))
  let m = reject(pole, n)
  if (len(m) < 1e-9) m = reject([0, 0, 1], n)
  if (len(m) < 1e-9) m = reject([1, 0, 0], n)
  m = norm(m)
  const mid = add(addScaled(root, n, x), scale(m, h))
  const end = addScaled(root, n, d)
  return { mid, end, miss: dist(end, target), stretch: d0 / (a + b), bend: m }
}

/** Signed bend angle at the mid joint (0 = straight), around the axis that the pole defines. */
export function bendAngle(root: V3, mid: V3, end: V3): number {
  const u = norm(sub(mid, root)), v = norm(sub(end, mid))
  return Math.atan2(len(cross(u, v)), dot(u, v))
}
