import {resolvePersonality} from '../core/personality.ts'
import {screenArms} from '../acting/screen.ts'
export {domTargets,type Direction,screenTarget,type ScreenPoint} from '../acting/screen.ts'
// Scene authoring (entry: @usemosio/rigo/scene). An agent describes WHAT happens, in seconds: who the
// character is, where it walks, which objects it takes, shows or drinks from, its gestures, where it looks,
// its expressions and lines, and the camera. evaluateScene() turns that into a pure, deterministic function
// of time (locomotion is simulated once and cached; every other layer is evaluated per frame), so any frame
// can be sampled in any order with the same result. No DOM and no renderer here: @usemosio/rigo/player draws it.
//
// Contract: `version: 1`. New optional fields may be added; existing fields keep their meaning.
import { character, type CharacterSpec } from '../author/character.ts'
import { rigFromRecipe } from '../core/recipe.ts'
import { EXPRESSIONS, NEUTRAL } from '../core/face.ts'
import { type Anchor, type Q, type V3, smooth, compose, invert, qMul, qNorm, qSlerp, qX, qY, qZ } from '../core/math.ts'
import { socketPoint, worldJoints } from '../core/rig.ts'
import type { Diagnostic, Pose, PropDef, Recipe, Rig } from '../core/types.ts'
import type { Shape } from '../core/grasp.ts'
import { type ArmAction, type GestureName, type HandleAction, type HandledObject, type Presentation, type Support, RECEIVE_HOLD_U, realTime, warpFor } from '../core/handling.ts'
import { handlingPerformance, type HandlingPerformance, type HandlingSample } from '../locomotion/performance.ts'
import { capabilities, withSceneDefaults, type SceneActionName } from '../characters/capabilities.ts'
import { actingProblems, cartoonActing, type ActingOptions } from '../acting/cartoon.ts'
import { WALK_STYLES, walkStyleLayer, type WalkStyle, type WalkStyleName } from '../acting/walk.ts'
import { CARTOON_WALK, cartoonWalk } from '../acting/cartoon-walk.ts'
import { applyPosture, postureProblems, type PostureCue } from '../acting/posture.ts'
import { applyTwoHands, twoHandProblems, type CarryCue, type PullCue, type TwoHandObject } from '../acting/two-hands.ts'
export type { CarryCue, PullCue } from '../acting/two-hands.ts'
export { POSTURE_KINDS, type PostureCue } from '../acting/posture.ts'
import { applyFacs, headAt, isFacialExpression, unknownAus, FACIAL_EXPRESSIONS, HEAD_GESTURES, HEAD_GESTURE_NAMES, headGestureDuration, type FacsCue, type HeadCue } from '../acting/facs.ts'
export { AU_CHANNELS, FACIAL_EXPRESSIONS, FACIAL_EXPRESSION_NAMES, HEAD_GESTURES, HEAD_GESTURE_NAMES, facsToChannels } from '../acting/facs.ts'
export { ACTING_POSES, ACTING_POSE_NAMES, actingProblems, cuesFromSpeech, type Reaction, type ActingCue, type ActingOptions, type ActingPose, type ActingPoseName } from '../acting/cartoon.ts'
import { evaluateShot, performance as shotPerformance, shot, fixedCamera } from '../shot.ts'
import { sample as sampleShot } from '../core/sample.ts'
import type { TrackTuple } from '../core/score.ts'
import type { WalkSegment } from '../locomotion/index.ts'

export const SCENE_VERSION = 1 as const

/** Floor point: x (screen right in the default camera) and z (towards the default camera), metres. */
export type FloorPoint = readonly [x: number, z: number]
/** World point: x, y (up), z, metres. The floor is y = 0. */
export type Point = V3

export type SceneObject = {
  readonly id: string
  /** The solid the hand grips (centre at `at`). Sizes in metres. */
  readonly shape: Shape
  /** Centre of the solid at rest. Put it on the table: y = table top + half its height. */
  readonly at: Point
  /** Turn about the vertical axis (radians). */
  readonly yaw?: number
  /** How the player draws it. Default from the shape: cylinder → bottle, sphere → fruit, box → box. */
  readonly look?: 'bottle' | 'cup' | 'fruit' | 'box' | 'plain' | 'magnifier'
  /** Main colour of the drawn model (CSS colour). */
  readonly color?: string
}

/** A table top (a slab) objects rest on. `center` is the centre of the slab; `size` is [width, thickness, depth]. */
export type SceneTable = { readonly center: Point; readonly size: V3; readonly yaw?: number; readonly color?: string }

export type Hand = 'L' | 'R'

/** Take an object, present it (or drink from it), put it back where it was and let go. Seconds. */
export type HandleObject = {
  readonly object: string
  readonly hand?: Hand
  readonly start: number
  /** The whole take–present–return; at least 2.5 s reads naturally (4–5 s is relaxed). */
  readonly end: number
  /** 'show' (default) lifts and presents it; 'drink' brings a cup's rim to the lips. */
  readonly use?: 'show' | 'drink'
  readonly present?: Presentation
  /** Keep the object upright the whole time (a full cup, a lantern): no tilt towards the viewer when presented. */
  readonly level?: boolean
  /**
   * Where to put it down at the end, on the table (default: where it was taken from). For a received object the
   * default is the table under the handover point, a little towards the receiver.
   */
  readonly place?: Point
  /**
   * Multi-actor scenes: hand the object to another actor instead of putting it down. The giver carries it to the
   * handover point (`at`, default: between the two, below the shoulders) and holds it there until the receiver
   * has a grip; then the giver's fingers open. The receiver needs an action with `from` naming the giver.
   */
  readonly give?: { readonly actor: string; readonly at?: Point }
  /**
   * Multi-actor scenes: take the object from another actor's hand (that actor's action has `give`). The start is
   * derived (the grip closes just before the giver lets go), so give only `end`; a `start` is refused.
   */
  readonly from?: string
}
/** A received object (from another actor's hand): like HandleObject, but its start is derived. */
export type ReceiveObject = Omit<HandleObject, 'start' | 'give'> & { readonly from: string; /** Derived by scene(); leave it out. */ readonly start?: number }
/** A gesture with one arm. Seconds. */
export type Gesture = {
  readonly gesture: GestureName
  readonly hand?: Hand
  readonly start: number
  readonly end: number
  /** What it is aimed at: a world point, an object id, 'camera' (the viewer) or another actor. Default: the viewer. */
  readonly target?: Point | string | ActorRef
  /** Waves, or fist closings, during the hold. */
  readonly cycles?: number
}
export type SceneAction = HandleObject | ReceiveObject | Gesture

/** Another actor of a multi-actor scene, as a target. `part` defaults to 'head' for looks and gestures. */
export type ActorRef = { readonly actor: string; readonly part?: 'head' | 'chest' | 'body' | 'hand.L' | 'hand.R' }
/** Walk towards another actor and stop `distance` metres from them (default 0.9), facing them. */
export type WalkToActor = { readonly actor: string; readonly distance?: number }
const isActorRef = (x: unknown): x is ActorRef => !!x && typeof x === 'object' && !Array.isArray(x) && typeof (x as ActorRef).actor === 'string'

export type Walk = {
  /** Set false to prevent a previous walk from pulling this cue forward. */
  readonly chain?: boolean
  /** Where to walk: a floor point, 'table' (the spot in front of the table the arm reaches every object from) or another actor (multi-actor scenes). */
  readonly to: FloorPoint | 'table' | WalkToActor
  /** When the walk starts (seconds). */
  readonly at: number
  /** Which way to face after arriving (world yaw, radians; 0 = towards the default camera). */
  readonly face?: number
  /** 'walk' (default) or 'run' (a jog), or sprint (alias cartoon-sprint, distance-driven flight, heel recovery and arm swing). */
  readonly pace?: 'walk' | 'run' | 'sprint' | 'cartoon-sprint'
}

/** Look at a point, an object id, 'camera', or another actor (multi-actor scenes; the gaze follows them as they move). */
export type Look = { readonly at: Point | string | ActorRef; readonly start: number; readonly end: number }

export type ExpressionName = 'neutral' | 'happy' | 'joy' | 'surprise' | 'sad' | 'angry' | 'laugh'
/**
 * A facial expression from `start` to `end` (seconds). `name` is one of the classic presets (happy, joy, surprise,
 * sad, angry, laugh, neutral) or one of the FACS catalog (FACIAL_EXPRESSION_NAMES: curious, skeptical, wistful,
 * pleading, wink, raise_eyebrows, …); or give `aus` (Action Unit weights, e.g. { AU1: 0.4, AU12_L: 0.3 }) for your
 * own. Catalog beats (wink, raise_eyebrows, …) play their own envelope from `start`, so `end` is optional for them.
 */
export type ExpressionCue = { readonly name?: ExpressionName | (string & {}); readonly aus?: Readonly<Record<string, number>>; readonly amount?: number; readonly start: number; readonly end?: number }
/** A head gesture (HEAD_GESTURE_NAMES: nod, nod_small, shake, tilt, bow) at `at` seconds; `amount` scales, `speed` > 1 is faster. */
export type HeadGesture = HeadCue
/**
 * Low-level override of face channels with keyframes `[seconds, value]` (deterministic, seekable). Between its first
 * and last key the channel follows the keys exactly ('smooth' or 'linear' between keys, 'step' holds); outside, it
 * blends back to the procedural value over `blend` seconds (default 0.2). Any channel, including custom ones and
 * `body.stretch` (squash and stretch, + stretches).
 */
export type FaceKeys = { readonly channel: string; readonly keys: readonly (readonly [number, number])[]; readonly ease?: 'smooth' | 'linear' | 'step'; readonly blend?: number }
/**
 * Low-level override of a joint's local rotation with keyframes `[seconds, [x, y, z]]` (radians, XYZ Euler).
 * 'add' (default) adds to the procedural rotation; 'set' replaces it. Joints: the rig's ids (pelvis, spine, chest,
 * neck, head, shoulder.L/R, elbow.L/R, wrist.L/R, hip.L/R, knee.L/R, ankle.L/R). Outside the keys it blends back.
 */
