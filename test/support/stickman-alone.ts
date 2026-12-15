// Runs in a fresh process with grandpa blocked: stickman must still walk, wave and react.
import fs from 'node:fs'
import { compile, rigFromRecipe, sample, dist } from '../../src/core/index.ts'
import { stickman } from '../../src/actors/stickman/recipe.ts'
import { cupScene } from '../../src/scenes/fixtureCup.ts'
const f = JSON.parse(fs.readFileSync(new URL('../../fixtures/fixtures.json', import.meta.url), 'utf8'))
const r = stickman(), rig = rigFromRecipe(r)
const plan = compile({ rig, ...cupScene(f, rig), seed: f.seed, recipe: r })
const wave = sample(plan, 24), walk0 = sample(plan, 60), walk1 = sample(plan, 120), react = sample(plan, 165)
let grandpaLoaded = false
try { await import('../../src/actors/grandpa/recipe.ts'); grandpaLoaded = true } catch { /* blocked as intended */ }
console.log(JSON.stringify({
  grandpaLoaded,
  waveRaised: wave.sockets['band.R'][1] - wave.sockets['band.L'][1],
  walked: dist(walk0.pose.root.p, walk1.pose.root.p),
  reactBrow: react.pose.face['brow.L'], reactMouth: react.pose.face['mouth.open'],
  diagnostics: plan.diagnostics.map(d => d.code),
}))
