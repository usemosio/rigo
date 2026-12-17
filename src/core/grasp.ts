// Grasping simple solids: signed distance, a side power-grasp derived from shape, size, transform and
// approach direction, and contact-aware finger closing. Pure maths, no renderer.
// The finger rule (close each phalanx until the rest of the finger would touch the surface) follows the
// Pak Arif V5 reference; here it works in world space against any object transform instead of a fixed layout.
import { type Anchor, type Q, type V3, add, clamp, inverseTransformPoint, lerp, qMul, qRotate, qY, smooth, transformPoint, wrap } from './math.ts'
import { type HandModel, type HandPose, ellipsoidPoints, fingerChain, thumbFrames } from './handmodel.ts'

export type Shape =
  | { readonly kind: 'cylinder'; readonly radius: number; readonly height: number }
  | { readonly kind: 'sphere'; readonly radius: number }
  | { readonly kind: 'box'; readonly size: V3; readonly round?: number }

/** Signed distance from a point in the object's own frame (centre at the origin, +Y up) to its surface. */
export function sdf(shape: Shape, p: V3): number {
  const [x, y, z] = p
  if (shape.kind === 'sphere') return Math.hypot(x, y, z) - shape.radius
  if (shape.kind === 'cylinder') {
    const dr = Math.hypot(x, z) - shape.radius, dy = Math.abs(y) - shape.height / 2
    return Math.min(Math.max(dr, dy), 0) + Math.hypot(Math.max(dr, 0), Math.max(dy, 0))
  }
  const r = shape.round ?? Math.min(0.007, 0.25 * Math.min(shape.size[0], shape.size[1], shape.size[2]))
  const a = Math.abs(x) - shape.size[0] / 2 + r, b = Math.abs(y) - shape.size[1] / 2 + r, c = Math.abs(z) - shape.size[2] / 2 + r
  return Math.min(0, Math.max(a, b, c)) + Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) - r
}

/** Signed distance from a world point to an object at `pose`. */
export const sdfWorld = (shape: Shape, pose: Anchor, p: V3): number => sdf(shape, inverseTransformPoint(pose, p))

/** A fast signed-distance function for many queries against one posed object (transform precomputed). */
export function sdfFn(shape: Shape, pose: Anchor): (p: V3) => number {
  const [x, y, z, w] = pose.q, [px, py, pz] = pose.p
  // Rows of the inverse rotation (transpose of the rotation matrix).
  const r00 = 1 - 2 * (y * y + z * z), r01 = 2 * (x * y + z * w), r02 = 2 * (x * z - y * w)
  const r10 = 2 * (x * y - z * w), r11 = 1 - 2 * (x * x + z * z), r12 = 2 * (y * z + x * w)
  const r20 = 2 * (x * z + y * w), r21 = 2 * (y * z - x * w), r22 = 1 - 2 * (x * x + y * y)
  const loc = (p: V3): [number, number, number] => { const a = p[0] - px, b = p[1] - py, c = p[2] - pz; return [r00 * a + r01 * b + r02 * c, r10 * a + r11 * b + r12 * c, r20 * a + r21 * b + r22 * c] }
  if (shape.kind === 'sphere') { const R = shape.radius; return p => { const [a, b, c] = loc(p); return Math.hypot(a, b, c) - R } }
  if (shape.kind === 'cylinder') { const R = shape.radius, hh = shape.height / 2; return p => { const [a, b, c] = loc(p); const dr = Math.hypot(a, c) - R, dy = Math.abs(b) - hh; return Math.min(Math.max(dr, dy), 0) + Math.hypot(Math.max(dr, 0), Math.max(dy, 0)) } }
  const r = shape.round ?? Math.min(0.007, 0.25 * Math.min(shape.size[0], shape.size[1], shape.size[2]))
  const hx = shape.size[0] / 2 - r, hy = shape.size[1] / 2 - r, hz = shape.size[2] / 2 - r
  return p => { const [a0, b0, c0] = loc(p); const a = Math.abs(a0) - hx, b = Math.abs(b0) - hy, c = Math.abs(c0) - hz; return Math.min(0, Math.max(a, b, c)) + Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) - r }
}

/** Height of the object's centre above its resting base. */
export const halfHeight = (s: Shape): number => (s.kind === 'sphere' ? s.radius : s.kind === 'cylinder' ? s.height / 2 : s.size[1] / 2)

