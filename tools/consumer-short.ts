// The end-to-end compatibility fixture, from a clean folder outside the repository:
// pack → install the tarball → build → rigo verify core → render.mjs (MP4 through the Mosio-style host) →
// check.mjs (seeking, transparency, instances, cleanup, preview = export) → rigo render + rigo verify full (CLI path).
// The fixture's source (examples/consumers/pak-arif-short) is copied unchanged.
// Usage: node tools/consumer-short.ts <workdir>
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { ROOT } from './build.ts'
const work = path.resolve(process.argv[2] ?? 'out/consumer-short')
const results: { step: string; ok: boolean; ms: number; tail?: string }[] = []
const run = (step: string, cmd: string, args: string[], cwd: string) => {
  const t0 = Date.now(); const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, RIGO_OUT: path.join(cwd, 'out') } })
  const ok = r.status === 0; results.push({ step, ok, ms: Date.now() - t0, tail: ok ? undefined : (r.stdout + r.stderr).slice(-3000) })
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${step} (${Date.now() - t0} ms)`); if (!ok) console.log((r.stdout + r.stderr).slice(-3000))
  return r
}
fs.rmSync(work, { recursive: true, force: true }); fs.mkdirSync(work, { recursive: true })
run('build library', 'npm', ['run', '-s', 'build:lib'], ROOT)
const tgz = path.join(work, run('npm pack', 'npm', ['pack', '--silent', '--pack-destination', work], ROOT).stdout.trim().split('\n').pop()!)
const app = path.join(work, 'pak-arif-short')
fs.cpSync(path.join(ROOT, 'examples/consumers/pak-arif-short'), app, { recursive: true, filter: p => !/[\\/](node_modules|dist|out)([\\/]|$)/.test(p) })
run('install tarball', 'npm', ['install', '--no-audit', '--no-fund', tgz, 'three@0.172.0', 'esbuild@0.24', 'playwright@1.63.0', 'gsap@3.15.1'], app)
const resolved = spawnSync(process.execPath, ['-e', "console.log(require.resolve('@usemosio/rigo/package.json'))"], { cwd: app, encoding: 'utf8' }).stdout.trim()
console.log('resolves @usemosio/rigo to', path.relative(work, resolved))
run('build (esbuild, public imports)', process.execPath, ['build.mjs'], app)
run('rigo verify core src/scene.ts', 'npx', ['rigo', 'verify', 'core', 'src/scene.ts'], app)
run('render.mjs (composition → MP4)', process.execPath, ['render.mjs'], app)
run('check.mjs', process.execPath, ['check.mjs'], app)
run('rigo render src/scene.ts --size 540x960', 'npx', ['rigo', 'render', 'src/scene.ts', '--size', '540x960', '--out', 'out/teh-pagi-cli.mp4'], app)
run('rigo verify full', 'npx', ['rigo', 'verify', 'full', 'src/scene.ts', 'out/teh-pagi-cli.mp4'], app)
const summary = { tarball: path.basename(tgz), resolved: path.relative(work, resolved), results, pass: results.every(r => r.ok), check: fs.existsSync(path.join(app, 'dist/check.json')) ? JSON.parse(fs.readFileSync(path.join(app, 'dist/check.json'), 'utf8')) : null }
fs.writeFileSync(path.join(work, 'consumer-short.json'), JSON.stringify(summary, null, 2))
console.log(summary.pass ? 'CONSUMER PASS' : 'CONSUMER FAIL')
process.exit(summary.pass ? 0 : 1)
