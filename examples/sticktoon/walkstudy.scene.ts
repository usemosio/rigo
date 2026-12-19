// Walk study render: lateral travel with the face to camera and in profile (both directions), a turn in place,
// start / stop / uneven strides, and sitting on a seat. One rig, four costumes.
import { scene } from '@usemosio/rigo/scene'
import { sticktoonCharacter } from '@usemosio/rigo'
export default scene({
  name: 'st-walkstudy', duration: 9, fps: 30, size: [1920, 1080], seed: 3,
  objects: [{ id: 'seat', shape: { kind: 'box', size: [0.4, 0.42, 0.4] }, at: [2.5, 0.21, -0.75], look: 'plain', color: '#8c6a4a' }],
  actors: {
    front: { character: sticktoonCharacter('a', 'detective'), start: { at: [-2.6, 0.9], facing: Math.PI / 2 }, walks: [{ to: [1.3, 0.9], at: 0.4 }], looks: [{ at: 'camera', start: 0.2, end: 9 }], expressions: [{ name: 'smile', start: 0, end: 9 }] },
    profile: { character: sticktoonCharacter('b', 'pilot'), start: { at: [1.6, 0.1], facing: -Math.PI / 2 }, walks: [{ to: [1.2, 0.1], at: 0.4 }, { to: [-0.3, 0.1], at: 1.6 }, { to: [-0.55, 0.1], at: 3.2 }, { to: [-2.4, 0.1], at: 4.6 }] },
    turn: { character: sticktoonCharacter('c', 'farmer'), start: { at: [-2.3, -0.8], facing: 0 }, walks: [{ to: [-2.28, -0.8], at: 1.0, face: Math.PI }, { to: [-2.27, -0.8], at: 3.2, face: Math.PI / 2 }, { to: [-2.26, -0.8], at: 5.2, face: 0 }] },
    sit: { character: sticktoonCharacter('d', 'teacher'), start: { at: [2.5, -0.43], facing: 0 }, postures: [{ kind: 'sit', start: 1.5, end: 6.5, seat: 0.42 }], expressions: [{ name: 'relieved', start: 2.2, end: 6 }] },
  },
  camera: [{ at: 0, aim: [0, 0.8, 0], size: 3.4, angle: 0, lift: -0.45 }],
  stage: { background: '#fdf8ee', floor: '#fdf8ee' },
} as never)
