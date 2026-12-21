import { clamp, smooth } from '../core/math.ts'

// Phase, forward, lift, forward tangent, lift tangent. Distances in leg lengths.
// The contact tangent cancels body travel for the first 27% of the cycle.
export const SPRINT_STEP = 1.17
const keys = [
  [0, .31, 0, -2.34, 0],
  [.27, -.3218, 0, -2.34, 0],
  [.41, -.71, .31, 0, 3.1],
  [.54, -.53, .56, 2.5, 0],
  [.66, -.07, .51, 4, -1.1],
  [.80, .49, .35, 2.2, -1.1],
  [.89, .49, .15, -.94, -1.94],
  [1, .31, 0, -2.34, 0],
]

export function sprintFoot(phase: number) {
  let k = 1
  while (keys[k][0] < phase) k++
  const a = keys[k - 1], b = keys[k], span = b[0] - a[0], u = (phase - a[0]) / span
  const spline = (i: number) => a[i] + (b[i] - a[i]) * smooth(u)
    + span * u * (1 - u) * ((1 - u) * a[i + 2] - u * b[i + 2])
  const pitch = .94 * smooth((phase - .25) / .19) * (1 - smooth((phase - .51) / .28))
    - .2 * Math.sin(Math.PI * clamp((phase - .79) / .21))
  return { forward: spline(1), lift: spline(2), pitch }
}
