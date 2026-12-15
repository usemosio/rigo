// Extension test: a fourth actor added WITHOUT editing src/core or the three frozen adapters.
// A short-legged radio mascot: flexible antenna, eyes on a screen, no neck, no hands.
// Pure part (no Three.js): recipe + verbs passed by value. The look lives in radio.three.ts.
import { defineVerb, defineExtension, handQuat, sideSign, type Recipe, type V3, add, scale, norm, sub, smoother, ramp, back, TAU } from '../../src/core/index.ts'

/** Recipe: no arm capabilities, so arm verbs need an explicit fallback. */
export function radio(o: { body?: string; screen?: string } = {}): Recipe {
  return {
    id: 'ext.radio@1', actor: 'radio', timingOffset: 0.03,
    capabilities: ['locomotion.biped', 'face.eyes', 'face.mouth', 'gaze', 'antenna'],
    proportions: {
      height: 1.12, pelvisHeight: 0.26, hipWidth: 0.11, hipDrop: 0.02, ankleHeight: 0.03, thighRatio: 0.5, stanceWidth: 0.12, footLength: 0.13,
      spine: 0.05, chest: 0.1, neck: 0.005, headPivot: 0.005, headCenter: 0.3, headRadius: 0.32,
      shoulderWidth: 0.2, shoulderHeight: 0.2, upperArm: 0.2, forearm: 0.2, gripDistance: 0.05, armSpread: 0.3, torsoDepth: 0.2,
    },
    style: { body: o.body ?? '#d9573b', screen: o.screen ?? '#203a38' },
  }
}

// Fallback for "wave" on an actor without hands: the antenna does the waving, the body sways.
export const antennaWave = defineVerb({
  id: 'ext.antennaWave@1', verb: 'antennaWave', requires: () => ['antenna'], envelope: { in: 0.15, out: 0.35 },
  face: c => ({ 'antenna.wave': 1, smile: 0.4, cheek: 0.3 }),
  body: c => ({ chestRoll: 0.06 * Math.sin(TAU * 1.0 * c.local), headPitch: -0.04 }),
  gaze: c => (typeof c.opts.gaze === 'string' ? c.opts.gaze : null),
})

// New gesture: hesitate, then point. Raise halfway, hover with a small tremble, pull back, then commit with overshoot.
export const hesitatePoint = defineVerb({
  id: 'ext.hesitatePoint@1', verb: 'hesitatePoint', requires: o => [`arm.${o.hand === 'left' ? 'left' : 'right'}`], fallbacks: ['antennaWave'],
  envelope: { in: 0.2, out: 0.35 }, priority: 26,
  arms: c => {
    const side = c.side, s = sideSign(side), sh = c.shoulder[side], rest = c.rest[side]
    if (!sh || !rest) return {}
    const w = c.target(String(c.opts.target ?? 'camera'))
    const dir = w ? norm(sub(c.toChest(w), sh)) : norm([s * 0.3, 0.2, 1])
    const commitAt = 0.45 * c.dur
    const half = add(sh, scale(norm(add(scale(dir, 0.6), [s * 0.2, -0.5, 0.2])), 0.62 * c.reach))
    const tremble = 0.012 * Math.sin(TAU * 7 * c.local) * (1 - ramp(c.local, commitAt - 0.1, commitAt))
    const pullBack = smoother((c.local - commitAt + 0.35) / 0.2) * (1 - smoother((c.local - commitAt) / 0.1))
    const hesitant = add(add(scale(rest.target, 1 - smoother(c.local / 0.35)), scale(half, smoother(c.local / 0.35))), [tremble, -0.04 * pullBack, -0.05 * pullBack])
    const commit = back((c.local - commitAt) / 0.3, 1.8)
    const pointT = add(sh, scale(dir, 0.92 * c.reach))
    const target: V3 = c.local < commitAt ? hesitant : add(scale(hesitant, 1 - commit), scale(pointT, commit))
    const point = smoother((c.local - commitAt) / 0.15)
    return { [side]: { target, pole: [s * 0.6, -1, -0.4], hand: handQuat(c.local < commitAt ? [s * 0.2, -0.3, 1] : dir, [-s, 0, 0], side), open: 0.5 * (1 - point) + 0.1 * point, point } }
  },
  face: c => { const commitAt = 0.45 * c.dur; const h = 1 - smoother((c.local - commitAt) / 0.2); return { browAngle: -0.45 * h, 'brow.L': 0.2 * h, 'brow.R': 0.35 * h, smile: -0.2 * h + 0.5 * (1 - h), 'mouth.open': 0.12 * h } },
  body: c => { const commitAt = 0.45 * c.dur; const h = 1 - smoother((c.local - commitAt) / 0.2); return { chestPitch: -0.03 * h + 0.05 * (1 - h), headRoll: 0.08 * h } },
  gaze: c => String(c.opts.target ?? 'camera'),
})


/** Pass in shot({ extensions: [radioExtension] }). */
export const radioExtension = defineExtension({ id: 'ext.radio@1', verbs: [antennaWave, hesitatePoint] })
