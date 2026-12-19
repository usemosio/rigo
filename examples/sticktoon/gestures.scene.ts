// Gestures from sheet 04 that Rigo supports: rest, wave, point, explain, hold cup, inspect with a magnifier.
import { scene } from '@usemosio/rigo/scene'
import { sticktoonCharacter } from '@usemosio/rigo'
const P = (pose: string) => ({ style: 'cartoon' as const, auto: false, cues: [{ pose, at: 0.6, hold: 9 }] })
const d = (i: number) => sticktoonCharacter(`g${i}`, 'detective')
export default scene({
  name: 'st-gestures', duration: 6, fps: 30, size: [2600, 620], seed: 1,
  table: { center: [2.25, 0.62, 0.55], size: [1.9, 0.04, 0.3] },
  objects: [
    { id: 'cup', shape: { kind: 'cylinder', radius: 0.036, height: 0.095 }, at: [1.65, 0.6875, 0.52], look: 'cup' },
    { id: 'mag', shape: { kind: 'cylinder', radius: 0.012, height: 0.1 }, at: [2.85, 0.69, 0.52], look: 'magnifier', color: '#3b2412' },
  ],
  actors: {
    rest: { character: d(0), start: { at: [-2.8, 0.05], facing: 0 }, expressions: [{ name: 'smile', start: 0, end: 6 }] },
    wave: { character: d(1), start: { at: [-1.7, 0.05], facing: 0 }, acting: P('wave') },
    point: { character: d(2), start: { at: [-0.6, 0.05], facing: 0.4 }, actions: [{ gesture: 'point', hand: 'L', start: 0.6, end: 6, target: [4, 1.1, 0.6] }], expressions: [{ name: 'smile', start: 0, end: 6 }] },
    explain: { character: d(3), start: { at: [0.5, 0.05], facing: 0 }, acting: P('explain'), expressions: [{ name: 'smile', start: 0, end: 6 }] },
    cup: { character: d(4), start: { at: [1.7, 0.12], facing: 0 }, actions: [{ object: 'cup', hand: 'R', start: 0.4, end: 6 }], expressions: [{ name: 'smile', start: 0, end: 6 }] },
    inspect: { character: d(5), start: { at: [2.9, 0.12], facing: 0 }, actions: [{ object: 'mag', hand: 'R', start: 0.4, end: 6, present: { offset: [-0.06, 0.12, 0.05] } }], expressions: [{ name: 'curious', start: 0, end: 6 }] },
  },
  camera: [{ at: 0, aim: [0.05, 0.95, 0], size: 2.1, angle: 0, lift: -0.5 }],
  stage: { background: '#fdf8ee', floor: '#fdf8ee' },
} as never)
