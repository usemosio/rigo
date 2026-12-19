import { scene } from '@usemosio/rigo/scene'
import { BUILTIN_FAMILIES, builtinCharacter } from '@usemosio/rigo'
// Change FAMILY to see another family: kubo, bata, robo, tanah, rimba, nila, kertas, selang, malam, bayang, ugh, gaya.
const FAMILY: string = 'kubo'
const f = BUILTIN_FAMILIES.find(x => x.family === FAMILY)!
export default scene({
  name: 'builtin-family', duration: 2, fps: 24, size: [900, 600], seed: 3,
  actors: Object.fromEntries(f.variants.map((v, i) => [v.id, { character: builtinCharacter(v.id), start: { at: [-1.05 + i * 1.05, 0] as [number, number], facing: 0.3 }, blinks: false as const, expressions: [{ name: 'smile', start: 0, end: 2 }] }])),
  camera: [{ at: 0, aim: [0, 0.82, 0], size: 1.95, angle: 0, lift: -0.45 }],
  stage: { background: '#e7e2d8', floor: '#e7e2d8' },
} as never)
