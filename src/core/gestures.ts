// Built-in acting vocabulary. Gestures speak in chest space and in units of the actor's own reach,
// so the same wave reads correctly on a short-armed grandpa and a long-limbed stickman.
import { type Q, type V3, PI, TAU, QI, qSlerp, add, attack, clamp, cross, norm, qFromBasis, ramp, reject, scale, settle, sub, smoother, len } from './math.ts'
import { EXPRESSIONS, resolveExpression } from './face.ts'
import type { ArmGoal, GestureCtx, VerbDef } from './registry.ts'
import type { Side } from './types.ts'
import { sideSign, sideWord } from './rig.ts'

export { handQuat } from './hand.ts'
import { handQuat } from './hand.ts'

/** Built-in verbs, exported by value (no registration side effects; safe under tree shaking). */
import { ACTING_VERBS } from './acting.ts'
import { motionFactors } from './personality.ts'
export const BUILTIN_VERBS: VerbDef[] = []
const registerVerb = (d: VerbDef) => { BUILTIN_VERBS.push(d) }

const armReq = (o: Readonly<Record<string, unknown>>) => [`arm.${o.hand === 'left' ? 'left' : 'right'}`]
const at = (c: GestureCtx, side: Side, v: V3): V3 => add(c.shoulder[side] ?? [0, 0, 0], scale(v, c.reach))

registerVerb({ id: 'mosio.idle@1', verb: 'idle', envelope: { in: 0.2, out: 0.2 } })
registerVerb({ id: 'mosio.hold@1', verb: 'hold', envelope: { in: 0.1, out: 0.1 } })

// Wave: weight shift, elbow leads, hand overshoots, wrist lags the forearm, fingers soft, then settle.
registerVerb({
  id: 'mosio.wave@1', verb: 'wave', requires: armReq, fallbacks: ['antennaWave'], envelope: { in: 0.15, out: 0.38 }, priority: 20,
  arms: c => {
    const side = c.side, s = sideSign(side)
    const pf = motionFactors(c.personality)
    const raise = attack((c.local * pf.tempo) / 0.42, 1.4 * pf.overshoot) // smooth start, overshoot on arrival
    const elbowLead = smoother(c.local / 0.22)
    const rest = c.prior[side] ?? c.rest[side]
    if (!rest || !c.shoulder[side]) return {}
    const amp = 0.17 * pf.amplitude * ramp(c.local, 0.3, 0.55)
    const ph = TAU * 2.0 * pf.tempo * Math.max(0, c.local - 0.3)
    // Keep the raised hand clear of a large head: lateral offset grows with head radius.
    const clear = Math.min(0.9, Math.max(0.42, (c.rig.dims.headRadius + 0.1 - Math.abs(c.shoulder[side]![0])) / c.reach))
    const up: V3 = [s * (clear + amp * Math.sin(ph)), 0.6 - 0.25 * (clear - 0.42) + 0.03 * Math.sin(ph * 2), 0.3]
    const target = add(scale(rest.target, 1 - raise), scale(at(c, side, up), raise))
    const pole: V3 = [s * (0.4 + 0.6 * elbowLead), -0.9 + 0.4 * elbowLead, -0.4]
    const tilt = 0.38 * Math.sin(ph - 0.9) * ramp(c.local, 0.3, 0.55) // wrist follows late
    const fingers: V3 = [Math.sin(tilt) + s * 0.12, Math.cos(tilt), 0.12]
    return { [side]: { target, pole, hand: handQuat(fingers, [0, 0.15, 1], side), open: 0.85 } as ArmGoal }
  },
  body: c => { const s = sideSign(c.side); const w = smoother(c.local / 0.3); return { pelvisX: -s * 0.012 * w, chestRoll: s * 0.05 * w, headRoll: s * 0.06 * w, headPitch: -0.03 * w } },
  gaze: c => (typeof c.opts.gaze === 'string' ? c.opts.gaze : null),
})

