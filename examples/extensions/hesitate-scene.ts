// A second scene: the new hesitate-then-point gesture, and a one-sided hat override for this scene only.
// Identity (recipe proportions, actor id, seed) is reused; only style changes.
import { shot, performance, keyedCamera } from '../../src/shot.ts'
import { grandpa } from '../../src/actors/grandpa/recipe.ts'
import { withStyle } from '../../src/core/index.ts'
import { radioExtension } from './radio.ts' // provides hesitatePoint (passed by value below)

const lead = withStyle(grandpa(), { hat: { kind: 'beret', side: 'left', color: '#2d3f7a' } })
export default shot({
  name: 'hesitate-scene', fps: 24, frames: 96, size: [1080, 1080], seed: 1729,
  cast: { lead }, extensions: [radioExtension],
  performance: performance('lead', [['hesitatePoint', 6, 90, { hand: 'right', target: 'sign' }]], { frames: 96, world: { sign: [-1.6, 1.4, 1.0] } }),
  camera: keyedCamera([{ frame: 0, pos: [0.4, 1.15, 3.6], look: [-0.1, 0.95, 0], fov: 30 }, { frame: 95, pos: [0.25, 1.1, 3.3], look: [-0.15, 0.95, 0], fov: 30 }]),
  stage: { kind: 'shop', post: null, shelf: true },
})
