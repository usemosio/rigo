// A short scene: Pak Arif walks to the table, waves, drinks from a cup and puts it back.
// Render: npx rigo render examples/scenes/pak-arif-cup.scene.ts
import { scene } from '@usemosio/rigo/scene'
import arif from './pak-arif.character.json' with { type: 'json' }
import type { CharacterSpec } from '@usemosio/rigo'

export default scene({
  name: 'pak-arif-cup',
  duration: 12,
  size: [720, 1280],
  character: arif as CharacterSpec,
  start: { at: [-1.2, 0.4] },
  walks: [{ to: 'table', at: 0.5 }],
  table: { center: [0.153, 0.735, 1.904], size: [0.89, 0.046, 0.318] },
  objects: [{ id: 'cup', shape: { kind: 'cylinder', radius: 0.036, height: 0.095 }, at: [0.3, 0.8055, 1.86], look: 'cup' }],
  actions: [
    { gesture: 'wave', hand: 'R', start: 3.4, end: 5.6 },
    { object: 'cup', hand: 'L', use: 'drink', start: 6.2, end: 11.2 },
  ],
  looks: [{ at: 'camera', start: 3.2, end: 5.8 }],
  expressions: [{ name: 'happy', amount: 0.5, start: 0, end: 12 }, { name: 'joy', amount: 0.6, start: 3.6, end: 5.4 }],
  speech: [{ start: 3.8, end: 5.2, text: 'Halo, selamat pagi!' }],
  camera: [{ at: 0, aim: 'body', size: 2.4, angle: 0.5 }, { at: 3, aim: 'chest', size: 1.5, angle: -0.2 }, { at: 6.5, aim: 'hand', size: 0.9, angle: 0.4 }, { at: 11, aim: 'chest', size: 1.6, angle: 0 }],
})