// Talk: conversational beats with both hands; mouth flap is a placeholder, not lip sync.
registerVerb({
  id: 'mosio.talk@1', verb: 'talk', envelope: { in: 0.25, out: 0.3 }, priority: 10,
  arms: c => {
    const out: Partial<Record<Side, ArmGoal>> = {}
    for (const side of ['L', 'R'] as const) {
      if (!c.shoulder[side]) continue
      const s = sideSign(side)
      const beat = Math.pow(0.5 + 0.5 * Math.cos(TAU * 0.95 * c.local + (side === 'L' ? 1.35 : 0)), 3)
      const v: V3 = [s * (0.18 + 0.08 * beat), -0.55 + 0.18 * beat, 0.5 + 0.08 * beat]
      out[side] = { target: at(c, side, v), pole: [s * 0.6, -1, -0.5], hand: handQuat([s * -0.2, 0.25, 1], [s * -0.3, 1, 0], side), open: 0.75 + 0.2 * beat }
    }
    return out
  },
  body: c => ({ headPitch: 0.06 * Math.pow(0.5 + 0.5 * Math.cos(TAU * 0.95 * c.local), 3) - 0.02, chestYaw: 0.05 * Math.sin(TAU * 0.6 * c.local) }),
  face: c => { const chat = Math.abs(Math.sin(TAU * 1.6 * c.local) * 0.65 + Math.sin(TAU * 0.95 * c.local) * 0.35); return { 'mouth.open': 0.15 + 0.45 * chat, smile: 0.3 } },
})

// Panic: both arms thrown up, head shakes, eyes dart.
registerVerb({
  id: 'mosio.panic@1', verb: 'panic', envelope: { in: 0.15, out: 0.3 }, priority: 15,
  arms: c => {
    const out: Partial<Record<Side, ArmGoal>> = {}
    for (const side of ['L', 'R'] as const) {
      if (!c.shoulder[side]) continue
      const s = sideSign(side)
      const fl = Math.sin(TAU * 2.4 * c.local + (side === 'L' ? 0 : 1.7))
      const clear = Math.min(0.9, Math.max(0.62, (c.rig.dims.headRadius + 0.1 - Math.abs(c.shoulder[side]![0])) / c.reach))
      const v: V3 = [s * (clear + 0.08 * fl), 0.48 - 0.3 * (clear - 0.62) + 0.1 * fl, 0.18]
      out[side] = { target: at(c, side, v), pole: [s, -0.2, -0.3], hand: handQuat([s * 0.35, 1, 0.1], [0, 0, 1], side), open: 1 }
    }
    return out
  },
  body: c => ({ headYaw: 0.28 * Math.tanh(2 * Math.sin(TAU * 0.5 * c.local)), pelvisY: 0.008 * Math.sin(TAU * 1.8 * c.local), chestPitch: -0.04 }),
  face: c => ({ ...EXPRESSIONS.surprise, 'eye.x': 0.6 * Math.tanh(5 * Math.sin(TAU * 0.5 * c.local + 0.5)), tear: 0.5 }),
  replacesBaseline: true,
})

// Point at a target id or world point.
registerVerb({
  id: 'mosio.point@1', verb: 'point', requires: armReq, envelope: { in: 0.3, out: 0.3 }, priority: 25,
  arms: c => {
    const side = c.side, s = sideSign(side)
    const id = String(c.opts.target ?? 'camera')
    const w = c.target(id)
    const sh = c.shoulder[side]
    if (!sh) return {}
    const dir = w ? norm(sub(c.toChest(w), sh)) : norm([s * 0.3, 0.2, 1])
    const fingers = dir
    return { [side]: { target: add(sh, scale(dir, 0.92 * c.reach)), pole: [s * 0.5, -1, -0.3], hand: handQuat(fingers, [-s, 0, 0], side), open: 0.1, point: 1 } }
  },
  gaze: c => String(c.opts.target ?? 'camera'),
})

/** Built-in emotion name for body/arm acting; an extension expression without a built-in counterpart → 'custom'
 * (face only plus a small lift), never the surprise flinch. */
const reactKind = (c: GestureCtx): string => { const b = resolveExpression(c.opts.emotion); return b ?? (c.expression(c.opts.emotion) ? 'custom' : 'surprise') }

