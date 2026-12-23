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
import { trunkDistance } from '../core/handling.ts'
import { qConj, qRotate } from '../core/math.ts'
import {validateDirection,type Direction} from './screen.ts'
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
const device:Arm={abd:.84,flex:.35,elbow:1.38,twist:1.12,hand:'fist'}
export const ACTING_POSES = {
  checkPhone:{R:device,L:relaxed,nod:.08},
  phoneRecoil:{R:device,L:{abd:1.08,flex:.43,elbow:1.42,twist:1,hand:'open'},lean:-.19,headTilt:-.15,stretch:.03},
  phoneShrug:{R:device,L:{abd:.83,flex:.49,elbow:1,twist:1,hand:'open'},lean:.11,headTilt:.18},
  revealLeft:{R:relaxed,L:{abd:1.15,flex:.27,elbow:.86,twist:1.1,hand:'open'},headTilt:-.09},
  inviteLeft:{R:{abd:.4,flex:.46,elbow:.83,hand:'open'},L:{abd:.91,flex:.36,elbow:.56,twist:.87,hand:'open'},lean:.1,headTilt:.09},
  idle: { L: relaxed, R: relaxed },
  present: { L: relaxed, R: { abd: 0.5, flex: 0.85, elbow: 0.7, twist: 0.7, hand: 'open' }, headTilt: -0.16, turn: -0.15, lean: 0.04, face: { 'brow.L': 0.45, 'brow.R': 0.45, smile: 0.4 } },
  presentBoth: { L: { abd: 0.55, flex: 0.7, elbow: 0.65, twist: 0.7, hand: 'open' }, R: { abd: 0.55, flex: 0.7, elbow: 0.65, twist: 0.7, hand: 'open' }, lean: -0.06, nod: -0.06, face: { 'brow.L': 0.55, 'brow.R': 0.55, smile: 0.5 }, stretch: 0.03 },
  idea: { L: relaxed, R: { abd: 0.95, flex: 2.0, elbow: 0.85, twist: 0.2, hand: 'point' }, nod: -0.2, headTilt: 0.12, face: { 'brow.L': 0.9, 'brow.R': 0.9, smile: 0.65, 'eye.y': 0.4 }, stretch: 0.06 },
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

/** A pose at a time (seconds): a library name, a name from `poses`, or a pose object. `hold`: back to idle after it. */
export type ActingCue = { readonly pose: string | ActingPose; readonly at: number; readonly hold?: number }
export type Reaction = { readonly kind: 'doubleTake' | 'cameraReturn'; readonly at: number; readonly duration: number; readonly side: 'L' | 'R' }
export type ActingOptions = {
  /** A second look toward the actor's left (+X when facing camera) or right. */
  readonly reactions?: readonly Reaction[]
  readonly style: 'cartoon'
  readonly direction?:readonly Direction[]
  readonly screenPoints?: readonly import('./screen.ts').ScreenPoint[]
  readonly protectFace?: boolean
  /** Modulate acting from the character without retiming speech. */
  readonly usePersonality?: boolean
  /** Explicit poses. With speech and `auto` (default true), every phrase also gets a pose; explicit cues win. */
  readonly cues?: readonly ActingCue[]
  readonly auto?: boolean
  /** 0–1.5: how big and how fast (default 1). */
  readonly energy?: number
  /** Your own named poses (plain JSON), usable in cues and keywords; a name of the library replaces it. */
  readonly poses?: Readonly<Record<string, ActingPose>>
  /** Extra keyword rules for automatic acting, checked before the built-in ones: words (any language) → pose name. */
  readonly keywords?: readonly { readonly words: readonly string[]; readonly pose: string }[]
  /** Poses the automatic acting cycles through when no keyword matches (default: explain, present, presentBoth, emphasis, count). */
  readonly talk?: readonly string[]
  /**
   * Nods and brow pops on stressed words. Default false: measured hand-animated shorts do not pulse on words (it reads
   * as jitter); the acting follows the meaning instead.
   */
  readonly accents?: boolean
  /**
   * 'snappy' (default): cartoon pose-to-pose (anticipation, a 0.2 s move, overshoot, a settling wobble).
   * 'smooth': slow eased moves (about 0.6 s) with no anticipation or overshoot, for calm acting and held objects.
   * 'elastic': rubber-hose acting: a deep anticipation, a whip into the pose with a big overshoot, a squash on impact
   * and a springy recovery (decaying bounces), with strong squash and stretch.
   */
  readonly timing?: 'snappy' | 'smooth' | 'elastic'
  /** Face life between poses: eyes dart and the brows shift every 0.3–0.8 s (default true). */
  readonly faceLife?: boolean
  /**
   * Overlapping action (default true): in a pose change the shoulder leads, the elbow follows ~0.05 s later, the hand
   * and fingers later still (fingers one after another), the arm that moves less starts a little after the other,
   * and the hand travels on an outward arc instead of a straight line. false: every joint moves together.
   */
  readonly overlap?: boolean
  /** Windows (seconds) with no automatic poses: the arms settle to idle and only your explicit cues play there. */
  readonly quiet?: readonly { readonly start: number; readonly end: number }[]
}

type Line = { readonly beats?: readonly number[]; readonly start: number; readonly end?: number; readonly text?: string }
const NAMES = Object.keys(ACTING_POSES) as ActingPoseName[]
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }

