// Limb centre lines with filleted joints (shared by the figure renderer and custom limb parts).
import * as THREE from 'three'

/**
 * Centre line of a two-segment limb with the joint rounded by a circular fillet of radius `rf` (≥ the tube radius),
 * so a sharply bent elbow or knee never folds the tube inside out (the fold showed as a black outline in the crease).
 * Returns a point at fraction u of the path length (u = 0.5 is near the joint).
 */
export type LimbPath = ((u: number) => THREE.Vector3) & { knots: number[] }
export function limbPath(a: THREE.Vector3, j: THREE.Vector3, b: THREE.Vector3, rf: number): LimbPath {
  const u1 = a.clone().sub(j), u2 = b.clone().sub(j), l1 = u1.length(), l2 = u2.length()
  if (l1 < 1e-6 || l2 < 1e-6) return Object.assign((u: number) => a.clone().lerp(b, u), { knots: [0.5] })
  u1.divideScalar(l1); u2.divideScalar(l2)
  const phi = Math.acos(Math.max(-1, Math.min(1, u1.dot(u2)))) // interior angle at the joint
  let d = phi > Math.PI - 1e-3 ? 0 : rf / Math.tan(phi / 2)
  // Long setbacks are allowed on very sharp bends so the curvature radius stays near rf (cartoon-soft joints).
  d = Math.min(d, 0.62 * l1, 0.62 * l2)
  const r = phi > Math.PI - 1e-3 ? 0 : d * Math.tan(phi / 2)
  const p1 = j.clone().addScaledVector(u1, d), p2 = j.clone().addScaledVector(u2, d)
  const bis = u1.clone().add(u2), bl = bis.length()
  const center = bl > 1e-6 && r > 0 ? j.clone().addScaledVector(bis.divideScalar(bl), r / Math.sin(phi / 2)) : j.clone()
  const arc = r > 0 ? r * (Math.PI - phi) : 0
  const s1 = l1 - d, s2 = l2 - d, total = s1 + arc + s2
  const v1 = p1.clone().sub(center), v2 = p2.clone().sub(center)
  const f = (u: number) => {
    const s = Math.max(0, Math.min(1, u)) * total
    if (s <= s1) return a.clone().lerp(p1, s1 > 0 ? s / s1 : 1)
    if (s >= s1 + arc) return p2.clone().lerp(b, s2 > 0 ? (s - s1 - arc) / s2 : 1)
    const k = arc > 0 ? (s - s1) / arc : 0
    // Slerp between the two radius vectors around the centre.
    return center.clone().add(v1.clone().multiplyScalar(Math.sin((1 - k) * (Math.PI - phi)) / Math.sin(Math.PI - phi)).add(v2.clone().multiplyScalar(Math.sin(k * (Math.PI - phi)) / Math.sin(Math.PI - phi))))
  }
  const knots = arc > 0 ? [s1 / total, (s1 + arc * 0.25) / total, (s1 + arc * 0.5) / total, (s1 + arc * 0.75) / total, (s1 + arc) / total] : [s1 / total]
  return Object.assign(f, { knots })
}
/** Sample points for a tube covering [from, to] of a limb path, dense around the joint fillet. */
export function limbPoints(along: LimbPath, from: number, to: number): THREE.Vector3[] {
  const us = new Set<number>()
  for (let i = 0; i <= 6; i++) us.add(from + ((to - from) * i) / 6)
  for (const k of along.knots) if (k > from + 1e-4 && k < to - 1e-4) us.add(k)
  return [...us].sort((x, y) => x - y).filter((u, i, arr) => i === 0 || u - arr[i - 1] > 1e-4).map(along)
}

