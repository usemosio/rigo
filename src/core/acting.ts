// Acting verbs built from a few shared primitives (timing curves, head gestures, arm poses, personality factors).
// No per-character branches: proportions come from the rig, energy and size from the personality.
import { type V3, PI, TAU, QI, qSlerp, add, attack as attackCurve, clamp, lerp, norm, ramp, scale, settle, smoother, sub } from './math.ts'
import { EXPRESSIONS, resolveExpression } from './face.ts'
import { handQuat } from './hand.ts'
import { motionFactors } from './personality.ts'
import { sideSign } from './rig.ts'
import { hash32, rand01 } from './score.ts'
import type { ArmGoal, GestureCtx, VerbDef } from './registry.ts'
import type { Side } from './types.ts'

// ---------- primitives ----------
/** Anticipation → action → overshoot → settle, as a 0..1 progress curve over local time. */
export function actionCurve(local: number, o: { antic?: number; attack?: number; overshoot?: number } = {}): number {
  const antic = o.antic ?? 0.12, attack = o.attack ?? 0.25
  if (local < antic) return -0.08 * Math.sin((PI * local) / antic) // small wind-up the other way
  // Attack from rest with zero initial speed, then a soft overshoot that settles (easeOutBack started at ~4.7× the
  // mean speed: most of the travel happened in the first frame, a visible snap at 24 fps).
  return attackCurve((local - antic) / attack, o.overshoot ?? 1)
}
/** Damped oscillation for nods and head shakes: count cycles over `dur`, decaying. */
export const damped = (local: number, dur: number, count: number) => Math.sin((TAU * count * local) / dur) * Math.exp((-2.2 * local) / dur)
const F = (c: GestureCtx) => motionFactors(c.personality)
const at = (c: GestureCtx, side: Side, v: V3): V3 => add(c.shoulder[side] ?? [0, 0, 0], scale(v, c.reach))
const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d)

export const ACTING_VERBS: VerbDef[] = []
const def = (d: VerbDef) => { ACTING_VERBS.push(d); return d }

def({
  id: 'rigo.nod@1', verb: 'nod', envelope: { in: 0.08, out: 0.2 }, parts: ['head', 'body', 'gaze'],
  body: c => { const f = F(c); const k = num(c.opts.count, 2), a = num(c.opts.amount, 0.22) * f.amplitude; return { headPitch: a * Math.max(0, damped(c.local * f.tempo, c.dur, k)) + 0.04 * a, chestPitch: 0.02 * a } },
  gaze: c => (typeof c.opts.target === 'string' ? c.opts.target : null),
})
def({
  id: 'rigo.shakeHead@1', verb: 'shakeHead', envelope: { in: 0.08, out: 0.25 }, parts: ['head', 'body', 'face'],
  body: c => { const f = F(c); return { headYaw: num(c.opts.amount, 0.32) * f.amplitude * damped(c.local * f.tempo, c.dur, num(c.opts.count, 2.5)), headPitch: 0.04 } },
  face: c => ({ browAngle: -0.25 * num(c.opts.weight, 1), smile: -0.3 * num(c.opts.weight, 1) }),
})
// Glance: eyes lead, the head follows partly, then both return — a short gaze source with a fast envelope.
def({ id: 'rigo.glanceAt@1', verb: 'glanceAt', envelope: { in: 0.1, out: 0.22 }, parts: ['gaze', 'head'], gaze: c => String(c.opts.target ?? 'camera') })
def({
  id: 'rigo.lean@1', verb: 'lean', envelope: { in: 0.35, out: 0.4 }, parts: ['body', 'head'],
  body: c => {
    const a = num(c.opts.amount, 0.18), d = c.opts.direction ?? 'forward'
    const v = Array.isArray(d) ? (d as number[]) : d === 'back' ? [0, -1] : d === 'left' ? [1, 0] : d === 'right' ? [-1, 0] : [0, 1]
    return { spinePitch: 0.4 * a * v[1], chestPitch: 0.6 * a * v[1], spineRoll: -0.4 * a * v[0], chestRoll: -0.6 * a * v[0], headPitch: -0.3 * a * v[1] }
  },
})
def({
  id: 'rigo.listen@1', verb: 'listen', envelope: { in: 0.4, out: 0.4 }, parts: ['head', 'gaze', 'face', 'body'],
  body: c => { const k = Math.floor(c.local / 1.7); const nodNow = rand01(c.seed, `${c.actor}/listen`, k) < 0.5; const u = c.local - k * 1.7; return { headRoll: 0.1, headPitch: nodNow ? 0.12 * Math.max(0, damped(u, 1.7, 1.5)) : 0, chestPitch: 0.03 } },
  face: () => ({ 'brow.L': 0.15, 'brow.R': 0.25, smile: 0.2 }),
  gaze: c => (typeof c.opts.target === 'string' ? c.opts.target : 'camera'),
})

