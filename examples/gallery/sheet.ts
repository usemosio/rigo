// One row of the gallery as a scene, slightly turned (three-quarter). Render the four rows:
//   npx rigo still examples/gallery/stylized.scene.ts --frames 0   (and cartoon, stickman, blocky)
import { scene } from '@usemosio/rigo/scene'
import { GALLERY } from './characters.ts'
export const row = (f: keyof typeof GALLERY) => scene({
  name: `gallery-${f}`, duration: 1, fps: 30, size: [1500, 640], seed: 1,
  actors: Object.fromEntries(GALLERY[f].map((c, i) => [c.id.replace(/[^A-Za-z0-9_-]/g, '-'), { character: c, start: { at: [-1.5 + i * 1.5, 0] as [number, number], facing: -0.35 }, blinks: false as const }])),
  camera: [{ at: 0, aim: [0, 0.85, 0], size: 2.0 }],
  stage: { background: '#efe6d6', floor: '#d9c8ad' },
})