/** How much the fingers pull together when closing on this shape (a sphere keeps them fanned around it). */
export const closeSpread = (s: Shape): number => (s.kind === 'sphere' ? 0.09 : s.kind === 'cylinder' ? 0.26 : 0.33)

export type GraspFrame = {
  /** World yaw of the grasp frame (fingers along +Z of the frame, palm facing −s·X). */
  readonly yaw: number
  /** Distance from the object's centre to the touched surface along the palm normal. */
  readonly reach: number
  /** Wrist position relative to the object's centre, in the grasp frame. */
  readonly wristOffset: V3
}

/** Gap kept between the palm skin and the object (metres). */
export const PALM_GAP = 0.0004

/**
 * Side power grasp. `approachYaw` is the world yaw of the line from the shoulder to the object;
 * the hand turns `bias` radians across the body so the palm meets the object's outer side, the way a hand
 * comes in from the side when reaching for something on a table.
 * Boxes are gripped on the face whose normal is closest to that direction.
 */
export function graspFrame(shape: Shape, objectYaw: number, approachYaw: number, m: HandModel, bias = 0.31): GraspFrame {
  const pref = approachYaw - m.s * bias
  let yaw = pref, reach = shape.kind === 'box' ? 0 : shape.radius
  if (shape.kind === 'box') {
    let best = Infinity
    for (let k = 0; k < 4; k++) {
      const y = objectYaw + (k * Math.PI) / 2, e = Math.abs(wrap(y - pref))
      if (e < best) { best = e; yaw = wrap(y); reach = (k % 2 === 0 ? shape.size[0] : shape.size[2]) / 2 }
    }
  }
  const b = m.length
  const g: GraspFrame = { yaw, reach, wristOffset: [m.s * (0.155 * b + reach + PALM_GAP), 0, -0.325 * b] }
  return refineGrasp(g, shape, m, objectYaw)
}

/**
 * Sets the palm's stand-off from the actual palm surface: the open hand is placed at the grasp, the closest
 * palm sample is measured against the object, and the wrist is moved along the palm normal until that
 * distance is exactly PALM_GAP.
 */
export function refineGrasp(g: GraspFrame, shape: Shape, m: HandModel, objectYaw = g.yaw): GraspFrame {
  const frameQ = qY(g.yaw), wq = wristFromFrame(frameQ)
  const palm = m.palm.flatMap(e => ellipsoidPoints(e))
  const pose = { p: [0, 0, 0] as V3, q: qY(objectYaw) }
  let off = g.wristOffset
  for (let it = 0; it < 3; it++) {
    const wrist = { p: qRotate(frameQ, off), q: wq }
    let min = Infinity
    for (const v of palm) min = Math.min(min, sdfWorld(shape, pose, transformPoint(wrist, v)))
    off = [off[0] + m.s * (PALM_GAP - min), off[1], off[2]]
  }
  return { ...g, wristOffset: off }
}

/** World orientation of the grasp frame for a presentation rotation `show` (applied in world space). */
export const graspFrameQ = (g: GraspFrame, show: Q): Q => qMul(show, qY(g.yaw))
/** Wrist world orientation for a grasp frame orientation (fingers along the frame's +Z, knuckle row vertical). */
export const wristFromFrame = (frameQ: Q): Q => qMul(frameQ, [-Math.SQRT1_2, 0, 0, Math.SQRT1_2])
export const wristTarget = (g: GraspFrame, frameQ: Q, objectCenter: V3): V3 => add(objectCenter, qRotate(frameQ, g.wristOffset))

export type FingerTiming = { readonly grip: number; readonly gripAt: (finger: number) => number }

/**
 * Contact-aware hand pose. `open` 0..1 is the overall openness; `grip(i)` 0..1 the closing of finger i
 * (sequential closing and release come from the caller's timing). When an object is given, every phalanx is
 * closed only until the remaining finger, held straight, would come within `clearance` of the surface.
 */
