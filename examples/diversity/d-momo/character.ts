// D · "Momo" — a stylised clay character: matte clay with fingerprints, chunky shapes, a wobbling sprout, and
// stop-motion timing (each pose held for two frames). Shy personality.
import { character, defineExtension } from '@usemosio/rigo'
import type { Kit } from '../common.ts'

export const momo = character({
  id: 'momo', name: 'Momo',
  proportions: { height: 1.08, headRatio: 0.38, build: 0.85, belly: 0.75, legRatio: 0.34, armRatio: 0.4, headWidth: 1.12 },
  look: { shading: 'clay', detail: 0.8 }, outline: false,
  skin: '#f6c9a8',
  face: { eyes: { style: 'dot', size: 0.15, spacing: 0.3, height: 0.02 }, brows: { style: 'none' }, nose: { style: 'button', color: '#f2a98a' }, mouth: { style: 'cartoon', lip: '#7a3b3b' }, cheeks: { blush: true, color: '#f28c8c' }, ears: false },
  top: { kind: 'tunic', color: '#9ad1d4' }, bottom: { kind: 'shorts', color: '#f7d488' }, shoes: '#b07d62',
  hands: 'mitten',
  parts: [{ kind: 'sprout', attach: 'head.top', params: { color: '#7cc47f' } }],
  personality: { energy: 0.4, tension: 0.55, confidence: 0.25, age: 0.2, expressiveness: 0.7 },
  motion: { steps: 2 },
})
export const momoExt = defineExtension({ id: 'momo', expressions: {
  shy: { smile: 0.3, cheek: 1, 'eye.y': -0.7, 'eye.x': 0.4, 'lid.L': 0.25, 'lid.R': 0.25 },
  giggle: { smile: 0.9, squint: 0.8, 'mouth.open': 0.35, cheek: 1 },
} })
export const kit: Kit = {
  name: 'd-momo', recipe: momo, extensions: [momoExt], adapters: ['./parts.three.ts'],
  expressions: ['neutral', 'happy', 'surprise', 'sad', 'shy', 'giggle'], signature: 'shy', line: 'Eh... halo.',
  stage: { kind: 'studio', background: '#f1e4f3' },
}
