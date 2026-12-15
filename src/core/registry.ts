// Extension points: verbs (gestures/acting) are trusted TS registered by versioned id.
// Scores reference verbs by name; recipes reference builders by id. Executable code never lives in JSON.
import type { Q, V3 } from './math.ts'
import type { Face } from './face.ts'
import type { Capability, Rig, Side } from './types.ts'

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
  readonly dur: number // track duration in seconds
  readonly u: number // local / dur, clamped 0..1
  readonly weight: number // envelope weight at t
  readonly opts: Readonly<Record<string, unknown>>
  readonly side: Side // resolved from opts.hand (default right)
  readonly rig: Rig
  readonly actor: string
  readonly seed: number
  /** Chest-space shoulder position per side (undefined when the rig has no such arm). */
  readonly shoulder: Readonly<Partial<Record<Side, V3>>>
  /** Shoulder → grip socket length at full extension. */
  readonly reach: number
  /** Resting arm goal per side (already includes gait swing). */
  readonly rest: Readonly<Partial<Record<Side, ArmGoal>>>
  /** World → chest space conversion at this frame. */
  readonly toChest: (world: V3) => V3
  readonly target: (id: string) => V3 | undefined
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
}

const verbs = new Map<string, VerbDef>()
export function registerVerb(def: VerbDef): void {
  const prev = verbs.get(def.verb)
  if (prev && prev.id !== def.id) {
    // Same verb, different version: the newest registration wins, explicitly.
  }
  verbs.set(def.verb, def)
}
export const getVerb = (verb: string): VerbDef | undefined => verbs.get(verb)
export const listVerbs = (): VerbDef[] => [...verbs.values()]
