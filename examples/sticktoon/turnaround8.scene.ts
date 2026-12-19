// Eight views of the detective, side by side (front, 3/4, profile, 3/4 back, back and the mirrored ones).
import { scene } from '@usemosio/rigo/scene'
import { sticktoonCharacter } from '@usemosio/rigo'
const yaws = [0, 0.7, Math.PI / 2, 2.4, Math.PI, -2.4, -Math.PI / 2, -0.7]
export default scene({
  name: 'st-turn', duration: 1, fps: 30, size: [2400, 600], seed: 1,
  actors: Object.fromEntries(yaws.map((y, i) => [`d${i}`, { character: sticktoonCharacter(`det${i}`, 'detective'), start: { at: [-3.85 + i * 1.1, 0] as [number, number], facing: y }, blinks: false as const, expressions: [{ name: 'happy', amount: 0.55, start: 0, end: 1 }] }])),
  camera: [{ at: 0, aim: [0, 0.85, 0], size: 2.1, angle: 0, fov: 8 }],
  stage: { background: '#fdf8ee', floor: '#fdf8ee' },
} as never)
