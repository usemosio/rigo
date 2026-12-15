// Produce audit.json for checks/verify.mjs: per actor, 336 linear records and an independently
// sampled seek list (fresh compile per actor, fixture seek order including duplicates).
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { auditRecord, compile, rigFromRecipe, sample } from '../src/core/index.ts'
import { cupScene, type Fixtures } from '../src/scenes/fixtureCup.ts'
import { grandpa } from '../src/actors/grandpa/recipe.ts'
import { stickman } from '../src/actors/stickman/recipe.ts'
import { beanVendor } from '../src/actors/beanVendor/recipe.ts'
import { ROOT } from './build.ts'

export function makeAudit() {
  const f: Fixtures = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures/fixtures.json'), 'utf8'))
  const recipes = { grandpa: grandpa(), stickman: stickman(), beanVendor: beanVendor() }
  const out: Record<string, { linear: unknown[]; seek: unknown[] }> = {}
  for (const [id, r] of Object.entries(recipes)) {
    const fresh = () => { const rig = rigFromRecipe(r); const sc = cupScene(f, rig); return compile({ rig, ...sc, seed: f.seed, recipe: r }) }
    const a = fresh()
    const linear = Array.from({ length: f.durationFrames }, (_, i) => auditRecord(a.rig, sample(a, i).pose, i))
    const b = fresh() // never index linear output to build the seek array
    const seek = f.seek.map(i => auditRecord(b.rig, sample(b, i).pose, i))
    out[id] = { linear, seek }
  }
  return out
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const p = path.join(ROOT, 'out', 'audit.json')
  fs.mkdirSync(path.dirname(p), { recursive: true })
  fs.writeFileSync(p, JSON.stringify(makeAudit()))
  console.log('wrote', p)
}
