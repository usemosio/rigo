// "Tunggu, ada yang aneh." — 12 s vertical short, Sticktoon Classic, one motion timeline for four costumes.
import { scene } from '@usemosio/rigo/scene'
import { sticktoonCharacter } from '@usemosio/rigo'
const target: [number, number, number] = [3.2, 1.25, 1.4]
export default scene({
  name: 'st-short', duration: 12, fps: 30, size: [1080, 1920], seed: 7,
  // A small crate in front of the spot where the detective stops: the magnifier lies on it.
  table: { center: [-0.25, 0.62, 0.4], size: [0.3, 0.04, 0.3] },
  objects: [
    { id: 'clue', shape: { kind: 'box', size: [0.12, 0.012, 0.08] }, at: [0.38, 0.006, 0.5], look: 'plain', color: '#c0392b' },
    { id: 'mag', shape: { kind: 'cylinder', radius: 0.012, height: 0.1 }, at: [-0.29, 0.69, 0.4], look: 'magnifier', color: '#3b2412' },
  ],
  actors: {
    det: {
      character: sticktoonCharacter('det', 'detective'), start: { at: [-1.9, 0.2], facing: Math.PI / 2 },
      walks: [{ to: [0, 0], at: 0.3, face: 0.35 }],
      actions: [
        { object: 'mag', hand: 'R', start: 3.1, end: 9.2, present: { offset: [-0.06, 0.12, 0.05] } },
        { gesture: 'point', hand: 'L', start: 9.5, end: 11.9, target },
      ],
      postures: [{ kind: 'crouch', start: 4.6, end: 7.5, depth: 0.38 }],
      looks: [{ at: 'clue', start: 2.7, end: 7.3 }, { at: 'camera', start: 7.5, end: 9.25 }, { at: target, start: 9.35, end: 12 }],
      expressions: [{ name: 'smile', start: 0, end: 2.7 }, { name: 'curious', start: 2.8, end: 4.3 }, { name: 'thinking', start: 4.3, end: 7.4 }, { name: 'shocked', start: 7.45, end: 8.0 }, { name: 'suspicious', start: 8.0, end: 12 }],
      speech: [{ start: 7.95, end: 9.25, text: 'Tunggu, ada yang aneh.' }],
    },
    sci: {
      character: sticktoonCharacter('sci', 'scientist'), start: { at: [0.95, -0.9], facing: -0.35 },
      looks: [{ at: { actor: 'det' }, start: 3.2, end: 9.5 }, { at: target, start: 9.55, end: 12 }],
      expressions: [{ name: 'curious', start: 4.6, end: 9.5 }, { name: 'shocked', start: 9.6, end: 12 }],
    },
    bld: {
      character: sticktoonCharacter('bld', 'builder'), start: { at: [1.55, -1.35], facing: -0.5 },
      looks: [{ at: { actor: 'det' }, start: 3.7, end: 9.85 }, { at: target, start: 9.9, end: 12 }],
      expressions: [{ name: 'confused', start: 5.0, end: 9.85 }, { name: 'shocked', start: 9.95, end: 12 }],
    },
    frm: {
      character: sticktoonCharacter('frm', 'farmer'), start: { at: [-0.85, -1.35], facing: 0.45 },
      looks: [{ at: { actor: 'det' }, start: 4.2, end: 10.2 }, { at: target, start: 10.25, end: 12 }],
      expressions: [{ name: 'worried', start: 5.4, end: 10.2 }, { name: 'scared', start: 10.3, end: 12 }],
    },
  },
  camera: [
    { at: 0, aim: [0.1, 1.15, -0.55], size: 2.7, angle: -0.05, lift: -0.5 },
    { at: 3.4, aim: [0.05, 1.05, -0.3], size: 2.2, angle: -0.08, lift: -0.5 },
    { at: 4.5, aim: 'head', actor: 'det', size: 1.0, angle: -0.35, lift: -0.5 },
    { at: 7.2, aim: 'head', actor: 'det', size: 1.1, angle: -0.35, lift: -0.5 },
    { at: 7.8, aim: 'head', actor: 'det', size: 1.35, angle: -0.2, lift: -0.5 },
    { at: 9.0, aim: 'head', actor: 'det', size: 1.45, angle: -0.18, lift: -0.5 },
    { at: 9.7, aim: [0.4, 1.15, -0.7], size: 2.75, angle: -0.05, lift: -0.5 },
    { at: 12, aim: [0.45, 1.12, -0.7], size: 2.6, angle: -0.05, lift: -0.5 },
  ],
  stage: { background: '#fdf8ee', floor: '#fdf8ee' },
} as never)
