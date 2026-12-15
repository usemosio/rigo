import { type Q, type V3, cross, len, norm, qFromBasis, reject, scale } from './math.ts'
import { sideSign } from './rig.ts'
import type { Side } from './types.ts'

/** Hand orientation from a fingers direction and a palm normal (both in the same space). */
export function handQuat(fingers: V3, palm: V3, side: Side): Q {
  const s = sideSign(side)
  const y = scale(norm(fingers), -1)
  let x = reject(scale(palm, -s), y)
  if (len(x) < 1e-6) x = reject([1, 0, 0], y)
  const xn = norm(x)
  return qFromBasis(xn, y, cross(xn, y))
}