export type PoseKeys = { readonly joint: string; readonly keys: readonly (readonly [number, readonly [number, number, number]])[]; readonly mode?: 'add' | 'set'; readonly ease?: 'smooth' | 'linear' | 'step'; readonly blend?: number }

/** One phoneme (IPA-like, as produced by common TTS aligners) from `start` to `end` seconds. */
export type Phone = readonly [start: number, end: number, phone: string]
/**
 * A spoken line. With `phones`, the mouth follows them exactly (from your TTS or aligner). With `text` only,
 * the mouth is approximated from the letters spread evenly between `start` and `end` (good for Indonesian and
 * other phonetic spellings; English is rougher). The audio itself is the host's: play it on its timeline.
 */
export type SpeechLine = { /** Absolute seconds of stressed words for cartoon gestures. */ readonly beats?: readonly number[]; readonly start: number; readonly end?: number; readonly text?: string; readonly phones?: readonly Phone[] }

export type CameraAim = 'body' | 'chest' | 'head' | 'hand' | 'table' | Point
/** Orthographic camera key: aim, visible height (metres), angle around the actor (radians, 0 = front). */
export type CameraKey = { readonly at: number; readonly aim: CameraAim; readonly size: number; readonly angle?: number; readonly lift?: number; /** Multi-actor scenes: whose body/chest/head/hand the aim refers to (default: the first actor). */ readonly actor?: string }

export type SceneSpec = {
  readonly version?: typeof SCENE_VERSION
  /** Seconds. */
  readonly duration: number
  /** Frames per second of the scene clock. Default 30 (Mosio's). Any host time is accepted when seeking. */
  readonly fps?: number
  /** Output size in pixels for rendering and export. Default [1080, 1920] (portrait). */
  readonly size?: readonly [number, number]
  readonly seed?: number
  readonly name?: string
  /** The character (single-actor scene), as for character(). Give either `character` or `actors`. */
  readonly character?: CharacterSpec
  /**
   * Several characters in one shared world (multi-actor scene), by id. Each has its own timing; they share the
   * table, the objects (one owner at a time) and the world coordinates, and can look, point and walk at each other.
   * Evaluate with evaluateWorld().
   */
  readonly actors?: Readonly<Record<string, ActorSpec>>
  /** Where the character stands at 0 s and which way it faces (world yaw, 0 = towards the default camera). */
  readonly start?: { readonly at?: FloorPoint; readonly facing?: number }
  readonly walks?: readonly Walk[]
  readonly table?: SceneTable
  readonly objects?: readonly SceneObject[]
  readonly actions?: readonly SceneAction[]
  readonly looks?: readonly Look[]
  readonly expressions?: readonly ExpressionCue[]
  /** Head gestures from the catalog (nod, nod_small, shake, tilt, bow). One at a time. */
  readonly head?: readonly HeadGesture[]
  /** Low-level face channel keyframes; they win over everything procedural (see FaceKeys). */
  readonly faceKeys?: readonly FaceKeys[]
  /** Low-level joint rotation keyframes; applied after every procedural layer (see PoseKeys). */
  readonly poseKeys?: readonly PoseKeys[]
  /** Crouch or sit for a while: the pelvis drops, the trunk leans, the feet stay planted (see PostureCue). */
  readonly postures?: readonly PostureCue[]
  /** Carry an object with both hands: pick it up, carry it (walks may happen meanwhile), put it down (see CarryCue). */
  readonly carries?: readonly CarryCue[]
  /** Pull a vertical rope hand over hand (see PullCue). */
  readonly pulls?: readonly PullCue[]
  /** 'auto' (default): natural blinking; or the blink times in seconds; or false. */
  readonly blinks?: 'auto' | readonly number[] | false
  readonly speech?: readonly SpeechLine[]
  /**
   * Experimental. Acting style: 'cartoon' (or options) adds a performance layer: a pose on every phrase of speech,
   * pose-to-pose timing with anticipation and overshoot, accents on stressed words, squash and stretch, bigger faces.
   * Default: none (the motion systems alone).
   */
  readonly acting?: 'cartoon' | ActingOptions
  /** Cartoon defaults for acting and walking. Explicit acting and walkStyle settings take priority. */
  readonly motionStyle?: 'cartoon'
  /**
   * How walks and turns are performed (feet stay where the motion system puts them): 'cartoon' (deep knee bend at each
   * landing, squash and stretch, big arm arcs; default for the cartoon, stickman and blocky foundations), 'natural'
   * (default otherwise), 'proud', 'tired', 'none' (the bare motion system), or your own parameters over 'natural'.
   * Turns are led by the head, then the chest, then the hips; the body banks into curves and leans into its speed;
   * shoulders counter-rotate against the step and the arms swing with drag.
   */
  readonly walkStyle?: WalkStyleName | 'none' | Partial<WalkStyle>
  /** Camera keys, eased between; or 'follow' (default): a full-body shot that follows the character. */
  readonly camera?: readonly CameraKey[] | 'follow'
  /** Floor and background colours; 'transparent' background for compositing over other layers. */
  readonly stage?: {
    readonly background?: string | 'transparent'
    readonly floor?: string | false
    /** A round floor of this radius (metres) centred under the action, instead of an endless one. With a transparent
     *  background its far edge reads as the line where the floor meets whatever the host draws behind. */
    readonly floorRadius?: number
    /** Centre of the round floor (default: the table, else the start point). */
    readonly floorCenter?: FloorPoint
  }
}

export type Scene = SceneSpec & { readonly kind: 'rigo.scene'; readonly version: typeof SCENE_VERSION; readonly fps: number; readonly size: readonly [number, number]; readonly frames: number }

const isGestureAction = (a: SceneAction): a is Gesture => 'gesture' in a
/** ' (did you mean "x"?)' for a close name, else ''. */
function near(name: string, names: readonly string[]): string {
  const lev = (a: string, b: string) => { const d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t } } return d[b.length] }
  const best = [...names].sort((a, b) => lev(name, a) - lev(name, b))[0]
  return best && lev(name, best) <= Math.max(2, name.length / 3) ? ` (did you mean "${best}"?)` : ''
}

/** Times (seconds) of a give action: the object reaches the handover point, the giver's fingers start and finish opening. */
export function giveMarks(g: { readonly start: number; readonly end: number }) {
  const w = warpFor(g.end - g.start)
  return { arrive: g.start + realTime(w, 2.23), open: g.start + realTime(w, 3.7), released: g.start + realTime(w, 3.99) }
}
/**
 * Timing of a receive that ends at `end`, for a give action: the receiver's grip has closed just before the giver's
 * fingers open, and waits (`pause`) until they have opened before lifting.
 */
export function receiveTiming(g: { readonly start: number; readonly end: number }, end: number) {
  const m = giveMarks(g), pause = m.released - m.open + 0.12
  let start = m.open - 1.8
  for (let i = 0; i < 30; i++) start = m.open - 0.05 - realTime(warpFor(Math.max(0.5, end - start - pause)), RECEIVE_HOLD_U - 0.03)
  return { ...m, start, pause, reach: start + realTime(warpFor(Math.max(0.5, end - start - pause)), 0.8) }
}
const isReceive = (a: SceneAction): a is ReceiveObject => !isGestureAction(a) && typeof (a as ReceiveObject).from === 'string'
const isGive = (a: SceneAction): a is HandleObject => !isGestureAction(a) && !!(a as HandleObject).give

/** Fills the derived start of every received object (multi-actor scenes) and checks each handover pairs up. */
function deriveHandovers(actors: Readonly<Record<string, ActorSpec>>, duration: number, fail: (m: string) => never): Record<string, ActorSpec> {
  const names = Object.keys(actors), out: Record<string, ActorSpec> = {}
  for (const id of names) {
    const acts = actors[id].actions ?? []
    out[id] = !acts.some(isReceive) ? actors[id] : { ...actors[id], actions: acts.map((x, i) => {
      if (!isReceive(x)) return x
      const where = `actors.${id}.actions[${i}]`
      if (!names.includes(x.from)) fail(`${where}.from "${x.from}" is not one of the actors (${names.join(', ')})`)
      if (x.from === id) fail(`${where}: an actor cannot receive from itself`)
      const gives = (actors[x.from].actions ?? []).filter(isGive).filter(g => g.give!.actor === id && g.object === x.object)
      if (gives.length !== 1) fail(`${where} receives "${x.object}" from ${x.from}, so ${x.from} needs exactly one action { object: '${x.object}', …, give: { actor: '${id}' } } (found ${gives.length})`)
      const g = gives[0], r = receiveTiming(g, x.end)
      if (x.start !== undefined && Math.abs(x.start - +r.start.toFixed(6)) > 1e-6) fail(`${where} receives "${x.object}" from ${x.from}: its start is derived from the giver's action (${r.start.toFixed(2)} s); give only end`)
      if (r.start < 0) fail(`${where}: ${x.from} holds "${x.object}" out at ${r.open.toFixed(2)} s, too early for ${id} to reach for it; start the give later`)
      if (x.end - r.start - r.pause < 2.5) fail(`${where}: the receive starts at ${r.start.toFixed(2)} s (when ${x.from} holds it out) and needs at least ${(r.start + r.pause + 2.5).toFixed(2)} s as its end (take, pause for the giver to let go, present or drink, put down); end is ${x.end}`)
      if (x.end > duration + 1e-9) fail(`${where}.end ${x.end} is after the end of the scene (${duration} s)`)
      if (r.reach < r.arrive - 0.15) fail(`${where}: ${id}'s hand would arrive (${r.reach.toFixed(2)} s) before ${x.from} has brought "${x.object}" to the handover point (${r.arrive.toFixed(2)} s); make ${x.from}'s give action longer or ${id}'s receive end earlier`)
      return { ...x, start: +r.start.toFixed(6) } as unknown as HandleObject
    }) }
  }
  for (const id of names) for (const [i, g] of (actors[id].actions ?? []).entries()) {
    if (!isGive(g)) continue
    const where = `actors.${id}.actions[${i}]`, to = g.give!.actor
    if (!names.includes(to)) fail(`${where}.give.actor "${to}" is not one of the actors (${names.join(', ')})`)
    if (to === id) fail(`${where}: an actor cannot give to itself`)
    if (g.use === 'drink' || g.present || g.place) fail(`${where}: a give carries the object to the handover point; it cannot also drink, present or place`)
    if (!(actors[to].actions ?? []).some(x => isReceive(x) && x.from === id && x.object === g.object)) fail(`${where} gives "${g.object}" to ${to}, so ${to} needs an action { object: '${g.object}', from: '${id}', end } (its start is derived)`)
  }
  return out
}
/** Scenes default to articulated hands (contract v1): a character without `hands` keeps the V5.1 handling path. */

