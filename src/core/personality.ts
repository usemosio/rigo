// Personality: a small set of continuous parameters that shared motion code reads (gait, gestures, timing, idle).
// No actor-specific branches: a nervous robot and a nervous grandmother use the same numbers.
export type Personality = {
  /** 0 lethargic … 1 bouncy: tempo, amplitude, bob. */
  readonly energy: number
  /** 0 relaxed … 1 tense: smaller, quicker, more fidgety movement, raised shoulders. */
  readonly tension: number
  /** 0 timid … 1 assured: posture, gesture size, gaze steadiness. */
  readonly confidence: number
  /** 0 young … 1 elderly: slower onsets, shorter strides, stoop. */
  readonly age: number
  /** 0 restrained … 1 exaggerated: overshoot, follow-through. */
  readonly expressiveness: number
}

export const NEUTRAL_PERSONALITY: Personality = { energy: 0.5, tension: 0.3, confidence: 0.5, age: 0.3, expressiveness: 0.5 }

export const PERSONALITIES = {
  neutral: NEUTRAL_PERSONALITY,
  shy: { energy:.38, tension:.77, confidence:.05, age:.28, expressiveness:.45 },
  serious: { energy:.55, tension:.72, confidence:.87, age:.32, expressiveness:.08 },
  clumsy: { energy:.67, tension:.68, confidence:.32, age:.27, expressiveness:1 },
  confident: { energy: 0.6, tension: 0.15, confidence: 0.95, age: 0.3, expressiveness: 0.6 },
  nervous: { energy: 0.6, tension: 0.9, confidence: 0.15, age: 0.3, expressiveness: 0.55 },
  elderly: { energy: 0.3, tension: 0.35, confidence: 0.6, age: 0.95, expressiveness: 0.45 },
  energetic: { energy: 0.95, tension: 0.3, confidence: 0.75, age: 0.15, expressiveness: 0.85 },
  lazy: { energy: 0.1, tension: 0.05, confidence: 0.5, age: 0.35, expressiveness: 0.25 },
  angry: { energy: 0.75, tension: 0.85, confidence: 0.8, age: 0.35, expressiveness: 0.7 },
  exhausted: { energy: 0.05, tension: 0.2, confidence: 0.3, age: 0.5, expressiveness: 0.2 },
  playful: { energy: 0.85, tension: 0.2, confidence: 0.7, age: 0.15, expressiveness: 0.95 },
} as const satisfies Record<string, Personality>
export type PersonalityName = keyof typeof PERSONALITIES

export function resolvePersonality(p: PersonalityName | Partial<Personality> | undefined): Personality {
  if (!p) return NEUTRAL_PERSONALITY
  if (typeof p === 'string') { const v = PERSONALITIES[p]; if (!v) throw new Error(`Unknown personality "${p}". Known: ${Object.keys(PERSONALITIES).join(', ')}`); return v }
  return { ...NEUTRAL_PERSONALITY, ...p }
}

/** Derived motion factors used by shared samplers. All are 1 for the neutral personality. */
export function motionFactors(p: Personality) {
  return {
    tempo: 0.75 + 0.5 * p.energy - 0.3 * (p.age - 0.3),            // speed of gestures and cadence
    amplitude: 0.7 + 0.5 * p.energy + 0.3 * (p.confidence - 0.5) - 0.25 * (p.tension - 0.3) + 0.2 * (p.expressiveness - 0.5),
    stride: 1 - 0.35 * (p.age - 0.3) - 0.25 * (p.tension - 0.3) + 0.15 * (p.confidence - 0.5) + 0.1 * (p.energy - 0.5),
    bob: 0.6 + 0.9 * p.energy - 0.3 * p.age,
    armSwing: 0.6 + 0.6 * p.energy + 0.3 * (p.confidence - 0.5) - 0.4 * (p.tension - 0.3) - 0.3 * (p.age - 0.3),
    stoop: Math.max(0, 0.35 * (p.age - 0.4)) + Math.max(0, 0.25 * (0.4 - p.confidence)) + Math.max(0, 0.2 * (0.3 - p.energy)),
    fidget: Math.max(0, p.tension - 0.4) * 1.6,
    overshoot: 0.6 + 0.8 * p.expressiveness,
    onsetLag: 0.02 + 0.12 * p.age + 0.06 * (1 - p.energy) - 0.04 * p.tension,
  }
}
export type MotionFactors = ReturnType<typeof motionFactors>