export function solveHand(m: HandModel, wrist: Anchor, open: number, gripAt: (finger: number) => number, object?: { shape: Shape; pose: Anchor }, clearance = 0.001 * m.length, oppose = 1, relaxed?: HandPose, coarse = false, obstacle?: (p: V3) => number): HandPose {
  const s = m.s, gripMean = (gripAt(0) + gripAt(1) + gripAt(2) + gripAt(3)) / 4
  const objF = object ? sdfFn(object.shape, object.pose) : undefined
  // Fingers close until they touch the object, or `obstacle` (e.g. another hand on the same object) if that comes first.
  const toObj = (pLocal: V3) => { if (!objF) return Infinity; const q = transformPoint(wrist, pLocal); return obstacle ? Math.min(objF(q), obstacle(q)) : objF(q) }
  const curls: [number, number, number][] = []
  const spread = 0.38 - (object ? closeSpread(object.shape) : 0.26) * gripMean
  for (const f of m.fingers) {
    const grip = gripAt(f.index)
    const flex = lerp(0.44 * (1 - open), 1, grip)
    const c: [number, number, number] = [0, 0, 0]
    for (let j = 0; j < 3; j++) {
      let curl = [0.86, 1.09, 0.82][j] * flex * (1 - 0.37 * j * (1 - grip) * grip)
      if (object && grip > 0) {
        const trial = (a: number) => {
          c[j] = a
          const chain = fingerChain(m, f, spread, c), seg = chain[j]
          const rest = f.sections.slice(j + 1).reduce((acc, x) => acc + x.length, 0), total = seg.length + rest
          const N = coarse ? 12 : 30
          for (let k = 1; k <= N; k++) {
            const u = (k / N) * total, p = add(seg.start, qRotate(seg.q, [0, -u, 0]))
            if (toObj(p) - seg.radius < clearance) return false
          }
          return true
        }
        let lo = 0, hi = curl
        if (!trial(hi)) { for (let k = 0; k < 12; k++) { const mid = (lo + hi) / 2; if (trial(mid)) lo = mid; else hi = mid } curl = lo }
      }
      c[j] = curl
    }
    curls.push(c)
  }
  // Thumb: opposes (swings from alongside the palm to over the grip) as the hand prepares, then closes
  // until it touches, like the fingers. `oppose` 0 keeps the relaxed thumb.
  const close = clamp(1 - open)
  const rest = relaxed?.thumb ?? { x: -0.48 - 0.48 * open, z: -s * (0.25 + 0.44 * (1 - open)), tip: -s * (0.16 + 0.51 * (1 - open)) }
  const k = smooth(oppose)
  const pose = (w: number) => ({ x: lerp(rest.x, -2.84, k), z: lerp(rest.z, -s * w * (0.19 + 0.52 * close), k), tip: lerp(rest.tip, -s * w * 0.64 * close, k) })
  let w = 1
  if (object && close > 0 && k > 0) {
    const proxPts = coarse ? ellipsoidPoints(m.thumb.proximal, 10, 7) : ellipsoidPoints(m.thumb.proximal), distPts = coarse ? ellipsoidPoints(m.thumb.distal, 10, 7) : ellipsoidPoints(m.thumb.distal)
    const ok = (ww: number) => {
      const th = thumbFrames(m, pose(ww))
      for (const [fr, pts] of [[th.proximal, proxPts], [th.distal, distPts]] as const) for (const v of pts) if (toObj(add(fr.origin, qRotate(fr.q, v))) < clearance) return false
      return true
    }
    if (!ok(1)) { let lo = 0, hi = 1; for (let it = 0; it < 14; it++) { const mid = (lo + hi) / 2; if (ok(mid)) lo = mid; else hi = mid } w = lo }
    // A narrow object the closed thumb does not reach (a slim bottle): close it further, within its range,
    // until it touches; if it still cannot reach, it stays at the normal closure rather than curling in the air.
    else if (!ok(1.5)) { let lo = 1, hi = 1.5; for (let it = 0; it < 14; it++) { const mid = (lo + hi) / 2; if (ok(mid)) lo = mid; else hi = mid } w = lo }
  }
  return { spread, curls, thumb: pose(w) }
}

/** Blend between two hand poses (used for hand-overs between relaxed and handling hands). */
export function mixHand(a: HandPose, b: HandPose, t: number): HandPose {
  const k = smooth(t)
  return {
    spread: lerp(a.spread, b.spread, k),
    curls: a.curls.map((c, i) => c.map((v, j) => lerp(v, b.curls[i][j], k)) as unknown as [number, number, number]),
    thumb: { x: lerp(a.thumb.x, b.thumb.x, k), z: lerp(a.thumb.z, b.thumb.z, k), tip: lerp(a.thumb.tip, b.thumb.tip, k) },
  }
}

