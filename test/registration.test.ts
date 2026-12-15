// M5.1 · adapters, built-in verbs and custom verbs survive production bundling (minify + tree shaking).
// Regression for "No adapter registered for mosio.grandpa@1" (side-effect-only imports dropped by sideEffects:false).
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'
import { selfSource } from '../src/cli/paths.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const q = (p: string) => JSON.stringify(path.join(ROOT, p))

async function bundleAndRun(entry: string, minify: boolean) {
  fs.mkdirSync(path.join(ROOT, 'out', '.cache'), { recursive: true })
  const dir = fs.mkdtempSync(path.join(ROOT, 'out', '.cache', 'reg-'))
  const outfile = path.join(dir, 'out.mjs')
  await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', outfile, minify, treeShaking: true, external: ['three'], logLevel: 'silent', loader: { '.json': 'json' },
    // Examples import the public package name; resolve it to the sources (as the CLI does in the repository).
    plugins: [{ name: 'self', setup(b) { b.onResolve({ filter: /^@usemosio\/rigo(\/.*)?$/ }, a => { const p = selfSource(a.path); return p ? { path: p } : undefined }) } }] })
  const r = spawnSync(process.execPath, [outfile], { encoding: 'utf8', cwd: ROOT })
  assert.equal(r.status, 0, r.stderr)
  return JSON.parse(r.stdout)
}

const ENTRY = `
import * as G from ${q('src/actors/grandpa/three.ts')}
import * as S from ${q('src/actors/stickman/three.ts')}
import * as B from ${q('src/actors/beanVendor/three.ts')}
import * as R from ${q('examples/extensions/radio.three.ts')}
import { radioExtension } from ${q('examples/extensions/radio.ts')}
import { collectAdapters } from ${q('src/render/adapter.ts')}
import { getVerb, listVerbs, compile, rigFromRecipe, scoreFromTuples } from ${q('src/core/index.ts')}
import { radio } from ${q('examples/extensions/radio.ts')}
const adapters = collectAdapters([G, S, B, R]).map(a => a.recipeId).sort()
const verbs = radioExtension.verbs
const builtins = ['wave', 'talk', 'react', 'walkTo', 'reach', 'grip'].filter(v => getVerb(v))
const custom = ['antennaWave', 'hesitatePoint'].filter(v => getVerb(v, verbs))
// A score using a custom verb compiles with the extension passed by value.
const r = radio(), rig = rigFromRecipe(r)
const plan = compile({ rig, score: scoreFromTuples({ fpsNum: 24, fpsDen: 1, durationFrames: 48 }, [['wave', 0, 48, {}]]), world: {}, seed: 1, recipe: r, verbs })
console.log(JSON.stringify({ adapters, builtins, custom, listed: listVerbs(verbs).length, fallback: plan.diagnostics.map(d => d.code) }))
`

for (const minify of [false, true]) {
  test(`source bundle (minify=${minify}, treeShaking): adapters and verbs are kept`, async () => {
    const o = await bundleAndRun(ENTRY, minify)
    assert.deepEqual(o.adapters, ['ext.radio@1', 'mosio.beanVendor@1', 'mosio.grandpa@1', 'mosio.stickman@1'])
    assert.deepEqual(o.builtins, ['wave', 'talk', 'react', 'walkTo', 'reach', 'grip'])
    assert.deepEqual(o.custom, ['antennaWave', 'hesitatePoint'])
    assert.ok(o.fallback.includes('CAPABILITY_FALLBACK'), 'radio wave falls back to the custom antennaWave verb')
  })
}

test('package.json declares no side effects and the CLI entry generator passes adapters explicitly', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
  assert.equal(pkg.sideEffects, false)
  const src = fs.readFileSync(path.join(ROOT, 'src/cli/build.ts'), 'utf8')
  assert.match(src, /collectExtras\(\[/)
  for (const a of ['grandpa', 'stickman', 'beanVendor']) assert.doesNotMatch(fs.readFileSync(path.join(ROOT, `src/actors/${a}/three.ts`), 'utf8'), /registerAdapter\(/)
})
