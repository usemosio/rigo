import { scene } from '@usemosio/rigo/scene'
import { sticktoonCharacter } from '@usemosio/rigo'
const yaws = [0, 0.6, Math.PI / 2, Math.PI]
export default scene({
  name: 'st-views4', duration: 1, fps: 30, size: [1536, 760], seed: 1,
  actors: Object.fromEntries(yaws.map((y, i) => [`v${i}`, { character: sticktoonCharacter(`v${i}`, 'detective'), start: { at: [-1.65 + i * 1.1, 0] as [number, number], facing: y }, blinks: false as const, expressions: [{ name: 'smile', start: 0, end: 1 }] }])),
  camera: [{ at: 0, aim: [0, 0.88, 0], size: 2.15, angle: 0, lift: -0.5 }],
  stage: { background: '#fdf8ee', floor: '#fdf8ee' },
} as never)
