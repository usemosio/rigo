// Cartoon acting: a performance layer on top of the motion systems (handling or basic path).
//
// Procedural motion is physically plausible but reads stiff in an animated video: characters stand still between
// scripted actions, every move eases at the same human pace, faces change little. Cartoon acting works differently:
// a new pose on (almost) every phrase, pose-to-pose timing (anticipation → a fast move → overshoot → a hold that keeps
// moving), accents on stressed words, squash and stretch, big brows. This layer adds exactly that, as a pure function
// of time: it overrides the upper body's local rotations (legs, feet and contacts stay with the motion system),
// recomputes forward kinematics, and adds face, hand and squash channels.
import type { Pose, Rig } from '../core/types.ts'
import type { Anchor } from '../core/math.ts'
import { type Q, type V3, QI, clamp, qMul, qNorm, qSlerp, qX, qY, qZ, smoother } from '../core/math.ts'
import { socketPoint, worldJoints } from '../core/rig.ts'
import { handShape, handPoseToChannels, type HandShapeName } from '../core/handmodel.ts'
import { mixHand } from '../core/grasp.ts'

/** Arm: abduction (out to the side), flexion (forward/up), elbow bend, upper-arm twist (radians; + = outward,
 *  i.e. external rotation, for both sides: the code mirrors it). */
type Arm = { readonly abd: number; readonly flex: number; readonly elbow: number; readonly twist?: number; readonly hand?: HandShapeName }
export type ActingPose = {
  readonly L: Arm; readonly R: Arm
  /** Spine and chest lean forward (+) / back (−), side tilt (+ towards the actor's left), turn. */
  readonly lean?: number; readonly tilt?: number; readonly turn?: number
  /** Head nod down (+), tilt (+ towards the actor's left), turn (+ towards the actor's left). */
  readonly nod?: number; readonly headTilt?: number; readonly headTurn?: number
  /** Face channels added on top (brow.L, brow.R, browAngle, smile, eye.y, lid.L, lid.R, mouth.open…). */
  readonly face?: Readonly<Record<string, number>>
  /** Body stretch (+) / squash (−) held in the pose. */
  readonly stretch?: number
}

