// @usemosio/rigo/three — Rigo characters as ordinary Three.js objects in a scene the host owns.
//
// The host owns the renderer, canvas, camera, lights, environment, post-processing and the master timeline. Rigo
// owns the characters and their performance: each actor is a THREE.Group the host adds wherever it likes, and
// `evaluate(seconds)` poses it for that moment (pure: any time, any order, no loop, no clock, no camera needed).
//
// Transform semantics: the host may position, rotate and scale `actor.object` (or `cast.object`); Rigo never writes
// that object's own transform, only its children. Scene coordinates (start points, walks, objects, table) are the
// local coordinates of that object: metres, y up, floor at y = 0. Root motion (walking) moves the body inside it.
import * as THREE from 'three'
import { createFigure } from '../figure/three.ts'
import type { ActorAdapter } from '../render/adapter.ts'
import type { CharacterSpec } from '../author/character.ts'
import { evaluateScene, evaluateWorld, isScene, scene, type Scene, type SceneEvaluation, type SceneFrame, type SceneSpec, type WorldEvaluation, type WorldFrame } from '../scene/index.ts'
import { furnish } from './furniture.ts'

/** three.js releases this module is tested with (r170–r187; three 0.170–0.187). */
export const THREE_TESTED = { min: 170, max: 187 } as const

export type ActorOptions = {
  /** Let the character's meshes cast shadows on the host's shadow-mapped lights. Default false. */
  readonly castShadow?: boolean
  readonly receiveShadow?: boolean
  /** Rigo's soft contact shadows under the feet and objects. Turn off when the host draws real shadows. Default true. */
  readonly blobShadows?: boolean
}
export type CastOptions = ActorOptions & {
  /** Draw the scene's table and objects (default true). Host-made models can replace objects with bindProp(). */
  readonly furniture?: boolean | { readonly table?: boolean; readonly objects?: boolean }
}

export type Actor = {
  readonly id: string
  /** Add this to your scene or to any group. Its own transform is yours; Rigo writes only its children. */
  readonly object: THREE.Group
  readonly evaluation: SceneEvaluation
  /** Pose the actor at a time in seconds (clamped to the scene) and return the frame that was applied. */
  evaluate(seconds: number): SceneFrame
  /** Pose the actor at a frame of the scene clock (fractional frames are allowed). */
  evaluateFrame(frame: number): SceneFrame
  /** Apply a frame sampled elsewhere (e.g. WorldFrame.actors[id]). */
  apply(frame: SceneFrame): void
  /** Where a socket of the last applied frame is in host world space (uses object.matrixWorld). */
  socket(name: string, out?: THREE.Vector3): THREE.Vector3
  /** Socket names (e.g. grip.L, grip.R, head.top, chest.front, sole.L). */
  readonly sockets: readonly string[]
  /** Free the actor's own geometry and materials and detach it. Host objects are never disposed. Idempotent. */
  dispose(): void
  readonly disposed: boolean
}

export type Cast = {
  /** Add this to your scene: it holds every actor and the scene's furniture. Its own transform is yours. */
  readonly object: THREE.Group
  readonly evaluation: WorldEvaluation
  /** The actors by id (each is also usable on its own). */
  readonly actors: Readonly<Record<string, Actor>>
  /** The drawn model of each scene object, by id (absent with furniture: false). */
  readonly props: Readonly<Record<string, THREE.Object3D>>
  /** Pose every actor and object at a time in seconds and return the world frame that was applied. */
  evaluate(seconds: number): WorldFrame
  evaluateFrame(frame: number): WorldFrame
  /**
   * Let one of your objects follow a scene object (e.g. your own cup mesh): its position and rotation are set to the
   * object's transform in the cast's coordinates, so put it under `cast.object` or a parent with the same transform.
   * Rigo's own model of that object is hidden. Your object is never disposed by Rigo.
   */
  bindProp(id: string, object: THREE.Object3D): void
  dispose(): void
  readonly disposed: boolean
}

let warned = false
function checkThree() {
  const r = parseInt(THREE.REVISION, 10)
  if (!(r >= THREE_TESTED.min)) throw new Error(`@usemosio/rigo/three: three r${THREE.REVISION} is older than r${THREE_TESTED.min}, the oldest supported release`)
  if (r > THREE_TESTED.max && !warned) { warned = true; console.warn(`@usemosio/rigo/three: three r${THREE.REVISION} is newer than the newest tested release (r${THREE_TESTED.max})`) }
}

