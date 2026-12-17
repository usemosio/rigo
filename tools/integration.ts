// M5.4 · reproducible integration test in isolated directories.
//   1. copy the tracked repository files into a fresh dir, npm ci, typecheck, unit tests, library build, npm pack
//   2. fresh consumer project: install the tarball (+ three, esbuild, playwright, typescript), using ONLY public APIs:
//      typecheck, package exports, custom actor + custom verb, rigo verify core, still, render, verify full, preview,
//      and negative checks (verify must fail on a missing MP4).
// Usage: node tools/integration.ts [--keep] [--skip-render]
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { spawn, spawnSync, execFileSync } from 'node:child_process'
import { ROOT } from './build.ts'
import { parseArgs } from '../src/cli/args.ts'

const { opt } = parseArgs(process.argv.slice(2))
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx'
const steps: { step: string; ok: boolean; ms: number; detail?: string }[] = []
function step(name: string, cmd: string, args: string[], cwd: string, expectFail = false) {
  const t0 = Date.now()
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', shell: process.platform === 'win32', env: { ...process.env, RIGO_OUT: path.join(cwd, 'out') }, maxBuffer: 1 << 26 })
  const ok = expectFail ? r.status !== 0 : r.status === 0
  steps.push({ step: name, ok, ms: Date.now() - t0, detail: ok ? undefined : (r.stdout + r.stderr).slice(-1500) })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} (${Date.now() - t0} ms)`)
  if (!ok) console.log((r.stdout + r.stderr).slice(-1500))
  return { ...r, ok }
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'rigo-int-'))
const repo = path.join(work, 'repo'), consumer = path.join(work, 'consumer')
// 1. clean checkout of tracked files (includes uncommitted edits of tracked files and new files staged or not ignored)
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean)
for (const f of files) { const src = path.join(ROOT, f); if (!fs.existsSync(src)) continue; const dst = path.join(repo, f); fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(src, dst) }
console.log(`copied ${files.length} files to ${repo}`)
step('npm ci', npm, ['ci', '--no-audit', '--no-fund'], repo)
step('typecheck', npm, ['run', '-s', 'typecheck'], repo)
step('unit tests', npm, ['test', '--silent'], repo)
step('player lifecycle (browser)', process.execPath, ['tools/player-lifecycle.ts'], repo)
step('native three.js integration (browser)', process.execPath, ['tools/three-native.ts'], repo)
step('library build', npm, ['run', '-s', 'build:lib'], repo)
const pack = step('npm pack', npm, ['pack', '--silent'], repo)
const tgz = path.join(repo, pack.stdout.trim().split('\n').pop() ?? '')

// 2. consumer
fs.mkdirSync(path.join(consumer, 'src'), { recursive: true })
fs.writeFileSync(path.join(consumer, 'package.json'), JSON.stringify({ name: 'rigo-consumer', private: true, type: 'module' }, null, 2))
step('consumer install', npm, ['install', '--no-audit', '--no-fund', tgz, 'three@0.172.0', '@types/three@0.172.0', 'esbuild@0.24', 'playwright@1.63.0', 'typescript@5.7'], consumer)
// A custom actor (recipe + verb, pure) and its look (adapter), written only against public entry points.
fs.writeFileSync(path.join(consumer, 'src', 'lamp.ts'), `
import { defineVerb, defineExtension, type Recipe } from '@usemosio/rigo'
export function lamp(): Recipe {
  return {
    id: 'consumer.lamp@1', actor: 'lamp', capabilities: ['locomotion.biped', 'face.eyes', 'face.mouth', 'gaze'],
    proportions: { height: 1.0, pelvisHeight: 0.3, hipWidth: 0.08, hipDrop: 0.02, ankleHeight: 0.03, thighRatio: 0.5, stanceWidth: 0.09, footLength: 0.12,
      spine: 0.1, chest: 0.12, neck: 0.12, headPivot: 0.04, headCenter: 0.12, headRadius: 0.14,
      shoulderWidth: 0.1, shoulderHeight: 0.05, upperArm: 0.15, forearm: 0.15, gripDistance: 0.04, armSpread: 0.3 },
    style: { shade: '#f2c94c' },
  }
}
export const bob = defineVerb({ id: 'consumer.bob@1', verb: 'bob', envelope: { in: 0.2, out: 0.2 }, body: c => ({ pelvisY: -0.03 * Math.abs(Math.sin(c.local * 6)), headPitch: 0.2 * Math.sin(c.local * 6) }), face: () => ({ smile: 0.8 }) })
export const lampExtension = defineExtension({ id: 'consumer.lamp', verbs: [bob] })
`)
fs.writeFileSync(path.join(consumer, 'src', 'lamp.three.ts'), `
import * as THREE from 'three'
import { defineAdapter, type ApplyContext } from '@usemosio/rigo/render'
import type { Pose } from '@usemosio/rigo'
export const lampAdapter = defineAdapter('consumer.lamp@1', (recipe) => {
  const root = new THREE.Group()
  const m = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.2, 32, 1, true), m(String(recipe.style.shade))); root.add(shade)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 12), m('#444')); root.add(pole)
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.03, 32), m('#333')); root.add(foot)
  return {
    id: 'consumer.lamp.three', object: root,
    apply(pose: Pose, ctx: ApplyContext) {
      const h = ctx.world.head, p = ctx.world.pelvis
      shade.position.set(h.p[0], h.p[1] + 0.1, h.p[2]); shade.quaternion.set(h.q[0], h.q[1], h.q[2], h.q[3])
      const mid = (p.p[1] + h.p[1]) / 2; pole.position.set(p.p[0], mid / 1 * 0.5 + 0.0, p.p[2]); pole.scale.y = h.p[1]
      foot.position.set(pose.root.p[0], 0.015, pose.root.p[2])
    },
    landmarks: () => ({}),
    dispose: () => root.removeFromParent(),
  }
})
`)
fs.writeFileSync(path.join(consumer, 'src', 'scene.ts'), `
import { shot, performance, shopCamera } from '@usemosio/rigo'
import { lamp, lampExtension } from './lamp.ts'
export default shot({
  name: 'consumer-scene', fps: 24, frames: 72, size: [540, 960], seed: 7,
  cast: { lead: lamp() },
  performance: performance('lead', [['bob', 0, 36, {}], ['walkTo', 36, 72, { target: 'spot' }]], { frames: 72, world: { start: [0, 0, 0], spot: [0.6, 0, 0] } }),
  camera: shopCamera(),
  extensions: [lampExtension],
  adapters: ['./lamp.three.ts'],
})
`)
fs.writeFileSync(path.join(consumer, 'src', 'builtin.ts'), `
import { shot, cupScene, shopCamera, grandpa } from '@usemosio/rigo'
export default shot({ name: 'consumer-grandpa', fps: 24, frames: 336, size: [270, 480], seed: 1729, cast: { lead: grandpa() }, performance: cupScene('lead'), camera: shopCamera() })
`)
// Level 1 + level 3 authoring through the public API: character() with a built-in part and a custom part.
fs.writeFileSync(path.join(consumer, 'src', 'badge.three.ts'), `
import { definePart, figureAdapterWith } from '@usemosio/rigo/figure'
import { ellipsoid } from '@usemosio/rigo/model'
export const badge = definePart('badge', c => {
  const m = new c.three.Mesh(ellipsoid(c.head.rx * 0.18, c.head.rx * 0.18, 0.01), c.material({ color: String(c.params.color ?? '#e63946') }))
  const r = c.rig.dims.torsoDepth ?? 0.15
  m.position.set(-r * 0.4, 0.02, r * 0.95); c.anchors.chest.add(m); c.outline(m)
})
export default figureAdapterWith([badge])
`)
fs.writeFileSync(path.join(consumer, 'src', 'figure.ts'), `
import { shot, performance, character, framing } from '@usemosio/rigo'
const sari = character({ id: 'sari', proportions: { height: 1.55, headRatio: 0.28 }, headwear: { kind: 'hijab', color: '#2a9d8f' },
  top: { kind: 'kebaya', pattern: 'floral' }, bottom: { kind: 'long-skirt', pattern: 'batik' }, parts: [{ kind: 'badge', attach: 'chest' }], personality: 'energetic' })
