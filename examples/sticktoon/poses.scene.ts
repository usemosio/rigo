// Poses from sheet 03 on the detective, at t = 2.4 s (run is not supported by Rigo's motion: see the report).
import { scene } from '@usemosio/rigo/scene'
import { sticktoonCharacter } from '@usemosio/rigo'
const reach = { L: { abd: 0.12, flex: 0.1, elbow: 0.2 }, R: { abd: 2.35, flex: 0.5, elbow: 0.15, twist: 0.6, hand: 'open' }, headTilt: -0.1, nod: -0.3, face: { 'eye.y': 0.8, smile: 0.4 }, stretch: 0.05 }
const lift = { L: { abd: 0.25, flex: 0.75, elbow: 0.5, twist: 0.4, hand: 'open' }, R: { abd: 0.25, flex: 0.75, elbow: 0.5, twist: 0.4, hand: 'open' }, nod: 0.25 }
const inspect = { L: { abd: 0.2, flex: 0.2, elbow: 0.4 }, R: { abd: 0.3, flex: 1.15, elbow: 1.35, twist: 0.3, hand: 'fist' }, nod: 0.15, headTilt: 0.1, face: { smile: 0.25 } }
const stop = { L: { abd: 0.12, flex: 0.1, elbow: 0.3 }, R: { abd: 1.35, flex: 0.35, elbow: 0.15, twist: 1.3, hand: 'open' }, lean: -0.05, face: { smile: 0.4 } }
const P = (name: string) => ({ style: 'cartoon' as const, auto: false, cues: [{ pose: name, at: 0.8, hold: 5 }], poses: { reach, lift, inspect, stop } })
type A = Record<string, unknown>
const list: [string, A][] = [
  ['idle', {}],
  ['stop', { acting: P('stop'), facing: -0.5 }],
  ['wave', { acting: P('wave') }],
  ['point', { actions: [{ gesture: 'point', hand: 'L', start: 0.8, end: 4, target: [6, 1.1, 0.4] }], facing: 0.7 }],
  ['think', { acting: P('think') }],
  ['shrug', { acting: P('shrug') }],
  ['crouch', { postures: [{ kind: 'crouch', start: 0.6, end: 4, depth: 0.5 }], acting: P('lift'), facing: 0.6 }],
  ['reach', { acting: P('reach'), facing: -0.4 }],
  ['lift', { postures: [{ kind: 'crouch', start: 0.6, end: 4, depth: 0.45 }], acting: P('lift'), facing: 0.9 }],
  ['inspect', { postures: [{ kind: 'crouch', start: 0.6, end: 4, depth: 0.3 }], acting: P('inspect'), facing: 0.9, expressions: [{ name: 'curious', start: 0, end: 4 }] }],
  ['sit', { postures: [{ kind: 'sit', start: 0.6, end: 4 }], facing: 0.9 }],
]
export default scene({
  name: 'st-poses', duration: 4, fps: 30, size: [3100, 520], seed: 1,
  actors: Object.fromEntries(list.map(([n, a], i) => {
    const { facing, start, ...rest } = a as { facing?: number; start?: { at: [number, number]; facing: number } }
    const at: [number, number] = [-5.5 + i * 1.1, 0]
    return [n, { character: sticktoonCharacter(`p${i}`, 'detective'), blinks: false, expressions: [{ name: 'smile', start: 0, end: 4 }], ...rest, start: start ? { at: [at[0] + start.at[0], 0], facing: start.facing } : { at, facing: facing ?? 0 } }]
  })),
  camera: [{ at: 0, aim: [0.25, 0.8, 0], size: 1.95, angle: 0, fov: 8 }],
  stage: { background: '#fdf8ee', floor: '#fdf8ee' },
} as never)
