// Benchmark A · Grandpa and the Newspaper.
// Pak Arif sits reading. A bird flashes past the window (the "noise"), he pauses, lowers the paper, looks over,
// is surprised, puts the paper on the side table, stands and walks to the window.
import { shot, performance, grandpa, anchor, framing, establishing, sequence, dollyIn, clip, type PropDef } from '../../src/index.ts'

const s = (sec: number) => Math.round(sec * 24)
const CHAIR: [number, number, number] = [-0.6, 0, -0.9]
const SEAT_H = 0.22 // Pak Arif has short legs: a low armchair
const world = {
  seat: [CHAIR[0], SEAT_H, CHAIR[2] - 0.04] as [number, number, number],
  window: [1.25, 1.35, -2.1] as [number, number, number],
  windowSpot: [0.95, 0, -1.35] as [number, number, number],
  table: [-0.95, 0.36, -0.82] as [number, number, number],
}
const paper: PropDef = { id: 'paper', model: 'newspaper', handle: [0, 0, 0], sockets: { left: [-0.24, 0, 0], right: [0.24, 0, 0] }, rest: anchor([CHAIR[0], 0.6, CHAIR[2] + 0.4]) }

const hearsNoise = clip([['glanceAt', 0, 14, { target: 'window' }], ['pose', 0, 20, { keys: [{ at: 0, face: { 'brow.L': 0.1 } }, { at: 1, face: { 'brow.L': 0.45, 'brow.R': 0.2 } }] }]])
const tracks = [
  ['sit', 0, s(7.6), { seat: 'seat', facing: '+Z' }],
  ['carry', 0, s(3.4), { prop: 'paper', hands: 'both', at: 'read', attached: true }],
  ['express', 0, s(2.6), { emotion: 'neutral' }],
  ...hearsNoise.at(s(2.75)),
  ['carry', s(3.4), s(4.6), { prop: 'paper', hands: 'both', at: 'lap' }],
  ['lookAt', s(4.0), s(7.4), { target: 'window' }],
  ['react', s(4.7), s(6.2), { emotion: 'surprise', weight: 0.95 }],
  ['place', s(6.0), s(7.4), { prop: 'paper', hand: 'right', target: 'table' }],
  ['stand', s(7.6), s(8.9), {}],
  ['walkTo', s(8.9), s(11.6), { target: 'windowSpot' }],
  ['lookAt', s(11.0), s(12.7), { target: 'window' }],
  ['lean', s(11.6), s(12.6), { direction: 'forward', amount: 0.14 }],
  ['turn', s(12.5), s(13.2), { face: '+Z' }],
  ['react', s(12.9), s(14), { emotion: 'joy', weight: 0.85 }],
] as const

export default shot({
  name: 'a-newspaper', fps: 24, frames: s(14), size: [1920, 1080], seed: 21,
  cast: { lead: grandpa() },
  performance: performance('lead', tracks as never, { frames: s(14), world, props: [paper] }),
  camera: sequence([
    { from: 0, camera: establishing({ center: [0, 0.75, -1.2], distance: 4.6, height: 0.7, azimuth: -12 }) },
    { from: s(1.6), camera: dollyIn(framing({ role: 'lead', size: 'full', azimuth: -18, elevation: 8 }), { from: s(1.6), to: s(4.6), amount: 0.22 }), blend: s(1.2) },
    { from: s(4.7), camera: framing({ role: 'lead', size: 'closeup', azimuth: 34, elevation: 2 }) },
    { from: s(6.2), camera: framing({ role: 'lead', size: 'full', azimuth: -25, elevation: 8 }), blend: s(0.8) },
    { from: s(9.0), camera: framing({ role: 'lead', size: 'full', azimuth: 35, elevation: 10, smooth: 10 }), blend: s(1.4) },
    { from: s(12.4), camera: framing({ role: 'lead', size: 'medium', azimuth: 8, elevation: 5 }), blend: s(1.0) },
  ]),
  stage: {
    kind: 'set', set: 'livingRoom',
    pieces: [
      { kind: 'rug', at: [0, 0, -0.6] },
      { kind: 'armchair', at: CHAIR, params: { seatHeight: SEAT_H, color: '#7d4e57' } },
      { kind: 'sideTable', at: [-1.0, 0, -0.82], params: { height: 0.34 } },
      { kind: 'window', at: [1.25, 0, -2.18], params: { birdAt: 2.6 } },
      { kind: 'lamp', at: [-1.7, 0, -1.7] },
      { kind: 'plant', at: [2.2, 0, -1.8] },
      { kind: 'wallArt', at: [-0.4, 1.6, -2.17], params: { text: 'RUMAH' } },
    ],
  },
})
