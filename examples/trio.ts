// Three actors in one scene, each performing the same cup score on its own lane (performance defined in user code).
import { shot, cupScene, type Performance, orbitCamera } from '../src/shot.ts'
import { grandpa } from '../src/actors/grandpa/recipe.ts'
import { stickman } from '../src/actors/stickman/recipe.ts'
import { beanVendor } from '../src/actors/beanVendor/recipe.ts'
import { add, anchor, type V3 } from '../src/core/index.ts'

const lanes: Record<string, V3> = { a: [-1.6, 0, 0], b: [0, 0, 0], c: [1.6, 0, 0] }
const trio: Performance = {
  id: 'trio', roles: ['a', 'b', 'c'],
  build: (role, rig, recipe) => {
    const b = cupScene(role).build(role, rig, recipe), o = lanes[role]
    const world = Object.fromEntries(Object.entries(b.world).map(([k, v]) => [k, k === 'camera' ? v : add(v, o)]))
    return { ...b, world, props: b.props.map(p => ({ ...p, rest: anchor(add(p.rest.p, o), p.rest.q) })) }
  },
}
const wide = Object.assign(((f: number, c: Parameters<ReturnType<typeof orbitCamera>>[1]) => ({ pos: [0, 1.6, 7.5] as V3, look: [-0.4, 0.8, 0] as V3, fov: 34 })), { id: 'wide' })
export default shot({ name: 'trio', fps: 24, frames: 336, size: [1920, 1080], seed: 1729, cast: { a: grandpa(), b: stickman(), c: beanVendor() }, performance: trio, camera: wide, stage: { kind: 'shop', post: null, shelf: true, tableUnder: ['cup'] } })
