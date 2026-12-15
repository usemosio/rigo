// Like-for-like recreation of the legacy Motion Duo timeline (14 s, 24 fps): actions Santai, Melambai,
// Jalan (in place), Bicara, Panik and the five expressions, with the legacy orbit camera path.
// Render once per actor (--cast lead=stickman) and place side by side to compare with Motion-Duo.mp4.
import { shot, performance, type CameraFn } from '../src/shot.ts'
import { grandpa } from '../src/actors/grandpa/recipe.ts'
import { smooth } from '../src/core/index.ts'

const s = (sec: number) => Math.round(sec * 24)
// Legacy direct(): action u<2.45 wave, <7.65 walk, <8.27 idle, <10.24 panic, <12.3 talk, else wave.
const tracks = [
  ['wave', 0, s(2.45), { hand: 'right', gaze: 'camera' }], ['march', s(2.45), s(7.65), {}], ['idle', s(7.65), s(8.27), {}],
  ['panic', s(8.27), s(10.24), {}], ['talk', s(10.24), s(12.3), {}], ['wave', s(12.3), 336, { hand: 'right', gaze: 'camera' }],
  // feelings: <7.3 happy (baseline), <8 sad, <10.28 surprise, <11.35 angry, <12.53 laugh, else happy
  ['express', s(7.3), s(8.0), { emotion: 'sad' }], ['express', s(8.0), s(10.28), { emotion: 'surprise' }],
  ['express', s(10.28), s(11.35), { emotion: 'angry' }], ['express', s(11.35), s(12.53), { emotion: 'laugh' }],
] as const
const ease = (x: number) => smooth(x)
const legacyCam: CameraFn = Object.assign((_f: number, c: Parameters<CameraFn>[1]) => {
  const u = c.t
  const yaw = -0.18 - 1.26 * ease((u - 2) / 2.8) + 1.63 * ease((u - 5.3) / 2.9) - 0.37 * ease((u - 10.3) / 3)
  const zoom = 1 - 0.13 * ease((u - 7.4) / 1.1) - 0.12 * ease((u - 10) / 1.2) + 0.25 * ease((u - 12) / 1.45)
  const h = c.plans.lead.rig.height
  const d = 4.4 * zoom, cy = h * 0.55, pitch = 0.092
  return { pos: [d * Math.sin(yaw) * Math.cos(pitch), cy + d * Math.sin(pitch), d * Math.cos(yaw) * Math.cos(pitch)] as [number, number, number], look: [0, cy, 0] as [number, number, number], fov: 30 }
}, { id: 'legacyCam' })
export default shot({ name: 'legacy-duo', fps: 24, frames: 336, size: [432, 540], seed: 1729, cast: { lead: grandpa() }, performance: performance('lead', tracks as never, { frames: 336, world: { start: [0, 0, 0] } }), camera: legacyCam, stage: { kind: 'studio', post: null, shelf: false } })