const relaxed: Arm = { abd: 0.13, flex: 0.12, elbow: 0.32 }
/** The pose library. Names are the vocabulary of `acting` cues. */
export const ACTING_POSES = {
  idle: { L: relaxed, R: relaxed },
  present: { L: relaxed, R: { abd: 0.5, flex: 0.85, elbow: 0.7, twist: 0.7, hand: 'open' }, headTilt: -0.16, turn: -0.15, lean: 0.04, face: { 'brow.L': 0.45, 'brow.R': 0.45, smile: 0.4 } },
  presentBoth: { L: { abd: 0.55, flex: 0.7, elbow: 0.65, twist: 0.7, hand: 'open' }, R: { abd: 0.55, flex: 0.7, elbow: 0.65, twist: 0.7, hand: 'open' }, lean: -0.06, nod: -0.06, face: { 'brow.L': 0.55, 'brow.R': 0.55, smile: 0.5 }, stretch: 0.03 },
  idea: { L: relaxed, R: { abd: 0.62, flex: 2.35, elbow: 0.6, hand: 'point' }, nod: -0.2, headTilt: 0.12, face: { 'brow.L': 0.9, 'brow.R': 0.9, smile: 0.65, 'eye.y': 0.4 }, stretch: 0.06 },
  shrug: { L: { abd: 0.6, flex: 0.25, elbow: 1.45, twist: 1.0, hand: 'open' }, R: { abd: 0.6, flex: 0.25, elbow: 1.45, twist: 1.0, hand: 'open' }, headTilt: 0.26, lean: -0.05, face: { 'brow.L': 0.8, 'brow.R': 0.8, browAngle: -0.6, smile: -0.1 }, stretch: -0.03 },
  explain: { L: { abd: 0.32, flex: 0.9, elbow: 1.05, twist: 0.35, hand: 'open' }, R: { abd: 0.32, flex: 0.9, elbow: 1.05, twist: 0.35, hand: 'open' }, lean: 0.1, nod: 0.04, face: { 'brow.L': 0.3, 'brow.R': 0.3 } },
  emphasis: { L: relaxed, R: { abd: 0.3, flex: 1.1, elbow: 1.4, hand: 'fist' }, lean: 0.16, nod: 0.14, headTilt: -0.08, face: { 'brow.L': -0.3, 'brow.R': -0.3, browAngle: 0.4 }, stretch: -0.04 },
  think: { L: { abd: 0.22, flex: 0.6, elbow: 1.5, twist: -0.9 }, R: { abd: 0.12, flex: 1.25, elbow: 2.35, hand: 'point' }, headTilt: 0.24, headTurn: 0.12, lean: -0.03, face: { 'eye.y': 0.7, 'eye.x': 0.4, 'brow.L': 0.65, 'brow.R': -0.15, smile: -0.05 } },
  leanIn: { L: { abd: 0.25, flex: 0.55, elbow: 0.95, twist: 0.3, hand: 'open' }, R: { abd: 0.25, flex: 0.75, elbow: 1.1, twist: 0.2, hand: 'point' }, lean: 0.26, nod: 0.06, headTilt: -0.14, face: { 'brow.L': 0.15, 'brow.R': 0.6, smile: 0.3 } },
  surprise: { L: { abd: 0.95, flex: 0.55, elbow: 0.75, twist: 0.9, hand: 'spread' }, R: { abd: 0.95, flex: 0.55, elbow: 0.75, twist: 0.9, hand: 'spread' }, lean: -0.18, nod: -0.12, face: { 'brow.L': 1.1, 'brow.R': 1.1, 'mouth.open': 0.5, 'mouth.round': 0.55, pupil: -0.2 }, stretch: 0.08 },
  sleepy: { L: { abd: 0.05, flex: 0.05, elbow: 0.12 }, R: { abd: 0.05, flex: 0.05, elbow: 0.12 }, lean: 0.14, nod: 0.26, headTilt: 0.2, face: { 'lid.L': 0.8, 'lid.R': 0.8, 'brow.L': -0.2, 'brow.R': -0.2 }, stretch: -0.05 },
  proud: { L: { abd: 0.8, flex: -0.15, elbow: 1.95, twist: -1.35, hand: 'fist' }, R: { abd: 0.8, flex: -0.15, elbow: 1.95, twist: -1.35, hand: 'fist' }, lean: -0.1, nod: -0.14, face: { smile: 0.75, 'brow.L': 0.25, 'brow.R': 0.25 }, stretch: 0.05 },
  wave: { L: relaxed, R: { abd: 1.3, flex: 0.15, elbow: 1.5, twist: 1.45, hand: 'open' }, headTilt: -0.14, face: { smile: 0.8, 'brow.L': 0.45, 'brow.R': 0.45 }, stretch: 0.03 },
  count: { L: { abd: 0.3, flex: 0.9, elbow: 1.3, twist: 0.35, hand: 'open' }, R: { abd: 0.25, flex: 0.95, elbow: 1.35, twist: 0.2, hand: 'point' }, lean: 0.06, face: { 'brow.L': 0.35, 'brow.R': 0.35 } },
} satisfies Record<string, ActingPose>
export type ActingPoseName = keyof typeof ACTING_POSES

export type ActingCue = { readonly pose: ActingPoseName | ActingPose; readonly at: number; readonly hold?: number }
export type ActingOptions = {
  readonly style: 'cartoon'
  /** Explicit poses (seconds). With speech and auto (default true), phrases get poses automatically too. */
  readonly cues?: readonly ActingCue[]
  readonly auto?: boolean
  /** 0–1.5: how big and how fast (default 1). */
  readonly energy?: number
}

type Line = { readonly start: number; readonly end?: number; readonly text?: string }
const NAMES = Object.keys(ACTING_POSES) as ActingPoseName[]
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }

