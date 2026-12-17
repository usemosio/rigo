// The four foundations side by side, all facing one way (default: the camera). comparison-*.scene.ts turn them for the
// three-quarter, profile and rear views. Render: npx rigo still examples/foundations/comparison.scene.ts --frames 30
import { scene } from '@usemosio/rigo/scene'
import type { CharacterSpec } from '@usemosio/rigo'
import stylized from './stylized.character.json' with { type: 'json' }
import cartoon from './cartoon.character.json' with { type: 'json' }
import stickman from './stickman.character.json' with { type: 'json' }
import blocky from './blocky.character.json' with { type: 'json' }

const all = { stylized, cartoon, stickman, blocky } as Record<string, unknown>
export const comparison = (facing = 0, name = 'front') => scene({
  name: `foundations-${name}`, duration: 2, fps: 30, size: [1600, 560], seed: 3,
  actors: Object.fromEntries(Object.entries(all).map(([id, c], i) => [id, { character: c as CharacterSpec, start: { at: [-2.4 + i * 1.6, 0] as [number, number], facing }, blinks: false as const }])),
  camera: [{ at: 0, aim: [0, 0.8, 0], size: 2.05, angle: 0 }],
  stage: { background: '#efe6d6', floor: '#d9c8ad' },
})
export default comparison()
