// Scene "Jamu Pagi": a morning street. Mbok Sari walks in, stops, greets the camera, picks up a small glass of jamu
// from a table, offers it to the viewer while speaking, then laughs. Portrait 1080x1920, 24 fps, 8.5 s.
import { shot, performance, anchor, framing, establishing, sequence, dollyIn, type PropDef, type TrackTuple } from '@usemosio/rigo'
import { sari } from './sari.ts'

const s = (sec: number) => Math.round(sec * 24)
const FRAMES = s(8.5)
const TABLE_H = 0.72
const TABLE: [number, number, number] = [0.42, 0, -0.25]         // on her left (+X), a little behind the mark
const world = {
  offLeft: [-1.85, 0, 0.2] as [number, number, number],
  mark: [0, 0, 0] as [number, number, number],
  camera: [0, 1.3, 4] as [number, number, number],
}
const glass: PropDef = { id: 'jamu', model: 'glass', handle: [0.035, 0.05, 0], rest: anchor([TABLE[0] - 0.05, TABLE_H, TABLE[2] + 0.1]) }

const tracks: TrackTuple[] = [
  ['enter', 0, s(2.6), { to: 'mark', from: 'offLeft' }],
  ['turn', s(2.6), s(3.1), { face: '+Z' }],
  ['wave', s(2.9), s(4.2), { hand: 'right', gaze: 'camera' }],
  ['react', s(3.0), s(4.0), { emotion: 'happy', weight: 0.7 }],
  ['glanceAt', s(4.0), s(4.6), { target: [TABLE[0], TABLE_H, TABLE[2]] }],
  ['take', s(4.2), s(5.0), { prop: 'jamu', hand: 'left' }],
  ['carry', s(5.0), FRAMES, { prop: 'jamu', hand: 'left', at: [0.08, -0.2, 0.42] }],   // held out, below the kerudung
  ['present', s(5.5), s(6.9), { hand: 'right', target: 'camera' }],
  ['lookAt', s(5.2), s(7.1), { target: 'camera' }],
  ['speak', s(5.4), s(7.0), { text: 'Ayo, silakan dicoba, jamu segar!' }],
  ['lean', s(5.4), s(6.8), { direction: 'forward', amount: 0.3 }],
  ['react', s(7.0), s(8.3), { emotion: 'laugh', weight: 1 }],
  ['express', s(7.6), FRAMES, { emotion: 'joy', weight: 0.8 }],
]

export default shot({
  name: 'jamu-pagi', fps: 24, frames: FRAMES, size: [1080, 1920], seed: 7,
  cast: { lead: sari },
  performance: performance('lead', tracks, { frames: FRAMES, world, props: [glass] }),
  camera: sequence([
    { from: 0, camera: establishing({ center: [-0.3, 0.9, -0.3], distance: 5.2, height: 0.45, azimuth: 0 }) },   // wide: walk in
    { from: s(2.6), camera: establishing({ center: [0.06, 0.78, -0.1], distance: 2.5, height: 0.3, azimuth: 30 }), blend: s(0.8) },  // full: greet + take
    { from: s(5.3), camera: establishing({ center: [0.05, 0.8, 0], distance: 1.6, height: 0.2, azimuth: 8 }) },  // cut: the offer, knees up
    { from: s(7.0), camera: dollyIn(framing({ role: 'lead', size: 'medium', azimuth: 8, elevation: 2 }), { from: s(7.0), to: s(8.5), amount: 0.06 }) },
  ]),
  stage: {
    kind: 'set', set: 'streetBackdrop', params: { tarpX: -1.2, signs: ['JAMU', 'TOKO SARI', 'WARUNG KOPI'] },
    pieces: [
      { kind: 'sideTable', at: TABLE, params: { height: TABLE_H, color: '#8a5a33' } },
      { kind: 'stool', at: [-1.3, 0, -0.9], params: { color: '#2e86c1' } },
      { kind: 'plant', at: [1.6, 0, -1.5] },
    ],
  },
  adapters: ['./bakul.ts'],
})
