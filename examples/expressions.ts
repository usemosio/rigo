// Five legacy expressions (Senang, Kaget, Sedih, Kesal, Tertawa) held one second each, close-up.
import { shot, performance, type CameraFn } from '../src/shot.ts'
import { grandpa } from '../src/actors/grandpa/recipe.ts'
import type { V3 } from '../src/core/index.ts'

export const EXPRESSION_FRAMES = { happy: 12, surprise: 36, sad: 60, angry: 84, laugh: 108 }
const tracks = [
  ['express', 0, 24, { emotion: 'happy' }], ['express', 24, 48, { emotion: 'surprise' }], ['express', 48, 72, { emotion: 'sad' }],
  ['express', 72, 96, { emotion: 'angry' }], ['express', 96, 120, { emotion: 'laugh' }],
] as const
const closeUp: CameraFn = Object.assign((_f: number, c: Parameters<CameraFn>[1]) => {
  const p = c.plans.lead, h = p.rig.height - p.rig.dims.headRadius * 0.95
  return { pos: [0, h + 0.05, p.rig.dims.headRadius * 6.2] as V3, look: [0, h, 0] as V3, fov: 26 }
}, { id: 'closeUp' })
export default shot({ name: 'expressions', fps: 24, frames: 120, size: [720, 720], seed: 1729, cast: { lead: grandpa() }, performance: performance('lead', tracks as never, { frames: 120 }), camera: closeUp, stage: { kind: 'studio', post: null, shelf: false } })
