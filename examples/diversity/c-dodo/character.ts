// C · "Pak Dodo" — an original exaggerated sitcom cartoon: giant head and eyes, big nose and moustache, round belly,
// thick toon outline, a comb-over and suspenders, a double take and his own expressions (smug, aghast, deadpan).
import { character, defineExtension, defineVerb, smoother } from '@usemosio/rigo'
import type { Kit } from '../common.ts'

export const dodo = character({
  id: 'dodo', name: 'Pak Dodo',
  proportions: { height: 1.36, headRatio: 0.43, build: 0.95, belly: 1, legRatio: 0.34, armRatio: 0.44, shoulders: 0.3 },
  look: { shading: 'toon' }, outline: { color: '#1a1414', width: 0.022 },
  skin: '#f0b38a',
  face: { eyes: { style: 'cartoon', size: 0.3, spacing: 0.36, height: 0.12, iris: '#5b3b1f' }, brows: { style: 'thick', color: '#3a2a20' }, nose: { style: 'long', color: '#e8907a' }, mouth: { style: 'cartoon' }, cheeks: { blush: true, color: '#ef7d6b' } },
  facialHair: { moustache: '#3a2a20' },
  top: { kind: 'shirt', color: '#fffaf0' }, bottom: { kind: 'pants', color: '#5c4b8a' }, shoes: '#3a2a20',
  parts: [{ kind: 'combover', attach: 'head', params: { color: '#3a2a20' } }, { kind: 'suspenders', attach: 'chest', params: { color: '#c0392b' } }],
  personality: { energy: 0.8, tension: 0.45, confidence: 0.75, age: 0.55, expressiveness: 1 },
})
// Double take: glance away, snap the head back with the eyes popping, then a little recoil.
export const doubleTake = defineVerb({
  id: 'dodo.doubleTake@1', verb: 'doubleTake', envelope: { in: 0.04, out: 0.25 }, priority: 30,
  body: c => {
    const away = smoother(c.local / 0.15) * (1 - smoother((c.local - 0.35) / 0.08))
    const pop = Math.exp(-6 * Math.max(0, c.local - 0.43)) * smoother((c.local - 0.4) / 0.05)
    return { headYaw: 0.6 * away, headPitch: -0.15 * pop, chestPitch: -0.12 * pop, pelvisY: 0.02 * pop }
  },
  face: c => { const pop = smoother((c.local - 0.4) / 0.06); return { pupil: 1 - 0.45 * pop, 'brow.L': pop, 'brow.R': pop, 'mouth.open': 0.6 * pop } },
})
export const dodoExt = defineExtension({ id: 'dodo', verbs: [doubleTake], expressions: {
  smug: { smile: 0.55, 'lid.L': 0.4, 'lid.R': 0.4, 'brow.L': 0.55, 'brow.R': -0.25, cheek: 0.5 },
  aghast: { 'mouth.open': 1, 'brow.L': 1, 'brow.R': 1, browAngle: -0.4, pupil: 0.55, smile: -0.4 },
  deadpan: { 'lid.L': 0.5, 'lid.R': 0.5, smile: -0.05 },
} })
export const kit: Kit = {
  name: 'c-dodo', recipe: dodo, extensions: [dodoExt], adapters: ['./parts.three.ts'],
  expressions: ['neutral', 'laugh', 'surprise', 'angry', 'smug', 'aghast', 'deadpan'], signature: 'aghast', line: 'Apa?! Masa sih?',
  signatureTrack: at => ['doubleTake', at - 14, at + 10, {}],
  stage: { kind: 'studio', background: '#ffe9a8' },
}
