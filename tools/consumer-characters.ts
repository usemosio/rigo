// The V5.3 acceptance consumer from a clean folder outside the repository: pack → install the tarball → character
// workflow (generate, customize, save/reload, capabilities, refusal, deterministic seek) → rigo verify core, still,
// render, verify full → bundle the Mosio layer → with the Mosio CLI (MOSIO_BIN or `mosio` on PATH): check, frames
// (direct scrambled vs replayed: same hashes), stills, render.  Usage: node tools/consumer-characters.ts <workdir>
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { ROOT } from './build.ts'
const work = path.resolve(process.argv[2] ?? 'out/consumer-characters')
const mosio = process.env.MOSIO_BIN ?? (spawnSync('mosio', ['--version']).status === 0 ? 'mosio' : '')
const results: { step: string; ok: boolean; ms: number }[] = []
const run = (step: string, cmd: string, args: string[], cwd: string, env: NodeJS.ProcessEnv = {}) => {
  const t0 = Date.now(), r = spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, ...env } })
  results.push({ step, ok: r.status === 0, ms: Date.now() - t0 }); console.log(`${r.status === 0 ? 'OK  ' : 'FAIL'} ${step} (${Date.now() - t0} ms)`); if (r.status !== 0) console.log((r.stdout + r.stderr).slice(-2500))
  return r
}
fs.rmSync(work, { recursive: true, force: true }); fs.mkdirSync(work, { recursive: true })
run('build library', 'npm', ['run', '-s', 'build:lib'], ROOT)
const tgz = path.join(work, run('npm pack', 'npm', ['pack', '--silent', '--pack-destination', work], ROOT).stdout.trim().split('\n').pop()!)
const app = path.join(work, 'characters-v53')
fs.cpSync(path.join(ROOT, 'examples/consumers/characters-v53'), app, { recursive: true, filter: p => !/[\\/](node_modules|\.mosio|out)([\\/]|$)|rigo-busri\.js$|package-lock\.json$/.test(p) })
run('install tarball', 'npm', ['install', '--no-audit', '--no-fund', tgz, 'playwright@1.63.0'], app)
run('character workflow', process.execPath, ['characters.ts'], app)
const rigo = path.join(app, 'node_modules/.bin/rigo'), env = { RIGO_OUT: path.join(app, 'out') }
run('rigo verify core', rigo, ['verify', 'core', 'scene.ts'], app, env)
run('rigo still', rigo, ['still', 'scene.ts', '--frames', '0,60,120,200,270'], app, env)
run('rigo render', rigo, ['render', 'scene.ts'], app, env)
run('rigo verify full', rigo, ['verify', 'full', 'scene.ts', 'out/video/bu-sri-720x1280.mp4'], app, env)
run('build Mosio layer', process.execPath, ['build.mjs'], app)
const summary: Record<string, unknown> = { tarball: path.basename(tgz), mosio: mosio || null }
if (mosio) {
  const frames = [0, 75, 150, 225, 299]
  run('mosio check', mosio, ['check', '.'], app)
  run('mosio frames (replayed)', mosio, ['frames', '.', '--scene', 'warung', '--frames', frames.join(','), '-o', 'out/frames-replay.json'], app)
  run('mosio frames (direct, scrambled)', mosio, ['frames', '.', '--scene', 'warung', '--frames', '225,0,299,75,150', '--direct', '-o', 'out/frames-direct.json'], app)
  // `-o` lists hashes sorted by frame number, whatever order they were requested in.
  const hashes = (f: string): string[] => { try { return JSON.parse(fs.readFileSync(path.join(app, f), 'utf8')).frames } catch { return [] } }
  const a = hashes('out/frames-replay.json'), b = hashes('out/frames-direct.json')
  summary.seekHashesEqual = a.length === frames.length && a.every((h, i) => h === b[i])
  run('mosio stills', mosio, ['stills', '.', '--at', '0.5s,3.8s,7.5s', '-o', 'out/mosio-stills'], app)
  run('mosio render', mosio, ['render', '.', '-o', 'out/bu-sri-mosio.mp4'], app)
}
const pass = results.every(r => r.ok) && summary.seekHashesEqual !== false
fs.writeFileSync(path.join(work, 'consumer-characters.json'), JSON.stringify({ ...summary, results, pass }, null, 2))
console.log(JSON.stringify({ ...summary, pass }, null, 1))
process.exit(pass ? 0 : 1)
