// Adapter contract: build resources once, apply a sampled pose, expose world landmarks, dispose.
// Adapters are independent modules; the evaluator never imports them.
import type * as THREE from 'three'
import type { Anchor, Pose, Recipe, Rig } from '../core/index.ts'

export type ApplyContext = {
  readonly camera: THREE.PerspectiveCamera
  readonly t: number
  readonly frame: number
  /** World transforms of every joint (from the evaluator). */
  readonly world: Readonly<Record<string, Anchor>>
  readonly sockets: Readonly<Record<string, readonly [number, number, number]>>
}

export interface ActorAdapter {
  readonly id: string
  readonly object: THREE.Object3D
  apply(pose: Pose, ctx: ApplyContext): void
  /** Visible landmarks in world space as drawn (e.g. painted hand), for verification. */
  landmarks(): Record<string, THREE.Vector3>
  dispose(): void
}
export type AdapterFactory = (recipe: Recipe, rig: Rig, three: typeof THREE) => ActorAdapter

const factories = new Map<string, AdapterFactory>()
export function registerAdapter(recipeId: string, f: AdapterFactory): void { factories.set(recipeId, f) }
export function createAdapter(recipe: Recipe, rig: Rig, three: typeof THREE): ActorAdapter {
  const f = factories.get(recipe.id)
  if (!f) throw new Error(`No adapter registered for "${recipe.id}". Import its adapter module (e.g. src/actors/<name>/three.ts).`)
  return f(recipe, rig, three)
}
export const registeredAdapters = () => [...factories.keys()]