// Speak: timed visemes drive the mouth when given (lip sync from speech timing); otherwise a procedural
// syllable rhythm that is explicitly NOT lip sync (the compiler reports PROCEDURAL_MOUTH).
const VISEMES: Record<string, { open: number; round: number; wide: number }> = {
  rest: { open: 0, round: 0, wide: 0 }, A: { open: 0.85, round: 0, wide: 0.2 }, E: { open: 0.45, round: 0, wide: 0.6 }, I: { open: 0.25, round: 0, wide: 0.8 },
  O: { open: 0.6, round: 0.8, wide: 0 }, U: { open: 0.3, round: 1, wide: 0 }, M: { open: 0, round: 0, wide: 0.1 }, F: { open: 0.12, round: 0, wide: 0.3 }, L: { open: 0.35, round: 0, wide: 0.3 },
}
export type Viseme = { readonly t: number; readonly v: keyof typeof VISEMES | (string & {}) }
function mouthAt(c: GestureCtx): { open: number; round: number; wide: number } {
  const vis = c.opts.visemes as Viseme[] | undefined
  if (vis?.length) {
    // Exact speech time (no personality offset): visemes come from audio timing.
    const lt = c.t - c.start
    let i = -1; for (let k = 0; k < vis.length; k++) if (vis[k].t <= lt) i = k
    const a = VISEMES[vis[Math.max(0, i)]?.v] ?? VISEMES.rest, b = VISEMES[vis[Math.min(vis.length - 1, i + 1)]?.v] ?? VISEMES.rest
    if (i < 0) return { open: 0, round: 0, wide: 0 }
    // Hold each shape, then co-articulate into the next one just before its time.
    const t0 = vis[i].t, t1 = vis[i + 1]?.t ?? Infinity, bl = Math.min(0.09, 0.5 * (t1 - t0))
    const u = i + 1 < vis.length ? smoother((lt - (t1 - bl)) / bl) : 0
    return { open: lerp(a.open, b.open, u), round: lerp(a.round, b.round, u), wide: lerp(a.wide, b.wide, u) }
  }
  const seed = hash32(String(c.opts.text ?? c.actor)), rate = 4.2 * F(c).tempo
  const k = Math.floor(c.local * rate), u = c.local * rate - k
  const pause = rand01(seed, 'pause', Math.floor(k / 5)) < 0.18
  const amp = pause ? 0 : 0.35 + 0.6 * rand01(seed, 'syl', k)
  return { open: amp * Math.sin(PI * u) ** 0.8, round: rand01(seed, 'round', k) < 0.25 ? 0.6 * Math.sin(PI * u) : 0, wide: 0.2 }
}
def({
  id: 'rigo.speak@1', verb: 'speak', envelope: { in: 0.15, out: 0.25 }, priority: 8,
  validate: o => (Array.isArray(o.visemes) && (o.visemes as unknown[]).length ? [] : [{ code: 'PROCEDURAL_MOUTH', severity: 'info' as const, suggestion: 'speak has no timed visemes; the mouth uses a procedural rhythm (not lip sync). Pass visemes: [{ t, v }] from your speech timing.' }]),
  face: c => { const m = mouthAt(c); return { 'mouth.open': m.open * 0.8, 'mouth.round': m.round, smile: 0.25 + 0.3 * m.wide, 'brow.L': 0.1 * Math.sin(c.local * 2.1), 'brow.R': 0.1 * Math.sin(c.local * 2.1 + 0.5) } },
  arms: c => {
    if (c.opts.gestures === false) return {}
    const f = F(c), out: Partial<Record<Side, ArmGoal>> = {}
    const side: Side = c.opts.hand === 'left' ? 'L' : 'R', s = sideSign(side)
    if (!c.shoulder[side]) return out
    const beat = Math.pow(0.5 + 0.5 * Math.cos(TAU * 0.8 * f.tempo * c.local), 3) * f.amplitude
    out[side] = { target: at(c, side, [s * (0.2 + 0.06 * beat), -0.5 + 0.16 * beat, 0.5 + 0.06 * beat]), pole: [s * 0.6, -1, -0.5], hand: handQuat([s * -0.2, 0.25, 1], [s * -0.3, 1, 0], side), open: 0.7 + 0.25 * beat }
    return out
  },
  body: c => { const f = F(c); return { headPitch: 0.05 * f.amplitude * Math.pow(0.5 + 0.5 * Math.cos(TAU * 0.8 * f.tempo * c.local), 3) - 0.02, chestYaw: 0.04 * Math.sin(TAU * 0.5 * c.local) } },
  gaze: c => (typeof c.opts.to === 'string' ? c.opts.to : typeof c.opts.target === 'string' ? c.opts.target : null),
})

