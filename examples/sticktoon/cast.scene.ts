// The eight presets of sheet 05 plus one new profession made only from configuration (painter).
import { scene } from '@usemosio/rigo/scene'
import { sticktoonCharacter } from '@usemosio/rigo'
const painter = { skin: '#c68863', costume: { coat: { kind: 'overalls', color: '#f4f1ea', shirt: '#2f80ed' }, hat: { kind: 'beanie', color: '#e74c3c', band: '#b83227' }, hair: { style: 'short', color: '#3b2314' } } } as const
const cast = ['detective', 'scientist', 'farmer', 'builder', 'pilot', 'teacher', 'chef', 'student'] as const
export default scene({
  name: 'st-cast', duration: 1, fps: 30, size: [2700, 560], seed: 1,
  actors: Object.fromEntries([...cast.map((n, i) => [n, sticktoonCharacter(n, n)] as const), ['painter', sticktoonCharacter('painter', painter)] as const].map(([n, c], i) => [n, { character: c, start: { at: [-4.4 + i * 1.1, 0] as [number, number], facing: 0.3 }, blinks: false as const, expressions: [{ name: 'smile', start: 0, end: 1 }] }])),
  camera: [{ at: 0, aim: [0, 0.85, 0], size: 2.05, angle: 0, fov: 8 }],
  stage: { background: '#fdf8ee', floor: '#fdf8ee' },
} as never)