export default shot({
  name: 'consumer-figure', fps: 24, frames: 48, size: [360, 640], seed: 3, cast: { lead: sari },
  performance: performance('lead', [['wave', 0, 30, { hand: 'right', gaze: 'camera' }], ['react', 24, 48, { emotion: 'joy' }]], { frames: 48 }),
  camera: framing({ role: 'lead', size: 'full' }), stage: { kind: 'studio' }, adapters: ['./badge.three.ts'],
})
`)
fs.writeFileSync(path.join(consumer, 'exports.mjs'), `
import fs from 'node:fs'
for (const f of ['docs/SDK.md', 'docs/ARCHITECTURE.md', 'docs/INSTALL.md', 'skills/rigo/SKILL.md', 'examples/benchmarks/c-street-food.ts']) if (!fs.existsSync('node_modules/@usemosio/rigo/' + f)) throw new Error('package is missing ' + f)
const subs = ['@usemosio/rigo', '@usemosio/rigo/render', '@usemosio/rigo/figure', '@usemosio/rigo/model', '@usemosio/rigo/actors/grandpa/three', '@usemosio/rigo/actors/stickman/three', '@usemosio/rigo/actors/beanVendor/three']
const out = {}
for (const s of subs) { const m = await import(s); out[s] = Object.keys(m).length }
const core = await import('@usemosio/rigo')
for (const k of ['shot', 'compile', 'sample', 'defineVerb', 'defineExtension', 'grandpa', 'stickman', 'beanVendor', 'cupScene', 'performance', 'character', 'framing', 'sequence', 'defineAnatomy']) if (typeof core[k] !== 'function') throw new Error('missing export ' + k)
const r = await import('@usemosio/rigo/render')
for (const k of ['mount', 'boot', 'defineAdapter', 'collectAdapters']) if (typeof r[k] !== 'function') throw new Error('missing render export ' + k)
console.log(JSON.stringify(out))
`)
fs.writeFileSync(path.join(consumer, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'NodeNext', moduleResolution: 'NodeNext', strict: true, noEmit: true, allowImportingTsExtensions: true, lib: ['ES2022', 'DOM'], types: [] }, include: ['src'] }, null, 2))
// Opt-in handling path through the public entries (@usemosio/rigo + @usemosio/rigo/locomotion).
fs.writeFileSync(path.join(consumer, 'src', 'handling.ts'), `
import { character, evaluateShot, shot, performance, shopCamera, type HandledObject, type Support } from '@usemosio/rigo'
import { handlingPerformance } from '@usemosio/rigo/locomotion'
const actor = character({ id: 'tester', hands: 'articulated', proportions: { height: 1.6 } })
const rig = evaluateShot(shot({ fps: 24, frames: 120, size: [320, 240], seed: 1, cast: { lead: actor }, camera: shopCamera(), performance: performance('lead', [], { frames: 120 }) })).plans.lead.rig
const table: Support = { id: 'table', center: [0.1, 0.735, 1.6], size: [0.8, 0.046, 0.32] }
const objects: HandledObject[] = [{ id: 'cup', shape: { kind: 'cylinder', radius: 0.035, height: 0.1 }, rest: { p: [0.25, 0.808, 1.56], q: [0, 0, 0, 1] } }]
const perf = handlingPerformance(rig, { fps: 24, frames: 120, start: [0, 0], objects, actions: [{ object: 'cup', hand: 'L', start: 40, end: 118 }], supports: [table] })
let held = 0, moved = 0
for (let n = 0; n < 120; n++) { const m = perf.sample(n).metrics; if (m.lift > 0) held++; if (m.lift === 0 && m.offset > 1e-9 && m.gripMin < 1) moved++ }
if (perf.diagnostics.length || held < 10 || moved) throw new Error(JSON.stringify({ diagnostics: perf.diagnostics, held, moved }))
console.log('handling ok', held, 'held frames')
`)
step('consumer typecheck (public API only)', npx, ['tsc', '-p', '.'], consumer)
step('consumer opt-in handling path (public entries, built package)', process.execPath, ['src/handling.ts'], consumer)
step('consumer package exports', process.execPath, ['exports.mjs'], consumer)
step('rigo doctor', npx, ['rigo', 'doctor'], consumer)
step('rigo verify core (custom actor + custom verb)', npx, ['rigo', 'verify', 'core', 'src/scene.ts'], consumer)
const bin = path.join(consumer, 'node_modules', '@usemosio', 'rigo', 'dist', 'src', 'cli', 'main.js')
if (!opt['skip-render']) {
  step('rigo still (custom actor)', npx, ['rigo', 'still', 'src/scene.ts', '--frames', '0,20,60'], consumer)
  step('rigo render (custom actor)', npx, ['rigo', 'render', 'src/scene.ts', '--chunks', '2'], consumer)
  step('rigo verify full (custom actor)', npx, ['rigo', 'verify', 'full', 'src/scene.ts', 'out/video/consumer-scene-540x960.mp4'], consumer)
  step('rigo verify core (character() + custom part)', npx, ['rigo', 'verify', 'core', 'src/figure.ts'], consumer)
  step('rigo render (character() + custom part)', npx, ['rigo', 'render', 'src/figure.ts', '--chunks', '2'], consumer)
  step('rigo verify full (character() + custom part)', npx, ['rigo', 'verify', 'full', 'src/figure.ts', 'out/video/consumer-figure-360x640.mp4'], consumer)
  step('rigo render (built-in grandpa, cup scene)', npx, ['rigo', 'render', 'src/builtin.ts', '--chunks', '3'], consumer)
  step('rigo verify full (built-in)', npx, ['rigo', 'verify', 'full', 'src/builtin.ts', 'out/video/consumer-grandpa-270x480.mp4'], consumer)
  // Every shipped example, run from the installed package (public imports only, no repository paths).
  const exRoot = path.join(consumer, 'node_modules', '@usemosio', 'rigo', 'examples')
  const listEx = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? listEx(path.join(d, e.name)) : [path.join(d, e.name)])
  const exFiles = fs.existsSync(exRoot) ? listEx(exRoot).filter(f => f.endsWith('.ts')) : []
  const privateImports = exFiles.filter(f => /from '(\.\.\/)+src\//.test(fs.readFileSync(f, 'utf8')))
  steps.push({ step: 'shipped examples use public imports only', ok: exFiles.length > 0 && privateImports.length === 0, ms: 0, detail: privateImports.join(', ') }); console.log(`${privateImports.length || !exFiles.length ? 'FAIL' : 'PASS'} shipped examples use public imports only (${exFiles.length} files)`)
  const exCopy = path.join(consumer, 'examples-check'); fs.cpSync(exRoot, exCopy, { recursive: true })
  fs.writeFileSync(path.join(consumer, 'tsconfig.examples.json'), JSON.stringify({ extends: './tsconfig.json', compilerOptions: { resolveJsonModule: true }, include: ['examples-check'] }, null, 2))
  step('shipped examples typecheck in the consumer', npx, ['tsc', '-p', 'tsconfig.examples.json'], consumer)
  for (const f of exFiles.filter(f => f.endsWith('.scene.ts') || /export default (shot|showcase|scene)\(/.test(fs.readFileSync(f, 'utf8')))) {
    const rel = path.relative(consumer, f)
    step(`example ${path.relative(exRoot, f)}: verify core + still`, process.execPath, ['-e', `const {execFileSync:x}=require('node:child_process');x(process.execPath,[${JSON.stringify(bin)},'verify','core',${JSON.stringify(rel)}],{stdio:'inherit'});x(process.execPath,[${JSON.stringify(bin)},'still',${JSON.stringify(rel)},'--size','180x320','--frames','0'],{stdio:'inherit'})`], consumer)
  }
  step('rigo verify full fails on a missing MP4', npx, ['rigo', 'verify', 'full', 'src/scene.ts', 'out/video/nope.mp4'], consumer, true)
  // Preview: serve, fetch page and bundle, stop.
  const t0 = Date.now()
  // Run the installed bin with node directly so kill() reaches the server process (npx would leave it running).
  const port = 20000 + Math.floor(Math.random() * 20000)
  const child = spawn(process.execPath, [bin, 'preview', 'src/scene.ts', '--port', String(port)], { cwd: consumer, env: { ...process.env, RIGO_OUT: path.join(consumer, 'out') } })
  let served = false
  for (let i = 0; i < 120 && !served; i++) {
    await new Promise(r => setTimeout(r, 500))
    served = await new Promise<boolean>(res => { http.get(`http://127.0.0.1:${port}/app.js`, r => { res(r.statusCode === 200); r.resume() }).on('error', () => res(false)) })
  }
  child.kill()
  steps.push({ step: 'rigo preview serves page + bundle', ok: served, ms: Date.now() - t0 }); console.log(`${served ? 'PASS' : 'FAIL'} rigo preview serves page + bundle`)
}
const ok = steps.every(s => s.ok)
const reportPath = path.join(ROOT, 'out', 'integration-report.json')
fs.mkdirSync(path.dirname(reportPath), { recursive: true })
fs.writeFileSync(reportPath, JSON.stringify({ ok, platform: `${process.platform}-${process.arch}`, node: process.version, work, steps }, null, 2))
console.log(`${ok ? 'INTEGRATION PASS' : 'INTEGRATION FAIL'} — report: ${reportPath}`)
if (!opt.keep) fs.rmSync(work, { recursive: true, force: true })
process.exit(ok ? 0 : 1)