// Shrug: palms up and out, shoulders read through raised arms, head tilt, brows up.
def({
  id: 'rigo.shrug@1', verb: 'shrug', envelope: { in: 0.2, out: 0.35 }, priority: 14,
  arms: c => {
    const out: Partial<Record<Side, ArmGoal>> = {}, k = actionCurve(c.local, { antic: 0.08, attack: 0.22, overshoot: F(c).overshoot })
    for (const side of ['L', 'R'] as const) {
      const rest = c.prior[side] ?? c.rest[side]; if (!rest || !c.shoulder[side]) continue
      const s = sideSign(side), v: V3 = [s * 0.48, -0.5, 0.35]
      out[side] = { target: add(scale(rest.target, 1 - clamp(k)), scale(at(c, side, v), clamp(k))), pole: add(scale(rest.pole, 1 - clamp(k)), scale([s, -0.6, -0.3], clamp(k))), hand: qSlerp(rest.hand ?? QI, handQuat([s * 0.7, 0.1, 0.7], [0, 1, 0], side), clamp(k)), open: 1 }
    }
    return out
  },
  body: c => ({ headRoll: 0.12 * smoother(c.local / 0.3), chestPitch: -0.03, pelvisY: 0.01 * smoother(c.local / 0.3) }),
  face: () => ({ 'brow.L': 0.7, 'brow.R': 0.5, smile: -0.25, 'mouth.open': 0.05 }),
})

// Present: an open palm (or a held prop, via carry) offered toward a target.
def({
  id: 'rigo.present@1', verb: 'present', envelope: { in: 0.3, out: 0.35 }, priority: 22,
  requires: o => [`arm.${o.hand === 'left' ? 'left' : 'right'}`],
  arms: c => {
    const side = c.side, s = sideSign(side), sh = c.shoulder[side]; if (!sh) return {}
    const w = c.target(String(c.opts.target ?? 'camera')), dir = w ? norm(sub(c.toChest(w), sh)) : norm([s * 0.4, 0, 1])
    const k = clamp(actionCurve(c.local, { antic: 0.06, attack: 0.3, overshoot: F(c).overshoot }), 0, 1.15)
    const goal = add(sh, scale(norm(add(dir, [0, -0.35, 0])), 0.82 * c.reach))
    const rest = c.prior[side] ?? c.rest[side]!
    return { [side]: { target: add(scale(rest.target, 1 - Math.min(1, k)), scale(goal, Math.min(1, k))), pole: add(scale(rest.pole, 1 - Math.min(1, k)), scale([s * 0.7, -1, -0.4], Math.min(1, k))), hand: qSlerp(rest.hand ?? QI, handQuat(norm(add(dir, [0, 0.1, 0])), [0, 1, 0.2], side), Math.min(1, k)), open: 1 } }
  },
  gaze: c => String(c.opts.look ?? c.opts.target ?? 'camera'),
})

