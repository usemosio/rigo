// The same cup performance with only the stickman in the cast (used by the adapter-removal key test).
import { shot, cupScene, shopCamera } from '../src/shot.ts'
import { stickman } from '../src/actors/stickman/recipe.ts'

export default shot({ name: 'stickman-alone', fps: 24, frames: 336, size: [1080, 1920], seed: 1729, cast: { lead: stickman() }, performance: cupScene('lead'), camera: shopCamera() })