// Keywords (Indonesian and English) → poses. Anything else cycles through the talking poses.
const KEYWORDS: [RegExp, ActingPoseName][] = [
  [/\b(ide|idea|genius|jenius|pintar|smart|tahu|know|ingat|remember)\b/i, 'idea'],
  [/\b(tidur|sleep|ngantuk|mengantuk|tired|capek|lelah)\b/i, 'sleepy'],
  [/\b(aneh|weird|ternyata|wow|lho|kaget|tiba|suddenly|bang|brak)\b/i, 'surprise'],
  [/\b(kenapa|why|mungkin|maybe|bagaimana|how|apa|what)\b/i, 'think'],
  [/\b(rahasia|secret|diam|psst|sebenarnya|actually)\b/i, 'leanIn'],
  [/\b(pertama|first|kedua|second|satu|dua|tiga|one|two|three)\b/i, 'count'],
  [/\b(halo|hai|hello|hi|selamat|pagi)\b/i, 'wave'],
  [/\b(harus|must|penting|important|jangan|never|always|selalu)\b/i, 'emphasis'],
]
const TALK: ActingPoseName[] = ['explain', 'present', 'presentBoth', 'emphasis', 'count', 'present', 'explain']

/** Turn speech lines into pose cues: one pose per phrase (punctuation, or every few words), keyword-aware. */
export function cuesFromSpeech(lines: readonly Line[], seed = 1): ActingCue[] {
  const out: ActingCue[] = []
  let prev: ActingPoseName = 'idle', k = hash(`acting:${seed}`)
  for (const [li, l] of lines.entries()) {
    if (!l.text) continue
    const end = l.end ?? l.start + 0.068 * l.text.length, nextStart = lines[li + 1]?.start ?? Infinity
    const words = l.text.split(/\s+/).filter(Boolean), total = l.text.length || 1
    let at = 0, phrase: string[] = [], phraseStart = 0
    const flush = (i: number, last: boolean) => {
      const text = phrase.join(' ')
      let pose: ActingPoseName | undefined = KEYWORDS.find(([re]) => re.test(text))?.[1]
      if (!pose && text.includes('?')) pose = 'shrug'
      if (!pose && text.includes('!')) pose = 'emphasis'
      if (!pose || pose === prev) { do { k = Math.imul(k ^ (k >>> 15), 2246822507) >>> 0; pose = TALK[k % TALK.length] } while (pose === prev) }
      out.push({ pose, at: l.start + (end - l.start) * (phraseStart / total) - 0.12 })
      prev = pose; phrase = []; phraseStart = at; void i; void last
    }
    for (const [i, w] of words.entries()) {
      phrase.push(w); at += w.length + 1
      if (/[,.!?;:]$/.test(w) || phrase.length >= 5 || i === words.length - 1) flush(i, i === words.length - 1)
    }
    if (nextStart - end > 1.2) { out.push({ pose: 'idle', at: end + 0.35 }); prev = 'idle' }
  }
  return out
}

/** Stressed words: the longest word of each phrase, at its start time (seconds). */
function accentsFromSpeech(lines: readonly Line[]): number[] {
  const out: number[] = []
  for (const l of lines) {
    if (!l.text) continue
    const end = l.end ?? l.start + 0.068 * l.text.length, total = l.text.length || 1
    let at = 0, best = { len: 0, t: l.start }, n = 0
    for (const w of l.text.split(/\s+/)) {
      const clean = w.replace(/[^\p{L}\p{N}]/gu, '')
      if (clean.length > best.len) best = { len: clean.length, t: l.start + (end - l.start) * (at / total) }
      at += w.length + 1; n++
      if (/[,.!?;:]$/.test(w) || n >= 5) { out.push(best.t); best = { len: 0, t: 0 }; n = 0 }
    }
    if (best.len) out.push(best.t)
  }
  return out
}

/**
 * The pose-to-pose weight from the previous pose to a cue's pose, seconds after the cue (negative: before it).
 * Anticipation (a small move the other way), a fast move with overshoot, then settling.
 */
