// The 16 Sticktoon Classic expressions on the detective (head and shoulders, front).
import { scene } from '@usemosio/rigo/scene'
import { sticktoonCharacter, STICKTOON_EXPRESSION_NAMES } from '@usemosio/rigo'
const names = STICKTOON_EXPRESSION_NAMES
export default scene({
  name: 'st-expr', duration: 2, fps: 30, size: [7680, 420], seed: 1,
  actors: Object.fromEntries(names.map((n, i) => [n, { character: sticktoonCharacter(`e${i}`, 'detective'), start: { at: [-6.75 + i * 0.9, 0] as [number, number], facing: 0 }, blinks: false as const, expressions: [{ name: n, start: 0, end: 2 }] }])),
  camera: [{ at: 0, aim: [0, 1.22, 0], size: 0.78, angle: 0, fov: 8 }],
  stage: { background: '#fdf8ee', floor: '#fdf8ee' },
} as never)