/** Validate a scene description and fill the defaults. Throws with a precise message on a mistake. */
export function scene(spec: SceneSpec): Scene {
  const fail = (m: string): never => { throw new Error(`scene: ${m}`) }
  if (spec.version !== undefined && spec.version !== SCENE_VERSION) fail(`version ${spec.version} is not supported (this package reads version ${SCENE_VERSION})`)
  if (!(spec.duration > 0)) fail('duration must be a positive number of seconds')
  const fps = spec.fps ?? 30
  if (!(fps > 0 && fps <= 120)) fail('fps must be in (0, 120]')
  const size = spec.size ?? [1080, 1920]
  if (!(size[0] > 0 && size[1] > 0)) fail('size must be [width, height] in pixels')
  if (spec.character && spec.actors) fail('give either character (one actor) or actors (several), not both')
  if (!spec.character && !spec.actors) fail('character is required (a character() spec), or actors for a multi-actor scene')
  // A profile supplies defaults. Existing explicit controls always win.
  function profile<T extends SceneSpec | ActorSpec>(a: T): T {
    if (a.motionStyle === undefined) return a
    if (a.motionStyle !== 'cartoon') fail('unknown motionStyle, expected cartoon')
    return { ...a, acting: a.acting ?? 'cartoon', walkStyle: a.walkStyle ?? 'cartoon' }
  }
  spec = profile(spec)
  const ids = new Set<string>()
  for (const o of spec.objects ?? []) { if (ids.has(o.id)) fail(`object id "${o.id}" is used twice`); ids.add(o.id) }
  let actorsOut: Record<string, ActorSpec> | undefined
  if (spec.actors) {
    const names = Object.keys(spec.actors)
    if (!names.length) fail('actors is empty')
    for (const id of names) if (!/^[A-Za-z][\w-]*$/.test(id)) fail(`actor id "${id}" must start with a letter (letters, digits, - and _)`)
    actorsOut = deriveHandovers(spec.actors, spec.duration, fail)
    for (const id of names) if (actorsOut[id].motionStyle !== undefined) actorsOut[id] = profile(actorsOut[id])
    spec = { ...spec, actors: actorsOut }
    for (const id of names) checkActor(spec, spec.actors![id], `actors.${id}`, fail, ids, new Set(names), id)
    // One owner at a time: two actors may not handle the same object at overlapping times, except a give and its
    // receive (the object changes hands while both hold it).
    const holds = names.flatMap(id => (spec.actors![id].actions ?? []).filter(a => !isGestureAction(a)).map(a => ({ id, x: a as HandleObject, o: (a as HandleObject).object, a: a.start!, b: a.end })))
    const pair = (x: typeof holds[0], y: typeof holds[0]) => (x.x.give?.actor === y.id && (y.x as ReceiveObject).from === x.id) || (y.x.give?.actor === x.id && (x.x as ReceiveObject).from === y.id)
    for (const x of holds) for (const y of holds) if (x !== y && x.id < y.id && x.o === y.o && x.a < y.b && y.a < x.b && !pair(x, y)) fail(`object "${x.o}" is handled by ${x.id} (${x.a}–${x.b} s) and ${y.id} (${y.a}–${y.b} s) at the same time; one owner at a time (to hand it over, use give on one and from on the other)`)
    // Walks towards other actors must not go round in a circle.
    const deps = new Map(names.map(id => [id, (spec.actors![id].walks ?? []).filter(w => isActorRef(w.to)).map(w => (w.to as WalkToActor).actor)]))
    const seen = new Set<string>(), stack = new Set<string>()
    const visit = (id: string, path: string[]) => { if (stack.has(id)) fail(`walks towards actors form a cycle: ${[...path, id].join(' → ')}`); if (seen.has(id)) return; stack.add(id); for (const d of deps.get(id) ?? []) visit(d, [...path, id]); stack.delete(id); seen.add(id) }
    for (const id of names) visit(id, [])
    if (spec.acting && spec.acting !== 'cartoon') { const bad = actingProblems(spec.acting, spec.duration); if (bad.length) fail(`acting: ${bad.join('; ')}`) }
    if (Array.isArray(spec.camera)) for (const [i, k] of spec.camera.entries()) if (k.actor !== undefined && !names.includes(k.actor)) fail(`camera[${i}].actor "${k.actor}" is not one of the actors (${names.join(', ')})`)
  } else checkActor(spec, spec as ActorSpec, '', fail, ids, undefined, undefined)
  if (typeof spec.walkStyle === 'string' && spec.walkStyle !== 'none' && !(spec.walkStyle in WALK_STYLES)) fail(`walkStyle: unknown style "${spec.walkStyle}"${near(spec.walkStyle, Object.keys(WALK_STYLES))} (${Object.keys(WALK_STYLES).join(', ')}, none)`)
  if (Array.isArray(spec.camera)) { if (!spec.camera.length) fail('camera needs at least one key (or "follow")'); for (const [i, k] of spec.camera.entries()) if (!(k.size > 0)) fail(`camera[${i}].size must be positive (visible height in metres)`) }
  return Object.freeze({ ...spec, ...(actorsOut ? { actors: actorsOut } : {}), kind: 'rigo.scene' as const, version: SCENE_VERSION, fps, size: [size[0], size[1]] as const, frames: Math.max(1, Math.round(spec.duration * fps)) })
}

