// E · "Unit-7" — a low-poly angular robot: faceted flat-shaded geometry, rigid limb segments with ball joints,
// an octagonal visor head with LED eyes (custom part), snappy mechanical timing and a scanning routine.
import { character, defineExtension, defineVerb, smoother } from '@usemosio/rigo'
import type { Kit } from '../common.ts'

export const unit7 = character({
  id: 'unit7', name: 'Unit-7',
  proportions: { height: 1.45, headRatio: 0.2, build: 0.7, legRatio: 0.45, shoulders: 1, headShape: 'none', torsoShape: 'box', torsoDepth: 0.7 },
  look: { shading: 'lowpoly', detail: 0.22 }, outline: false,
  skin: '#c9ced6',
  face: { eyes: { style: 'none' }, brows: { style: 'none' }, nose: { style: 'none' }, mouth: { style: 'none' }, cheeks: { blush: false }, ears: false },
  top: { kind: 'shell', color: '#d64545' }, bottom: { kind: 'robot', color: '#6b7280' }, shoes: '#3b3f46',
  limbs: { arms: 'segments', legs: 'segments', armRadius: 0.045, legRadius: 0.06 }, hands: 'claw',
  parts: [{ kind: 'visor-head', attach: 'head', params: { shell: '#e8ebef', visor: '#101820', led: '#5ef2ff' } }],
  personality: { energy: 0.6, tension: 0.5, confidence: 0.85, age: 0.3, expressiveness: 0.3 },
  motion: { snap: 0.85 },
})
// Scan: three discrete head positions with holds (left, right, centre), LED brightens while scanning.
export const scan = defineVerb({
  id: 'unit7.scan@1', verb: 'scan', envelope: { in: 0.05, out: 0.1 }, priority: 30,
  body: c => { const p = c.u < 0.33 ? -1 : c.u < 0.66 ? 1 : 0, k = smoother((c.u % 0.33) / 0.08); return { headYaw: 0.55 * p * k, chestYaw: 0.1 * p * k } },
  face: () => ({ scan: 1, pupil: 1.3 }),
})
export const unit7Ext = defineExtension({ id: 'unit7', verbs: [scan], fallbacks: {}, expressions: {
  alert: { pupil: 1.5, 'brow.L': 1, 'brow.R': 1, scan: 0.6 },
  error: { 'lid.L': 0.6, 'lid.R': 0.1, smile: -0.6, error: 1 },
} })
export const kit: Kit = {
  name: 'e-unit7', recipe: unit7, extensions: [unit7Ext], adapters: ['./parts.three.ts'],
  expressions: ['neutral', 'happy', 'surprise', 'sad', 'angry', 'alert', 'error'], signature: 'alert', line: 'Tugas diterima.',
  signatureTrack: at => ['scan', at + 6, at + 38, {}],
  stage: { kind: 'studio', background: '#dfe6ee' },
}