// Keywords (Indonesian and English) → poses. Anything else cycles through the talking poses.
const KEYWORDS: [RegExp, string][] = [
  [/\b(ide|idea|genius|jenius|pintar|smart|tahu|know|ingat|remember)\b/i, 'idea'],
  [/\b(tidur|sleep|ngantuk|mengantuk|tired|capek|lelah)\b/i, 'sleepy'],
  [/\b(aneh|weird|ternyata|wow|lho|kaget|tiba|suddenly|bang|brak)\b/i, 'surprise'],
  [/\b(kenapa|why|mungkin|maybe|bagaimana|how|apa|what)\b/i, 'think'],
  [/\b(rahasia|secret|diam|psst|sebenarnya|actually)\b/i, 'leanIn'],
  [/\b(pertama|first|kedua|second|satu|dua|tiga|one|two|three)\b/i, 'count'],
  [/\b(halo|hai|hello|hi|selamat|pagi)\b/i, 'wave'],
  [/\b(harus|must|penting|important|jangan|never|always|selalu)\b/i, 'emphasis'],
]
const TALK: readonly string[] = ['explain', 'present', 'presentBoth', 'emphasis', 'count']

/** Turn speech lines into pose cues: one pose per phrase (punctuation, or every few words), keyword-aware. */
export function cuesFromSpeech(lines: readonly Line[], seed = 1, o: Pick<ActingOptions, 'keywords' | 'talk'> = {}): ActingCue[] {
  const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const rules: [RegExp, string][] = [...(o.keywords ?? []).map(k => [new RegExp(`(^|[^\\p{L}])(${k.words.map(esc).join('|')})(?=$|[^\\p{L}])`, 'iu'), k.pose] as [RegExp, string]), ...KEYWORDS]
  const talk: readonly string[] = o.talk?.length ? o.talk : TALK
  const out: ActingCue[] = []
  let prev: string = 'idle', k = hash(`acting:${seed}`)
  for (const [li, l] of lines.entries()) {
    if (!l.text) continue
    const end = l.end ?? l.start + 0.068 * l.text.length, nextStart = lines[li + 1]?.start ?? Infinity
    const words = l.text.split(/\s+/).filter(Boolean), total = l.text.length || 1
    let at = 0, phrase: string[] = [], phraseStart = 0
    const flush = (i: number, last: boolean) => {
      const text = phrase.join(' ')
      let pose: string | undefined = rules.find(([re]) => re.test(text))?.[1]
      if (pose && pose === prev) { phrase = []; phraseStart = at; return } // the same idea continues: hold the pose
      if (!pose && text.includes('?')) pose = 'shrug'
      if (!pose && text.includes('!')) pose = 'emphasis'
      if (!pose || pose === prev) { let n = 0; do { k = Math.imul(k ^ (k >>> 15), 2246822507) >>> 0; pose = talk[k % talk.length] } while (pose === prev && talk.length > 1 && ++n < 8) }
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
/** Elastic (rubber hose) phases: anticipation, the whip into the pose, then the springy recovery. */
const ELASTIC = { antic: 0.24, move: 0.16, dip: 0.34, back: 4.2, bounce: 0.16, freq: 3.1, decay: 5 } as const
function transition(dt: number, energy: number, smooth: boolean | 'elastic' = false): number {
  if (smooth === 'elastic') {
    const e = Math.max(0.5, energy), antic = ELASTIC.antic / e, move = ELASTIC.move / e
    if (dt < -antic) return 0
    // Anticipation: wind up the other way first (a smooth dip that is deepest just before the move).
    if (dt < 0) { const u = (dt + antic) / antic; return -ELASTIC.dip * Math.min(1.2, energy) * Math.sin(Math.PI * 0.5 * u) ** 2 * (1 - 0.15 * u) }
    const u = dt / move
    // The whip: from the wound-up dip through the pose to a big overshoot (ease-out-back with a strong back).
    if (u < 1) { const k = ELASTIC.back, t = u - 1, from = -ELASTIC.dip * Math.min(1.2, energy) * 0.85; return from + (1 - from) * (t * t * ((k + 1) * t + k) + 1) }
    // Recovery: decaying bounces around the pose.
    const s = dt - move
    return 1 + ELASTIC.bounce * Math.min(1.3, energy) * Math.exp(-ELASTIC.decay * s) * Math.sin(2 * Math.PI * ELASTIC.freq * s)
  }
  if (smooth) { const d = 0.62 / Math.max(0.5, energy); return dt <= 0 ? 0 : smoother(clamp(dt / d)) }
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
export function cartoonActing(rig: Rig, o: ActingOptions, lines: readonly Line[], seed: number, busy: (side: 'L' | 'R', t: number) => number, body: { readonly traits?: import('../core/personality.ts').Personality; readonly headScale?: readonly [number, number, number] } = {}) {
  // Keep the acting hands out of the head and the torso: how deep (metres) the forearm and hand of an arm are inside
  // the head ellipsoid or the trunk, for a candidate local pose (> 0: inside; the margin makes the hand rest on the surface).
  const d = rig.dims, hs3 = body.headScale ?? [1, 1, 1], MARGIN = 0.018
  const radii: V3 = [d.headRadius * hs3[0] + MARGIN, d.headRadius * hs3[1] + MARGIN, d.headRadius * hs3[2] + MARGIN]
  const handLen = Math.max(0.05, (d as { gripDistance?: number }).gripDistance ?? d.headRadius * 0.5)
  const penetration = (pose: Pose, side: 'L' | 'R'): number => {
    const w = worldJoints(rig, pose), hd = w.head, sh = w[`shoulder.${side}`], el = w[`elbow.${side}`], wr = w[`wrist.${side}`]
    if (!hd || !el || !wr || !sh) return -1
    const c = add3(hd.p, qRotate(hd.q, [0, d.headCenter, 0])), qi = qConj(hd.q)
    const fore = sub3(wr.p, el.p), dir = scale3(fore, 1 / Math.max(1e-6, Math.hypot(fore[0], fore[1], fore[2])))
    const pts: V3[] = [lerp3(el.p, wr.p, 0.5), wr.p, add3(wr.p, scale3(dir, handLen * 0.6)), add3(wr.p, scale3(dir, handLen * 1.15))]
    let pen = -1
    for (const p of pts) {
      const l = qRotate(qi, sub3(p, c)), e = Math.hypot(l[0] / radii[0], l[1] / radii[1], l[2] / radii[2])
      pen = Math.max(pen, (1 - e) * Math.min(radii[0], radii[1], radii[2]))
      const tdist = trunkDistance(d, w, p, 0.025); if (Number.isFinite(tdist)) pen = Math.max(pen, -tdist)
    }
    return pen
  }
  /** Smallest change of flexion and abduction that brings the arm out (a few Gauss–Newton steps: smooth in time). */
  const clearArm = (side: 'L' | 'R', arm: Arm, pose: Pose, local: Record<string, Anchor>): Arm => {
    const at = (a: Arm) => { const q = armQ(side, a), l = { ...local }; for (const [id, qq] of [[`shoulder.${side}`, q.shoulder], [`elbow.${side}`, q.elbow]] as const) { const b = l[id]; if (b) l[id] = { p: b.p, q: qq } } return penetration({ ...pose, local: l }, side) }
    let a = arm, p = at(a)
    for (let it = 0; it < 5 && p > 0; it++) {
      const h = 0.02, gf = (at({ ...a, flex: a.flex + h }) - p) / h, ga = (at({ ...a, abd: a.abd + h }) - p) / h, g2 = gf * gf + ga * ga
      if (g2 < 1e-8) { a = { ...a, abd: a.abd + 0.1 }; p = at(a); continue }
      // Newton step to rest 3 mm outside the surface, at most 0.35 rad.
      let df = -gf * (p + 0.003) / g2, da = -ga * (p + 0.003) / g2
      const m = Math.hypot(df, da); if (m > 0.35) { df *= 0.35 / m; da *= 0.35 / m }
      a = { ...a, flex: a.flex + df, abd: a.abd + da }; p = at(a)
    }
    return a
  }
  const profile=body.traits
  const pace=(profile?.energy??.5)-.5, trust=(profile?.confidence??.5)-.5
  const flair=(profile?.expressiveness??.5)-.5, stress=(profile?.tension??.3)-.3
  const wobble=Math.max(0,flair)*Math.max(0,-trust)*10
  const energy = clamp(o.energy ?? (1+pace*1.05), 0, 1.5)
  const quiet = o.quiet ?? []
  const explicit = [...(o.cues ?? []).flatMap(c => c.hold ? [c, { pose: 'idle', at: c.at + c.hold }] : [c]), ...quiet.filter(q => !(o.cues ?? []).some(c => Math.abs(c.at - q.start) < 0.05)).map(q => ({ pose: 'idle', at: q.start }))]
  // Explicit cues win: automatic ones within 0.6 s of an explicit cue, or inside a quiet window, are dropped.
  const auto = o.auto === false ? [] : cuesFromSpeech(lines, seed, o).filter(a => !explicit.some(c => Math.abs(c.at - a.at) < 0.6) && !quiet.some(q => a.at >= q.start - 0.1 && a.at <= q.end))
  const cues = [...auto, ...explicit].sort((a, b) => a.at - b.at)
  const library: Record<string, ActingPose> = { ...ACTING_POSES, ...(o.poses ?? {}) }
  if (o.protectFace && !o.poses?.idea) library.idea = { ...library.idea, R:{abd:1.28,flex:.28,elbow:1.52,twist:1.48,hand:'point'} }
  if (o.protectFace && !o.poses?.emphasis) library.emphasis = { ...library.emphasis, R:{abd:.76,flex:.42,elbow:1.18,twist:.82,hand:'fist'} }
  const poseOf = (c: ActingCue | undefined): ActingPose => !c ? library.idle : typeof c.pose === 'string' ? (library[c.pose] ?? library.idle) : c.pose
  const beats = lines.flatMap(line => line.beats ?? [])
  const accents = o.accents ? accentsFromSpeech(lines) : []
  // Face life: eye darts and small brow shifts at seeded times 0.3–0.8 s apart (held between, eased in 0.08 s).
  const darts: { t: number; x: number; y: number; b: number }[] = []
  if (o.faceLife !== false) { let r = hash(`life:${seed}`), tt = 0; const rnd = () => { r = Math.imul(r ^ (r >>> 13), 1274126177) >>> 0; return r / 4294967296 }; while (tt < 600) { tt += 0.3 + 0.5 * rnd(); darts.push({ t: tt, x: (rnd() - 0.5) * 0.7, y: (rnd() - 0.5) * 0.35, b: (rnd() - 0.5) * 0.3 }) } }
  const dartAt = (t: number) => { let lo = 0, hi = darts.length - 1, k = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (darts[m].t <= t) { k = m; lo = m + 1 } else hi = m - 1 } if (k < 0) return { x: 0, y: 0, b: 0 }; const a = k > 0 ? darts[k - 1] : { x: 0, y: 0, b: 0 }, c = darts[k], u = smoother(clamp((t - c.t) / 0.08)); return { x: a.x + (c.x - a.x) * u, y: a.y + (c.y - a.y) * u, b: a.b + (c.b - a.b) * u } }
  const ph = (hash(`sway:${seed}`) % 1000) / 1000 * 6.283
  const sideArms = rig.joints.some(j => j.id === 'shoulder.L')
  /** `held`: an object in a hand this frame and how far it is from its rest (metres). Near the table the body acting
   *  fades out, so the hand reaches and releases exactly; once the object is up, the body acts in full. */
  const stateAt = (t: number) => {
    let i = -1; while (i + 1 < cues.length && cues[i + 1].at - 0.1 <= t) i++
    const tm = o.timing === 'elastic' ? 'elastic' as const : o.timing === 'smooth'
    const cur = poseOf(cues[i]), prev = poseOf(cues[i - 1]), w = i >= 0 ? transition(t - cues[i].at, energy, tm) : 1
    const next = cues[i + 1], wn = next ? transition(t - next.at, energy, tm) : 0
    // Before the next cue starts we are already anticipating it (wn < 0): blend the anticipation into the hold.
    return { i, from: wn < 0 ? cur : prev, to: wn < 0 ? poseOf(next) : cur, ww: wn < 0 ? wn : w }
  }
  // Overlapping action: per-joint delays (seconds), shorter with more energy.
  const overlap = o.overlap !== false, lagK = 1 / Math.max(0.6, energy)
  const LAG = { elbow: 0.05 * lagK, hand: 0.09 * lagK, finger: 0.022 * lagK, follower: 0.07 * lagK }
  const armDelta = (a: Arm, b: Arm) => Math.abs(a.abd - b.abd) + Math.abs(a.flex - b.flex) + 0.5 * Math.abs(a.elbow - b.elbow)
  /** The acted arm at time t with overlapping action: shoulder angles, elbow (later), and an outward arc mid-move. */
  const armAt = (side: 'L' | 'R', t: number): { arm: Arm; handT: number } => {
    const now = stateAt(t)
    if (!overlap) return { arm: mixArm(now.from[side], now.to[side], now.ww), handT: t }
    const other = side === 'L' ? 'R' : 'L'
    const follower = armDelta(now.from[side], now.to[side]) + 0.05 < armDelta(now.from[other], now.to[other]) ? LAG.follower : 0
    const sh = stateAt(t - follower), el = stateAt(t - follower - LAG.elbow)
    const a = mixArm(sh.from[side], sh.to[side], sh.ww), e = mixArm(el.from[side], el.to[side], el.ww)
    // Arc: the hand swings out (abduction) in the middle of a move, in proportion to how far the arm travels.
    const span = armDelta(sh.from[side], sh.to[side]), mid = Math.sin(Math.PI * clamp(sh.ww))
    return { arm: { ...a, elbow: e.elbow, abd: a.abd + 0.09 * Math.min(1.2, span) * mid }, handT: t - follower - LAG.hand }
  }
  return (t: number, pose: Pose, face: Record<string, number>, held?: { readonly offset: number }): ActingFrame => {
    const busyMax = Math.max(clamp(busy('L', t)), clamp(busy('R', t)))
    const body = 1 - busyMax * (1 - (held ? smoother(clamp((held.offset - 0.02) / 0.26)) : busyMax > 0 ? 0 : 1))
    // Which cue are we in, and how far from the previous pose?
    const { i, from, to, ww } = stateAt(t)
    const P = (k: 'lean' | 'tilt' | 'turn' | 'nod' | 'headTilt' | 'headTurn' | 'stretch') => num(from, k) + (num(to, k) - num(from, k)) * ww
    // Moving hold: never perfectly still.
    const elapsed=i<0?0:Math.max(0,t-cues[i].at)
    const wob=wobble*Math.sin(9*elapsed)*Math.exp(-1.65*elapsed)
    const sway = 0.035 * energy * Math.sin(1.3 * t + ph), breath = Math.sin(2.1 * t + ph * 0.7)
    // Accents on stressed words: a quick nod and a brow pop.
    let acc = 0; for (const a of accents) { const d = t - a; if (d > -0.05 && d < 0.6) acc += Math.exp(-9 * Math.max(0, d)) * Math.sin(Math.PI * clamp((d + 0.05) / 0.25)) }
    const local: Record<string, Anchor> = { ...pose.local }
    const add = (id: string, q: Q) => { const b = local[id]; if (b) local[id] = { p: b.p, q: qNorm(qMul(b.q, q)) } }
    add('spine', qMul(qMul(qX(body * (P('lean') * 0.6 + 0.012 * breath)), qZ(body * (P('tilt') * 0.5 + sway * 0.4))), qY(body * P('turn') * 0.5)))
    add('chest', qMul(qMul(qX(body * (P('lean') * 0.4 + 0.008 * breath)), qZ(body * P('tilt') * 0.5)), qY(body * (P('turn') * 0.5 + sway * 0.3))))
    add('neck', qX(0.08 * energy * acc))
    add('head', qMul(qMul(qX(P('nod') + 0.06 * energy * acc), qZ(P('headTilt') + sway * 0.8)), qY(P('headTurn'))))
    if(profile){
      add('spine',qMul(qZ(body*(.41*wob+.065*flair*Math.sin(3*t))),qX(body*(-.2*trust-.32*pace))))
      add('head',qMul(qX(-.29*trust-.27*pace+.085*flair*Math.sin(t*7)),qZ(-.55*wob+.52*Math.min(0,pace))))
      for(const side of ['L','R']){
        const lid='lid.'+side
        face[lid]=Math.max(face[lid]??0,Math.max(0,-pace-.17)*1.85)
        face['brow.'+side]=(face['brow.'+side]??0)+.55*flair
      }
      face['eye.y']=(face['eye.y']??0)+.62*Math.min(0,trust)
    }
    if (sideArms) for (const side of ['L', 'R'] as const) {
      const b = clamp(busy(side, t)); if (b >= 1) continue
      const delay=Math.max(0,-pace)*.38+Math.max(0,-trust)*.26+(side==='L'?.14*wobble:0)
      const { arm:baseArm, handT } = armAt(side,t-delay)
      const extent=clamp(.98+.72*flair+.48*pace+.24*trust,.32,1.34)
      const active=(from===library.idle?0:1)*(1-ww)+(to===library.idle?0:1)*ww
      const support=side==='L'?Math.max(0,pace-.2)*active:0
      const arm=profile?{...baseArm,
        abd:clamp(baseArm.abd*extent+support*3+.49*trust+.17*wob+(side==='L'?.08:-.08)*wobble+.14*Math.max(0,pace)*Math.sin(8*t),.035,1.43),
        flex:baseArm.flex*extent,
        elbow:clamp(baseArm.elbow*extent+support*4+Math.max(0,-trust)*stress*3.5+.39*wob,.06,1.32)
      }:baseArm
      // Hands keep a little life in the hold.
      const life = clearArm(side, { ...arm, flex: arm.flex + 0.05 * energy * Math.sin(1.7 * t + (side === 'L' ? 0 : 2) + ph), elbow: arm.elbow + 0.06 * energy * Math.sin(1.9 * t + (side === 'L' ? 1 : 3) + ph) }, pose, local)
      const q = armQ(side, life), k = 1 - b
      for (const [id, target] of [[`shoulder.${side}`, q.shoulder], [`elbow.${side}`, q.elbow]] as const) { const base = local[id]; if (base) local[id] = { p: base.p, q: qSlerp(base.q, target, k) } }
      // Fingers: the pose's hand shape (articulated hands); open/point channels for simpler hands.
      // The hand follows the arm, the fingers one after another (index first).
      const hsAt = (tt: number) => { const st = stateAt(tt); return { hs: (st.ww > 0.5 ? st.to : st.from)[side].hand, ww: st.ww } }
      const hn = hsAt(handT), hs = hn.hs
      if (hs && b === 0) {
        const hp = mixHand(handShape(side, 'relaxed', t), handShape(side, hs, t), k * clamp(Math.abs(hn.ww) * 1.4))
        if (overlap) for (let f = 1; f < hp.curls.length; f++) { const hf = hsAt(handT - f * LAG.finger); if (hf.hs) (hp.curls as unknown as number[][])[f] = mixHand(handShape(side, 'relaxed', t), handShape(side, hf.hs, t), k * clamp(Math.abs(hf.ww) * 1.4)).curls[f] as unknown as number[] }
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
    if (darts.length) { const d = dartAt(t); face['eye.x'] = (face['eye.x'] ?? 0) + d.x; face['eye.y'] = (face['eye.y'] ?? 0) + d.y; face['brow.L'] += d.b; face['brow.R'] += d.b * 0.6 }
    // Read confidence and restraint independently of the audio visemes.
    if(profile){
      const focus=clamp((profile.tension-.3)*2.5)*clamp((.5-profile.expressiveness)*2.5)
      const ease=clamp((profile.confidence-.5)*2.4)*clamp((.5-profile.tension)*3)
      const arch=.5+.5*Math.sin(3.1*t)
      face.smile=clamp((face.smile??0)*(1-.92*focus)+.68*ease-.085*focus,-1,1)
      face.browAngle=clamp((face.browAngle??0)*.45+.72*focus-.19*ease,-1,1)
      face['brow.L']=clamp(face['brow.L']*(1-.82*focus)+ease*(.64+.33*arch)-.66*focus,-1,1)
      face['brow.R']=clamp(face['brow.R']*(1-.82*focus)+.1*ease-.66*focus,-1,1)
      face.squint=Math.max(face.squint??0,.43*focus)
    }
    // Squash and stretch: stretch while moving into a pose, squash on landing, plus the pose's own.
    const moving = i >= 0 ? Math.max(0, Math.min(1, (t - cues[i].at) / 0.2)) : 1
    let elasticSS = 0
    if (o.timing === 'elastic' && i >= 0) {
      // Rubber hose squash and stretch: squash while winding up, stretch on the whip, squash on impact, then wobble.
      const e = Math.max(0.5, energy), dt = t - cues[i].at, antic = ELASTIC.antic / e, move = ELASTIC.move / e
      if (dt > -antic && dt < 0) elasticSS = -0.1 * Math.sin(Math.PI * 0.5 * (dt + antic) / antic) ** 2
      else if (dt >= 0 && dt < move) elasticSS = 0.16 * Math.sin(Math.PI * dt / move)
      else if (dt >= move) { const s = dt - move; elasticSS = -0.12 * Math.exp(-6 * s) * Math.cos(2 * Math.PI * ELASTIC.freq * s) }
      elasticSS *= Math.min(1.3, energy)
    }
    const nextCue = cues[i + 1]
    const nextAntic = o.timing === 'elastic' && nextCue ? (() => { const e = Math.max(0.5, energy), dt = t - nextCue.at, antic = ELASTIC.antic / e; return dt > -antic && dt < 0 ? -0.1 * Math.sin(Math.PI * 0.5 * (dt + antic) / antic) ** 2 * Math.min(1.3, energy) : 0 })() : 0
    face['body.stretch'] = P('stretch') + (o.timing === 'smooth' || o.timing === 'elastic' ? 0 : 0.05 * energy * Math.sin(Math.PI * moving) * (moving < 1 ? 1 : 0)) + elasticSS + nextAntic - 0.03 * energy * acc + 0.006 * breath
    // One preparation, stroke and release per stressed word. The other arm
    // follows less strongly, while a hand already pointing or holding stays owned.
    if (sideArms && energy > 0 && !held) beats.forEach((at,index) => {
      const dt = t-at
      if(dt < -.27 || dt > .44) return
      const primary = index % 2 ? 'L' : 'R'
      const active = busy(primary,t) > 0 ? (primary==='L'?'R':'L') : primary
      for (const side of ['L','R'] as const) {
        const main = side===active, lag = main ? 0 : .066
        const pulse = (d:number) => smoother(clamp((d+.27)/.27)) * (1-smoother(clamp(d/.36)))
        const strength = (1-clamp(busy(side,t))) * Math.min(1,energy) * (main?1:.48)
        if(!strength) continue
        const lift = index%2===0
        const q = armQ(side,{abd:lift?.88:.62,flex:.44,elbow:lift?1.48:1.08,twist:.99})
        for (const part of ['shoulder','elbow'] as const) {
          const key=part+'.'+side, joint=local[key]
          if (joint) local[key]={...joint,q:qSlerp(joint.q,q[part],strength*pulse(dt-lag-(part==='elbow'?.035:0)))}
        }
      }
    })
    // A short glance away, a sharper second look, then a delayed arm recoil.
    // Keep the pelvis, planted feet, assigned hands and speech channels intact.
    const reaction = o.reactions?.find(r => t > r.at && t < r.at + r.duration)
    // Bridge an off-axis look to a camera hold. Keep the existing head pose
    // at entry and hand control back once the camera look has settled.
    if (reaction?.kind === 'cameraReturn' && energy > 0 && local.head && local.neck && local.spine && local.chest) {
      const u = (t-reaction.at)/reaction.duration
      const ramp = (a:number,b:number) => smoother(clamp((u-a)/(b-a)))
      const turn = ramp(.10,.59), weight = Math.min(1,energy)*(1-ramp(.8,1))
      const eyes = ramp(0,.21)
      const side = reaction.side === 'L' ? 1 : -1
      face['eye.x'] = (face['eye.x']??0)*(1-weight*eyes)-side*.44*weight*(eyes-turn)
      const parent = qMul(qMul(local.spine.q,local.chest.q),local.neck.q)
      const target = qMul(qY(side*1.1*(1-turn)),qX(.055*Math.sin(Math.PI*turn)))
      local.head = {...local.head,q:qSlerp(local.head.q,qMul(qConj(parent),target),weight*ramp(0,.09))}
    }
    if (reaction?.kind === 'doubleTake' && energy > 0) {
      const u = (t - reaction.at) / reaction.duration
      const sign = reaction.side === 'L' ? 1 : -1
      const ramp = (a:number,b:number) => smoother(clamp((u-a)/(b-a)))
      const glance = ramp(.035,.25) - ramp(.31,.52)
      const eyes = ramp(0,.105) - ramp(.265,.385)
      face['eye.x'] = (face['eye.x']??0)*(1-eyes) - sign*.64*(eyes-glance)
      const hit = ramp(.31,.47) - ramp(.63,1)
      const arms = ramp(.32,.55) - ramp(.7,1)
      const scale = Math.min(1.15,energy)
      const lean = sign * scale * (.29 * hit - .095 * glance) * body
      add('spine',qZ(lean*.56))
      add('chest',qMul(qZ(lean*.44),qX(-.16*hit*body)))
      if (local.head && local.neck && local.spine && local.chest) {
        const parent = qMul(qMul(local.spine.q,local.chest.q),local.neck.q)
        const target = qMul(qY(sign * (1.05 * hit)),qZ(-lean*.2))
        const amount = clamp(scale * (ramp(.035,.25)-ramp(.7,1)))
        local.head = {...local.head,q:qSlerp(local.head.q,qMul(qConj(parent),target),amount)}
      }
      if (sideArms) for (const side of ['L','R'] as const) {
        const weight = clamp(arms*scale)*(1-clamp(busy(side,t)))
        if (!weight) continue
        const near = side === reaction.side
        const q = armQ(side,{abd: near ? .98 : .78, flex: .24, elbow: near ? 1.36 : 1.75, twist: near ? 1.08 : .56})
        for (const joint of ['shoulder','elbow'] as const) {
          const id = joint+'.'+side, j = local[id]
          if(j) local[id] = {...j,q:qSlerp(j.q,q[joint],weight)}
        }
      }
      for(const side of ['L','R']) face['brow.'+side] = (face['brow.'+side]??0)+scale*(.47*hit-.16*glance)
    }
    const out: Pose = { ...pose, local }
    const world = worldJoints(rig, out)
    const sockets: Record<string, V3> = {}
    for (const k of Object.keys(rig.sockets)) { const p = socketPoint(rig, world, k); if (p) sockets[k] = p }
    return { pose: { ...out, face }, world, sockets }
  }
}

export const ACTING_POSE_NAMES = NAMES
void QI; void smoother

const ARM_KEYS = ['abd', 'flex', 'elbow', 'twist'] as const
const POSE_NUM = ['lean', 'tilt', 'turn', 'nod', 'headTilt', 'headTurn', 'stretch'] as const
const HANDS = ['relaxed', 'open', 'spread', 'point', 'fist']
/** Problems in acting options (empty when valid): unknown pose names, cue times, ranges. Used by scene(). */
export function actingProblems(o: ActingOptions, duration: number): string[] {
  const out: string[] = []
  for(const [i,c] of (o.direction??[]).entries()){
    if(!validateDirection(c,duration))out.push('Invalid direction cue '+i)
  }
  const points = o.screenPoints ?? []
  for (const [i,p] of points.entries()) {
    if (!['L','R'].includes(p.hand) || !(p.start>=0 && p.start<p.end && p.end<=duration)
        || p.target?.length!==3 || !p.target.every(Number.isFinite))
      out.push('screenPoints['+i+'] needs a hand, an interval inside the scene and a finite target')
    if (points.slice(0,i).some(q=>q.hand===p.hand && q.start<p.end && p.start<q.end))
      out.push('screenPoints['+i+'] overlaps another cue on the same hand')
  }
  const reactions = o.reactions ?? []
  for (const [i,r] of reactions.entries()) {
    if (!['doubleTake','cameraReturn'].includes(r.kind) || !['L','R'].includes(r.side) || !Number.isFinite(r.at) || !Number.isFinite(r.duration) || r.at < 0 || r.duration <= 0 || r.at+r.duration > duration+1e-9)
      out.push('reactions['+i+'] requires doubleTake or cameraReturn, L or R and a positive interval inside the scene')
    if (reactions.slice(0,i).some(a => a.at < r.at+r.duration && r.at < a.at+a.duration))
      out.push('reactions['+i+'] overlaps another reaction')
  }
  if (o.style !== 'cartoon') out.push(`style "${String(o.style)}" is not supported (cartoon)`)
  if (o.energy !== undefined && !(o.energy >= 0 && o.energy <= 1.5)) out.push('energy must be in 0…1.5')
  if (o.timing !== undefined && !['snappy', 'smooth', 'elastic'].includes(o.timing)) out.push(`timing must be 'snappy', 'smooth' or 'elastic' (got ${JSON.stringify(o.timing)})`)
  const names = new Set([...NAMES, ...Object.keys(o.poses ?? {})])
  const checkPose = (p: ActingPose, where: string) => {
    for (const side of ['L', 'R'] as const) {
      const a = p[side]
      if (!a || typeof a !== 'object') { out.push(`${where}.${side} is required (an arm: { abd, flex, elbow, twist?, hand? })`); continue }
      for (const k of ARM_KEYS) { const v = a[k]; if (v === undefined && k === 'twist') continue; if (typeof v !== 'number' || !(Math.abs(v) <= Math.PI)) out.push(`${where}.${side}.${k} must be a number in −π…π (radians)`) }
      if (a.hand !== undefined && !HANDS.includes(a.hand)) out.push(`${where}.${side}.hand "${a.hand}" is not one of ${HANDS.join(', ')}`)
    }
    for (const k of POSE_NUM) { const v = p[k]; if (v !== undefined && !(typeof v === 'number' && Math.abs(v) <= 1.2)) out.push(`${where}.${k} must be a number in −1.2…1.2`) }
  }
  for (const [n, p] of Object.entries(o.poses ?? {})) checkPose(p, `poses.${n}`)
  for (const [i, q] of (o.quiet ?? []).entries()) if (!(q && q.start >= 0 && q.end > q.start && q.end <= duration + 1e-9)) out.push(`quiet[${i}] needs 0 ≤ start < end ≤ duration (${duration} s)`)
  const near = (n: string) => [...names].sort((a, b) => lev(n, a) - lev(n, b))[0]
  for (const [i, c] of (o.cues ?? []).entries()) {
    if (typeof c.pose === 'string') { if (!names.has(c.pose)) out.push(`cues[${i}].pose "${c.pose}" is not a pose (did you mean "${near(c.pose)}"? poses: ${[...names].join(', ')})`) }
    else checkPose(c.pose, `cues[${i}].pose`)
    if (!(c.at >= 0 && c.at < duration)) out.push(`cues[${i}].at must be inside the scene (0…${duration} s)`)
    if (c.hold !== undefined && !(c.hold > 0)) out.push(`cues[${i}].hold must be positive seconds`)
  }
  for (const [i, k] of (o.keywords ?? []).entries()) { if (!names.has(k.pose)) out.push(`keywords[${i}].pose "${k.pose}" is not a pose`); if (!k.words?.length) out.push(`keywords[${i}].words is empty`) }
  for (const [i, n] of (o.talk ?? []).entries()) if (!names.has(n)) out.push(`talk[${i}] "${n}" is not a pose`)
  return out
}
function lev(a: string, b: string) { const d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t } } return d[b.length] }

const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const scale3 = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const lerp3 = (a: V3, b: V3, u: number): V3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]
