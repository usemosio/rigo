// Bu Sri (generated from the stylized foundation, then customized) walks to the counter, waves, drinks and talks.
import { scene } from '@usemosio/rigo/scene'
import { loadCharacter } from '@usemosio/rigo'
import busri from './characters/bu-sri.character.json' with { type: 'json' }

export default scene({
  name: 'bu-sri', duration: 10, fps: 30, size: [720, 1280], seed: 3,
  character: loadCharacter(busri).spec,
  start: { at: [-1.2, 0.4] },
  walks: [{ to: 'table', at: 0.4 }],
  table: { center: [0.153, 0.735, 1.904], size: [0.89, 0.046, 0.318], color: '#8a5a3b' },
  objects: [{ id: 'teh', shape: { kind: 'cylinder', radius: 0.036, height: 0.095 }, at: [0.3, 0.8055, 1.86], look: 'cup', color: '#f4efe6' }],
  actions: [{ gesture: 'wave', hand: 'R', start: 3.2, end: 4.6 }, { object: 'teh', hand: 'L', use: 'drink', start: 5.2, end: 9.6 }],
  looks: [{ at: 'camera', start: 3.0, end: 5.0 }],
  expressions: [{ name: 'happy', amount: 0.5, start: 0, end: 10 }, { name: 'joy', amount: 0.7, start: 3.3, end: 4.8 }],
  speech: [{ start: 3.4, end: 4.6, text: 'Mari, ngeteh dulu!' }],
  camera: [{ at: 0, aim: 'body', size: 2.2, angle: 0.4 }, { at: 5, aim: 'chest', size: 1.4, angle: 0.1 }],
  stage: { background: 'transparent', floor: false },
})
