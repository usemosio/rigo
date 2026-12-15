// F · "Bu Ratna" — a humanoid with realistic adult proportions (≈7.4 heads), almond eyes, a natural silhouette and
// standard lit materials without outlines. Warm, composed personality.
import { character, defineExtension } from '@usemosio/rigo'
import type { Kit } from '../common.ts'

export const ratna = character({
  id: 'ratna', name: 'Bu Ratna',
  proportions: { height: 1.62, headRatio: 0.135, build: 0.3, legRatio: 0.53, shoulders: 0.45, headWidth: 0.9, torsoDepth: 0.6, torsoProfile: [[0, 0.95], [0.22, 0.86], [0.5, 0.7], [0.78, 0.84], [0.93, 0.8], [1, 0.48]] },
  look: { shading: 'standard' }, outline: false,
  skin: '#b9825b',
  face: { eyes: { style: 'almond', size: 0.115, spacing: 0.32, height: 0.05, iris: '#3b2416' }, brows: { style: 'thin', color: '#2b1d16' }, nose: { style: 'long', color: '#ae7752' }, mouth: { style: 'line', lip: '#8a3f3a' }, cheeks: { blush: false } },
  hair: { style: 'long', color: '#1e1612' },
  top: { kind: 'shirt', color: '#7a9e7e', pattern: 'floral', colors: ['#5f8463', '#cfe0c9'] }, bottom: { kind: 'long-skirt', color: '#4b3b47', pattern: 'batik', colors: ['#3a2c37', '#b89aa8', '#2a1f27'] }, shoes: '#2a201c',
  limbs: { armRadius: 0.038, legRadius: 0.052 }, hands: 'mitten',
  personality: { energy: 0.5, tension: 0.2, confidence: 0.8, age: 0.6, expressiveness: 0.45 },
})
export const ratnaExt = defineExtension({ id: 'ratna', expressions: { warm: { smile: 0.45, cheek: 0.4, 'brow.L': 0.12, 'brow.R': 0.12, squint: 0.15 } } })
export const kit: Kit = {
  name: 'f-ratna', recipe: ratna, extensions: [ratnaExt],
  expressions: ['neutral', 'happy', 'surprise', 'sad', 'angry', 'warm'], signature: 'warm', line: 'Selamat pagi, semuanya.',
  stage: { kind: 'studio', background: '#e8e3da' },
}
