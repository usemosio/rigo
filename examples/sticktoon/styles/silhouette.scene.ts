import { scene } from '@usemosio/rigo/scene'
import { sticktoonCharacter, STICK_STYLES } from '@usemosio/rigo'
const st = STICK_STYLES.silhouette as { backdrop?: string }
export default scene({
  name: 'sv-silhouette', duration: 4.5, fps: 24, size: [540, 600], seed: 2,
  actors: {
    a: { character: sticktoonCharacter('a', 'silhouette'), start: { at: [-1.7, 0], facing: 1.57 }, walks: [{ to: [-0.45, 0], at: 0.2, face: 0.25 }], expressions: [{ name: 'smile', start: 0, end: 4.5 }], acting: { style: 'cartoon', auto: false, cues: [{ pose: 'wave', at: 2.4, hold: 1.2 }] } },
    b: { character: sticktoonCharacter('b', 'silhouette'), start: { at: [0.5, 0.1], facing: -0.9 }, expressions: [{ name: 'curious', start: 0, end: 4.5 }] },
  },
  camera: [{ at: 0, aim: [0.02, 0.82, 0], size: 1.95, angle: 0, lift: -0.5 }],
  stage: { background: st.backdrop ?? '#fdf8ee', floor: st.backdrop ?? '#fdf8ee' },
} as never)