/** Checks one actor's timing, actions and targets (the whole scene for a single-actor scene). */
function checkActor(spec: SceneSpec, a: ActorSpec, where: string, fail: (m: string) => never, ids: Set<string>, actors: Set<string> | undefined, self: string | undefined) {
  const at = (f: string) => where ? `${where}.${f}` : f
  if (!a.character) fail(`${at('character')} is required (a character() spec)`)
  for (const line of a.speech ?? []) {
    if (line.beats?.some((b,i,all)=>!Number.isFinite(b) || b<line.start || b>(line.end??spec.duration) || (i>0 && b<=all[i-1])))
      fail(at('speech beats must increase within the line'))
  }
  const caps = capabilities(withSceneDefaults(a.character))
  const inTime = (what: string, s0: number, s1: number) => { if (!(s0 >= 0 && s1 > s0 && s1 <= spec.duration + 1e-9)) fail(`${what}: start ${s0} / end ${s1} must satisfy 0 ≤ start < end ≤ duration (${spec.duration} s)`) }
  const ref = (what: string, x: unknown) => {
    if (!isActorRef(x)) return
    if (!actors) fail(`${what} targets actor "${x.actor}", but this is a single-actor scene (use actors: { ... })`)
    if (!actors!.has(x.actor)) fail(`${what} targets actor "${x.actor}", which is not one of the actors (${[...actors!].join(', ')})`)
    if (x.actor === self) fail(`${what}: an actor cannot target itself`)
  }
  for (const [i, x] of (a.actions ?? []).entries()) {
    inTime(at(`actions[${i}]`), x.start ?? 0, x.end)
    const name: SceneActionName = isGestureAction(x) ? x.gesture : x.use === 'drink' ? 'drink' : 'show'
    const cap = caps.actions[name]
    if (cap?.support === 'unsupported') fail(`${at(`actions[${i}]`)} "${name}" is not supported by character "${a.character.id}" (${caps.motionPath} motion, hands "${caps.hands.kind}"): ${cap.note}. See capabilities(character).`)
    if (!isGestureAction(x) && caps.motionPath === 'basic' && (isGive(x) || isReceive(x))) fail(`${at(`actions[${i}]`)}: handovers need articulated hands (character "${a.character.id}" holds objects on its hand socket only); use a stylized or cartoon character, or put the object down and let the other actor take it`)
    if (!isGestureAction(x) && !actors && (isGive(x) || isReceive(x))) fail(`${at(`actions[${i}]`)}: give and from hand an object between actors; this is a single-actor scene (use actors: { ... })`)
    if (!isGestureAction(x) && x.place) {
      const tb = spec.table
      if (tb) { const c = Math.cos(tb.yaw ?? 0), sn = Math.sin(tb.yaw ?? 0), dx = x.place[0] - tb.center[0], dz = x.place[2] - tb.center[2], lx = c * dx - sn * dz, lz = sn * dx + c * dz, top = tb.center[1] + tb.size[1] / 2
        if (Math.abs(lx) > tb.size[0] / 2 - 0.02 || Math.abs(lz) > tb.size[2] / 2 - 0.02 || x.place[1] < top) fail(`${at(`actions[${i}]`)}.place [${x.place.join(', ')}] must be on the table top (inside it, y ≥ ${top.toFixed(3)} + half the object's height)`) }
    }
    if (!isGestureAction(x)) { if (!ids.has(x.object)) fail(`${at(`actions[${i}]`)} takes "${x.object}", which is not in objects (${[...ids].join(', ') || 'none'})`); if (!spec.table) fail(`${at(`actions[${i}]`)}: objects are taken from a table; add scene.table`) }
    else { if (!['wave', 'point', 'palm', 'fist'].includes(x.gesture)) fail(`${at(`actions[${i}]`)}: unknown gesture "${x.gesture}" (wave, point, palm, fist)`); ref(at(`actions[${i}].target`), x.target) }
  }
  // One action per hand at a time (a hand that holds an object cannot also gesture). Gaze, expressions, speech,
  // walking and the other hand compose freely with it.
  const acts = a.actions ?? [], handOf = (x: SceneAction) => x.hand ?? (isGestureAction(x) ? 'R' : 'L')
  for (let i = 0; i < acts.length; i++) for (let j = i + 1; j < acts.length; j++) {
    const x = acts[i] as SceneAction & { start: number }, y = acts[j] as SceneAction & { start: number }
    if (handOf(x) === handOf(y) && x.start < y.end && y.start < x.end) fail(`${at(`actions[${i}]`)} and ${at(`actions[${j}]`)} both use the ${handOf(x)} hand at the same time (${Math.max(x.start, y.start)}–${Math.min(x.end, y.end)} s); one action per hand at a time: use the other hand (hand: '${handOf(x) === 'R' ? 'L' : 'R'}') or move one of them`)
  }
  const acting = (a as ActorSpec).acting ?? (where ? undefined : spec.acting)
  if (acting !== undefined && acting !== 'cartoon') { if (!acting || typeof acting !== 'object') fail(`${at('acting')} must be 'cartoon' or { style: 'cartoon', … }`); const bad = actingProblems(acting, spec.duration); if (bad.length) fail(`${at('acting')}: ${bad.join('; ')}`) }
  for (const [i, e] of (a.expressions ?? []).entries()) {
    const own = (a.character as { expressions?: Record<string, unknown> }).expressions ?? {}
    const w = at(`expressions[${i}]`), legacy = e.name !== undefined && (e.name in own || e.name in EXPRESSIONS) && !e.aus, beat = e.name !== undefined && FACIAL_EXPRESSIONS[e.name]?.kind === 'beat'
    if (e.name === undefined && !e.aus) fail(`${w}: give a name or aus`)
    if (e.name !== undefined && !(e.name in own) && !(e.name in EXPRESSIONS) && !isFacialExpression(e.name)) { const all = [...new Set([...Object.keys(own), ...Object.keys(EXPRESSIONS), ...Object.keys(FACIAL_EXPRESSIONS)])]; fail(`${w}: unknown expression "${e.name}"${near(e.name, all)} (${all.join(', ')})`) }
    if (e.aus) { const bad = unknownAus(e.aus); if (bad.length) fail(`${w}.aus: unknown Action Unit ${bad.join(', ')} (AU1, AU2, AU4–AU7, AU9, AU10, AU12, AU14, AU15, AU17–AU20, AU23, AU25, AU26, AU43, AU61–AU64; _L/_R for one side)`) }
    if (legacy || e.end !== undefined || !beat) inTime(w, e.start, e.end ?? (beat ? spec.duration : e.start + 2))
    else if (!(e.start >= 0 && e.start < spec.duration)) fail(`${w}.start must be inside the scene`)
  }
  const heads = [...(a.head ?? [])].map((h, i) => ({ h, i })).sort((x, y) => x.h.at - y.h.at)
  for (const { h, i } of heads) {
    if (!HEAD_GESTURES[h.gesture]) fail(`${at(`head[${i}]`)}: unknown head gesture "${h.gesture}"${near(h.gesture, HEAD_GESTURE_NAMES)} (${HEAD_GESTURE_NAMES.join(', ')})`)
    if (!(h.at >= 0 && h.at < spec.duration)) fail(`${at(`head[${i}]`)}.at must be inside the scene`)
    if (h.speed !== undefined && !(h.speed > 0.2 && h.speed <= 4)) fail(`${at(`head[${i}]`)}.speed must be in (0.2, 4]`)
  }
  for (let k = 1; k < heads.length; k++) { const p = heads[k - 1], q = heads[k]; if (p.h.at + headGestureDuration(p.h) > q.h.at + 1e-9) fail(`${at(`head[${p.i}]`)} (${p.h.gesture}, until ${(p.h.at + headGestureDuration(p.h)).toFixed(2)} s) and ${at(`head[${q.i}]`)} overlap; one head gesture at a time: start the second later or speed the first up`) }
  for (const [i, k] of (a.faceKeys ?? []).entries()) { if (typeof k.channel !== 'string' || !k.keys?.length) fail(`${at(`faceKeys[${i}]`)} needs a channel and at least one key`); for (let j = 1; j < k.keys.length; j++) if (!(k.keys[j][0] > k.keys[j - 1][0])) fail(`${at(`faceKeys[${i}]`)}.keys must be in increasing time order`) }
  { const bad = postureProblems((a as { postures?: readonly PostureCue[] }).postures ?? [], spec.duration); if (bad.length) fail(bad.map(b => at(b)).join('; ')) }
  { const x = a as { carries?: readonly CarryCue[]; pulls?: readonly PullCue[] }; const bad = twoHandProblems(x.carries ?? [], x.pulls ?? [], (spec.objects ?? []) as unknown as TwoHandObject[], spec.duration); if (bad.length) fail(bad.map(b => at(b)).join('; ')) }
  for (const [i, k] of (a.poseKeys ?? []).entries()) { if (typeof k.joint !== 'string' || !k.keys?.length) fail(`${at(`poseKeys[${i}]`)} needs a joint and at least one key`); for (let j = 1; j < k.keys.length; j++) if (!(k.keys[j][0] > k.keys[j - 1][0])) fail(`${at(`poseKeys[${i}]`)}.keys must be in increasing time order`) }
  if ((a as ActorSpec).listen !== undefined && !actors) fail(`${at('listen')}: listening reacts to other actors; this is a single-actor scene`)
  for (const [i, l] of (a.looks ?? []).entries()) { inTime(at(`looks[${i}]`), l.start, l.end); ref(at(`looks[${i}].at`), l.at) }
  if ((a.walks ?? []).length && caps.actions.walk.support === 'unsupported') fail(`${at('walks')}: character "${a.character.id}" cannot walk (${caps.actions.walk.note})`)
  for (const [i, w] of (a.walks ?? []).entries()) {
    if (w.pace !== undefined && !['walk', 'run', 'sprint', 'cartoon-sprint'].includes(w.pace)) fail('walks: invalid pace, use walk, run, sprint or cartoon-sprint')
    if ((w.pace === 'sprint' || w.pace === 'cartoon-sprint') && caps.motionPath === 'basic') fail('cartoon-sprint needs an articulated rig such as sticktoon')
    if (!(w.at >= 0 && w.at < spec.duration)) fail(`${at(`walks[${i}]`)}.at must be inside the scene`)
    if (w.to === 'table' && (i > 0 || !spec.table || (caps.motionPath === 'handling' && !(spec.objects ?? []).length))) fail(`${at(`walks[${i}]`)}.to = 'table' needs a table with objects and must be the first walk; give a floor point [x, z] otherwise`)
    ref(at(`walks[${i}].to`), w.to)
    if (isActorRef(w.to) && (w.to as WalkToActor).distance !== undefined && !((w.to as WalkToActor).distance! > 0.3)) fail(`${at(`walks[${i}].to`)}.distance must be more than 0.3 m`)
  }
}

export const isScene = (x: unknown): x is Scene => !!x && typeof x === 'object' && (x as Scene).kind === 'rigo.scene'

/** One actor of a multi-actor scene: the per-character fields of SceneSpec. */
export type ActorSpec = {
  readonly character: CharacterSpec
  readonly start?: { readonly at?: FloorPoint; readonly facing?: number }
  readonly walks?: readonly Walk[]
  readonly actions?: readonly SceneAction[]
  readonly looks?: readonly Look[]
  readonly expressions?: readonly ExpressionCue[]
  readonly head?: readonly HeadGesture[]
  readonly faceKeys?: readonly FaceKeys[]
  readonly poseKeys?: readonly PoseKeys[]
  readonly postures?: readonly PostureCue[]
  readonly carries?: readonly CarryCue[]
  readonly pulls?: readonly PullCue[]
  /**
   * Multi-actor scenes: listen while others speak. The listener looks at whoever is speaking (unless a look of yours
   * covers that time), gives small nods at the ends of their phrases and a brow flash at their questions. Your own
   * cues (looks, head, expressions) win. `nods: false` keeps the gaze only.
   */
  readonly listen?: boolean | { readonly nods?: boolean; readonly gaze?: boolean }
  readonly blinks?: 'auto' | readonly number[] | false
  readonly speech?: readonly SpeechLine[]
  /** Experimental: acting style for this actor (see SceneSpec.acting). */
  readonly acting?: 'cartoon' | ActingOptions
  /** Cartoon defaults for acting and walking. Explicit acting and walkStyle settings take priority. */
  readonly motionStyle?: 'cartoon'
  /** How this actor walks (see SceneSpec.walkStyle; default: the scene's). */
  readonly walkStyle?: WalkStyleName | 'none' | Partial<WalkStyle>
  /** Default: the scene's seed + the actor's index. */
  readonly seed?: number
}

/** Everything the renderer needs for one moment. */
export type SceneFrame = {
  readonly frame: number
  readonly t: number
  /** Final pose, face included (expressions, blinks, lip-sync, gaze). */
  readonly pose: Pose
  readonly world: Readonly<Record<string, Anchor>>
  readonly sockets: Readonly<Record<string, V3>>
  /** Object transforms (centre of each solid). */
  readonly props: Readonly<Record<string, Anchor>>
  /** Measurements of the handling layer (contact, grip, lift, IK miss…), for tools and tests. */
  readonly metrics: HandlingSample['metrics']
}

/** Orthographic view: camera position, the point it looks at, and the visible height in metres. */
export type View = { readonly position: V3; readonly target: V3; readonly height: number }

