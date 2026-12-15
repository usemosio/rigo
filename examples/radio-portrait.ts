// Producer note: radio mascot as lead, shorter intro wave, close-up at the surprise, portrait export.
// Base: examples/cup-scene.ts. The intro wave is cut from 48 to 24 frames (2 s -> 1 s); every later
// track is shifted 24 frames earlier, so the story (walk, surprise, reach, joy) is intact and in order.
import { shot, cupScene, shopCamera } from '../src/shot.ts'
import { radio, radioExtension } from './extensions/radio.ts'

const INTRO = 24            // new wave length (original: 48)
const CUT = 48 - INTRO      // frames removed from the intro
const FRAMES = 336 - CUT    // 312

import type { EditableTrack as Track } from '../src/shot.ts'
const shorten = (tracks: Track[]): Track[] => tracks.map(([verb, s, e, o]) =>
  verb === 'wave' && s === 0 ? [verb, 0, INTRO, o] : [verb, s - CUT, e - CUT, o])

const SURPRISE = 154 - CUT  // 130: surprise reaction start after the shift

export default shot({
  name: 'radio-portrait',
  fps: 24, frames: FRAMES, size: [1080, 1920], seed: 1729,
  cast: { lead: radio() },
  extensions: [radioExtension],
  adapters: ['./extensions/radio.three.ts'],
  performance: cupScene('lead', { edit: shorten }),
  camera: shopCamera({ closeUps: [{ from: SURPRISE - 4, to: SURPRISE + 46 }] }),
})
