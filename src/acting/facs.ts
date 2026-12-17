// Facial and head acting from a FACS catalog, as deterministic timelines (no runtime classifier: the agent directs).
// The expression recipes (Action Unit weights, beat envelopes) and the head-gesture keys come from motion-engine
// (MIT, src/adopted/facs). Here each Action Unit is mapped onto Rigo's face channels, which every face style draws
// its own way (stylized, cartoon, simplified), so one catalog serves every rig.
import catalog from '../adopted/facs/catalog.json' with { type: 'json' }

type Recipe = { readonly description?: string; readonly facs?: string; readonly kind?: 'mood' | 'beat'; readonly aus: Readonly<Record<string, number>>; readonly envelope?: { readonly in: number; readonly hold: number; readonly out: number }; readonly offset?: Readonly<Record<string, number>>; readonly whileSpeaking?: boolean }
type HeadKeys = { readonly description?: string; readonly dt: readonly number[]; readonly vs: Readonly<Record<string, readonly number[]>> }

/**
 * Action Unit → face channel deltas at full weight. Channels: brow (raise −1…1), browAngle (−1 worried … +1 angry),
 * lid (0 open … 1 closed), squint, cheek, smile (−1…1), mouth.open, mouth.round, pupil, eye.x, eye.y.
 * `_L` / `_R` suffixes act on one side (the character's left / right) where the face has sides.
 */
export const AU_CHANNELS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  AU1: { brow: 0.55, browAngle: -0.9 },              // inner brow raiser: the worried, pleading brow
  AU2: { brow: 0.75, browAngle: 0.25 },              // outer brow raiser
  AU4: { brow: -0.7, browAngle: 0.9 },               // brow lowerer: knit, frowning
  AU5: { lid: -0.45, pupil: -0.35 },                 // upper lid raiser: wide eyes
  AU6: { cheek: 1, squint: 0.3 },                    // cheek raiser (the eye part of a real smile)
  AU7: { lid: 0.35, squint: 0.2 },                   // lid tightener
  AU9: { browAngle: 0.35, squint: 0.25, smile: -0.25 }, // nose wrinkler
  AU10: { 'mouth.open': 0.12, smile: -0.1 },          // upper lip raiser
  AU12: { smile: 1.3 },                               // lip corner puller
  AU14: { smile: 0.35 },                              // dimpler
  AU15: { smile: -1.2 },                              // lip corner depressor
  AU17: { smile: -0.25, 'mouth.open': -0.1 },         // chin raiser
  AU18: { 'mouth.round': 1 },                         // lip pucker
  AU19: { 'mouth.open': 0.2 },                        // tongue show (no tongue in Rigo faces: the mouth opens)
  AU20: { smile: -0.25, 'mouth.open': 0.08 },         // lip stretcher
  AU23: { 'mouth.open': -0.25 },                      // lip tightener
  AU25: { 'mouth.open': 0.3 },                        // lips part
  AU26: { 'mouth.open': 0.85 },                       // jaw drop
  AU43: { lid: 1 },                                   // eyes closed
  AU61: { 'eye.x': 1 },                               // eyes left (towards the character's left)
  AU62: { 'eye.x': -1 },                              // eyes right
  AU63: { 'eye.y': 1 },                               // eyes up
  AU64: { 'eye.y': -1 },                              // eyes down
}
const SIDED = new Set(['brow', 'lid'])
/** AUs whose mouth part gives way to lip-sync while speaking (source: speechMouth 0.3, speechSmile 0.5). */
const SPEECH_MOUTH = 0.3, SPEECH_SMILE = 0.5

export const FACIAL_EXPRESSIONS: Readonly<Record<string, Recipe>> = Object.fromEntries(Object.entries((catalog as unknown as { expressions: Record<string, Recipe> }).expressions).filter(([k]) => k !== 'neutral'))
export const FACIAL_EXPRESSION_NAMES = Object.keys(FACIAL_EXPRESSIONS)
export const HEAD_GESTURES: Readonly<Record<string, HeadKeys>> = (catalog as unknown as { head: Record<string, HeadKeys> }).head
export const HEAD_GESTURE_NAMES = Object.keys(HEAD_GESTURES)

/** Face channel deltas for Action Unit weights (e.g. { AU12: 0.4, AU6: 0.3, AU2_L: 0.5 }). Unknown AUs are ignored. */
export function facsToChannels(aus: Readonly<Record<string, number>>, out: Record<string, number> = {}): Record<string, number> {
  for (const [key, w] of Object.entries(aus)) {
    const m = /^(AU\d+)(?:_([LR]))?$/.exec(key); if (!m) continue
    const map = AU_CHANNELS[m[1]]; if (!map) continue
    for (const [ch, v] of Object.entries(map)) {
      if (SIDED.has(ch)) for (const s of m[2] ? [m[2]] : ['L', 'R']) out[`${ch}.${s}`] = (out[`${ch}.${s}`] ?? 0) + v * w
      else out[ch] = (out[ch] ?? 0) + v * w * (m[2] && (ch === 'smile' || ch === 'cheek') ? 0.5 : 1)
    }
  }
  return out
}
export const isFacialExpression = (name: string) => name in FACIAL_EXPRESSIONS
export const unknownAus = (aus: Readonly<Record<string, number>>) => Object.keys(aus).filter(k => { const m = /^(AU\d+)(?:_[LR])?$/.exec(k); return !m || !AU_CHANNELS[m[1]] })

