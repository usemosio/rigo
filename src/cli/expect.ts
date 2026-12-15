// What a correct render of a shot must look like: frame count, rate, size and per-frame expected motion
// (pose + camera change). Verification uses it to tell intentional holds from frozen captures.
import { auditRecord, rootAt, sample, seconds } from '../core/index.ts'
import { evaluateShot, type Shot, type CameraCtx } from '../shot.ts'

export type Expectation = { frames: number; fps: number; width: number; height: number; motion: number[]; inspect: number[] }

export function expectation(s: Shot, inspect?: number[]): Expectation {
  const { plans } = evaluateShot(s)
  const roles = Object.keys(plans)
  const [W, H] = s.size
  const vec = (f: number) => {
    const t = seconds(f, { fpsNum: s.fps, fpsDen: s.fpsDen })
    const out: number[] = []
    for (const r of roles) { const a = auditRecord(plans[r].rig, sample(plans[r], f).pose, f); out.push(...a.root, ...a.joints, ...a.face) }
    const ctx: CameraCtx = { t, frame: f, aspect: W / H, size: [W, H], root: role => rootAt(plans[role].root, t), plans, stage: s.stage }
    const k = s.camera(f, ctx); out.push(...k.pos, ...k.look, k.fov)
    return out
  }
  const motion: number[] = []
  let prev = vec(0)
  motion.push(1)
  for (let f = 1; f < s.frames; f++) { const cur = vec(f); let m = 0; for (let i = 0; i < cur.length; i++) m = Math.max(m, Math.abs(cur[i] - prev[i])); motion.push(m); prev = cur }
  const n = s.frames
  const defaults = [...new Set([0, Math.floor(n * 0.15), Math.floor(n * 0.3), Math.floor(n * 0.45), Math.floor(n * 0.6), Math.floor(n * 0.75), Math.floor(n * 0.9), n - 1])]
  return { frames: n, fps: s.fps / s.fpsDen, width: W, height: H, motion, inspect: (inspect ?? defaults).filter(f => f >= 0 && f < n).sort((a, b) => a - b) }
}
