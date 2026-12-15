import fs from 'node:fs'
import { compile, rigFromRecipe, type Plan, type Recipe, sample, auditRecord, type Score } from '../src/core/index.ts'
import { grandpa } from '../src/actors/grandpa/recipe.ts'
import { stickman } from '../src/actors/stickman/recipe.ts'
import { beanVendor } from '../src/actors/beanVendor/recipe.ts'
import { cupScene, type Fixtures } from '../src/scenes/fixtureCup.ts'

export const fixtures: Fixtures = JSON.parse(fs.readFileSync(new URL('../fixtures/fixtures.json', import.meta.url), 'utf8'))
export const RECIPES: Record<string, () => Recipe> = { grandpa: () => grandpa(), stickman: () => stickman(), beanVendor: () => beanVendor() }

export function planFor(recipe: Recipe, o: Parameters<typeof cupScene>[2] & { score?: (s: Score) => Score } = {}): Plan {
  const rig = rigFromRecipe(recipe)
  const sc = cupScene(fixtures, rig, o)
  return compile({ rig, score: o.score ? o.score(sc.score) : sc.score, world: sc.world, props: sc.props, seed: fixtures.seed, recipe })
}
export const record = (p: Plan, frame: number) => auditRecord(p.rig, sample(p, frame).pose, frame)

/** Max absolute difference between two audit records (throws on shape mismatch / non-finite). */
export function maxDiff(a: ReturnType<typeof record>, b: ReturnType<typeof record>): number {
  let m = 0
  for (const k of ['root', 'joints', 'face'] as const) {
    if (a[k].length !== b[k].length) throw new Error(`length mismatch ${k}`)
    for (let i = 0; i < a[k].length; i++) {
      const x = a[k][i], y = b[k][i]
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`non-finite ${k}[${i}]`)
      m = Math.max(m, Math.abs(x - y))
    }
  }
  return m
}
export const p95 = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(0.95 * (s.length - 1)))] : 0 }
