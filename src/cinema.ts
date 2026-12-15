// Cinematography helpers: pure camera functions (frame → pos/look/fov). They read the actors' sampled poses, so a
// close-up follows a seated head and a tracking shot follows the real walk. Kept outside the character core.
import { type V3, add, lerp, lerp3, norm, sample, scale, smoother, sub } from './core/index.ts'
import type { CameraCtx, CameraFn, CameraKey } from './shot.ts'

export type ShotSize = 'wide' | 'full' | 'medium' | 'closeup' | 'extremeCloseup'
const SIZE: Record<ShotSize, { span: number; at: 'root' | 'chest' | 'head' }> = {
  wide: { span: 3.2, at: 'root' }, full: { span: 1.35, at: 'root' }, medium: { span: 0.62, at: 'chest' }, closeup: { span: 0.34, at: 'head' }, extremeCloseup: { span: 0.2, at: 'head' },
}
const deg = (d: number) => (d * Math.PI) / 180
const id = <T extends CameraFn>(f: T, name: string): T => Object.assign(f, { id: name })

/** Where a role's subject point is at a frame (sampled pose, smoothed over ±`smooth` frames to remove walk bob). */
export function subject(ctx: CameraCtx, role: string, frame: number, at: 'root' | 'chest' | 'head' = 'chest', smooth = 0): V3 {
  const plan = ctx.plans[role]
  if (!plan) throw new Error(`camera: unknown role "${role}". Roles: ${Object.keys(ctx.plans).join(', ')}`)
  const one = (f: number): V3 => {
    const ff = Math.max(0, Math.min(plan.durationFrames - 1, f))
    const s = sample(plan, ff)
    if (at === 'root') return [s.pose.root.p[0], plan.rig.height * 0.5, s.pose.root.p[2]]
    if (at === 'head') return s.sockets['head.center'] ?? s.world.head.p
    return s.world.chest.p
  }
  if (smooth <= 0) return one(frame)
  let acc: V3 = [0, 0, 0], n = 0
  for (let k = -smooth; k <= smooth; k++) { const w = smooth + 1 - Math.abs(k); acc = add(acc, scale(one(frame + k), w)); n += w }
  return scale(acc, 1 / n)
}

/** Frame a role at a shot size. Distance is derived from the actor's height, the lens and the aspect ratio. */
/** Is the line from `pos` to `look` blocked by another actor's head or chest (within radius)? Returns the blocker's role. */
export function occluder(ctx: CameraCtx, frame: number, pos: V3, look: V3, roles: readonly string[]): string | undefined {
  const dir = sub(look, pos), L = Math.hypot(dir[0], dir[1], dir[2])
  for (const r of roles) {
    const plan = ctx.plans[r]
    for (const at of ['head', 'chest'] as const) {
      const c = subject(ctx, r, frame, at), v = sub(c, pos)
      const u = (v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2]) / (L * L)
      if (u <= 0.02 || u >= 0.98) continue
      const d = Math.hypot(v[0] - dir[0] * u, v[1] - dir[1] * u, v[2] - dir[2] * u)
      if (d < (at === 'head' ? plan.rig.dims.headRadius * 1.15 : (plan.rig.dims.torsoDepth ?? 0.15) * 1.3)) return r
    }
  }
  return undefined
}

export function framing(o: { role: string; size?: ShotSize; azimuth?: number; elevation?: number; fov?: number; offset?: V3; smooth?: number; heightFraction?: number; avoid?: readonly string[] | false }): CameraFn {
  return id((frame: number, ctx: CameraCtx): CameraKey => {
    const plan = ctx.plans[o.role], sz = o.size ?? 'medium'
    const fov = o.fov ?? (ctx.aspect < 1 ? 36 : 30)
    // Spans come from the actual body (sampled head top, head radius, pelvis), so big-headed cartoons frame well.
    const sm = o.smooth ?? 6
    const headTop = subject(ctx, o.role, frame, 'head', sm), hr = plan.rig.dims.headRadius
    const top: V3 = add(headTop, [0, hr, 0]), pelvis = subject(ctx, o.role, frame, 'chest', sm)
    let look: V3, span: number
    if (sz === 'closeup' || sz === 'extremeCloseup') { look = headTop; span = hr * 2 * (sz === 'closeup' ? 1.55 : 1.05) }
    else if (sz === 'medium') { const lowY = pelvis[1] - plan.rig.dims.chest; look = [lerp(pelvis[0], top[0], 0.5), (lowY + top[1]) / 2, lerp(pelvis[2], top[2], 0.5)]; span = (top[1] - lowY) * 1.3 }
    else { const r = subject(ctx, o.role, frame, 'root', sm); look = [r[0], (top[1]) / 2, r[2]]; span = top[1] * (sz === 'full' ? 1.22 : 3.2) }
    span *= o.heightFraction ?? 1
    const vfov = deg(fov)
    const dist = (span / 2) / Math.tan(vfov / 2) * (ctx.aspect < 1 ? 1.05 : 1)
    look = add(look, o.offset ?? [0, 0, 0])
    const el = deg(o.elevation ?? 6)
    const at = (azDeg: number): V3 => { const az = deg(azDeg); return [look[0] + dist * Math.sin(az) * Math.cos(el), look[1] + dist * Math.sin(el), look[2] + dist * Math.cos(az) * Math.cos(el)] }
    // Occlusion awareness: rotate around the subject (±15° steps) until no other actor blocks the view.
    const others = o.avoid === false ? [] : (o.avoid ?? Object.keys(ctx.plans).filter(r => r !== o.role))
    const base = o.azimuth ?? -10
    let pos = at(base)
    if (others.length) for (const step of [0, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75, 90, -90]) { const p = at(base + step); if (!occluder(ctx, frame, p, look, others)) { pos = p; break } }
    return { pos, look, fov }
  }, `framing(${o.role},${o.size ?? 'medium'})`)
}