// React: gaze and pupils lead, brows follow, the body recoils last, then settles.
registerVerb({
  id: 'mosio.react@1', verb: 'react', envelope: { in: 0.02, out: 0.4 }, priority: 12, replacesBaseline: true,
  face: c => {
    const e = resolveExpression(c.opts.emotion) ?? 'surprise'
    const k = typeof c.opts.weight === 'number' ? c.opts.weight : 1
    const lead = smoother(c.local / 0.08), mid = smoother((c.local - 0.04) / 0.12), late = smoother((c.local - 0.1) / 0.2)
    const src = c.expression(c.opts.emotion) ?? EXPRESSIONS[e]
    const out: Record<string, number> = {}
    for (const [ch, v] of Object.entries(src)) {
      const stage = ch === 'pupil' || ch.startsWith('eye') || ch.startsWith('lid') ? lead : ch.startsWith('brow') ? mid : late
      out[ch] = v * stage * k
    }
    if (e === 'joy' || e === 'laugh') out['mouth.open'] = (out['mouth.open'] ?? 0) * (0.75 + 0.25 * Math.abs(Math.sin(TAU * 2.3 * c.local)))
    return out
  },
  body: c => {
    const e = reactKind(c)
    const k = typeof c.opts.weight === 'number' ? c.opts.weight : 1
    if (e === 'custom') { const b = smoother(c.local / 0.3); return { headPitch: -0.05 * b * k, chestPitch: -0.03 * b * k } }
    if (e === 'surprise') { const r = settle(Math.max(0, c.local - 0.08), 1.4, 5) ; const hit = Math.exp(-4 * Math.max(0, c.local - 0.1)) * smoother((c.local - 0.06) / 0.1); return { chestPitch: -0.16 * hit * k - 0.05 * r * k, spinePitch: -0.04 * k * r, headPitch: -0.12 * hit * k - 0.03 * k, pelvisY: 0.01 * hit * k } }
    if (e === 'joy' || e === 'laugh') { const b = Math.abs(Math.sin(TAU * 2.2 * c.local)); return { pelvisY: 0.012 * b * k, chestPitch: -0.05 * k - 0.03 * b * k, headPitch: -0.1 * k, headRoll: 0.05 * Math.sin(TAU * 1.1 * c.local) * k } }
    if (e === 'sad') return { chestPitch: 0.12 * k, headPitch: 0.18 * k, spinePitch: 0.04 * k }
    if (e === 'angry') return { chestPitch: 0.05 * k, headPitch: 0.06 * k, pelvisY: -0.005 * k }
    return {}
  },
  arms: c => {
    const e = reactKind(c)
    const out: Partial<Record<Side, ArmGoal>> = {}
    for (const side of ['L', 'R'] as const) {
      const rest = c.prior[side] ?? c.rest[side]
      if (!rest || !c.shoulder[side]) continue
      const s = sideSign(side)
      if (e === 'surprise') {
        const lift = smoother((c.local - 0.08) / 0.3)
        const v: V3 = [s * 0.42, -0.42 + 0.0 * lift, 0.32]
        out[side] = { target: add(scale(rest.target, 1 - lift), scale(at(c, side, v), lift)), pole: add(scale(rest.pole, 1 - lift), scale([s * 0.8, -1, -0.4], lift)), hand: qSlerp(rest.hand ?? QI, handQuat([s * 0.25, 1, 0.3], [0, 0, 1], side), lift), open: 1 }
      } else if (e === 'joy' || e === 'laugh') {
        const open = smoother((c.local - 0.12) / 0.3)
        const v: V3 = [s * 0.62, -0.22 + 0.04 * Math.sin(TAU * 2.2 * c.local), 0.28]
        out[side] = { target: add(scale(rest.target, 1 - open), scale(at(c, side, v), open)), pole: add(scale(rest.pole, 1 - open), scale([s, -1, -0.3], open)), hand: qSlerp(rest.hand ?? QI, handQuat([s * 0.6, 0.6, 0.3], [0, 0.4, 1], side), open), open: 1 }
      }
    }
    return out
  },
})

// Express: sustained facial expression without body acting.
registerVerb({
  id: 'mosio.express@1', verb: 'express', envelope: { in: 0.2, out: 0.25 }, replacesBaseline: true,
  face: c => c.expression(c.opts.emotion) ?? EXPRESSIONS.neutral,
})

// Core verbs: the compiler/sampler implements them directly.
for (const verb of ['walkTo', 'runTo', 'enter', 'exit', 'march', 'turn', 'turnTo', 'sit', 'stand', 'lookAt', 'reach', 'grip', 'lift', 'lower', 'release', 'carry', 'place', 'take']) {
  registerVerb({
    id: `mosio.${verb}@1`, verb, core: true,
    requires: o => verb === 'grip' ? [`grip.${o.hand === 'left' ? 'left' : 'right'}`]
      : verb === 'reach' || verb === 'release' ? [`arm.${o.hand === 'left' ? 'left' : 'right'}`]
      : verb === 'march' || verb === 'sit' || verb === 'stand' ? ['locomotion.biped'] : verb === 'lookAt' ? ['gaze'] : [],
  })
}


BUILTIN_VERBS.push(...ACTING_VERBS)