// Point at a target id with an accurate line from shoulder to target (alias of point with anticipation).
def({
  id: 'rigo.pointAt@1', verb: 'pointAt', envelope: { in: 0.2, out: 0.3 }, priority: 25,
  requires: o => [`arm.${o.hand === 'left' ? 'left' : 'right'}`],
  arms: c => {
    const side = c.side, s = sideSign(side), sh = c.shoulder[side]; if (!sh) return {}
    const w = c.target(String(c.opts.target ?? 'camera')), dir = w ? norm(sub(c.toChest(w), sh)) : norm([s * 0.3, 0.2, 1])
    const k = clamp(actionCurve(c.local, { antic: 0.1, attack: 0.25, overshoot: F(c).overshoot }), -0.1, 1.1)
    const rest = c.prior[side] ?? c.rest[side]!, goal = add(sh, scale(dir, 0.94 * c.reach))
    return { [side]: { target: add(scale(rest.target, 1 - k), scale(goal, k)), pole: add(scale(rest.pole, 1 - k), scale([s * 0.5, -1, -0.3], k)), hand: qSlerp(rest.hand ?? QI, handQuat(dir, [-s, 0, 0], side), k), open: 0.08, point: 1 } }
  },
  body: c => ({ chestYaw: 0.08 * smoother(c.local / 0.3) * (c.side === 'R' ? 1 : -1) }),
  gaze: c => String(c.opts.target ?? 'camera'),
})

// Custom keyframes: { keys: [{ at: 0..1, body?: {...}, face?: {...}, arms?: { L?|R?: { target: [x,y,z] (reach units, shoulder-relative), pole?, open? } } }] }
type Key = { at: number; body?: Record<string, number>; face?: Record<string, number>; arms?: Partial<Record<Side, { target: V3; pole?: V3; open?: number }>> }
const keyed = <T,>(c: GestureCtx, pick: (k: Key) => T | undefined, mix: (a: T, b: T, u: number) => T): T | undefined => {
  const keys = ((c.opts.keys as Key[]) ?? []).filter(k => pick(k) !== undefined).sort((a, b) => a.at - b.at)
  if (!keys.length) return undefined
  const u = c.u
  if (u <= keys[0].at) return pick(keys[0])
  for (let i = 0; i < keys.length - 1; i++) if (u <= keys[i + 1].at) return mix(pick(keys[i])!, pick(keys[i + 1])!, smoother((u - keys[i].at) / Math.max(1e-6, keys[i + 1].at - keys[i].at)))
  return pick(keys[keys.length - 1])
}
const mixRec = (a: Record<string, number>, b: Record<string, number>, u: number) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map(k => [k, lerp(a[k] ?? 0, b[k] ?? 0, u)]))
def({
  id: 'rigo.pose@1', verb: 'pose', envelope: { in: 0.25, out: 0.3 }, priority: 18,
  body: c => keyed(c, k => k.body, mixRec) ?? {},
  face: c => keyed(c, k => k.face, mixRec) ?? {},
  arms: c => {
    const out: Partial<Record<Side, ArmGoal>> = {}
    for (const side of ['L', 'R'] as const) {
      const a = keyed(c, k => k.arms?.[side], (x, y, u) => ({ target: [lerp(x.target[0], y.target[0], u), lerp(x.target[1], y.target[1], u), lerp(x.target[2], y.target[2], u)] as V3, pole: x.pole, open: lerp(x.open ?? 0.6, y.open ?? 0.6, u) }))
      if (a && c.shoulder[side]) out[side] = { target: at(c, side, a.target), pole: a.pole ?? [sideSign(side) * 0.5, -1, -0.4], open: a.open ?? 0.6 }
    }
    return out
  },
})

// Celebrate / react variants are covered by react; think: hand to chin, eyes up.
def({
  id: 'rigo.think@1', verb: 'think', envelope: { in: 0.35, out: 0.35 }, priority: 16,
  arms: c => { const side = c.side, s = sideSign(side), sh = c.shoulder[side]; if (!sh) return {}; const chin = c.toChest(c.target('__chin') ?? [0, 0, 0]); void chin; return { [side]: { target: at(c, side, [-s * 0.32, 0.3, 0.42]), pole: [s * 0.4, -1, 0.2], hand: handQuat([-s * 0.4, 1, 0.3], [0, 0, -1], side), open: 0.3 } } },
  face: c => ({ 'eye.y': 0.5, 'eye.x': 0.3 * Math.sin(c.local * 0.8), 'brow.L': 0.3, 'brow.R': -0.1, smile: -0.1 }),
  body: () => ({ headRoll: -0.08, headPitch: -0.05 }),
})

export const _keep = { settle, ramp, EXPRESSIONS, resolveExpression }