const isEvaluation = (x: unknown): x is SceneEvaluation => !!x && typeof x === 'object' && typeof (x as SceneEvaluation).sample === 'function' && 'recipe' in (x as object)
const isWorld = (x: unknown): x is WorldEvaluation => !!x && typeof x === 'object' && typeof (x as WorldEvaluation).sample === 'function' && 'ids' in (x as object)
const isCharacter = (x: object): x is CharacterSpec => !('duration' in x) && !('sample' in x)

function styleMeshes(root: THREE.Object3D, o: ActorOptions) {
  root.traverse(x => {
    const m = x as THREE.Mesh
    if (!m.isMesh) return
    if (m.name === 'rigo:blob-shadow') { if (o.blobShadows === false) m.visible = false; return }
    if (m.name === 'rigo:card') return
    if (o.castShadow) m.castShadow = true
    if (o.receiveShadow) m.receiveShadow = true
  })
}

/** An actor from an evaluated scene (internal: the player and createCast share it). */
export function actorFrom(id: string, ev: SceneEvaluation, o: ActorOptions = {}, figureOf: (ev: SceneEvaluation) => ActorAdapter = e => createFigure(e.recipe, e.rig)): Actor {
  const object = new THREE.Group(); object.name = `rigo:actor:${id}`
  const fig = figureOf(ev)
  object.add(fig.object)
  styleMeshes(fig.object, o)
  let last: SceneFrame | undefined, disposed = false
  const live = () => { if (disposed) throw new Error(`rigo actor "${id}": used after dispose()`) }
  const apply = (s: SceneFrame) => {
    live()
    fig.apply(s.pose, { camera: undefined as unknown as THREE.PerspectiveCamera, t: s.t, frame: s.frame, world: s.world, sockets: s.sockets })
    // Squash and stretch (acting layer): scale the body about its ground point, volume kept.
    const st = s.pose.face['body.stretch']
    if (st) {
      const p = s.world.pelvis.p, sy = 1 + st, sxz = 1 / Math.sqrt(sy)
      fig.object.scale.set(sxz, sy, sxz); fig.object.position.set(p[0] * (1 - sxz), 0, p[2] * (1 - sxz))
    } else if (fig.object.scale.y !== 1) { fig.object.scale.set(1, 1, 1); fig.object.position.set(0, 0, 0) }
    last = s
  }
  const sockets = Object.keys(ev.sample(0).sockets)
  return {
    id, object, evaluation: ev, sockets,
    get disposed() { return disposed },
    evaluate: sec => { if (!Number.isFinite(sec)) throw new Error(`rigo actor "${id}": evaluate(${sec}) needs seconds`); const s = ev.sampleAt(sec); apply(s); return s },
    evaluateFrame: n => { const s = ev.sample(n); apply(s); return s },
    apply,
    socket: (name, out = new THREE.Vector3()) => {
      live()
      const p = (last ?? ev.sample(0)).sockets[name]
      if (!p) throw new Error(`rigo actor "${id}": unknown socket "${name}" (${sockets.join(', ')})`)
      object.updateWorldMatrix(true, false)
      return out.set(p[0], p[1], p[2]).applyMatrix4(object.matrixWorld)
    },
    dispose: () => { if (disposed) return; disposed = true; fig.dispose(); object.removeFromParent() },
  }
}

/**
 * One character as a Three.js object. Pass a character definition (it stands and breathes), a single-actor scene
 * (its performance) or a scene evaluation. For several characters in one world, use createCast().
 */
export function createActor(input: CharacterSpec | SceneSpec | Scene | SceneEvaluation, o: ActorOptions & { /** Idle length when a bare character is given. Default 60 s. */ readonly duration?: number } = {}): Actor {
  checkThree()
  const ev = isEvaluation(input) ? input : isCharacter(input) ? evaluateScene(scene({ duration: o.duration ?? 60, character: input })) : evaluateScene(isScene(input) ? input : scene(input))
  return actorFrom(ev.scene.character?.id ?? 'actor', ev, o)
}

/**
 * Every actor of a scene (one or several) and its furniture as one Three.js group. The evaluation (planning,
 * locomotion) runs once here; evaluate() is then pure and cheap.
 */
export function createCast(input: SceneSpec | Scene | WorldEvaluation, o: CastOptions = {}): Cast {
  checkThree()
  const ev = isWorld(input) ? input : evaluateWorld(isScene(input) ? input : scene(input))
  return castFrom(ev, o)
}