export type SceneEvaluation = {
  readonly scene: Scene
  readonly recipe: Recipe
  readonly rig: Rig
  readonly fps: number
  readonly frames: number
  readonly duration: number
  readonly diagnostics: readonly Diagnostic[]
  /** Corrective steps the engine added (to bring an object within reach). */
  readonly steps: HandlingPerformance['steps']
  /** Sample a frame; fractional frames are allowed (slow motion, other host rates). */
  sample(frame: number): SceneFrame
  /** Sample at a time in seconds (clamped to the scene). */
  sampleAt(seconds: number): SceneFrame
  /** The scene camera for a frame at an aspect ratio (width / height); `adjust` overrides it (preview orbit). */
  view(frame: number, aspect: number, adjust?: ViewAdjust): View
  /** Internal layer, for audits. Not part of the stable contract. */
  /** Internal layer, for audits: the handling performance (articulated hands only). Not part of the stable contract. */
  readonly performance: HandlingPerformance
  /** Which motion system drives this character: 'handling' (articulated hands) or 'basic' (semantic verbs). */
  readonly motionPath: 'handling' | 'basic'
}
export type ViewAdjust = { readonly aim?: CameraAim; readonly size?: number; readonly angle?: number; readonly orbit?: number; readonly zoom?: number }

const clampU = (x: number) => Math.min(1, Math.max(0, x))
const ramp = (x: number, a: number, b: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u) }
const gate = (t: number, a: number, b: number, c: number, d: number) => ramp(t, a, b) - ramp(t, c, d)
const smoother = (x: number, a: number, b: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * u * (u * (u * 6 - 15) + 10) }

// Mouth shapes per phoneme: [jaw opening, lip rounding, corner pull] (from the Pak Arif V5 reference).
const SHAPES: Record<string, readonly [number, number, number]> = { ɛ: [0.42, 0.06, 0.57], ɡ: [0.23, 0.05, 0.25], g: [0.23, 0.05, 0.25], a: [0.85, 0.03, 0.12], o: [0.61, 0.97, 0], u: [0.29, 1, 0], i: [0.25, 0, 0.86], ə: [0.43, 0.15, 0.2], e: [0.37, 0.02, 0.53], w: [0.22, 0.9, 0], s: [0.09, 0, 0.44], h: [0.44, 0.55, 0.04], l: [0.31, 0.2, 0.1], k: [0.28, 0.06, 0.12], n: [0.18, 0, 0.38], d: [0.18, 0, 0.25], t: [0.13, 0, 0.36], m: [0, 0, 0], b: [0, 0, 0], p: [0, 0, 0] }
const LETTER: Record<string, string> = { a: 'a', e: 'e', i: 'i', o: 'o', u: 'u', m: 'm', b: 'b', p: 'p', w: 'w', s: 's', c: 's', z: 's', j: 's', y: 'i', x: 'k', h: 'h', l: 'l', r: 'l', k: 'k', g: 'k', q: 'k', n: 'n', d: 'd', t: 't', f: 't', v: 'b' }
/** Approximate phones from text: letters spread evenly over the line (spaces and punctuation are short pauses). */
export function phonesFromText(text: string, start: number, end?: number): Phone[] {
  const chars = [...text.toLowerCase()]
  const slots: number[] = chars.map(c => (LETTER[c] ? 1 : /[\s]/.test(c) ? 0.6 : /[,.;:!?]/.test(c) ? 1.5 : 0))
  const total = slots.reduce((a, b) => a + b, 0) || 1
  const dur = end !== undefined ? end - start : total * 0.068
  const out: Phone[] = []
  let at = start
  chars.forEach((c, i) => { const d = (slots[i] / total) * dur; const ph = LETTER[c]; if (ph) out.push([at, at + d, ph]); at += d })
  return out
}
/**
 * Character timing from a TTS as phones, e.g. ElevenLabs' `alignment` (or `normalized_alignment`) from text-to-speech
 * "with timestamps": `{ characters, character_start_times_seconds, character_end_times_seconds }`. Each letter becomes
 * a mouth shape at the exact time the voice says it (letters without a shape, spaces and punctuation are skipped).
 * `offset`: where the audio starts on the scene clock (seconds). Use the result as `speech[].phones`.
 */
export function phonesFromAlignment(a: { readonly characters: readonly string[]; readonly character_start_times_seconds: readonly number[]; readonly character_end_times_seconds: readonly number[] }, offset = 0): Phone[] {
  const n = a.characters.length
  if (a.character_start_times_seconds.length !== n || a.character_end_times_seconds.length !== n) throw new Error('phonesFromAlignment: characters, character_start_times_seconds and character_end_times_seconds must have the same length')
  const out: Phone[] = []
  for (let i = 0; i < n; i++) {
    const ph = LETTER[a.characters[i].toLowerCase()], s0 = a.character_start_times_seconds[i], s1 = a.character_end_times_seconds[i]
    if (!ph || !(s1 >= s0)) continue
    out.push([offset + s0, offset + Math.max(s1, s0 + 0.03), ph])
  }
  return out
}
function lipSync(f: Record<string, number>, t: number, phones: readonly Phone[]) {
  let sum = 0, jaw = 0, round = 0, wide = 0, seal = 0
  for (const [a, b, p] of phones) {
    if (t < a - 0.08 || t > b + 0.06) continue
    const v = SHAPES[p]; if (!v) continue
    const x = gate(t, a - 0.069, a - 0.012, b - 0.018, b + 0.046)
    if (p === 'b' || p === 'm' || p === 'p') seal = Math.max(seal, x)
    sum += x; jaw += x * v[0]; round += x * v[1]; wide += x * v[2]
  }
  if (sum > 0.001) {
    const k = Math.min(1, sum), lerp = (a: number, b: number, u: number) => a + (b - a) * u
    f['mouth.open'] = lerp(f['mouth.open'], jaw / sum, k) * (1 - seal)
    f['mouth.round'] = lerp(f['mouth.round'], round / sum, k)
    f.smile = lerp(f.smile, wide / sum + 0.18 * f.smile, k) * (1 - seal)
  }
}
/** Seeded natural blinks: every 2.2–4.6 s. */
function autoBlinks(seed: number, duration: number): number[] {
  let a = (seed * 2654435761) >>> 0 || 1
  const rnd = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const out: number[] = []
  for (let t = 0.6 + rnd(); t < duration - 0.2; t += 2.2 + 2.4 * rnd()) out.push(+t.toFixed(3))
  return out
}

/** @internal Handover details evaluateWorld resolves (points in world space) and passes to an actor's scene. */
export type HandoverDetail = { readonly from?: Anchor; readonly to?: Anchor; readonly give?: boolean; readonly pause?: number; readonly grip?: number; readonly avoid?: (seconds: number) => ((p: V3) => number) | undefined }
export const HANDOVER = Symbol.for('rigo.handover')
function handoverOf(a: HandleObject | ReceiveObject, objects: readonly HandledObject[]): Partial<HandoverDetail> {
  const h = (a as { [HANDOVER]?: HandoverDetail })[HANDOVER]
  if (h) return h
  if (!a.place) return {}
  const o = objects.find(x => x.id === a.object)
  return { to: { p: [a.place[0], a.place[1], a.place[2]], q: o?.rest.q ?? [0, 0, 0, 1] } }
}

/** Recently planned motion, by motion key (least recently used dropped beyond 12). Plans are pure and read-only. */
const PLAN_CACHE = new Map<string, HandlingPerformance>()

