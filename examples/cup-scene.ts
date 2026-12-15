// M4 author target: one file imports an actor recipe, a performance and a shot camera.
import { shot, cupScene, shopCamera } from '../src/shot.ts'
import { grandpa } from '../src/actors/grandpa/recipe.ts'

const cast = { lead: grandpa({ shirt: 'red-plaid' }) }

export default shot({
  name: 'cup-scene',
  fps: 24, frames: 336, size: [1080, 1920], seed: 1729,
  cast, performance: cupScene('lead'), camera: shopCamera(),
})