function transition(dt: number, energy: number): number {
  const antic = 0.1 / Math.max(0.5, energy), move = 0.2 / Math.max(0.5, energy)
  if (dt < -antic) return 0
  if (dt < 0) return -0.14 * energy * Math.sin(Math.PI * (dt + antic) / antic) * 0.5
  const u = dt / move
  if (u < 1) { const t = u - 1; return t * t * ((2.2 + 1) * t + 2.2) + 1 } // ease-out-back: overshoots ~10 %
  // Settle: a decaying wobble around the pose.
  const s = dt - move
  return 1 + 0.06 * energy * Math.exp(-7 * s) * Math.sin(2 * Math.PI * 2.4 * s)
}

const armQ = (side: 'L' | 'R', a: Arm): { shoulder: Q; elbow: Q } => {
  const s = side === 'L' ? 1 : -1
  // Flex forward (−X rotation lifts the arm towards +Z), then abduct (Z), then twist the upper arm about its length.
  const shoulder = qNorm(qMul(qMul(qZ(s * a.abd), qX(-a.flex)), qY(s * (a.twist ?? 0))))
  return { shoulder, elbow: qX(-a.elbow) }
}
const mixArm = (a: Arm, b: Arm, w: number): Arm => ({ abd: a.abd + (b.abd - a.abd) * w, flex: a.flex + (b.flex - a.flex) * w, elbow: a.elbow + (b.elbow - a.elbow) * w, twist: (a.twist ?? 0) + ((b.twist ?? 0) - (a.twist ?? 0)) * w })
const num = (p: ActingPose, k: 'lean' | 'tilt' | 'turn' | 'nod' | 'headTilt' | 'headTurn' | 'stretch') => p[k] ?? 0

export type ActingFrame = { readonly pose: Pose; readonly world: Record<string, Anchor>; readonly sockets: Record<string, V3> }

/**
 * Build the acting layer for one character. `busy(side, t)` says when a hand belongs to a scripted action (the
 * layer then leaves that arm to the motion system). Returns a pure function that turns a frame into the acted frame.
 */