/** Turn a scene into a deterministic, randomly accessible performance (the expensive part runs once). */
export function evaluateScene(input: SceneSpec | Scene, /** @internal evaluateWorld's resolver for actor targets */ track?: (ref: ActorRef, seconds: number) => V3): SceneEvaluation {
  const sc = isScene(input) ? input : scene(input)
  if (!sc.character) throw new Error('evaluateScene: this is a multi-actor scene (actors); use evaluateWorld()')
  const { fps, frames } = sc
  const spec = withSceneDefaults(sc.character!)
  const caps = capabilities(spec)
  const recipe = character(spec)
  const rig = rigFromRecipe(recipe)
  const viewer = (x = 0): Point => [x, 1.45, 6.5]
  const objects: HandledObject[] = (sc.objects ?? []).map(o => ({ id: o.id, shape: o.shape, rest: { p: [o.at[0], o.at[1], o.at[2]], q: qY(o.yaw ?? 0) } }))
  const pointOf = (x: Point | string | ActorRef | undefined, seconds = 0): Point => {
    if (x === undefined || x === 'camera') return viewer()
    if (isActorRef(x)) { if (!track) throw new Error(`scene: actor target "${x.actor}" needs a multi-actor scene (evaluateWorld)`); return track(x, seconds) }
    if (typeof x === 'string') { const o = objects.find(y => y.id === x); if (!o) throw new Error(`scene: unknown look/gesture target "${x}" (an object id, 'camera' or a point)`); return o.rest.p }
    return x
  }
  const table: Support | undefined = sc.table ? { id: 'table', center: sc.table.center, size: sc.table.size, yaw: sc.table.yaw } : undefined
  const actions: ArmAction[] = (sc.actions ?? []).map(a => isGestureAction(a)
    ? { gesture: a.gesture, hand: a.hand, start: a.start * fps, end: a.end * fps, target: pointOf(a.target, a.start + 0.4), cycles: a.cycles }
    : { object: a.object, hand: a.hand, start: a.start! * fps, end: a.end * fps, use: a.use, present: (a as HandleObject).level ? { ...(a.present ?? {}), pitch: 0, roll: 0, yaw: 0 } : a.present, ...((a as HandleObject).level ? { level: true } : {}), ...handoverOf(a, objects) })
  // Single-actor scenes: an object put somewhere else (place) is taken from there next time.
  if (!(sc.actions ?? []).some(a => (a as { [HANDOVER]?: unknown })[HANDOVER])) {
    const loc = new Map<string, Anchor>()
    actions.map((a, i) => ({ a, i })).filter(x => !('gesture' in x.a)).sort((x, y) => x.a.start - y.a.start).forEach(({ a, i }) => {
      const h = a as HandleAction, here = loc.get(h.object)
      if (here) actions[i] = { ...h, from: here, to: h.to ?? here }
      const end = (actions[i] as HandleAction).to; if (end) loc.set(h.object, end)
    })
  }
  const start = sc.start?.at ?? [0, 0]
  const walks = sc.walks ?? []
  const first = walks[0]
  if (walks.some(w => isActorRef(w.to))) throw new Error('scene: walks towards actors are resolved by evaluateWorld()')
  const extra: WalkSegment[] = walks.slice(1).map(w => ({ to: w.to === 'table' ? undefined : w.to as FloorPoint, at: w.at * fps, chain: w.chain, face: w.face, ...(w.pace === 'run' || w.pace === 'sprint' || w.pace === 'cartoon-sprint' ? { run: true } : {}) }))
  const basic = caps.motionPath === 'basic'
  // Motion plans are cached by what moves the body (the rig's measurements and joints, and the scene's motion
  // fields), so an appearance-only change (colours, hair, clothing look) reuses the plan instead of planning again.
  // Not cached: scenes whose plan depends on other actors (targets, handovers), which carry functions.
  const cacheable = !basic && !track && !(sc.actions ?? []).some(a => (a as { [HANDOVER]?: unknown })[HANDOVER])
  const planKey = cacheable ? JSON.stringify([rig.id, rig.dims, rig.joints.map(j => [j.id, j.parent, j.rest]), fps, frames, sc.seed ?? 1, sc.start, walks, sc.objects, sc.actions, sc.table, sc.looks]) : ''
  const cached = cacheable ? PLAN_CACHE.get(planKey) : undefined
  if (cached) { PLAN_CACHE.delete(planKey); PLAN_CACHE.set(planKey, cached) }
  const perf = cached ?? (basic ? basicMotion(sc, rig, recipe, viewer, pointOf) : handlingPerformance(rig, {
    fps, frames, seed: sc.seed ?? 1, start, startHeading: sc.start?.facing,
    stand: first ? (first.to === 'table' ? 'auto' : first.to as FloorPoint) : start,
    walkAt: first ? first.at * fps : 0, face: first?.face, walks: extra, ...(first?.pace === 'run' || first?.pace === 'sprint' || first?.pace === 'cartoon-sprint' ? { run: true } : {}),
    objects, actions, supports: table ? [table] : [],
    looks: (sc.looks ?? []).map(l => ({ at: pointOf(l.at, (l.start + l.end) / 2), start: l.start * fps, end: l.end * fps, ...(isActorRef(l.at) ? { track: (t: number) => pointOf(l.at, t) } : {}) })),
    corrective: true,
  }))
  if (cacheable && !cached) { PLAN_CACHE.set(planKey, perf as HandlingPerformance); if (PLAN_CACHE.size > 12) PLAN_CACHE.delete(PLAN_CACHE.keys().next().value!) }
  const blinks = sc.blinks === false ? [] : Array.isArray(sc.blinks) ? sc.blinks : autoBlinks(sc.seed ?? 1, sc.duration)
  const phones: Phone[] = (sc.speech ?? []).flatMap(l => l.phones ?? (l.text ? phonesFromText(l.text, l.start, l.end) : []))
  // Classic presets (byte-identical to before) and FACS catalog cues (catalog names or custom Action Units).
  // A character's own expression recipes take precedence over the built-in names (a beat without an end lasts 1.2 s).
  const ownFaces = recipe.expressions ?? {}
  const isLegacy = (c: ExpressionCue) => c.name !== undefined && (c.name in ownFaces || c.name in EXPRESSIONS) && !c.aus
  const cues = (sc.expressions ?? []).filter(isLegacy).map(c => ({ ...c, end: c.end ?? Math.min(sc.duration, c.start + 1.2) })) as (ExpressionCue & { name: string; end: number })[]
  const facs: FacsCue[] = (sc.expressions ?? []).filter(c => !isLegacy(c))
  const face = (t: number, engine: Readonly<Record<string, number>>, m: HandlingSample['metrics']): Record<string, number> => {
    const f: Record<string, number> = { ...NEUTRAL }
    for (const c of cues) {
      const fade = Math.min(0.25, (c.end - c.start) / 3)
      const w = gate(t, c.start - fade, c.start + fade, c.end - fade, c.end + fade) * (c.amount ?? 1)
      const e = ownFaces[c.name] ?? EXPRESSIONS[c.name]
      if (w > 0) for (const k in e) f[k] = (f[k] ?? 0) + e[k] * w
    }
    for (const at of blinks) for (const s of ['L', 'R']) f['lid.' + s] += gate(t, at, at + 0.065, at + 0.088, at + 0.18)
    // Engine channels: gaze and hands (the handling layer); on the basic path only gaze and hands too, so faces
    // (expressions, blinks, lip-sync) come from the same composition for every character.
    for (const [k, v] of Object.entries(engine)) if (!basic || /^(eye\.|hand\.|pupil)/.test(k)) f[k] = v
    if (m.sip > 0) { f['lid.L'] += 0.45 * m.sip; f['lid.R'] += 0.45 * m.sip; f['mouth.round'] = Math.max(f['mouth.round'], 0.55 * m.sip); f['mouth.open'] = Math.max(f['mouth.open'], 0.12 * m.sip); f.smile *= 1 - 0.7 * m.sip }
    f['brow.L'] += 0.3 * (m.lean ?? 0)
    if (phones.length) lipSync(f, t, phones)
    if (facs.length) { let sp = 0; for (const [a, b] of phones) if (t > a - 0.08 && t < b + 0.08) { sp = 1; break } applyFacs(f, facs, t, sp) }
    return f
  }
  const clampFrame = (n: number) => Math.min(frames - 1, Math.max(0, n))
  // Acting layer (opt-in): a scripted action owns its hand from 0.35 s before it starts to 0.35 s after it ends.
  const actingOpt: ActingOptions | undefined = sc.acting === 'cartoon' ? { style: 'cartoon' } : sc.acting
  const handOf = (x: SceneAction) => x.hand ?? (isGestureAction(x) ? 'R' : 'L')
  const busy = (side: 'L' | 'R', tt: number) => Math.max(0, ...(sc.actions ?? []).filter(x => handOf(x) === side).map(x => Math.min(clampU((tt - x.start! + 0.35) / 0.35), clampU((x.end + 0.35 - tt) / 0.35))))
  const headScale = (recipe as { style?: { figure?: { head?: { scale?: [number, number, number] } } } }).style?.figure?.head?.scale
  const traits=actingOpt?.usePersonality?resolvePersonality(spec.personality):undefined
  const gait=traits?{...CARTOON_WALK,
    cadence:1-.52*Math.max(0,.3-traits.tension)+.6*(traits.energy-.5)+.225*(.5-traits.confidence)+.12*(traits.tension-.3)-1.15*Math.max(0,traits.expressiveness-.6)*Math.max(0,.6-traits.confidence),
    uneven:Math.max(0,traits.expressiveness-.6)*Math.max(0,.6-traits.confidence)*.74,
    drive:.5+.7*traits.energy+.3*traits.expressiveness,poise:traits.confidence-.5}:CARTOON_WALK
  const act = actingOpt ? cartoonActing(rig, actingOpt, sc.speech ?? [], sc.seed ?? 1, busy, { headScale, traits }) : undefined
  // Walk style (default 'natural'): how walks and turns are performed on top of the motion system: turns led by the
  // head, then the chest, then the hips; banking, lean, shoulder counter-rotation, arm swing with drag.
  const walkOpt = sc.walkStyle ?? (['cartoon', 'stickman', 'blocky', 'flat2d'].includes(spec.foundation ?? '') ? 'cartoon' : 'natural')
  let heldHand: 'L' | 'R' | undefined
  const motionAt = (tt: number) => perf.sample(Math.min(frames - 1, Math.max(0, tt * fps))).world
  const freeArm = (side: 'L' | 'R', tt: number) => (heldHand === side ? 0 : 1 - busy(side, tt))
  // 'cartoon': the key-pose walk generator replaces the travelling body (built lazily: it reads the whole path once).
  let keyed: ReturnType<typeof cartoonWalk> | undefined
  const walkLayer = walkOpt === 'none' ? undefined : walkOpt === 'cartoon'
    ? (tt: number, pose: Pose, base: Readonly<Record<string, Anchor>>) => (keyed ??= cartoonWalk(rig, gait, motionAt, sc.duration, freeArm))(tt, pose, base)
    : walkStyleLayer(rig, typeof walkOpt === 'string' ? WALK_STYLES[walkOpt] : { ...WALK_STYLES.natural, ...walkOpt }, motionAt, freeArm)
  const sprintWindows = walks.flatMap((walk, i) => walk.pace === 'sprint' || walk.pace === 'cartoon-sprint'
    ? [{ start: walk.at, end: walks[i + 1]?.at ?? Infinity }] : [])
  const weight = (t: number) => sprintWindows.reduce((max, span) => Math.max(max,
    smooth((t - span.start) / .14) * smooth((span.end - t) / .14)), 0)
  let sprint: ReturnType<typeof cartoonWalk> | undefined
  const sample0 = (n0: number): SceneFrame => {
    const fr = sample1(n0)
    if (!walkLayer && !sprintWindows.length) return fr
    heldHand = fr.metrics.object && fr.metrics.hand ? fr.metrics.hand as 'L' | 'R' : undefined
    let walked = walkLayer?.(fr.t, fr.pose, fr.world)
    if (sprintWindows.length && weight(fr.t) > 0) {
      sprint ??= cartoonWalk(rig, gait, motionAt, sc.duration, freeArm, weight)
      walked = sprint(fr.t, walked?.pose ?? fr.pose, walked?.world ?? fr.world) ?? walked
    }
    if (!walked) return fr
    const { pose, world } = walked, sockets: Record<string, V3> = {}
    for (const id of Object.keys(rig.sockets)) { const p = socketPoint(rig, world, id); if (p) sockets[id] = p }
    let props = fr.props
    const m = fr.metrics
    if (m.object && m.hand && fr.props[m.object]) { const w = `wrist.${m.hand}`; props = { ...fr.props, [m.object]: compose(world[w], compose(invert(fr.world[w]), fr.props[m.object])) } }
    return { ...fr, pose, world, sockets, props }
  }
  const sample1 = (n0: number): SceneFrame => {
    if (!Number.isFinite(n0)) throw new Error(`scene: frame ${n0} is not a number`)
    const n = clampFrame(n0), t = n / fps
    const s = perf.sample(n)
    const f = face(t, s.pose.face, s.metrics)
    if (act) {
      const m = s.metrics, held = m.object && m.hand && m.offset > 1e-4 ? { offset: m.offset } : undefined
      const a = act(t, s.pose, f, held)
      // An object in the hand follows the acted wrist (same grip relative to the wrist as the motion system's).
      let props = s.props
      if (m.object && m.hand && s.props[m.object]) {
        const k = `wrist.${m.hand}`, rel = compose(invert(s.world[k]), s.props[m.object])
        props = { ...s.props, [m.object]: compose(a.world[k], rel) }
      }
      return { frame: n, t, pose: a.pose, world: a.world, sockets: a.sockets, props, metrics: s.metrics }
    }
    return { frame: n, t, pose: { ...s.pose, face: f }, world: s.world, sockets: s.sockets, props: s.props, metrics: s.metrics }
  }
  // Directed head gestures and low-level overrides, applied last (precedence: motion < acting < expressions < head
  // gestures < poseKeys / faceKeys). Pure functions of time, so frames stay seekable and deterministic.
  const heads = sc.head ?? [], fkeys = sc.faceKeys ?? [], pkeys = sc.poseKeys ?? []
  const keyTrack = <T,>(keys: readonly (readonly [number, T])[], t: number, ease: string | undefined, blend: number, mix: (a: T, b: T, u: number) => T): { v: T; w: number } => {
    const first = keys[0], last = keys[keys.length - 1]
    const w = t < first[0] ? smoother(t, first[0] - blend, first[0]) : t > last[0] ? 1 - smoother(t, last[0], last[0] + blend) : 1
    if (t <= first[0]) return { v: first[1], w }
    if (t >= last[0]) return { v: last[1], w }
    let i = 0; while (keys[i + 1][0] <= t) i++
    const a = keys[i], b = keys[i + 1], u = (t - a[0]) / (b[0] - a[0])
    return { v: ease === 'step' ? a[1] : mix(a[1], b[1], ease === 'linear' ? u : u * u * (3 - 2 * u)), w }
  }
  const finish = (fr: SceneFrame): SceneFrame => {
    if (!heads.length && !fkeys.length && !pkeys.length) return fr
    const t = fr.t, local: Record<string, Anchor> = { ...fr.pose.local }
    let moved = false
    const rot = (id: string, q: Q) => { const b = local[id]; if (b) { local[id] = { p: b.p, q: qNorm(qMul(b.q, q)) }; moved = true } }
    if (heads.length) {
      const h = headAt(heads, t)
      if (h.pitch || h.yaw || h.roll) { rot('neck', qMul(qX(0.3 * h.pitch), qY(0.3 * h.yaw))); rot('head', qMul(qMul(qX(0.7 * h.pitch), qY(0.7 * h.yaw)), qZ(h.roll))) }
      if (h.body) { rot('spine', qX(0.6 * h.body)); rot('chest', qX(0.4 * h.body)) }
    }
    for (const k of pkeys) {
      const b = local[k.joint]; if (!b) continue
      const r = keyTrack(k.keys, t, k.ease, k.blend ?? 0.2, (x, y, u) => [x[0] + (y[0] - x[0]) * u, x[1] + (y[1] - x[1]) * u, x[2] + (y[2] - x[2]) * u] as const)
      if (r.w <= 0) continue
      const e = (v: readonly number[], w: number) => qMul(qMul(qX(v[0] * w), qY(v[1] * w)), qZ(v[2] * w))
      local[k.joint] = { p: b.p, q: k.mode === 'set' ? qNorm(qSlerp(b.q, e(r.v, 1), r.w)) : qNorm(qMul(b.q, e(r.v, r.w))) }; moved = true
    }
    const face = { ...fr.pose.face }
    for (const k of fkeys) { const r = keyTrack(k.keys, t, k.ease, k.blend ?? 0.2, (x, y, u) => x + (y - x) * u); if (r.w > 0) face[k.channel] = (face[k.channel] ?? 0) * (1 - r.w) + r.v * r.w }
    if (!moved) return { ...fr, pose: { ...fr.pose, face } }
    const pose: Pose = { ...fr.pose, local, face }, world = worldJoints(rig, pose)
    const sockets: Record<string, V3> = {}
    for (const id of Object.keys(rig.sockets)) { const p = socketPoint(rig, world, id); if (p) sockets[id] = p }
    // An object in a hand follows the overridden wrist.
    let props = fr.props
    const m = fr.metrics
    if (m.object && m.hand && fr.props[m.object]) { const w = `wrist.${m.hand}`; props = { ...fr.props, [m.object]: compose(world[w], compose(invert(fr.world[w]), fr.props[m.object])) } }
    return { ...fr, pose, world, sockets, props }
  }
  const postures = sc.postures ?? []
  const posture = (fr: SceneFrame): SceneFrame => {
    if (!postures.length) return fr
    const r = applyPosture(rig, postures, fr.t, fr.pose, fr.world)
    if (!r) return fr
    const sockets: Record<string, V3> = {}
    for (const id of Object.keys(rig.sockets)) { const p = socketPoint(rig, r.world, id); if (p) sockets[id] = p }
    let props = fr.props
    const m = fr.metrics
    if (m.object && m.hand && fr.props[m.object]) { const w = `wrist.${m.hand}`; props = { ...fr.props, [m.object]: compose(r.world[w], compose(invert(fr.world[w]), fr.props[m.object])) } }
    return { ...fr, pose: r.pose, world: r.world, sockets, props }
  }
  const carries = sc.carries ?? [], pulls = sc.pulls ?? []
  const depths = new Map<CarryCue, number>()
  const twoHands = (fr: SceneFrame): SceneFrame => {
    if (!carries.length && !pulls.length) return fr
    const r = applyTwoHands(rig, fr.t, fr.pose, fr.world, fr.props, carries, pulls, (sc.objects ?? []) as unknown as TwoHandObject[], tt => posture(sample0(Math.round(tt * fps))), depths, traits?.energy, !!actingOpt?.protectFace)
    if (!r) return fr
    const sockets: Record<string, V3> = {}
    for (const id of Object.keys(rig.sockets)) { const p = socketPoint(rig, r.world, id); if (p) sockets[id] = p }
    return { ...fr, pose: { ...r.pose, props: r.props }, world: r.world, sockets, props: r.props }
  }
  const sample = (n: number): SceneFrame => {
    const fr=sample0(n)
    const directed=actingOpt?.direction?.length || actingOpt?.protectFace || actingOpt?.screenPoints?.length ? screenArms(rig,fr,actingOpt.screenPoints??[],!!actingOpt.protectFace,busy,actingOpt.direction) : fr
    return finish(twoHands(posture(directed)))
  }
  const keys: readonly CameraKey[] = Array.isArray(sc.camera) ? [...sc.camera].sort((a, b) => a.at - b.at) : [{ at: 0, aim: 'body', size: rig.height * 1.3, angle: 0 }]
  const view = (n: number, aspect: number, adjust: ViewAdjust = {}): View => {
    const s = perf.sample(clampFrame(n)), t = clampFrame(n) / fps, w = s.world, m = s.metrics
    let i = 0; while (i < keys.length - 1 && keys[i + 1].at <= t) i++
    const a = keys[i], b = keys[Math.min(keys.length - 1, i + 1)]
    const u = b === a ? 0 : smoother(t, a.at, b.at)
    const hand = m.hand ?? (m.gesture.R ? 'R' : 'L')
    const focus = m.object ? s.props[m.object]?.p : w[`wrist.${hand}`].p
    const aimAt = (k: CameraAim): V3 => {
      if (Array.isArray(k)) return k as V3
      const P = (id: string): V3 => w[id].p as V3
      if (k === 'body') { const p = P('pelvis'); return [p[0], p[1] + 0.25 * (rig.height / 1.5), p[2]] }
      if (k === 'chest') { const p = P('chest'); return [p[0], p[1] + 0.05, p[2]] }
      if (k === 'head') { const p = P('head'); return [p[0], p[1] + rig.dims.headRadius * 0.55, p[2]] }
      if (k === 'hand') return (focus ?? P('wrist.L')) as V3
      if (k === 'table') return table ? [table.center[0], table.center[1] + 0.12, table.center[2]] : P('pelvis')
      throw new Error(`scene: unknown camera aim "${String(k)}"`)
    }
    const pa = aimAt(adjust.aim ?? a.aim), pb = aimAt(adjust.aim ?? b.aim)
    const target: V3 = [pa[0] + (pb[0] - pa[0]) * u, pa[1] + (pb[1] - pa[1]) * u, pa[2] + (pb[2] - pa[2]) * u]
    // 'follow' (no keys): full body with margin, whatever the aspect (visible height ≈ 1.35 × the character).
    const keyed = adjust.size ?? (Array.isArray(sc.camera) ? a.size + (b.size - a.size) * u : 1.35 * rig.height * Math.min(1, aspect))
    const size = keyed / (adjust.zoom ?? 1)
    const angle = (adjust.angle ?? (a.angle ?? 0) + ((b.angle ?? 0) - (a.angle ?? 0)) * u) + (adjust.orbit ?? 0)
    const lift = (a.lift ?? 0) + ((b.lift ?? 0) - (a.lift ?? 0)) * u
    const height = Math.max(size, size / aspect)
    // Orthographic: the distance only has to keep the whole set in front of the camera (12 m back, 0.8·12/5 up keeps V5's tilt).
    return { position: [target[0] + 12 * Math.sin(angle), target[1] + (0.8 + lift) * 2.4, target[2] + 12 * Math.cos(angle)], target, height }
  }
  return {
    scene: sc, recipe, rig, fps, frames, duration: sc.duration, diagnostics: perf.diagnostics, steps: perf.steps, performance: perf, motionPath: caps.motionPath,
    sample, sampleAt: (sec: number) => sample(sec * fps), view,
  }
}

