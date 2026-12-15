// Benchmark B · Stickman Explains Inflation.
// The stickman walks in, holds up a banknote, points at a bar chart as the bars rise, watches the price tag climb,
// worries, shrugs, and turns to the audience.
import { shot, performance, stickman, anchor, framing, sequence, dollyIn, establishing, type PropDef } from '../../src/index.ts'

const s = (sec: number) => Math.round(sec * 24)
const CHART: [number, number, number] = [0.95, 0, -0.9]
const world = {
  mark: [-0.35, 0, 0] as [number, number, number],
  offLeft: [-1.75, 0, 0] as [number, number, number], // just outside the opening wide shot
  chartTop: [CHART[0] + 0.45, 1.25, CHART[2]] as [number, number, number],
  chartLow: [CHART[0] - 0.55, 0.45, CHART[2]] as [number, number, number],
  tag: [-1.35, 1.15, -0.8] as [number, number, number],
}
const note: PropDef = { id: 'money', model: 'money', handle: [-0.06, 0, 0], rest: anchor([-3, 1, 0]) }

const tracks = [
  ['enter', 0, s(2.6), { to: 'mark', from: 'offLeft' }],
  ['carry', 0, s(13), { prop: 'money', hand: 'right', at: 'side', attached: true }],
  ['turn', s(2.6), s(3.2), { face: '+Z' }],
  ['wave', s(3.0), s(4.2), { hand: 'left', gaze: 'camera' }],
  ['carry', s(4.2), s(6.0), { prop: 'money', hand: 'right', at: 'present' }],
  ['speak', s(4.4), s(6.4), { text: 'Ini uang seratus ribu.' }],
  ['pointAt', s(6.4), s(8.6), { hand: 'left', target: 'chartLow' }],
  ['pointAt', s(8.0), s(10.0), { hand: 'left', target: 'chartTop', in: 0.4 }],
  ['speak', s(6.8), s(9.6), { text: 'Tapi harga terus naik.' }],
  ['glanceAt', s(9.8), s(10.8), { target: 'tag' }],
  ['react', s(10.4), s(11.6), { emotion: 'surprise', weight: 0.8 }],
  ['react', s(11.4), s(12.6), { emotion: 'sad', weight: 0.8 }],
  ['shrug', s(11.6), s(13.0), {}],
  ['carry', s(13), s(15), { prop: 'money', hand: 'right', at: 'chest' }],
  ['speak', s(13.0), s(15), { text: 'Jadi, uangnya harus pintar dijaga.' }],
  ['nod', s(14.0), s(15), { count: 2 }],
] as const

export default shot({
  name: 'b-inflation', fps: 24, frames: s(15), size: [1080, 1920], seed: 32,
  cast: { lead: stickman() },
  performance: performance('lead', tracks as never, { frames: s(15), world, props: [note] }),
  camera: sequence([
    { from: 0, camera: establishing({ center: [0.1, 0.95, -0.6], distance: 4.4, height: 0.4, azimuth: 0 }) },
    { from: s(3.0), camera: framing({ role: 'lead', size: 'full', azimuth: 12, elevation: 5 }), blend: s(1.0) },
    { from: s(6.2), camera: establishing({ center: [0.45, 0.95, -0.55], distance: 3.4, height: 0.25, azimuth: -8 }), blend: s(0.8) },
    { from: s(10.2), camera: dollyIn(framing({ role: 'lead', size: 'medium', azimuth: -10 }), { from: s(10.2), to: s(12.5), amount: 0.1 }), blend: s(0.6) },
    { from: s(13.0), camera: framing({ role: 'lead', size: 'full', azimuth: 0, elevation: 4 }), blend: s(0.8) },
  ]),
  stage: {
    kind: 'studio', post: null, shelf: false, background: '#e8eef3',
    pieces: [
      { kind: 'chart', at: CHART, params: { values: [0.25, 0.35, 0.5, 0.72, 1.0], labels: ['2021', '2022', '2023', '2024', '2025'], at: [6.6, 9.4], title: 'HARGA RATA-RATA', colors: ['#5dade2', '#48c9b0', '#f4d03f', '#eb984e', '#e74c3c'] } },
      { kind: 'priceTag', at: [-1.35, 1.0, -0.8], params: { prices: ['Rp 30.000', 'Rp 42.000', 'Rp 58.000', 'Rp 75.000'], at: [9.0, 11.2], label: 'Cabai / kg' } },
      { kind: 'plant', at: [-1.9, 0, -1.6] },
    ],
  },
})
