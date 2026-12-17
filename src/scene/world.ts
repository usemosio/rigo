// Multi-actor scenes: several characters in one shared world. Each actor is evaluated by evaluateScene() (the same
// motion system as a single-actor scene); this module resolves what connects them: targets on other actors (look,
// point, walk towards), the shared objects (one owner at a time) and the world camera.
import type { Anchor, Diagnostic } from '../core/index.ts'
import type { V3 } from '../core/math.ts'
import { SCENE_VERSION, evaluateScene, isScene, scene, type ActorRef, type ActorSpec, type CameraAim, type CameraKey, type FloorPoint, type HandleObject, type Scene, type SceneEvaluation, type SceneFrame, type SceneSpec, type View, type ViewAdjust, type Walk, type WalkToActor } from './index.ts'

export type WorldFrame = {
  readonly frame: number
  readonly t: number
  /** Every actor's frame, by actor id. */
  readonly actors: Readonly<Record<string, SceneFrame>>
  /** Object transforms (centre of each solid), from the actor that holds it, else at rest. */
  readonly props: Readonly<Record<string, Anchor>>
}

export type WorldEvaluation = {
  readonly scene: Scene
  readonly fps: number
  readonly frames: number
  readonly duration: number
  /** Actor ids, in the scene's order. */
  readonly ids: readonly string[]
  /** Each actor's own evaluation (pure, seekable), by id. */
  readonly actors: Readonly<Record<string, SceneEvaluation>>
  /** Diagnostics of every actor; `actor` is the actor id. */
  readonly diagnostics: readonly Diagnostic[]
  /** Which actor holds an object at a frame (undefined: it rests where the scene put it). */
  owner(objectId: string, frame: number): string | undefined
  sample(frame: number): WorldFrame
  sampleAt(seconds: number): WorldFrame
  /** The scene camera (orthographic) for a frame; keys may name the actor their aim refers to. */
  view(frame: number, aspect: number, adjust?: ViewAdjust): View
}

const isRef = (x: unknown): x is ActorRef => !!x && typeof x === 'object' && !Array.isArray(x) && typeof (x as ActorRef).actor === 'string'
const smoother = (x: number, a: number, b: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * u * (u * (u * 6 - 15) + 10) }

/** The same scene object scene() returns, for an actor spec that the multi-actor scene has already validated. */
const freeze = (spec: SceneSpec, sc: Scene): Scene => Object.freeze({ ...spec, kind: 'rigo.scene' as const, version: SCENE_VERSION, fps: sc.fps, size: sc.size, frames: sc.frames })

/**
 * Evaluate a scene with one or several actors. A single-actor scene gives one actor whose evaluation is exactly
 * evaluateScene(scene). Expensive work (planning, locomotion) runs here, once; sample() and view() are pure.
 */
