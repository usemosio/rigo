// Joni di Taman from a clean folder outside the repository: pack → install the tarball → build the Rigo layer →
// with the Mosio CLI (MOSIO_BIN or `mosio` on PATH): check, frames (direct seeks in scrambled order vs. the
// replayed render path, same hashes), stills and render. Without a Mosio CLI only the Rigo side runs.
// Usage: node tools/joni-clean.ts <workdir>
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { ROOT } from './build.ts'
const work = path.resolve(process.argv[2] ?? 'out/joni-clean')
const mosio = process.env.MOSIO_BIN ?? (spawnSync('mosio', ['--version']).status === 0 ? 'mosio' : '')
const results: { step: string; ok: boolean; ms: number }[] = []
const run = (step: string, cmd: string, args: string[], cwd: string) => {
  const t0 = Date.now(), r = spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28 })
  results.push({ step, ok: r.status === 0, ms: Date.now() - t0 }); console.log(`${r.status === 0 ? 'OK  ' : 'FAIL'} ${step} (${Date.now() - t0} ms)`); if (r.status !== 0) console.log((r.stdout + r.stderr).slice(-2500))
  return r
}
fs.rmSync(work, { recursive: true, force: true }); fs.mkdirSync(work, { recursive: true })
run('build library', 'npm', ['run', '-s', 'build:lib'], ROOT)
const tgz = path.join(work, run('npm pack', 'npm', ['pack', '--silent', '--pack-destination', work], ROOT).stdout.trim().split('\n').pop()!)
const app = path.join(work, 'joni-taman')
fs.cpSync(path.join(ROOT, 'examples/mosio/joni-taman'), app, { recursive: true, filter: p => !/[\\/](node_modules|\.mosio|out)([\\/]|$)|rigo-joni\.js$|package-lock\.json$/.test(p) })
// The repository's link (file:../../..) does not exist here: install the packed tarball instead.
run('install tarball', 'npm', ['install', '--no-audit', '--no-fund', tgz], app)
run('build Rigo layer', process.execPath, ['build.mjs'], app)
const summary: Record<string, unknown> = { tarball: path.basename(tgz), mosio: mosio || null }
if (mosio) {
  fs.mkdirSync(path.join(app, 'out'), { recursive: true })
  run('mosio check', mosio, ['check', '.'], app)
  const replay = run('mosio frames (replayed, as a render)', mosio, ['frames', '.', '--scene', 'taman', '--frames', '0,45,120,200,269', '-o', 'out/frames-replay.json'], app)
  const direct = run('mosio frames (direct, scrambled order)', mosio, ['frames', '.', '--scene', 'taman', '--frames', '200,0,269,45,120', '--direct', '-o', 'out/frames-direct.json'], app)
  // `-o` writes { kind: 'raw-rgba', frames: [hash, …] } sorted by frame number, whatever order they were asked in.
  const frames = [0, 45, 120, 200, 269]
  const hashes = (f: string): Record<string, string> => { try { const d = JSON.parse(fs.readFileSync(path.join(app, f), 'utf8')); return Object.fromEntries(frames.map((n, i) => [String(n), d.frames[i]])) } catch { return {} } }
  const a = hashes('out/frames-replay.json'), b = hashes('out/frames-direct.json')
  summary.seekHashesEqual = Object.keys(a).length > 0 && Object.keys(a).every(k => a[k] === b[k])
  summary.frameHashes = { replay: a, direct: b }
  void replay; void direct
  run('mosio stills', mosio, ['stills', '.', '--at', '0.5s,4.6s,7.7s', '-o', 'out/stills'], app)
  run('mosio render', mosio, ['render', '.', '-o', 'out/joni-di-taman.mp4'], app)
}
const pass = results.every(r => r.ok) && (summary.seekHashesEqual ?? true) !== false
fs.writeFileSync(path.join(work, 'joni-clean.json'), JSON.stringify({ ...summary, results, pass }, null, 2))
console.log(JSON.stringify({ ...summary, pass }, null, 1))
process.exit(pass ? 0 : 1)
