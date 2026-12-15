// Score construction, validation, exact time conversion and seeded randomness.
import type { Clock, Score, Track } from './types.ts'

/** Exact frame → seconds. Doubling frame and fpsNum yields the identical double (same rational, correctly rounded). */
export const seconds = (frame: number, c: Clock): number => (frame * c.fpsDen) / c.fpsNum
export const frameAt = (t: number, c: Clock): number => (t * c.fpsNum) / c.fpsDen

export type TrackTuple = readonly [verb: string, start: number, end: number, opts?: Record<string, unknown>]

/** Build a score from fixture-style tuples. Track ids are stable: `${index}:${verb}`. */
export function scoreFromTuples(clock: Clock & { durationFrames: number }, tuples: readonly TrackTuple[]): Score {
  const tracks: Track[] = tuples.map(([verb, start, end, opts], i) => ({ id: `${String(i).padStart(3, '0')}:${verb}`, verb, start, end, opts: opts ?? {} }))
  const s: Score = { fpsNum: clock.fpsNum, fpsDen: clock.fpsDen, durationFrames: clock.durationFrames, tracks }
  validateScore(s)
  return s
}

export function validateScore(s: Score): void {
  if (!(Number.isInteger(s.fpsNum) && Number.isInteger(s.fpsDen) && s.fpsNum > 0 && s.fpsDen > 0)) throw new Error('score: fps must be a positive rational')
  if (!(Number.isInteger(s.durationFrames) && s.durationFrames > 0)) throw new Error('score: durationFrames must be a positive integer')
  const ids = new Set<string>()
  for (const t of s.tracks) {
    if (ids.has(t.id)) throw new Error(`score: duplicate track id ${t.id}`)
    ids.add(t.id)
    if (!(Number.isInteger(t.start) && Number.isInteger(t.end) && t.start >= 0 && t.start < t.end && t.end <= s.durationFrames))
      throw new Error(`score: track ${t.id} has invalid interval [${t.start}, ${t.end})`)
  }
}

/** Re-time a score onto another integer multiple of its frame rate (e.g. 24 → 48 fps) without changing seconds. */
export function retime(s: Score, factor: number): Score {
  if (!Number.isInteger(factor) || factor < 1) throw new Error('retime: factor must be a positive integer')
  return { ...s, fpsNum: s.fpsNum * factor, durationFrames: s.durationFrames * factor, tracks: s.tracks.map(t => ({ ...t, start: t.start * factor, end: t.end * factor })) }
}

/** FNV-1a 32-bit. */
export function hash32(str: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) }
  return h >>> 0
}
/** Deterministic uniform in [0,1) keyed by (seed, key, index). Never depends on call order. */
export function rand01(seed: number, key: string, index: number): number {
  let a = (hash32(key) ^ Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul(index + 1, 0x85ebca6b)) >>> 0
  a = (a + 0x6d2b79f5) >>> 0
  let t = Math.imul(a ^ (a >>> 15), 1 | a)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