/** Over-the-shoulder: behind `from`'s shoulder looking at `to`'s face. */
export function overShoulder(o: { from: string; to: string; side?: 'left' | 'right'; fov?: number; smooth?: number }): CameraFn {
  return id((frame: number, ctx: CameraCtx): CameraKey => {
    const a = subject(ctx, o.from, frame, 'head', o.smooth ?? 6), b = subject(ctx, o.to, frame, 'head', o.smooth ?? 6)
    const dir = norm(sub(b, a)), right = norm([dir[2], 0, -dir[0]]), s = o.side === 'left' ? -1 : 1
    const ha = ctx.plans[o.from].rig.dims.headRadius, gap = Math.hypot(b[0] - a[0], b[2] - a[2])
    // Back off far enough that both heads fit (big cartoon heads need more room), offset to one side.
    const back = Math.max(ha * 4.5, gap * 1.1 + ha * 2.5)
    const pos = add(add(a, scale(dir, -back)), add(scale(right, s * Math.max(ha * 2.6, gap * 0.55)), [0, ha * 0.9, 0]))
    return { pos, look: lerp3(a, b, 0.78), fov: o.fov ?? (ctx.aspect < 1 ? 40 : 34) }
  }, `overShoulder(${o.from}->${o.to})`)
}

/** Fixed establishing camera on a point (no tracking). */
export function establishing(o: { center: V3; distance: number; height?: number; azimuth?: number; fov?: number }): CameraFn {
  return id((_f: number, ctx: CameraCtx): CameraKey => {
    const az = deg(o.azimuth ?? 0), fov = o.fov ?? (ctx.aspect < 1 ? 44 : 34)
    const d = o.distance * (ctx.aspect < 1 ? 1.35 : 1)
    return { pos: [o.center[0] + d * Math.sin(az), o.center[1] + (o.height ?? 0.6), o.center[2] + d * Math.cos(az)], look: o.center, fov }
  }, 'establishing')
}

/** Shot list: each entry starts at `from`; `blend` frames > 0 moves smoothly from the previous shot (dolly/pan), 0 cuts. */
export function sequence(shots: readonly { from: number; camera: CameraFn; blend?: number }[]): CameraFn {
  const list = [...shots].sort((a, b) => a.from - b.from)
  return id((frame: number, ctx: CameraCtx): CameraKey => {
    let i = 0
    for (let k = 0; k < list.length; k++) if (list[k].from <= frame) i = k
    const cur = list[i].camera(frame, ctx), b = list[i].blend ?? 0
    if (i === 0 || b <= 0 || frame >= list[i].from + b) return cur
    const prev = list[i - 1].camera(frame, ctx), u = smoother((frame - list[i].from) / b)
    return { pos: lerp3(prev.pos, cur.pos, u), look: lerp3(prev.look, cur.look, u), fov: lerp(prev.fov, cur.fov, u) }
  }, `sequence(${list.length})`)
}

/** Slow push-in (dolly) on any camera: moves the position toward the look point by `amount` over [a, b]. */
export function dollyIn(camera: CameraFn, o: { from: number; to: number; amount?: number }): CameraFn {
  return id((frame: number, ctx: CameraCtx): CameraKey => {
    const k = camera(frame, ctx), u = smoother((frame - o.from) / Math.max(1, o.to - o.from)) * (o.amount ?? 0.25)
    return { ...k, pos: lerp3(k.pos, k.look, u) }
  }, 'dollyIn')
}
