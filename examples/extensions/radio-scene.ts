// The unchanged cup score performed by the radio mascot. Arm verbs fall back or report UNSUPPORTED_CAPABILITY.
import { shot, cupScene, shopCamera } from '../../src/shot.ts'
import { radio, radioExtension } from './radio.ts'

export default shot({ name: 'radio-scene', fps: 24, frames: 336, size: [1080, 1920], seed: 1729, cast: { lead: radio() }, performance: cupScene('lead'), camera: shopCamera(), extensions: [radioExtension], adapters: ['./radio.three.ts'] })
