// Benchmark D (pure part) · "Nasi" the rice cooker: custom anatomy (no arms, body = head, stubby legs),
// custom verbs and fallbacks declared by value. No core changes.
import { character, defineVerb, defineExtension, humanoidProportions, smoother, type Anatomy } from '../../../src/index.ts'

/** Appliance anatomy: a humanoid layout without arms; the head is the whole body. */
export const appliance: Anatomy = {
  id: 'appliance',
  capabilities: ['locomotion.biped', 'face.eyes', 'face.brows', 'face.mouth', 'gaze', 'lid'],
  proportions: s => humanoidProportions({ ...s, proportions: { height: 0.82, headRatio: 0.76, legRatio: 0.42, build: 0.5, ...s.proportions } }),
}

export const nasi = character({
  id: 'nasi', name: 'Nasi', anatomy: appliance,
  proportions: { headShape: 'none', torsoShape: 'none' },
  hands: 'none', bottom: { kind: 'robot' }, shoes: '#ff8a3d',
  face: { eyes: { style: 'none' }, mouth: { style: 'none' }, nose: { style: 'none' }, brows: { style: 'none' }, cheeks: { blush: false }, ears: false },
  parts: [{ kind: 'cooker', attach: 'head', params: { body: '#fbfaf6', lid: '#9fd8c7', accent: '#ff8a3d' } }],
  personality: 'playful',
  outline: { color: '#2a1a14', width: 0.006 },
})

// "Wave" for a body without hands: the lid flaps open and closed while the body bobs.
export const lidFlap = defineVerb({
  id: 'nasi.lidFlap@1', verb: 'lidFlap', requires: () => ['lid'], envelope: { in: 0.1, out: 0.3 },
  face: c => ({ 'lid.flap': Math.max(0, Math.sin(c.local * 14)) * smoother(c.local / 0.2), smile: 0.6, cheek: 0.6 }),
  body: c => ({ pelvisY: -0.012 * Math.abs(Math.sin(c.local * 7)), headRoll: 0.08 * Math.sin(c.local * 7) }),
  gaze: c => (typeof c.opts.gaze === 'string' ? c.opts.gaze : 'camera'),
})
// "Point" without hands: lean and turn the whole body toward the target, eyes first.
export const nudge = defineVerb({
  id: 'nasi.nudge@1', verb: 'nudge', envelope: { in: 0.25, out: 0.35 },
  body: c => {
    const w = c.target(String(c.opts.target ?? 'camera'))
    const side = w ? Math.sign(c.toChest(w)[0]) : 1
    const k = smoother(c.local / 0.35)
    return { headRoll: -0.14 * side * k, headYaw: 0.25 * side * k, chestPitch: 0.06 * k }
  },
  face: () => ({ 'brow.L': 0.4, 'brow.R': 0.4, smile: 0.4 }),
  gaze: c => String(c.opts.target ?? 'camera'),
})
export const nasiExtension = defineExtension({ id: 'nasi', verbs: [lidFlap, nudge], fallbacks: { wave: ['lidFlap'], pointAt: ['nudge'], present: ['nudge'] } })
