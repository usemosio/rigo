// Recipes → rigs. Builders are referenced by versioned id; registering a builder is the level-3 extension point.
import { buildRig } from './rig.ts'
import type { Recipe, Rig } from './types.ts'

export type RigBuilder = (r: Recipe) => Rig
const builders = new Map<string, RigBuilder>()
/** Default humanoid builder from proportions. */
const humanoid: RigBuilder = r => buildRig(r.actor, 1, r.proportions, r.capabilities)
export function registerRigBuilder(id: string, b: RigBuilder): void { builders.set(id, b) }
export function rigFromRecipe(r: Recipe): Rig { return (builders.get(r.id) ?? humanoid)(r) }

/** Apply serializable overrides (outfit, style) without touching proportions or motion. */
export function withStyle(r: Recipe, style: Record<string, unknown>): Recipe {
  return { ...r, style: { ...r.style, ...style } }
}
/** Remove capabilities (used by failure tests and by authors to forbid behaviours). */
export function withoutCapabilities(r: Recipe, caps: readonly string[]): Recipe {
  return { ...r, capabilities: r.capabilities.filter(c => !caps.includes(c)) }
}