/** @internal createCast on an evaluated world (the player uses it with its own figure factory). */
export function castFrom(ev: WorldEvaluation, o: CastOptions = {}, figureOf?: (ev: SceneEvaluation) => ActorAdapter): Cast {
  const object = new THREE.Group(); object.name = 'rigo:cast'
  const sc = ev.scene
  const f = o.furniture ?? true, drawTable = f === true || (typeof f === 'object' && f.table !== false), drawObjects = f === true || (typeof f === 'object' && f.objects !== false)
  const furniture = new THREE.Group(); furniture.name = 'rigo:furniture'; object.add(furniture)
  const setProps = drawTable || drawObjects ? furnish(furniture, drawTable ? sc.table : undefined, drawObjects ? sc.objects ?? [] : []) : () => {}
  styleMeshes(furniture, o)
  const props: Record<string, THREE.Object3D> = {}
  for (const c of furniture.children) if (c.name.startsWith('prop:')) props[c.name.slice(5)] = c
  const actors: Record<string, Actor> = {}
  for (const id of ev.ids) { const a = actorFrom(id, ev.actors[id], o, figureOf); actors[id] = a; object.add(a.object) }
  const bound = new Map<string, THREE.Object3D>()
  let disposed = false
  const apply = (w: WorldFrame) => {
    if (disposed) throw new Error('rigo cast: used after dispose()')
    setProps(w.props)
    for (const [id, obj] of bound) { const a = w.props[id]; if (a) { obj.position.set(a.p[0], a.p[1], a.p[2]); obj.quaternion.set(a.q[0], a.q[1], a.q[2], a.q[3]) } }
    for (const id of ev.ids) actors[id].apply(w.actors[id])
    return w
  }
  return {
    object, evaluation: ev, actors, props,
    get disposed() { return disposed },
    evaluate: sec => { if (!Number.isFinite(sec)) throw new Error(`rigo cast: evaluate(${sec}) needs seconds`); return apply(ev.sampleAt(sec)) },
    evaluateFrame: n => apply(ev.sample(n)),
    bindProp: (id, obj) => {
      if (!(sc.objects ?? []).some(x => x.id === id)) throw new Error(`rigo cast: bindProp("${id}"): no such scene object (${(sc.objects ?? []).map(x => x.id).join(', ') || 'none'})`)
      bound.set(id, obj); if (props[id]) props[id].visible = false
    },
    dispose: () => {
      if (disposed) return
      disposed = true
      for (const a of Object.values(actors)) a.dispose()
      furniture.traverse(x => { const m = x as THREE.Mesh; m.geometry?.dispose(); const mm = m.material as THREE.Material | THREE.Material[] | undefined; for (const q of Array.isArray(mm) ? mm : mm ? [mm] : []) q.dispose() })
      furniture.removeFromParent(); bound.clear(); object.removeFromParent()
    },
  }
}

export type { SceneFrame, WorldFrame, WorldEvaluation, SceneEvaluation } from '../scene/index.ts'

/** Drive an actor or cast with the host's GSAP timeline. The property setter
 * also runs on seeks with callbacks suppressed. No extra ticker or GSAP import. */
export function addToTimeline(
  timeline: { to(target: object, vars: { playhead: number; duration: number; ease: string; lazy: boolean }, position: number): unknown },
  subject: Pick<Actor | Cast,'evaluate'>,
  options: { duration:number; at?:number; from?:number; to?:number }
) {
  const {duration,at=0,from=0,to=from+duration}=options
  if (![duration,at,from,to].every(Number.isFinite)||duration<=0||Math.min(at,from,to)<0)
    throw new Error('Rigo timeline needs a positive duration and nonnegative finite times')
  let time=from
  const clock={
    get playhead(){return time},
    set playhead(value:number){time=value;subject.evaluate(value)}
  }
  clock.playhead=from
  timeline.to(clock,{playhead:to,duration,ease:'none',lazy:false},at)
  return clock
}

/** Pin a prop-local point to a world-space socket after host transforms.
 * The host controls rotation, scale and visibility. Optional worldZ is for flat overlays. */
export function pinProp(actor: Pick<Actor,'socket'>, socket: string, prop: THREE.Object3D,
  {anchor = [0,0,0], worldZ}: {anchor?: readonly [number,number,number]; worldZ?: number} = {}) {
  const offset = new THREE.Vector3(...anchor)
  const point = new THREE.Vector3()
  const delta = new THREE.Vector3()
  return () => {
    actor.socket(socket, point)
    if (worldZ !== undefined) point.z = worldZ
    prop.parent?.worldToLocal(point)
    prop.position.copy(point).sub(delta.copy(offset).multiply(prop.scale).applyQuaternion(prop.quaternion))
    prop.updateMatrix()
  }
}