export function cartoonActing(rig: Rig, o: ActingOptions, lines: readonly Line[], seed: number, busy: (side: 'L' | 'R', t: number) => number) {
  const energy = clamp(o.energy ?? 1, 0, 1.5)
  const cues = [...(o.auto === false ? [] : cuesFromSpeech(lines, seed)), ...(o.cues ?? [])].sort((a, b) => a.at - b.at)
  const poseOf = (c: ActingCue | undefined): ActingPose => !c ? ACTING_POSES.idle : typeof c.pose === 'string' ? (ACTING_POSES[c.pose] ?? ACTING_POSES.idle) : c.pose
  const accents = accentsFromSpeech(lines)
  const ph = (hash(`sway:${seed}`) % 1000) / 1000 * 6.283
  const sideArms = rig.joints.some(j => j.id === 'shoulder.L')
  return (t: number, pose: Pose, face: Record<string, number>): ActingFrame => {
    // Which cue are we in, and how far from the previous pose?
    let i = -1; while (i + 1 < cues.length && cues[i + 1].at - 0.1 <= t) i++
    const cur = poseOf(cues[i]), prev = poseOf(cues[i - 1]), w = i >= 0 ? transition(t - cues[i].at, energy) : 1
    const next = cues[i + 1], wn = next ? transition(t - next.at, energy) : 0
    // Before the next cue starts we are already anticipating it (wn < 0): blend the anticipation into the hold.
    const from = wn < 0 ? cur : prev, to = wn < 0 ? poseOf(next) : cur, ww = wn < 0 ? wn : w
    const P = (k: 'lean' | 'tilt' | 'turn' | 'nod' | 'headTilt' | 'headTurn' | 'stretch') => num(from, k) + (num(to, k) - num(from, k)) * ww
    // Moving hold: never perfectly still.
    const sway = 0.035 * energy * Math.sin(1.3 * t + ph), breath = Math.sin(2.1 * t + ph * 0.7)
    // Accents on stressed words: a quick nod and a brow pop.
    let acc = 0; for (const a of accents) { const d = t - a; if (d > -0.05 && d < 0.6) acc += Math.exp(-9 * Math.max(0, d)) * Math.sin(Math.PI * clamp((d + 0.05) / 0.25)) }
    const local: Record<string, Anchor> = { ...pose.local }
    const add = (id: string, q: Q) => { const b = local[id]; if (b) local[id] = { p: b.p, q: qNorm(qMul(b.q, q)) } }
    add('spine', qMul(qMul(qX(P('lean') * 0.6 + 0.012 * breath), qZ(P('tilt') * 0.5 + sway * 0.4)), qY(P('turn') * 0.5)))
    add('chest', qMul(qMul(qX(P('lean') * 0.4 + 0.008 * breath), qZ(P('tilt') * 0.5)), qY(P('turn') * 0.5 + sway * 0.3)))
    add('neck', qX(0.08 * energy * acc))
    add('head', qMul(qMul(qX(P('nod') + 0.06 * energy * acc), qZ(P('headTilt') + sway * 0.8)), qY(P('headTurn'))))
    if (sideArms) for (const side of ['L', 'R'] as const) {
      const b = clamp(busy(side, t)); if (b >= 1) continue
      const arm = mixArm(from[side], to[side], ww)
      // Hands keep a little life in the hold.
      const life = { ...arm, flex: arm.flex + 0.05 * energy * Math.sin(1.7 * t + (side === 'L' ? 0 : 2) + ph), elbow: arm.elbow + 0.06 * energy * Math.sin(1.9 * t + (side === 'L' ? 1 : 3) + ph) }
      const q = armQ(side, life), k = 1 - b
      for (const [id, target] of [[`shoulder.${side}`, q.shoulder], [`elbow.${side}`, q.elbow]] as const) { const base = local[id]; if (base) local[id] = { p: base.p, q: qSlerp(base.q, target, k) } }
      // Fingers: the pose's hand shape (articulated hands); open/point channels for simpler hands.
      const hs = (ww > 0.5 ? to : from)[side].hand
      if (hs) {
        const hp = mixHand(handShape(side, 'relaxed', t), handShape(side, hs, t), k * clamp(Math.abs(ww) * 1.4))
        handPoseToChannels(side, hp, face)
        face[`hand.${side}.open`] = hs === 'fist' ? 0 : hs === 'point' ? 0.2 : 1
        face[`hand.${side}.point`] = hs === 'point' ? 1 : 0
      }
    }
    // Face: the pose's channels on top of expressions and lip-sync; brow pops on accents.
    for (const src of [from.face, to.face]) void src
    const fa = from.face ?? {}, fb = to.face ?? {}
    for (const key of new Set([...Object.keys(fa), ...Object.keys(fb)])) face[key] = (face[key] ?? 0) + ((fa as Record<string, number>)[key] ?? 0) * (1 - ww) + ((fb as Record<string, number>)[key] ?? 0) * ww
    face['brow.L'] = (face['brow.L'] ?? 0) + 0.35 * energy * acc; face['brow.R'] = (face['brow.R'] ?? 0) + 0.35 * energy * acc
    // Squash and stretch: stretch while moving into a pose, squash on landing, plus the pose's own.
    const moving = i >= 0 ? Math.max(0, Math.min(1, (t - cues[i].at) / 0.2)) : 1
    face['body.stretch'] = P('stretch') + 0.05 * energy * Math.sin(Math.PI * moving) * (moving < 1 ? 1 : 0) - 0.03 * energy * acc + 0.006 * breath
    const out: Pose = { ...pose, local }
    const world = worldJoints(rig, out)
    const sockets: Record<string, V3> = {}
    for (const k of Object.keys(rig.sockets)) { const p = socketPoint(rig, world, k); if (p) sockets[k] = p }
    return { pose: { ...out, face }, world, sockets }
  }
}

export const ACTING_POSE_NAMES = NAMES
void QI; void smoother
