// What a correct render of a shot must look like: frame count, rate, size and per-frame expected motion
// on screen (projected pose + camera change). Verification uses it to tell intentional holds from frozen captures.
import { FACE_CHANNELS, rootAt, sample, seconds, worldJoints, type V3 } from '../core/index.ts'
import { cross, dot, norm, sub } from '../core/math.ts'
import { evaluateShot, type Shot, type CameraCtx } from '../shot.ts'
import { evaluateWorld, type Scene } from '../scene/index.ts'

export type Expectation = { frames: number; fps: number; width: number; height: number; motion: number[]; motionUnit?: 'px'; inspect: number[] }

type Cam = { pos: V3; look: V3; fov: number }
/** Project a world point to pixels; undefined when behind the camera or outside the frame. */
function projector(k: Cam, W: number, H: number) {
  const f = norm(sub(k.look, k.pos)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f)
  const ty = Math.tan((k.fov * Math.PI) / 360), tx = ty * (W / H)
  return (p: V3): [number, number] | undefined => {
    const d = sub(p, k.pos), z = dot(d, f)
    if (z < 0.05) return undefined
    const x = dot(d, r) / (z * tx), y = dot(d, u) / (z * ty)
    if (Math.abs(x) > 1.02 || Math.abs(y) > 1.02) return undefined
    return [((x + 1) / 2) * W, ((1 - y) / 2) * H]
  }
}
/** Distance from p to segment a–b. */
function distToSeg(p: V3, a: V3, b: V3): number {
  const ab = sub(b, a), u = Math.max(0, Math.min(1, dot(sub(p, a), ab) / Math.max(1e-12, dot(ab, ab))))
  const c: V3 = [a[0] + ab[0] * u, a[1] + ab[1] * u, a[2] + ab[2] * u]
  return Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])
}
/** Closest approach between the sight line camera→p and segment a–b (u = position along the sight line). */
function segClosest(cam: V3, p: V3, a: V3, b: V3): { d: number; u: number } {
  let best = { d: Infinity, u: 0 }
  for (let i = 0; i <= 16; i++) { const u = i / 16, q: V3 = [cam[0] + (p[0] - cam[0]) * u, cam[1] + (p[1] - cam[1]) * u, cam[2] + (p[2] - cam[2]) * u], d = distToSeg(q, a, b); if (d < best.d) best = { d, u } }
  return best
}
// Fixed world points: make camera moves count as motion even when the actors hold still.
const GRID: V3[] = []
for (const x of [-2, -1, 0, 1, 2]) for (const y of [0, 1, 2]) for (const z of [-1.5, 0, 1]) GRID.push([x, y, z])

/**
 * Expected on-screen motion per frame, in pixels at the output resolution: the largest displacement of any visible
 * joint, prop or fixed reference point between consecutive frames, plus face-channel change scaled by the projected
 * head size. Actors outside the frame, and sub-pixel motion (breathing while seated), do not count as motion.
 */
export function expectation(s: Shot, inspect?: number[]): Expectation {
  const { plans } = evaluateShot(s)
  const roles = Object.keys(plans)
  const [W, H] = s.size
  const points = (f: number) => {
    const t = seconds(f, { fpsNum: s.fps, fpsDen: s.fpsDen })
    const ctx: CameraCtx = { t, frame: f, aspect: W / H, size: [W, H], root: role => rootAt(plans[role].root, t), plans, stage: s.stage }
    const proj = projector(s.camera(f, ctx), W, H)
    const pts: { px: [number, number] | undefined; face?: number[]; headPx?: number }[] = []
    // Bodies as torso capsules, to drop points hidden behind an actor (an arm working on the far side of the body).
    const poses = roles.map(r => { const plan = plans[r], pose = sample(plan, f).pose; return { plan, pose, w: worldJoints(plan.rig, pose) } })
    const cam = s.camera(f, ctx).pos
    const caps = poses.map(({ plan, w }) => { const r = plan.rig.dims.torsoDepth ?? 0.15, pe = w.pelvis?.p ?? [0, 0, 0], ne = w.neck?.p ?? pe; return { a: [pe[0], pe[1] - 0.45 * r, pe[2]] as V3, b: ne as V3, r: r * 0.85 } })
    const hidden = (p: V3) => caps.some(c => { const near = segClosest(cam, p, c.a, c.b); return near.d < c.r && near.u < 0.9 && distToSeg(p, c.a, c.b) > c.r * 1.05 })
    const vis = (p: V3) => (hidden(p) ? undefined : proj(p))
    for (const { plan, pose, w } of poses) {
      for (const j of plan.rig.joints) pts.push({ px: vis(w[j.id].p) })
      for (const k of Object.keys(pose.props).sort()) pts.push({ px: vis(pose.props[k].p) })
      const head = w.head?.p, hr = plan.rig.dims.headRadius
      if (head) {
        const a = proj(head), b = proj([head[0], head[1] + hr, head[2]])
        pts.push({ px: a, face: FACE_CHANNELS.map(c => pose.face[c] ?? 0), headPx: a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0 })
      }
    }
    for (const g of GRID) pts.push({ px: proj(g) })
    return pts
  }
  const motion: number[] = [Math.max(W, H)]
  let prev = points(0)
  for (let f = 1; f < s.frames; f++) {
    const cur = points(f)
    let m = 0
    for (let i = 0; i < cur.length; i++) {
      const a = prev[i]?.px, b = cur[i].px
      if (a && b) m = Math.max(m, Math.hypot(a[0] - b[0], a[1] - b[1]))
      else if (a || b) m = Math.max(m, 1) // entering or leaving the frame
      const fa = prev[i]?.face, fb = cur[i].face
      // Face features are small relative to the head: count them only when the head is large on screen (a
      // blink on a 10-px face is invisible at the verification resolution), at ~20% of the head size.
      const hpx = cur[i].headPx ?? 0
      if (fa && fb && (a || b) && hpx >= 0.08 * H) { let d = 0; for (let c = 0; c < fb.length; c++) d = Math.max(d, Math.abs(fb[c] - fa[c])); m = Math.max(m, d * 0.2 * hpx) }
    }
    motion.push(Math.round(m * 1000) / 1000)
    prev = cur
  }
  const n = s.frames
  const defaults = [...new Set([0, Math.floor(n * 0.15), Math.floor(n * 0.3), Math.floor(n * 0.45), Math.floor(n * 0.6), Math.floor(n * 0.75), Math.floor(n * 0.9), n - 1])]
  return { frames: n, fps: s.fps / s.fpsDen, width: W, height: H, motion, motionUnit: 'px', inspect: (inspect ?? defaults).filter(f => f >= 0 && f < n).sort((a, b) => a - b) }
}

