// Face channels, expression presets and seeded blinks. Style-agnostic numbers; adapters decide how they look.
import { clamp, smoother } from './math.ts'
import { rand01 } from './score.ts'

export const FACE_CHANNELS = [
  'lid.L', 'lid.R', // 0 open … 1 closed
  'eye.x', 'eye.y', // gaze offset −1…1 (relative to eye limit)
  'pupil', // pupil scale, 1 = neutral
  'brow.L', 'brow.R', // raise −1…1
  'browAngle', // −1 worried/sad … +1 angry
  'mouth.open', // 0…1
  'mouth.round', // 0…1 (O/U shapes)
  'smile', // −1 frown … 1 smile
  'cheek', // 0…1
  'tear', // 0…1
  'squint', // 0…1 happy closed eyes (laugh)
  'hand.L.open', 'hand.R.open', // 0 fist … 1 open
  'hand.L.point', 'hand.R.point', // 0…1 index extended
] as const
export type FaceChannel = (typeof FACE_CHANNELS)[number]
export type Face = Record<string, number>

export const NEUTRAL: Face = {
  'lid.L': 0, 'lid.R': 0, 'eye.x': 0, 'eye.y': 0, pupil: 1, 'brow.L': 0, 'brow.R': 0, browAngle: 0,
  'mouth.open': 0, 'mouth.round': 0, smile: 0, cheek: 0, tear: 0, squint: 0,
  'hand.L.open': 0.55, 'hand.R.open': 0.55, 'hand.L.point': 0, 'hand.R.point': 0,
}

/** The five legacy expressions (Senang, Kaget, Sedih, Kesal, Tertawa) plus joy, as channel deltas from neutral. */
export const EXPRESSIONS: Record<string, Face> = {
  happy: { smile: 0.62, cheek: 0.35, 'brow.L': 0.08, 'brow.R': 0.08 },
  surprise: { 'brow.L': 1, 'brow.R': 1, browAngle: -0.25, 'mouth.open': 0.75, smile: -0.1, pupil: -0.55, 'lid.L': -0.15, 'lid.R': -0.15 },
  sad: { 'brow.L': 0.15, 'brow.R': 0.15, browAngle: -1, smile: -0.75, tear: 0.85, 'lid.L': 0.25, 'lid.R': 0.25, pupil: -0.12, 'eye.y': -0.35 },
  angry: { 'brow.L': -0.55, 'brow.R': -0.55, browAngle: 1, smile: -0.45, 'lid.L': 0.3, 'lid.R': 0.3, pupil: -0.22, 'mouth.open': 0.08 },
  laugh: { squint: 1, 'mouth.open': 0.8, smile: 1, cheek: 1, 'brow.L': 0.25, 'brow.R': 0.25 },
  joy: { squint: 0.55, 'mouth.open': 0.55, smile: 1, cheek: 0.9, 'brow.L': 0.35, 'brow.R': 0.35 },
  neutral: {},
  // Stick-cartoon set (Sticktoon Classic; proud, curious, confused, wink and relieved come from the FACS catalogue).
  smile: { smile: 0.6 },
  suspicious: { browAngle: 0.8, 'brow.L': -0.3, 'brow.R': -0.3, smile: -0.5, 'lid.L': 0.3, 'lid.R': 0.3 },
  thinking: { 'brow.R': 0.9, 'brow.L': 0.05, smile: -0.4, 'eye.x': 0.45, 'eye.y': 0.45 },
  scared: { browAngle: -1, 'brow.L': 0.4, 'brow.R': 0.4, 'mouth.open': 0.45, smile: -0.6, 'mouth.wave': 0.6 },
  shocked: { 'brow.L': 1, 'brow.R': 1, 'mouth.open': 0.8, 'mouth.round': 1, pupil: -0.3 },
  worried: { browAngle: -1, 'brow.L': 0.3, 'brow.R': 0.3, 'mouth.wave': 1, smile: -0.2 },
  tired: { 'lid.L': 0.85, 'lid.R': 0.85, smile: -0.55, browAngle: -0.3 },
}
export const EXPRESSION_ALIASES: Record<string, string> = { shock: 'surprise', mad: 'angry', senang: 'happy', kaget: 'surprise', sedih: 'sad', kesal: 'angry', tertawa: 'laugh' }
export const resolveExpression = (name: unknown, extra: Readonly<Record<string, unknown>> = {}): string | undefined => {
  const raw = String(name ?? '')
  if (raw in extra) return raw
  const n = raw.toLowerCase()
  const k = EXPRESSION_ALIASES[n] ?? n
  return k in extra ? k : k in EXPRESSIONS ? k : undefined
}

export type BlinkEvent = { readonly t: number; readonly dur: number }
/** Absolute blink times seeded by actor id and channel; independent of seek order. */
export function blinkEvents(seed: number, actor: string, duration: number): BlinkEvent[] {
  const out: BlinkEvent[] = []
  let t = 0.6 + 1.2 * rand01(seed, `${actor}/blink/start`, 0)
  for (let i = 0; t < duration + 1; i++) {
    const dur = 0.13 + 0.05 * rand01(seed, `${actor}/blink/dur`, i)
    out.push({ t, dur })
    // Occasional double blink.
    if (rand01(seed, `${actor}/blink/double`, i) < 0.18) { out.push({ t: t + dur + 0.08, dur }); t += dur + 0.08 }
    t += 1.8 + 3.2 * rand01(seed, `${actor}/blink/gap`, i)
  }
  return out
}
export function blinkAt(events: readonly BlinkEvent[], t: number): number {
  let v = 0
  for (const e of events) {
    if (t < e.t) break
    const u = (t - e.t) / e.dur
    if (u < 1) v = Math.max(v, u < 0.4 ? smoother(u / 0.4) : 1 - smoother((u - 0.4) / 0.6))
  }
  return v
}

const KNOWN = new Set<string>(FACE_CHANNELS)
/** Clamp the standard channels; custom channels (e.g. "antenna.wave", "lid.open") pass through unchanged. */
export const clampFace = (f: Face): Face => {
  const o: Face = {}
  for (const k of Object.keys(f)) {
    const v = f[k]
    if (!KNOWN.has(k)) { o[k] = Number.isFinite(v) ? v : 0; continue }
    o[k] = k === 'pupil' ? clamp(v, 0.25, 1.6) : k.startsWith('eye.') || k.startsWith('brow') || k === 'smile' ? clamp(v, -1, 1) : clamp(v, 0, 1)
  }
  return o
}
