// Extension points: verbs (gestures/acting) are trusted TS registered by versioned id.
// Scores reference verbs by name; recipes reference builders by id. Executable code never lives in JSON.
import type { Q, V3 } from './math.ts'
import type { Face } from './face.ts'
import type { Capability, Rig, Side } from './types.ts'
import { BUILTIN_VERBS } from './gestures.ts'

/** Arm goal in CHEST space (meters, relative to the chest joint). */
export type ArmGoal = {
  readonly target: V3 // where the grip socket should be
  readonly pole: V3 // direction the elbow bends toward
  readonly hand?: Q // hand orientation in chest space (default: fingers along the arm, palm inward)
  readonly open?: number
  readonly point?: number
}

export type BodyDelta = Partial<Record<
  'pelvisX' | 'pelvisY' | 'spinePitch' | 'spineRoll' | 'spineYaw' | 'chestPitch' | 'chestRoll' | 'chestYaw' | 'headPitch' | 'headYaw' | 'headRoll',
  number>>

export type GestureCtx = {
  readonly t: number // absolute seconds
  readonly local: number // seconds since the track started, shifted by personality offset
  readonly start: number // absolute track start (seconds); use t - start for timing that must not be shifted (speech)
  readonly dur: number // track duration in seconds
  readonly u: number // local / dur, clamped 0..1
  readonly weight: number // envelope weight at t
  readonly opts: Readonly<Record<string, unknown>>
  readonly side: Side // resolved from opts.hand (default right)
  readonly rig: Rig
  readonly actor: string
  readonly seed: number
  /** Personality of the actor (neutral when the recipe has none). */
  readonly personality: import('./personality.ts').Personality
  /** Chest-space shoulder position per side (undefined when the rig has no such arm). */
  readonly shoulder: Readonly<Partial<Record<Side, V3>>>
  /** Shoulder → grip socket length at full extension. */
  readonly reach: number
  /** Resting arm goal per side (already includes gait swing). */
  readonly rest: Readonly<Partial<Record<Side, ArmGoal>>>
  /** Arm goal per side from the layers applied before this one (lower priority, carries, seat) — start gestures here so
   *  overlapping actions blend from the current pose instead of snapping back to rest. Equals `rest` outside arms(). */
  readonly prior: Readonly<Partial<Record<Side, ArmGoal>>>
  /** World → chest space conversion at this frame. */
  readonly toChest: (world: V3) => V3
  readonly target: (id: string) => V3 | undefined
  /** Channels of a named expression (built-in or from an extension); undefined if unknown. */
  readonly expression: (name: unknown) => Readonly<Record<string, number>> | undefined
}

export type VerbDef = {
  readonly id: string // versioned, e.g. "mosio.wave@1"
  readonly verb: string
  /** Capabilities required for the given options. */
  readonly requires?: (opts: Readonly<Record<string, unknown>>) => readonly Capability[]
  /** Verbs to try, in order, when requirements are missing (explicit fallback). */
  readonly fallbacks?: readonly string[]
  /** Envelope ramps in seconds. */
  readonly envelope?: { readonly in: number; readonly out: number }
  /** Higher priority arm layers are applied later (override earlier ones by weight). */
  readonly priority?: number
  readonly arms?: (c: GestureCtx) => Partial<Record<Side, ArmGoal>>
  readonly body?: (c: GestureCtx) => BodyDelta
  /** Face channel deltas (from neutral) at full weight. `replacesBaseline` fades the default expression. */
  readonly face?: (c: GestureCtx) => Face
  readonly replacesBaseline?: boolean
  /** Gaze target: a world point, a target id, or null. */
  readonly gaze?: (c: GestureCtx) => V3 | string | null
  /** Handled by the compiler/sampler directly (locomotion, contacts). */
  readonly core?: boolean
  /** Body parts this verb may drive (default all). A track can narrow it with opts.mask. */
  readonly parts?: readonly MaskPart[]
  /** Compile-time checks for the track's options (diagnostics with remedies). */
  readonly validate?: (opts: Readonly<Record<string, unknown>>, rig: Rig) => readonly { code: string; severity: 'info' | 'warning' | 'error'; suggestion: string }[]
}
export type MaskPart = 'arm.L' | 'arm.R' | 'body' | 'head' | 'face' | 'gaze'

/** Identity helper that types a verb definition. Pass verbs explicitly (extensions / compile input). */
export const defineVerb = (def: VerbDef): VerbDef => def

/** A pure (renderer-free) extension: verbs and other trusted TS contributions, passed by value. */
export type Extension = {
  readonly id: string
  readonly verbs?: readonly VerbDef[]
  /** Extra fallbacks for existing verbs, e.g. { wave: ['lidFlap'] } for an actor without hands. */
  readonly fallbacks?: Readonly<Record<string, readonly string[]>>
  /** New named expressions (face channel values, built-in or custom channels), usable by react/express/emotion. */
  readonly expressions?: Readonly<Record<string, Readonly<Record<string, number>>>>
}
export const defineExtension = (e: Extension): Extension => e

const globalVerbs = new Map<string, VerbDef>()
let builtins: Map<string, VerbDef> | undefined
const builtinMap = () => (builtins ??= new Map(BUILTIN_VERBS.map(v => [v.verb, v])))
/** Convenience global registration (kept for compatibility). Prefer passing verbs explicitly. */
export function registerVerb(def: VerbDef): void { globalVerbs.set(def.verb, def) }
/** Resolve a verb: explicit list first, then globally registered, then built-in. */
export function getVerb(verb: string, explicit?: readonly VerbDef[]): VerbDef | undefined {
  return explicit?.find(v => v.verb === verb) ?? globalVerbs.get(verb) ?? builtinMap().get(verb)
}
export function listVerbs(explicit?: readonly VerbDef[]): VerbDef[] {
  const m = new Map(builtinMap()); for (const [k, v] of globalVerbs) m.set(k, v); for (const v of explicit ?? []) m.set(v.verb, v)
  return [...m.values()]
}
