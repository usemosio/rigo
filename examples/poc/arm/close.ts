import { shot, fixedCamera } from '@usemosio/rigo'
import { base } from './scene.ts'
const s = base('arm-poc-close', [1.2, 1.38, 3.6])
export default shot({ ...s, camera: fixedCamera({ pos: [1.0, 1.42, 4.4], look: [0, 1.28, 0], fov: 23 }) })