/** One directed facial cue from the catalog (or custom AUs). Seconds. */
export type FacsCue = { readonly name?: string; readonly aus?: Readonly<Record<string, number>>; readonly amount?: number; readonly start: number; readonly end?: number }
const sm = (x: number) => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u) }

/**
 * Weight of a cue at time t: a beat follows its envelope (in/hold/out, from `start`; `end` stretches the hold), a mood
 * eases in and out over 0.25 s and relaxes towards 75 % when held long (the face does not freeze at full strength).
 */
export function cueWeight(c: FacsCue, t: number, au?: string): number {
  const r = c.name ? FACIAL_EXPRESSIONS[c.name] : undefined
  const off = (au && r?.offset?.[au] ? r.offset[au] : 0) / 1000
  if (r?.kind === 'beat') {
    const e = r.envelope ?? { in: 200, hold: 500, out: 300 }, a = e.in / 1000, o = e.out / 1000
    const hold = c.end !== undefined ? Math.max(0, c.end - c.start - a - o) : e.hold / 1000
    const u = t - c.start - off
    if (u < 0 || u > a + hold + o) return 0
    return u < a ? sm(u / a) : u < a + hold ? 1 : 1 - sm((u - a - hold) / o)
  }
  const end = c.end ?? c.start + 2, fade = Math.min(0.25, (end - c.start) / 3)
  if (t < c.start - fade || t > end + fade) return 0
  const env = sm((t - c.start + fade) / (2 * fade)) * (1 - sm((t - end + fade) / (2 * fade)))
  const relax = 0.75 + 0.25 * Math.exp(-Math.max(0, t - c.start - 1.5) / 3)
  return env * relax
}

/**
 * Adds the catalog cues to a face at time t. `speaking` (0…1): how much lip-sync is driving the mouth now; the mouth
 * and lip-corner parts of the expressions give way to it.
 */
export function applyFacs(face: Record<string, number>, cues: readonly FacsCue[], t: number, speaking: number) {
  for (const c of cues) {
    const r = c.name ? FACIAL_EXPRESSIONS[c.name] : undefined
    const aus = c.aus ?? r?.aus ?? {}
    if (!r?.offset && cueWeight(c, t) <= 0) continue
    for (const [au, v] of Object.entries(aus)) {
      const w = cueWeight(c, t, au.replace(/_[LR]$/, '')) * (c.amount ?? 1)
      if (w <= 0) continue
      const d = facsToChannels({ [au]: v * w })
      for (const [ch, x] of Object.entries(d)) face[ch] = (face[ch] ?? 0) + x * (ch === 'mouth.open' || ch === 'mouth.round' ? 1 - (1 - SPEECH_MOUTH) * speaking : ch === 'smile' ? 1 - (1 - SPEECH_SMILE) * speaking : 1)
    }
  }
}

/** A head gesture from the catalog: nod, nod_small, shake, tilt, bow. `amount` scales it, `speed` > 1 plays it faster. */
export type HeadCue = { readonly gesture: string; readonly at: number; readonly amount?: number; readonly speed?: number }
export const headGestureDuration = (c: HeadCue) => (HEAD_GESTURES[c.gesture]?.dt ?? []).reduce((a, b) => a + b, 0) / 1000 / (c.speed ?? 1)

/** Head (pitch, yaw, roll) and body pitch offsets in radians at time t from the head cues (keys eased; sums overlaps). */
export function headAt(cues: readonly HeadCue[], t: number): { pitch: number; yaw: number; roll: number; body: number } {
  const o = { pitch: 0, yaw: 0, roll: 0, body: 0 }
  for (const c of cues) {
    const g = HEAD_GESTURES[c.gesture]; if (!g) continue
    const sp = c.speed ?? 1, u = (t - c.at) * 1000 * sp
    if (u < 0 || u > g.dt.reduce((a, b) => a + b, 0)) continue
    const val = (vs: readonly number[] | undefined) => {
      if (!vs || vs.length < 2) return 0
      let acc = 0, prev = 0
      for (let i = 0; i < g.dt.length; i++) { const v = vs[Math.min(i, vs.length - 1)]; if (u <= acc + g.dt[i]) return prev + (v - prev) * sm((u - acc) / g.dt[i]); acc += g.dt[i]; prev = v }
      return 0
    }
    const k = c.amount ?? 1
    // Catalog convention: headRotateX > 0 pitches the head down (a nod starts downward).
    o.pitch += k * val(g.vs.headRotateX); o.yaw += k * val(g.vs.headRotateY); o.roll += k * val(g.vs.headRotateZ); o.body += k * val(g.vs.bodyRotateX)
  }
  return o
}
