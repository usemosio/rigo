// Joni (original character) walks into the park, waves, says hello, picks up his soda and shows it.
// 2D look: flat shading + ink outline (joni.json), orthographic camera locked off so he walks across the frame.
import { scene } from '@usemosio/rigo/scene'
import type { CharacterSpec } from '@usemosio/rigo'
import joni from './joni.json' with { type: 'json' }

const top = 0.81 // table top, about half Joni's height
export default scene({
  version: 1, name: 'joni-taman', duration: 9, fps: 30, size: [1280, 720],
  character: joni as CharacterSpec,
  start: { at: [-2.3, 1.05], facing: 1.4 },
  walks: [{ to: 'table', at: 0.1 }],
  table: { center: [0.15, top - 0.023, 1.9], size: [0.8, 0.046, 0.34], color: '#e07a4f' },
  objects: [{ id: 'soda', shape: { kind: 'cylinder', radius: 0.033, height: 0.12 }, at: [0.32, top + 0.06, 1.84], look: 'bottle', color: '#d6334a' }],
  actions: [
    { gesture: 'wave', hand: 'R', start: 4.0, end: 5.6, cycles: 3 },
    { object: 'soda', hand: 'L', start: 5.7, end: 9.0, present: { pitch: -0.3, yaw: 0.4 } },
  ],
  looks: [{ at: 'camera', start: 3.8, end: 5.7 }, { at: 'camera', start: 7.2, end: 8.9 }],
  expressions: [
    { name: 'happy', amount: 0.5, start: 0, end: 9 },
    { name: 'joy', amount: 0.8, start: 4.0, end: 5.5 },
    { name: 'surprise', amount: 0.35, start: 5.7, end: 6.4 },
    { name: 'laugh', amount: 0.5, start: 7.4, end: 8.8 },
  ],
  speech: [{ start: 4.2, end: 5.2, text: 'Hai! Aku Joni!' }, { start: 7.4, end: 8.1, text: 'Segar!' }],
  camera: [{ at: 0, aim: [-0.35, 0.95, 1.6], size: 2.35, angle: 0.15 }],
  stage: { background: 'transparent', floor: false },
})
