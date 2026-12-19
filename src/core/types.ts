// Public data contract (serializable). Executable code never lives in these objects.
import type { Anchor, Q, V3 } from './math.ts'

export type Side = 'L' | 'R'
/** Exact rational frame clock: t = frame × fpsDen / fpsNum. */
export type Clock = { readonly fpsNum: number; readonly fpsDen: number }

export type JointDef = { readonly id: string; readonly parent: string | null; readonly rest: Anchor }
export type SocketDef = { readonly joint: string; readonly local: Anchor }

/** Bilateral humanoid measurements in meters. Rest pose: facing +Z, anatomical right along −X, root on the floor. */
export type Proportions = {
  readonly height: number
  readonly pelvisHeight: number
  readonly hipWidth: number // half distance between hip joints
  readonly hipDrop: number // hip joint below pelvis joint
  readonly ankleHeight: number
  readonly thighRatio: number // thigh / (thigh + shin)
  readonly stanceWidth: number // half distance between feet when standing
  readonly footLength: number
  readonly spine: number // pelvis → spine
  readonly chest: number // spine → chest
  readonly neck: number // chest → neck
  readonly headPivot: number // neck → head pivot
  readonly headCenter: number // head pivot → visual head centre (for gaze origin)
  readonly headRadius: number
  readonly shoulderWidth: number // half distance between shoulder joints
  readonly shoulderHeight: number // shoulder above chest joint
  readonly upperArm: number
  readonly forearm: number
  readonly gripDistance: number // wrist → grip socket along the fingers
  readonly armSpread: number // radians: resting hand target splay away from the body
  readonly torsoDepth?: number // front of torso ahead of the spine (used to keep reaches out of the belly)
}

export type Capability =
  | 'locomotion.biped' | 'arm.left' | 'arm.right' | 'grip.left' | 'grip.right'
  | 'face.eyes' | 'face.brows' | 'face.mouth' | 'gaze' | 'antenna' | (string & {})

export type Rig = {
  readonly id: string
  readonly version: number
  readonly height: number
  readonly joints: readonly JointDef[]
  readonly sockets: Readonly<Record<string, SocketDef>>
  readonly capabilities: readonly Capability[]
  readonly dims: Proportions & { readonly legLength: number; readonly thigh: number; readonly shin: number; readonly armLength: number }
}

export type Pose = {
  readonly root: Anchor
  readonly local: Readonly<Record<string, Anchor>>
  /** Face and hand channels; keys are stable per recipe. */
  readonly face: Readonly<Record<string, number>>
  readonly gazeWorld?: V3
  readonly contacts: readonly { socket: string; target: string; weight: number }[]
  /** World transforms of socket-bound props (e.g. "cup"). */
  readonly props: Readonly<Record<string, Anchor>>
  /** Distance travelled along the root path so far (meters); drives wheels, treads, rolling bodies. */
  readonly travel?: number
  /** Props currently held in hand (for multi-actor ownership and handovers). */
  readonly holding?: readonly string[]
}

export type Diagnostic = {
  readonly code: string
  readonly actor: string
  readonly frame: number
  readonly joint?: string
  readonly target?: string
  readonly observed?: number
  readonly limit?: number
  readonly unit?: string
  readonly severity: 'info' | 'warning' | 'error'
  readonly suggestion: string
}

/** One time-bounded instruction. Frames are zero based, end exclusive, on the score clock. */
export type Track = {
  readonly id: string
  readonly verb: string
  readonly start: number
  readonly end: number
  readonly opts: Readonly<Record<string, unknown>>
}

export type Score = Clock & {
  readonly durationFrames: number
  readonly tracks: readonly Track[]
}

/** Immutable world targets the performance refers to by id (positions in meters). */
export type WorldTargets = Readonly<Record<string, V3>>

export type PropDef = {
  readonly id: string
  /** Socket on the prop that hands grip, expressed in prop space. */
  readonly handle: V3
  /** Visual model name for renderers ("cup", "newspaper", "bowl", … or a custom definePropModel). */
  readonly model?: string
  /** Named grip points in prop space; two-handed carries use "left" and "right". */
  readonly sockets?: Readonly<Record<string, V3>>
  /** Rest pose of the prop in world space (computed by the stage/binding). */
  readonly rest: Anchor
}

/** An actor recipe: identity, rig source and style parameters. Pure data. */
export type Recipe = {
  readonly id: string // versioned builder id, e.g. "mosio.grandpa@1"
  readonly actor: string // stable actor id used for seeds, e.g. "grandpa"
  readonly proportions: Proportions
  readonly capabilities: readonly Capability[]
  readonly faceChannels?: readonly string[]
  /** Style data consumed only by adapters. Changing it never changes motion. */
  readonly style: Readonly<Record<string, unknown>>
  /** Personality timing offset in seconds (gesture onset lag). */
  readonly timingOffset?: number
  /** Continuous personality parameters read by shared motion code. */
  readonly personality?: import('./personality.ts').Personality
  /** Motion style: steps = hold each pose N frames (stop-motion); snap 0..1 = sharper, mechanical transitions. */
  readonly motion?: { readonly steps?: number; readonly snap?: number }
  /** Expression recipes of this character (face channels); a scene expression with one of these names uses it. */
  readonly expressions?: Readonly<Record<string, Readonly<Record<string, number>>>>
}

export type Q4 = Q
