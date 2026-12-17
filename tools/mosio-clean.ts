// A Mosio example project from a clean folder outside the repository: pack → install the tarball → build the Rigo
// layer → with the Mosio CLI (MOSIO_BIN or `mosio` on PATH): check, frames (direct seeks in scrambled order vs the
// replayed render path, same hashes), stills and render.  Usage: node tools/mosio-clean.ts <project> <workdir>
// Projects: warung-kopi and kopi-terakhir (four characters, native Three.js in mosio-three; kopi-terakhir has two
// handovers and a generated audio track), joni-taman (see also tools/joni-clean.ts).
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { ROOT } from './build.ts'
const PROJECTS: Record<string, { scene: string; frames: number[]; stills: string; video: string }> = {
  'warung-kopi': { scene: 'warung', frames: [0, 150, 300, 450, 599], stills: '1s,7.8s,9.8s,12.2s,16.8s,19s', video: 'kopi-siapa.mp4' },
  'kopi-terakhir': { scene: 'toko', frames: [0, 240, 390, 560, 779], stills: '1s,8s,9.5s,13s,18.5s,22.5s', video: 'kopi-terakhir.mp4' },
  'joni-taman': { scene: 'taman', frames: [0, 45, 120, 200, 269], stills: '0.5s,4.6s,7.7s', video: 'joni-di-taman.mp4' },
}
const name = process.argv[2] ?? 'warung-kopi', cfg = PROJECTS[name]
if (!cfg) { console.error(`unknown project "${name}" (${Object.keys(PROJECTS).join(', ')})`); process.exit(2) }
const work = path.resolve(process.argv[3] ?? `out/mosio-clean-${name}`)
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
const app = path.join(work, name)
fs.cpSync(path.join(ROOT, 'examples/mosio', name), app, { recursive: true, filter: p => !/[\\/](node_modules|\.mosio|out)([\\/]|$)|shared[\\/]rigo-[\w-]+\.js$|assets[\\/]audio[\\/][^\\/]+\.wav$|package-lock\.json$/.test(p) })
// The repository's link (file:../../..) does not exist here: install the packed tarball instead.
run('install tarball', 'npm', ['install', '--no-audit', '--no-fund', tgz], app)
run('build Rigo layer', process.execPath, ['build.mjs'], app)
if (fs.existsSync(path.join(app, 'tools/audio.mjs'))) run('generate audio (tools/audio.mjs)', process.execPath, ['tools/audio.mjs'], app)
const summary: Record<string, unknown> = { project: name, tarball: path.basename(tgz), mosio: mosio || null }
if (mosio) {
  fs.mkdirSync(path.join(app, 'out'), { recursive: true })
  const scrambled = [cfg.frames[3], cfg.frames[0], cfg.frames[4], cfg.frames[1], cfg.frames[2]]
  run('mosio check', mosio, ['check', '.'], app)
  run('mosio frames (replayed, as a render)', mosio, ['frames', '.', '--scene', cfg.scene, '--frames', cfg.frames.join(','), '-o', 'out/frames-replay.json'], app)
  run('mosio frames (direct, scrambled order)', mosio, ['frames', '.', '--scene', cfg.scene, '--frames', scrambled.join(','), '--direct', '-o', 'out/frames-direct.json'], app)
  // `-o` lists the hashes sorted by frame number, whatever order they were requested in.
  const hashes = (f: string): string[] => { try { return JSON.parse(fs.readFileSync(path.join(app, f), 'utf8')).frames } catch { return [] } }
  const a = hashes('out/frames-replay.json'), b = hashes('out/frames-direct.json')
  summary.seekHashesEqual = a.length === cfg.frames.length && a.every((h, i) => h === b[i])
  run('mosio stills', mosio, ['stills', '.', '--at', cfg.stills, '-o', 'out/stills'], app)
  run('mosio render', mosio, ['render', '.', '-o', `out/${cfg.video}`], app)
}
const pass = results.every(r => r.ok) && summary.seekHashesEqual !== false
fs.writeFileSync(path.join(work, 'mosio-clean.json'), JSON.stringify({ ...summary, results, pass }, null, 2))
console.log(JSON.stringify({ ...summary, pass }, null, 1))
process.exit(pass ? 0 : 1)
