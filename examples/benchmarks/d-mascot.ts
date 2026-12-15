// Benchmark D · Animated product mascot: "Nasi" the rice cooker (custom anatomy, no hands, semantic fallbacks).
import { shot, performance, framing, sequence, establishing, dollyIn } from '../../src/index.ts'
import { nasi, nasiExtension } from './d-mascot/cooker.ts'

const s = (sec: number) => Math.round(sec * 24)
const tracks = [
  ['enter', 0, s(2.6), { to: 'mark', from: 'offRight' }],
  ['turn', s(2.6), s(3.1), { face: '+Z' }],
  ['wave', s(3.1), s(4.4), { gaze: 'camera' }], // no hands → declared fallback lidFlap
  ['speak', s(4.4), s(6.4), { text: 'Nasi pulen, sekali tekan!' }],
  ['pointAt', s(6.4), s(7.6), { target: 'badge' }], // no hands → nudge
  ['react', s(7.6), s(9.0), { emotion: 'joy', weight: 1 }],
  ['nod', s(9.0), s(9.8), { count: 2 }],
  ['glanceAt', s(9.8), s(10.6), { target: 'badge' }],
] as const

export default shot({
  name: 'd-mascot', fps: 24, frames: s(11), size: [1080, 1080], seed: 54,
  cast: { lead: nasi }, extensions: [nasiExtension], adapters: ['./d-mascot/cooker.three.ts'],
  performance: performance('lead', tracks as never, { frames: s(11), world: { mark: [0, 0, 0], offRight: [1.45, 0, 0], badge: [-0.9, 0.9, -0.4] } }),
  camera: sequence([
    { from: 0, camera: establishing({ center: [0.2, 0.45, -0.2], distance: 3.2, height: 0.35 }) },
    { from: s(2.8), camera: framing({ role: 'lead', size: 'full', azimuth: 14, elevation: 8 }), blend: s(0.8) },
    { from: s(4.4), camera: dollyIn(framing({ role: 'lead', size: 'full', azimuth: -12, elevation: 6 }), { from: s(4.4), to: s(6.4), amount: 0.25 }), blend: s(0.6) },
    { from: s(7.5), camera: framing({ role: 'lead', size: 'full', azimuth: 28, elevation: 14 }), blend: s(0.5) },
  ]),
  stage: { kind: 'studio', post: null, shelf: false, background: '#fbe3d4', pieces: [{ kind: 'priceTag', at: [-0.9, 0.8, -0.45], params: { prices: ['BARU!', 'Rp 399rb'], at: [6.3, 7.6], label: 'Nasi 1.0 L' } }, { kind: 'plant', at: [1.3, 0, -1.2] }] },
})