// ---------------------------------------------------------------- basic motion path (characters without articulated hands)
const NEUTRAL_METRICS = { frame: 0, action: -1, contact: 0, grip: 0, gripMin: 0, lift: 0, ikMiss: 0, offset: 0, wristDeg: 0, reachable: true, lean: 0, sip: 0, gesture: {}, arms: {} } as unknown as HandlingSample['metrics']
const VISEME_OF: Record<string, string> = { a: 'A', e: 'E', ɛ: 'E', ə: 'E', i: 'I', o: 'O', u: 'U', w: 'U', m: 'M', b: 'M', p: 'M', f: 'F', t: 'F', s: 'F', d: 'L', l: 'L', n: 'L', k: 'L', g: 'L', ɡ: 'L', h: 'A' }

/**
 * The same scene on the shot system's semantic verbs (walkTo, turn, wave, point, present, glanceAt, speak): for
 * stickman, blocky and other characters without articulated hands. Objects are drawn but not handled (scene()
 * refuses handling actions for these characters).
 */
/** Internal rate of the basic-path plan (a multiple of 24, 30 and 60). */
const BASIC_RATE = 120
/** Back-to-back walks bending more than this (radians) are not joined into a curve (a U-turn stops and turns). */
const CHAIN_MAX_BEND = (2 * Math.PI) / 3
function basicMotion(sc: Scene, rig: Rig, recipe: Recipe, viewer: () => Point, pointOf: (x: Point | string | ActorRef | undefined, seconds?: number) => Point): HandlingPerformance {
  // The plan is compiled at a fixed internal rate and sampled by time, so a scene looks the same at 24, 30 or 60 fps
  // (event times are not snapped to the output frame grid, and per-frame smoothing runs at one rate).
  const fps = BASIC_RATE, outFps = sc.fps, planFrames = Math.round(sc.duration * fps), F = (t: number) => Math.round(t * fps)
  const world: Record<string, V3> = { camera: viewer() }
  const tracks: TrackTuple[] = []
  let here: FloorPoint = sc.start?.at ?? [0, 0]
  const speed = 1.05
  const walks = sc.walks ?? [], pointOfWalk = (w: Walk): FloorPoint => w.to === 'table' ? [sc.table!.center[0], sc.table!.center[2] - sc.table!.size[2] / 2 - 0.4] : w.to as FloorPoint
  for (let i = 0; i < walks.length; i++) {
    const w = walks[i]
    let to = pointOfWalk(w), via: FloorPoint | undefined
    let d = Math.hypot(to[0] - here[0], to[1] - here[1])
    const a = F(w.at)
    // Back-to-back walks are one path: the next walk, due by the time this one would arrive (plus 0.9 s), joins it,
    // and the corner is walked as a curve through its inside instead of stop, pivot, go.
    const next = walks[i + 1]
    const bend = (n: Walk) => { const e = pointOfWalk(n), u = [to[0] - here[0], to[1] - here[1]], v = [e[0] - to[0], e[1] - to[1]]; return Math.acos(Math.min(1, Math.max(-1, (u[0] * v[0] + u[1] * v[1]) / Math.max(1e-6, Math.hypot(u[0], u[1]) * Math.hypot(v[0], v[1]))))) }
    // (Not a U-turn: past 120° people stop and turn round.)
    if (next && w.face === undefined && w.to !== 'table' && next.to !== 'table' && next.at <= w.at + d / speed + 0.3 + 0.9 && bend(next) < CHAIN_MAX_BEND) {
      const corner = to, end = pointOfWalk(next), mid: FloorPoint = [(here[0] + end[0]) / 2, (here[1] + end[1]) / 2]
      via = [corner[0] * 0.8 + mid[0] * 0.2, corner[1] * 0.8 + mid[1] * 0.2]
      d += Math.hypot(end[0] - corner[0], end[1] - corner[1]); to = end; i++
    }
    const last = walks[i], run = walks[i].pace === 'run', b = Math.min(planFrames, a + Math.max(F(0.8), F(d / (run ? speed * 2.1 : speed) + 0.3)))
    world[`walk${i}`] = [to[0], 0, to[1]]
    if (via) world[`via${i}`] = [via[0], 0, via[1]]
    tracks.push([run ? 'runTo' : 'walkTo', a, b, { target: `walk${i}`, ...(via ? { via: `via${i}` } : {}) }])
    const face = last.face ?? (last.to === 'table' ? 0 : undefined)
    if (face !== undefined && b + F(0.7) <= planFrames) tracks.push(['turn', b, b + F(0.7), { face }])
    here = to
  }
  let k = 0
  const target = (x: Point | string | ActorRef | undefined, seconds = 0) => { const n = `pt${k++}`; world[n] = pointOf(x, seconds); return n }
  // Objects on the basic path: the hand (mitten, stroke end) reaches, the object attaches to the grip socket, is
  // carried presented (or raised to the face for 'drink'), and put back. No finger grasp is simulated.
  const propDefs: PropDef[] = []
  for (const a of sc.actions ?? []) {
    if (isGestureAction(a)) continue
    const o = (sc.objects ?? []).find(x => x.id === a.object); if (!o) continue
    if (!propDefs.some(p => p.id === o.id)) propDefs.push({ id: o.id, handle: [0, 0, 0], model: o.look ?? 'cup', rest: { p: [o.at[0], o.at[1], o.at[2]], q: qY(o.yaw ?? 0) } })
    const hand = a.hand === 'R' ? 'right' : 'left', s0 = F(a.start!), s1 = F(a.end), d = s1 - s0
    const t1 = s0 + Math.round(0.28 * d), t2 = s1 - Math.round(0.3 * d)
    const spot = `put${k++}`; world[spot] = a.place ? [a.place[0], a.place[1], a.place[2]] : [o.at[0], o.at[1], o.at[2]]
    tracks.push(['take', s0, t1, { prop: o.id, hand }])
    tracks.push(['carry', t1, t2, { prop: o.id, hand, at: a.use === 'drink' ? [0.1 * (hand === 'left' ? 1 : -1), 0.24, 0.32] : 'present', attached: true }])
    tracks.push(['place', t2, s1, { prop: o.id, hand, target: spot }])
  }
  for (const a of sc.actions ?? []) {
    if (!isGestureAction(a)) continue // object actions above
    const hand = a.hand === 'L' ? 'left' : 'right'
    if (a.gesture === 'wave') tracks.push(['wave', F(a.start), F(a.end), { hand, gaze: a.target === undefined || a.target === 'camera' ? 'camera' : target(a.target, a.start + 0.4) }])
    else if (a.gesture === 'point') tracks.push(['point', F(a.start), F(a.end), { hand, target: target(a.target, a.start + 0.4) }])
    else if (a.gesture === 'palm') tracks.push(['present', F(a.start), F(a.end), { hand, target: target(a.target, a.start + 0.4) }])
  }
  for (const l of sc.looks ?? []) tracks.push(['glanceAt', F(l.start), F(l.end), { target: target(l.at, (l.start + l.end) / 2) }])
  for (const line of sc.speech ?? []) {
    const end = line.end ?? line.start + 0.068 * (line.text?.length ?? 10)
    const phones = line.phones ?? (line.text ? phonesFromText(line.text, line.start, end) : [])
    tracks.push(['speak', F(line.start), F(end), { gestures: true, hand: 'right', visemes: phones.map(([t, , p]) => ({ t: t - line.start, v: VISEME_OF[p] ?? 'rest' })) }])
  }
  const start = sc.start?.at ?? [0, 0]
  const s = shot({
    fps, frames: planFrames, size: [sc.size[0], sc.size[1]], seed: sc.seed ?? 1, cast: { lead: recipe }, camera: fixedCamera(), stage: { kind: 'studio' },
    performance: shotPerformance('lead', tracks, { fps, frames: planFrames, world, props: propDefs, start: { p: [start[0], 0, start[1]], yaw: sc.start?.facing ?? 0 } }),
  })
  const plan = evaluateShot(s).plans.lead
  const props = Object.fromEntries((sc.objects ?? []).map(o => [o.id, { p: [o.at[0], o.at[1], o.at[2]] as V3, q: qY(o.yaw ?? 0) }]))
  const diagnostics = plan.diagnostics.filter(d => d.code !== 'PROCEDURAL_MOUTH') // the scene composes the mouth itself
  void rig
  return {
    rig, diagnostics, steps: [], stand: { position: start, heading: sc.start?.facing ?? 0 },
    sample: (frame: number) => {
      const x = sampleShot(plan, Math.min(planFrames, (frame * fps) / outFps)), held = propDefs.length ? { ...props, ...(x.pose.props as Record<string, Anchor>) } : props
      // Which object is in a hand now (for ownership, the acting layer and held-prop following).
      const t = frame / outFps, act = (sc.actions ?? []).find(a => !isGestureAction(a) && t >= a.start! && t <= a.end) as HandleObject | undefined
      const metrics = act ? { ...NEUTRAL_METRICS, object: act.object, hand: act.hand === 'R' ? 'R' : 'L', offset: Math.hypot(held[act.object].p[0] - props[act.object].p[0], held[act.object].p[1] - props[act.object].p[1], held[act.object].p[2] - props[act.object].p[2]) } : NEUTRAL_METRICS
      return { pose: x.pose, world: x.world, sockets: x.sockets, props: held, metrics, owners: {}, hands: undefined }
    },
  } as unknown as HandlingPerformance
}
export { evaluateWorld, worldOf, type WorldEvaluation, type WorldFrame } from './world.ts'
export { WALK_STYLES, type WalkStyle, type WalkStyleName } from '../acting/walk.ts'
export { planNarration, type Intent } from '../acting/narration.ts'

/** Position a cue within a spoken line. Offset in seconds allows anticipation or follow-through. */
export function speechBeat(line: {start:number; end:number}, fraction=0, offset=0): number {
  if (!line || ![line.start,line.end,fraction,offset].every(Number.isFinite) ||
      line.start<0 || line.end<=line.start || fraction<0 || fraction>1)
    throw new RangeError('Expected a timed speech line and a fraction from 0 to 1')
  return Math.max(0,line.start+(line.end-line.start)*fraction+offset)
}

export {importAlignment} from './alignment.ts'
export {auditAlpha,visualDiagnostics,type ScreenZone} from './diagnostics.ts'
