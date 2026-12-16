// "Teh pagi" — Pak Arif walks to his table, greets the viewer, points at the menu card, drinks his tea.
// Only public imports. Times in seconds; positions in metres (x right, y up, z towards the camera).
import { scene } from '@usemosio/rigo/scene'
import type { CharacterSpec } from '@usemosio/rigo'
import arif from './pak-arif.json' with { type: 'json' }

const tableTop = 0.758

export default scene({
  version: 1,
  name: 'teh-pagi',
  duration: 13,
  fps: 30,
  size: [1080, 1920],
  character: arif as CharacterSpec,
  start: { at: [-1.25, 0.5], facing: 0.4 },
  walks: [{ to: 'table', at: 1.0 }],
  table: { center: [0.153, 0.735, 1.904], size: [0.89, 0.046, 0.318] },
  objects: [{ id: 'teh', shape: { kind: 'cylinder', radius: 0.036, height: 0.095 }, at: [0.3, tableTop + 0.0475, 1.86], look: 'cup' }],
  actions: [
    { gesture: 'wave', hand: 'R', start: 4.0, end: 5.9, cycles: 3 },
    { gesture: 'point', hand: 'L', start: 6.0, end: 7.6, target: [1.1, 1.6, 2.3] },
    { object: 'teh', hand: 'L', use: 'drink', start: 7.8, end: 12.4 },
  ],
  looks: [{ at: 'camera', start: 3.8, end: 6.0 }, { at: [1.1, 1.6, 2.3], start: 6.0, end: 7.4 }, { at: 'camera', start: 12.3, end: 13 }],
  expressions: [
    { name: 'happy', amount: 0.45, start: 0, end: 13 },
    { name: 'surprise', amount: 0.3, start: 3.3, end: 4.0 },
    { name: 'joy', amount: 0.6, start: 4.1, end: 5.8 },
    { name: 'joy', amount: 0.7, start: 12.3, end: 13 },
  ],
  speech: [
    { start: 4.3, end: 5.5, text: 'Selamat pagi!' },
    { start: 6.3, end: 7.3, text: 'Teh hangat.' },
  ],
  camera: [
    { at: 0, aim: 'body', size: 2.5, angle: 0.55 },
    { at: 3.4, aim: 'chest', size: 1.55, angle: 0.1 },
    { at: 6.0, aim: 'chest', size: 1.75, angle: -0.15 },
    { at: 8.6, aim: 'head', size: 1.05, angle: 0.25 },
    { at: 12.2, aim: 'chest', size: 1.9, angle: 0 },
  ],
  // The wall, window and sun are HTML/SVG layers of the composition; Rigo draws the floor, table, cup and Pak Arif.
  stage: { background: 'transparent', floor: '#d9a878', floorRadius: 9, floorCenter: [0.15, 6.2] },
})
