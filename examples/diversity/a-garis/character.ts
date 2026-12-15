// A · "Garis" — a minimalist whiteboard stickman. Ink-stroke limbs and spine; the head is a marker-drawn circle face
// on a billboard (parts.three.ts); a custom expression drives a custom face channel ('idea' lights a doodled bulb).
import { character, defineExtension } from '@usemosio/rigo'
import type { Kit } from '../common.ts'

export const garis = character({
  id: 'garis', name: 'Garis',
  proportions: { height: 1.55, headRatio: 0.26, legRatio: 0.52, headShape: 'none', torsoShape: 'stroke' },
  look: { shading: 'flat', stroke: { color: '#1d1f24', width: 0.011 } },
  limbs: { arms: 'stroke', legs: 'stroke' },
  hands: 'none', shoes: null, outline: false, skin: '#ffffff',
  face: { eyes: { style: 'none' }, brows: { style: 'none' }, nose: { style: 'none' }, mouth: { style: 'none' }, cheeks: { blush: false }, ears: false },
  capabilities: { add: ['grip.left', 'grip.right'] },
  parts: [{ kind: 'marker-head', attach: 'head', params: { ink: '#1d1f24', accent: '#e63946' } }],
  personality: { energy: 0.85, tension: 0.25, confidence: 0.7, age: 0.2, expressiveness: 0.9 },
})
export const garisExt = defineExtension({ id: 'garis', expressions: {
  idea: { smile: 0.6, 'brow.L': 0.9, 'brow.R': 0.9, pupil: 1.2, idea: 1 },
  doubt: { 'brow.L': 0.6, 'brow.R': -0.3, smile: -0.25, 'mouth.side': 0.7, 'eye.x': 0.5 },
} })
export const kit: Kit = {
  name: 'a-garis', recipe: garis, extensions: [garisExt], adapters: ['./parts.three.ts'],
  expressions: ['neutral', 'happy', 'surprise', 'sad', 'angry', 'idea', 'doubt'], signature: 'idea', line: 'Halo! Begini caranya.',
  stage: { kind: 'set', set: 'whiteboard', background: '#d9dde3' },
}
