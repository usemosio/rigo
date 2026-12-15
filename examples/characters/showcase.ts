// Shared showcase performance for new characters: wave, walk, glance at the camera, surprise, joy.
import { shot, performance, shopCamera, type Shot } from '../../src/index.ts'
import type { Recipe } from '../../src/index.ts'

export const showcase = (lead: Recipe, name: string, size: readonly [number, number] = [720, 1280]): Shot => shot({
  name, fps: 24, frames: 192, size, seed: 11, cast: { lead },
  performance: performance('lead', [
    ['wave', 0, 48, { hand: 'right', gaze: 'camera' }],
    ['walkTo', 48, 120, { target: 'mark' }],
    ['turn', 120, 136, { face: '+Z' }],
    ['react', 132, 168, { emotion: 'surprise', weight: 0.9 }],
    ['react', 168, 192, { emotion: 'joy', weight: 0.9 }],
  ], { frames: 192, world: { start: [-0.9, 0, 0], mark: [0.3, 0, 0] } }),
  camera: shopCamera(),
  stage: { kind: 'shop', post: null, shelf: true },
})
