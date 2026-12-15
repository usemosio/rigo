// B · "Sekar" — flat editorial illustration: unlit colour blocks, no outlines, elongated fashion proportions,
// a tapered silhouette, minimal face, a tote bag and hoop earrings drawn as flat parts, on a graphic backdrop.
import { character, defineExtension } from '@usemosio/rigo'
import type { Kit } from '../common.ts'

export const sekar = character({
  id: 'sekar', name: 'Sekar',
  proportions: { height: 1.7, headRatio: 0.145, legRatio: 0.6, build: 0.15, shoulders: 0.7, torsoDepth: 0.55, torsoProfile: [[0, 0.82], [0.35, 0.7], [0.75, 0.9], [0.92, 0.85], [1, 0.5]] },
  look: { shading: 'flat' }, outline: false,
  skin: '#c98b5e',
  face: { eyes: { style: 'dot', size: 0.11, spacing: 0.3 }, brows: { style: 'thin', color: '#1b1b2f' }, nose: { style: 'none' }, mouth: { style: 'line', lip: '#9b2f3f' }, cheeks: { blush: false } },
  hair: { style: 'bob', color: '#1b1b2f' },
  top: { kind: 'tshirt', color: '#ef6f53' }, bottom: { kind: 'pants', color: '#203a5a' }, shoes: '#f2b134',
  limbs: { armRadius: 0.032, legRadius: 0.06 }, hands: 'mitten',
  parts: [{ kind: 'tote', attach: 'chest', params: { color: '#f2b134', strap: '#203a5a' } }, { kind: 'hoops', attach: 'head', params: { color: '#f2b134' } }],
  personality: { energy: 0.45, tension: 0.1, confidence: 0.9, age: 0.35, expressiveness: 0.35 },
})
export const sekarExt = defineExtension({ id: 'sekar', expressions: {
  serene: { smile: 0.35, 'lid.L': 0.45, 'lid.R': 0.45, 'brow.L': 0.15, 'brow.R': 0.15 },
  unimpressed: { 'lid.L': 0.35, 'lid.R': 0.35, smile: -0.15, 'eye.x': -0.6, browAngle: 0.3 },
} })
export const kit: Kit = {
  name: 'b-sekar', recipe: sekar, extensions: [sekarExt], adapters: ['./parts.three.ts'],
  expressions: ['neutral', 'happy', 'surprise', 'sad', 'serene', 'unimpressed'], signature: 'serene', line: 'Hari yang tenang.',
  stage: { kind: 'set', set: 'editorial', background: '#f4e9d8' },
}