/** Expectation for a scene file: the same measure through the scene's orthographic camera. */
export function sceneExpectation(sc: Scene, size: readonly [number, number], inspect?: number[]): Expectation {
  const ev = evaluateWorld(sc)
  const [W, H] = size
  const points = (f: number) => {
    const w = ev.sample(f), v = ev.view(f, W / H)
    const fw = norm(sub(v.target, v.position)), r = norm(cross(fw, [0, 1, 0])), u = cross(r, fw)
    const hy = v.height / 2, hx = hy * (W / H)
    const proj = (p: V3): [number, number] | undefined => { const d = sub(p, v.position), x = dot(d, r) / hx, y = dot(d, u) / hy; return Math.abs(x) > 1.02 || Math.abs(y) > 1.02 ? undefined : [((x + 1) / 2) * W, ((1 - y) / 2) * H] }
    const pts: { px: [number, number] | undefined; face?: number[]; headPx?: number }[] = []
    for (const id of ev.ids) { const s = w.actors[id], e = ev.actors[id]; for (const j of e.rig.joints) pts.push({ px: proj(s.world[j.id].p as V3) }) }
    for (const k of Object.keys(w.props).sort()) pts.push({ px: proj(w.props[k].p as V3) })
    for (const id of ev.ids) {
      const s = w.actors[id], head = s.world.head.p as V3, a = proj(head), b = proj([head[0], head[1] + ev.actors[id].rig.dims.headRadius, head[2]])
      pts.push({ px: a, face: FACE_CHANNELS.map(c => s.pose.face[c] ?? 0), headPx: a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0 })
    }
    for (const g of GRID) pts.push({ px: proj(g) })
    return pts
  }
  const motion: number[] = [Math.max(W, H)]
  let prev = points(0)
  for (let f = 1; f < ev.frames; f++) {
    const cur = points(f)
    let m = 0
    for (let i = 0; i < cur.length; i++) {
      const a = prev[i]?.px, b = cur[i].px
      if (a && b) m = Math.max(m, Math.hypot(a[0] - b[0], a[1] - b[1])); else if (a || b) m = Math.max(m, 1)
      const fa = prev[i]?.face, fb = cur[i].face, hpx = cur[i].headPx ?? 0
      if (fa && fb && (a || b) && hpx >= 0.08 * H) { let d = 0; for (let c = 0; c < fb.length; c++) d = Math.max(d, Math.abs(fb[c] - fa[c])); m = Math.max(m, d * 0.2 * hpx) }
    }
    motion.push(Math.round(m * 1000) / 1000)
    prev = cur
  }
  const n = ev.frames
  const defaults = [...new Set([0, Math.floor(n * 0.15), Math.floor(n * 0.3), Math.floor(n * 0.45), Math.floor(n * 0.6), Math.floor(n * 0.75), Math.floor(n * 0.9), n - 1])]
  return { frames: n, fps: ev.fps, width: W, height: H, motion, motionUnit: 'px', inspect: (inspect ?? defaults).filter(f => f >= 0 && f < n).sort((a, b) => a - b) }
}
