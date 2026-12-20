// Rubber hose acting: the three Selang variations with elastic timing (wind-up, whip, squash, springy recovery).
import { scene } from '@usemosio/rigo/scene'
import { builtinCharacter } from '@usemosio/rigo'
const ids = ['selang', 'selang-topi', 'selang-jerami'] as const
const plans = [[['surprise', 0.8], ['wave', 2.4], ['proud', 4.2]], [['shrug', 1.0], ['explain', 2.6], ['wave', 4.4]], [['idea', 1.2], ['surprise', 2.9], ['emphasis', 4.6]]] as const
export default scene({
  name: 'elastic-selang', duration: 6.5, fps: 30, size: [1280, 720], seed: 5,
  actors: Object.fromEntries(ids.map((id, i) => [id, { character: builtinCharacter(id), start: { at: [-1.2 + i * 1.2, 0] as [number, number], facing: 0.25 - i * 0.2 },
    acting: { style: 'cartoon', auto: false, timing: 'elastic', cues: plans[i].map(([pose, at]) => ({ pose, at, hold: 1.1 })) },
    expressions: [{ name: 'laugh', start: 0.6, end: 1.8 }, { name: 'smile', start: 1.8, end: 6.5 }] }])),
  camera: [{ at: 0, aim: [0, 0.85, 0], size: 2.1, angle: 0, lift: -0.45 }],
  stage: { background: '#d9d6cc', floor: '#d9d6cc' },
} as never)
