// Same character spec with three head sizes: glasses, hijab and the custom flower pin follow the head automatically.
import { shot, character, type Performance, type CharacterSpec } from '../../src/index.ts'
import { scoreFromTuples } from '../../src/core/index.ts'

const base: CharacterSpec = {
  id: 'nenek', proportions: { height: 1.48, build: 0.55, belly: 0.55, legRatio: 0.44 }, skin: '#c98e62',
  face: { brows: { style: 'thin', color: '#7b6a60' } },
  headwear: { kind: 'hijab', color: '#2a7f62', pattern: 'batik', colors: ['#1b5e48', '#f3d9a4', '#0e3b2c'] },
  top: { kind: 'kebaya', color: '#f4f1de' }, bottom: { kind: 'long-skirt', color: '#6b3e26', pattern: 'batik' },
  accessories: [{ kind: 'glasses', shape: 'round', color: '#3b2a24' }],
  parts: [{ kind: 'flower-pin', attach: 'head', params: { side: 'left', color: '#f28fb6' } }],
}
const sizes = { small: 0.2, medium: 0.28, large: 0.38 }
const cast = Object.fromEntries(Object.entries(sizes).map(([k, h]) => [k, character({ ...base, id: `nenek_${k}`, proportions: { ...base.proportions, headRatio: h } })]))
const lanes: Record<string, number> = { small: -0.85, medium: 0, large: 0.85 }
const perf: Performance = {
  id: 'three-heads', roles: Object.keys(sizes),
  build: role => ({ score: scoreFromTuples({ fpsNum: 24, fpsDen: 1, durationFrames: 48 }, [['react', 6, 48, { emotion: 'joy', weight: 0.7 }]]), world: { camera: [0, 1.2, 6] }, props: [], start: { p: [lanes[role], 0, 0], yaw: 0 } }),
}
export default shot({
  name: 'head-sizes', fps: 24, frames: 48, size: [1280, 720], seed: 3, cast, performance: perf,
  camera: () => ({ pos: [0, 1.05, 4.4], look: [0, 0.8, 0], fov: 30 }),
  stage: { kind: 'studio', post: null, shelf: false }, adapters: ['./parts.ts'],
})