export function evaluateWorld(input: SceneSpec | Scene): WorldEvaluation {
  const sc = isScene(input) ? input : scene(input)
  const fps = sc.fps, frames = sc.frames
  if (!sc.actors) return worldOf(evaluateScene(sc))
  const specs = sc.actors, ids = Object.keys(specs)
  const actorScene = (id: string, a: ActorSpec, over: Partial<ActorSpec>): Scene => freeze({
    duration: sc.duration, fps, size: sc.size, seed: a.seed ?? (sc.seed ?? 1) + ids.indexOf(id), name: `${sc.name ?? 'scene'}-${id}`,
    character: a.character, start: a.start, walks: a.walks, actions: a.actions, looks: a.looks, expressions: a.expressions, blinks: a.blinks, speech: a.speech, acting: a.acting ?? sc.acting,
    table: sc.table, objects: sc.objects, stage: sc.stage, camera: 'follow', ...over,
  }, sc)

  // Pass 1, "motion": walks resolved (towards other actors too), targets on actors dropped. Positions come from here.
  const motion = new Map<string, SceneEvaluation>(), walksOf = new Map<string, Walk[]>()
  const resolvedWalks = (id: string): Walk[] => {
    const known = walksOf.get(id); if (known) return known
    const a = specs[id]
    let here: FloorPoint = a.start?.at ?? [0, 0]
    const out = (a.walks ?? []).map(w => {
      if (!isRef(w.to)) { if (w.to !== 'table') here = w.to as FloorPoint; return w }
      const ref = w.to as WalkToActor, other = motionOf(ref.actor).sampleAt(w.at).world.pelvis.p
      const dx = here[0] - other[0], dz = here[1] - other[2], d = Math.hypot(dx, dz) || 1, dist = ref.distance ?? 0.9
      const to: FloorPoint = [other[0] + (dx / d) * dist, other[2] + (dz / d) * dist]
      here = to
      return { to, at: w.at, face: w.face ?? Math.atan2(other[0] - to[0], other[2] - to[1]) }
    })
    walksOf.set(id, out); return out
  }
  const hasTargets = (a: ActorSpec) => (a.looks ?? []).some(l => isRef(l.at)) || (a.actions ?? []).some(x => 'gesture' in x && isRef(x.target))
  function motionOf(id: string): SceneEvaluation {
    let ev = motion.get(id); if (ev) return ev
    const a = specs[id]
    ev = evaluateScene(actorScene(id, a, {
      walks: resolvedWalks(id),
      looks: (a.looks ?? []).filter(l => !isRef(l.at)),
      actions: (a.actions ?? []).map(x => 'gesture' in x && isRef(x.target) ? { ...x, target: undefined } : x),
    }))
    motion.set(id, ev); return ev
  }
  // Where a part of an actor is at a time (from its motion pass), cached per frame and interpolated.
  const cache = new Map<string, Float64Array>()
  const track = (ref: ActorRef, seconds: number): V3 => {
    const key = `${ref.actor}|${ref.part ?? 'head'}`
    let arr = cache.get(key)
    if (!arr) {
      const ev = motionOf(ref.actor), hr = ev.rig.dims.headRadius
      arr = new Float64Array(frames * 3)
      for (let f = 0; f < frames; f++) {
        const w = ev.sample(f).world, part = ref.part ?? 'head'
        const p = part === 'head' ? [w.head.p[0], w.head.p[1] + hr * 0.35, w.head.p[2]] : part === 'chest' ? w.chest.p : part === 'body' ? [w.pelvis.p[0], w.pelvis.p[1] + 0.25, w.pelvis.p[2]] : w[part === 'hand.L' ? 'wrist.L' : 'wrist.R'].p
        arr[f * 3] = p[0]; arr[f * 3 + 1] = p[1]; arr[f * 3 + 2] = p[2]
      }
      cache.set(key, arr)
    }
    const x = Math.min(frames - 1, Math.max(0, seconds * fps)), i = Math.floor(x), j = Math.min(frames - 1, i + 1), u = x - i
    return [arr[i * 3] + (arr[j * 3] - arr[i * 3]) * u, arr[i * 3 + 1] + (arr[j * 3 + 1] - arr[i * 3 + 1]) * u, arr[i * 3 + 2] + (arr[j * 3 + 2] - arr[i * 3 + 2]) * u]
  }
  // Pass 2, "final": actors with targets on other actors, evaluated against the others' motion. The rest reuse pass 1.
  const actors: Record<string, SceneEvaluation> = {}
  for (const id of ids) actors[id] = hasTargets(specs[id]) ? evaluateScene(actorScene(id, specs[id], { walks: resolvedWalks(id) }), track) : motionOf(id)

  const holds = ids.flatMap(id => (specs[id].actions ?? []).filter((a): a is HandleObject => 'object' in a).map(a => ({ id, o: a.object, a: a.start, b: a.end })))
  const clamp = (n: number) => Math.min(frames - 1, Math.max(0, n))
  const owner = (o: string, n: number) => { const t = clamp(n) / fps; return holds.find(h => h.o === o && t >= h.a && t <= h.b)?.id }
  const sample = (n: number): WorldFrame => {
    if (!Number.isFinite(n)) throw new Error(`scene: frame ${n} is not a number`)
    const fr: Record<string, SceneFrame> = {}
    for (const id of ids) fr[id] = actors[id].sample(n)
    const first = fr[ids[0]], props: Record<string, Anchor> = { ...first.props }
    for (const o of sc.objects ?? []) { const who = owner(o.id, n); if (who) props[o.id] = fr[who].props[o.id] }
    return { frame: first.frame, t: first.t, actors: fr, props }
  }
  const keys: readonly CameraKey[] | undefined = Array.isArray(sc.camera) ? [...sc.camera].sort((a, b) => a.at - b.at) : undefined
  const view = (n: number, aspect: number, adjust: ViewAdjust = {}): View => {
    const t = clamp(n) / fps
    const aimOf = (aim: CameraAim, who: string | undefined): V3 => Array.isArray(aim) ? aim as V3 : actors[who ?? ids[0]].view(n, aspect, { aim }).target
    let target: V3, size: number, angle: number, lift = 0
    if (keys) {
      let i = 0; while (i < keys.length - 1 && keys[i + 1].at <= t) i++
      const a = keys[i], b = keys[Math.min(keys.length - 1, i + 1)], u = b === a ? 0 : smoother(t, a.at, b.at)
      const pa = adjust.aim ? aimOf(adjust.aim, a.actor) : aimOf(a.aim, a.actor), pb = adjust.aim ? aimOf(adjust.aim, b.actor) : aimOf(b.aim, b.actor)
      target = [pa[0] + (pb[0] - pa[0]) * u, pa[1] + (pb[1] - pa[1]) * u, pa[2] + (pb[2] - pa[2]) * u]
      size = adjust.size ?? a.size + (b.size - a.size) * u
      angle = adjust.angle ?? (a.angle ?? 0) + ((b.angle ?? 0) - (a.angle ?? 0)) * u
      lift = (a.lift ?? 0) + ((b.lift ?? 0) - (a.lift ?? 0)) * u
    } else {
      // 'follow': everyone in the frame, centred on the group.
      const ps = ids.map(id => actors[id].sample(n).world.pelvis.p), xs = ps.map(p => p[0]), zs = ps.map(p => p[2])
      const tall = Math.max(...ids.map(id => actors[id].rig.height))
      target = adjust.aim ? aimOf(adjust.aim, undefined) : [(Math.min(...xs) + Math.max(...xs)) / 2, 0.55 * tall, (Math.min(...zs) + Math.max(...zs)) / 2]
      size = adjust.size ?? Math.max(1.35 * tall * Math.min(1, aspect), (Math.max(...xs) - Math.min(...xs) + 1.2) / Math.max(1, aspect) * Math.min(1, aspect))
      angle = adjust.angle ?? 0
    }
    size /= adjust.zoom ?? 1
    angle += adjust.orbit ?? 0
    const height = Math.max(size, size / aspect)
    return { position: [target[0] + 12 * Math.sin(angle), target[1] + (0.8 + lift) * 2.4, target[2] + 12 * Math.cos(angle)], target, height }
  }
  return {
    scene: sc, fps, frames, duration: sc.duration, ids, actors,
    diagnostics: ids.flatMap(id => actors[id].diagnostics.map(d => ({ ...d, actor: id }))),
    owner, sample, sampleAt: sec => sample(sec * fps), view,
  }
}

/** A single-actor evaluation seen as a world of one actor (the same object: sampling and views are unchanged). */
export function worldOf(ev: SceneEvaluation): WorldEvaluation {
  const sc = ev.scene, fps = ev.fps, frames = ev.frames, id = sc.character?.id ?? 'lead'
  return {
    scene: sc, fps, frames, duration: sc.duration, ids: [id], actors: { [id]: ev }, diagnostics: ev.diagnostics,
    owner: (o, n) => { const t = Math.min(frames - 1, Math.max(0, n)) / fps; return (sc.actions ?? []).some(a => 'object' in a && a.object === o && t >= a.start && t <= a.end) ? id : undefined },
    sample: n => { const s = ev.sample(n); return { frame: s.frame, t: s.t, actors: { [id]: s }, props: s.props } },
    sampleAt: sec => { const s = ev.sampleAt(sec); return { frame: s.frame, t: s.t, actors: { [id]: s }, props: s.props } },
    view: ev.view,
  }
}
