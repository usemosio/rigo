// Benchmark C · Indonesian street-food vendor (illustrated bean-head cards in a 3D street).
// The vendor welcomes a customer, takes a bowl from the cart, hands it over, takes the payment and is delighted.
import { shot, beanVendor, anchor, framing, overShoulder, establishing, sequence, scoreFromTuples, type PropDef, type Performance, type Recipe } from '../../src/index.ts'
import type { TrackTuple } from '../../src/core/score.ts'

const s = (sec: number) => Math.round(sec * 24)
const FRAMES = s(16)
const VENDOR: [number, number, number] = [-0.1, 0, -0.95]
const CUSTOMER_SPOT: [number, number, number] = [-0.1, 0, -0.15]
const COUNTER_H = 0.78
const world = {
  vendor: VENDOR, spot: CUSTOMER_SPOT,
  cartSide: [0.55, 0, -1.05] as [number, number, number],
  handoff: [-0.1, 0.86, -0.52] as [number, number, number],
  payPoint: [-0.02, 0.84, -0.55] as [number, number, number],
  sign: [0.75, 1.15, -0.85] as [number, number, number],
  camera: [0, 1.2, 4] as [number, number, number],
}
const bowlOnCart = anchor([0.42, COUNTER_H, -1.02])
const bowl = (rest = bowlOnCart): PropDef => ({ id: 'bowl', model: 'bowl', handle: [-0.07, 0.03, 0], sockets: { left: [-0.08, 0.03, 0], right: [0.08, 0.03, 0] }, rest })
const money = (rest = anchor([0, 0, 0])): PropDef => ({ id: 'money', model: 'money', handle: [-0.06, 0, 0], rest })

const vendorTracks: TrackTuple[] = [
  ['wave', s(1.6), s(3.0), { hand: 'right', gaze: 'customer' }],
  ['speak', s(1.8), s(3.4), { text: 'Mari, mampir!' }],
  ['listen', s(3.6), s(5.0), { target: 'customer' }],
  ['nod', s(4.6), s(5.4), { count: 2 }],
  ['turn', s(5.2), s(5.9), { face: '+X' }],
  ['take', s(5.9), s(7.0), { prop: 'bowl', hand: 'right' }],
  ['carry', s(7.0), s(8.2), { prop: 'bowl', hands: 'both', at: 'tray' }],
  ['turn', s(7.2), s(7.9), { face: '+Z' }],
  ['place', s(8.2), s(9.4), { prop: 'bowl', hands: 'both', target: 'handoff' }],
  ['speak', s(8.2), s(9.4), { text: 'Silakan, mie ayamnya.' }],
  ['take', s(10.6), s(11.6), { prop: 'money', hand: 'right' }],
  ['carry', s(11.6), s(16), { prop: 'money', hand: 'right', at: 'chest' }],
  ['react', s(11.7), s(13.4), { emotion: 'joy', weight: 0.95 }],
  ['wave', s(13.8), s(15.4), { hand: 'left', gaze: 'customer' }],
]
// The customer grips the bowl exactly when the vendor releases it (place releases at 75 % of its window).
const release = s(8.2) + Math.round(0.75 * (s(9.4) - s(8.2)))
const customerTracks: TrackTuple[] = [
  ['enter', 0, s(2.4), { to: 'spot', from: 'right' }],
  ['carry', 0, s(9.6), { prop: 'money', hand: 'left', at: 'side', attached: true }],
  ['turn', s(2.4), s(3.0), { face: '-Z' }],
  ['pointAt', s(3.2), s(4.6), { hand: 'right', target: 'sign' }],
  ['speak', s(3.2), s(4.6), { text: 'Mie ayam satu, ya.' }],
  ['take', release - Math.round(0.6 * s(0.9)), release + s(0.36), { prop: 'bowl', hand: 'right' }],
  ['carry', release + s(0.36), FRAMES, { prop: 'bowl', hand: 'right', at: 'chest' }],
  ['react', s(9.4), s(10.4), { emotion: 'happy', weight: 0.8 }],
  ['carry', s(9.6), s(10.2), { prop: 'money', hand: 'left', at: 'offer' }],
  ['place', s(10.2), s(11.0), { prop: 'money', target: 'payPoint' }],
  ['nod', s(12.0), s(12.8), { count: 1 }],
  ['exit', s(13.6), FRAMES, { to: 'right' }],
]
const perf: Performance = {
  id: 'street-food', roles: ['vendor', 'customer'],
  build: role => {
    const vendor = role === 'vendor'
    return {
      score: scoreFromTuples({ fpsNum: 24, fpsDen: 1, durationFrames: FRAMES }, vendor ? vendorTracks : customerTracks),
      world: { ...world, customer: [CUSTOMER_SPOT[0], 1.15, CUSTOMER_SPOT[2]], vendorFace: [VENDOR[0], 1.2, VENDOR[2]] },
      // Both actors know both props; the renderer shows whoever holds each one.
      props: vendor ? [bowl(), money(anchor(world.payPoint))] : [bowl(anchor(world.handoff)), money()],
      start: vendor ? { p: VENDOR, yaw: 0 } : undefined,
    }
  },
}
const customer: Recipe = { ...beanVendor({ shirt: '#d6457a', apron: '#d6457a', skin: '#c88d5d', hat: null }), actor: 'customer' }

export default shot({
  name: 'c-street-food', fps: 24, frames: FRAMES, size: [1920, 1080], seed: 43,
  cast: { vendor: beanVendor({ shirt: '#2f8f83', apron: '#f3ead2' }), customer },
  performance: perf,
  camera: sequence([
    { from: 0, camera: establishing({ center: [0.1, 1.0, -0.8], distance: 4.6, height: 0.5, azimuth: 8 }) },
    { from: s(2.8), camera: overShoulder({ from: 'customer', to: 'vendor', side: 'right' }), blend: s(1.0) },
    { from: s(5.4), camera: establishing({ center: [0.0, 1.05, -0.95], distance: 2.3, height: 0.12, azimuth: 24 }), blend: s(0.6) },
    { from: s(8.0), camera: establishing({ center: [-0.25, 0.9, -0.55], distance: 3.0, height: 0.3, azimuth: -38 }), blend: s(0.8) },
    { from: s(11.4), camera: framing({ role: 'vendor', size: 'closeup', azimuth: -42 }) },
    { from: s(13.4), camera: establishing({ center: [0.2, 1.0, -0.6], distance: 4.0, height: 0.45, azimuth: 4 }), blend: s(1.0) },
  ]),
  stage: {
    kind: 'set', set: 'streetBackdrop', params: { tarpX: 0.1 },
    pieces: [
      { kind: 'cart', at: [0.75, 0, -1.05], yaw: -Math.PI / 2, params: { counterHeight: COUNTER_H, name: 'MIE AYAM BU SRI' } },
      { kind: 'stool', at: [-1.2, 0, -0.4], params: { color: '#e74c3c' } },
      { kind: 'stool', at: [-1.65, 0, -0.75], params: { color: '#2e86c1' } },
      { kind: 'plant', at: [-2.4, 0, -1.6] },
    ],
  },
})
