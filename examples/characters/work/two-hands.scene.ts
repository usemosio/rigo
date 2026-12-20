// Two-handed work: Nila lifts a box from the floor, carries it and puts it down; Rimba pulls a rope; Selang runs past.
import { scene } from '@usemosio/rigo/scene'
import { builtinCharacter } from '@usemosio/rigo'
export default scene({
  name: 'two-hands', duration: 9, fps: 30, size: [1280, 720], seed: 3,
  objects: [
    { id: 'box', shape: { kind: 'box', size: [0.34, 0.26, 0.28] }, at: [-1.6, 0.13, 0.45], look: 'plain' },
    { id: 'rope', shape: { kind: 'cylinder', radius: 0.02, height: 2.6 }, at: [1.75, 1.3, 0], look: 'plain' },
  ],
  actors: {
    nila: { character: builtinCharacter('nila'), start: { at: [-1.6, 0], facing: 0 }, walks: [{ to: [-0.2, 0.9], at: 2.4 }],
      carries: [{ object: 'box', start: 0.5, end: 7.4 }], expressions: [{ name: 'thinking', start: 0.4, end: 2 }, { name: 'smile', start: 7.4, end: 9 }] },
    rimba: { character: builtinCharacter('rimba'), start: { at: [1.4, 0], facing: Math.PI / 2 }, pulls: [{ rope: 'rope', start: 0.8, end: 8.4 }] },
    selang: { character: builtinCharacter('selang'), start: { at: [-3.2, -1.2], facing: Math.PI / 2 }, walks: [{ to: [3.4, -1.2], at: 3.2, pace: 'run' }] },
  },
  camera: [{ at: 0, aim: [0, 0.8, 0], size: 4.2, angle: 0, lift: -0.4 }],
  stage: { background: '#e4e0d4', floor: '#e4e0d4' },
} as never)
