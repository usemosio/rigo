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

/** An adapter passed by value. Recipes name it by `recipeId`; the renderer receives a list of these. */
export type AdapterDef = { readonly kind: 'rigo.adapter'; readonly recipeId: string; readonly id: string; readonly create: AdapterFactory }
export const defineAdapter = (recipeId: string, create: AdapterFactory, id = `${recipeId}#adapter`): AdapterDef => ({ kind: 'rigo.adapter', recipeId, id, create })
export const isAdapterDef = (x: unknown): x is AdapterDef => !!x && typeof x === 'object' && (x as AdapterDef).kind === 'rigo.adapter'

/** Render-side extension values: environment sets/pieces and prop models (see sets.ts). */
export type SetContext = { readonly three: typeof THREE; readonly params: Readonly<Record<string, unknown>>; readonly stage: unknown }
export type SetInstance = { object: THREE.Object3D; update?(t: number, frame: number): void }
export type SetDef = { readonly kind: 'rigo.set'; readonly name: string; readonly build: (ctx: SetContext) => SetInstance }
export type PropModelDef = { readonly kind: 'rigo.propModel'; readonly name: string; readonly build: (prop: import('../core/index.ts').PropDef, three: typeof THREE) => THREE.Object3D }
export const defineSet = (name: string, build: SetDef['build']): SetDef => ({ kind: 'rigo.set', name, build })
export const definePropModel = (name: string, build: PropModelDef['build']): PropModelDef => ({ kind: 'rigo.propModel', name, build })
export type Extras = { adapters: AdapterDef[]; sets: SetDef[]; propModels: PropModelDef[] }
/** Collect adapters, sets and prop models from values, arrays or module namespaces (`import * as m`). */
export function collectExtras(items: readonly unknown[]): Extras {
  const out: Extras = { adapters: [], sets: [], propModels: [] }
  const visit = (x: unknown, depth: number) => {
    if (!x || typeof x !== 'object') return
    const k = (x as { kind?: string }).kind
    if (k === 'rigo.adapter') { out.adapters.push(x as AdapterDef); return }
    if (k === 'rigo.set') { out.sets.push(x as SetDef); return }
    if (k === 'rigo.propModel') { out.propModels.push(x as PropModelDef); return }
    if (depth > 1) return
    for (const v of Array.isArray(x) ? x : Object.values(x as object)) visit(v, depth + 1)
  }
  for (const i of items) visit(i, 0)
  return out
}

/** Collect adapter definitions from values, arrays or module namespaces (`import * as m`). */
export function collectAdapters(items: readonly unknown[]): AdapterDef[] {
  const out: AdapterDef[] = []
  const visit = (x: unknown, depth: number) => {
    if (isAdapterDef(x)) { out.push(x); return }
    if (depth > 1 || !x || typeof x !== 'object') return
    for (const v of Array.isArray(x) ? x : Object.values(x as object)) visit(v, depth + 1)
  }
  for (const i of items) visit(i, 0)
  return out
}

const globalFactories = new Map<string, AdapterFactory>()
/** Convenience global registration (kept for compatibility). Prefer passing `adapters` to mount()/boot(). */
export function registerAdapter(recipeId: string, f: AdapterFactory): void { globalFactories.set(recipeId, f) }
export function createAdapter(recipe: Recipe, rig: Rig, three: typeof THREE, adapters: readonly AdapterDef[] = []): ActorAdapter {
  const f = adapters.find(a => a.recipeId === recipe.id)?.create ?? globalFactories.get(recipe.id)
  if (!f) throw new Error(`No adapter for "${recipe.id}" (actor "${recipe.actor}"). Pass it to mount()/boot() via { adapters: [...] } — e.g. import { ${recipe.actor}Adapter } from '@usemosio/rigo/actors/${recipe.actor}/three'. Provided: ${adapters.map(a => a.recipeId).join(', ') || 'none'}.`)
  return f(recipe, rig, three)
}
export const registeredAdapters = () => [...globalFactories.keys()]
