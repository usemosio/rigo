// Vanilla Three.js consumer from a clean folder outside the repository: npm pack → a new project that installs only the
// tarball, three and esbuild → the Kopi Terakhir story and character files (unchanged, from the Mosio project) → its
// own renderer and world (examples/three/vanilla-kopi/main.ts) → headless Chromium renders every frame → MP4 with the
// same voice track. Checks: seek determinism (scrambled vs sequential), one canvas, no page errors.
// Usage: node tools/vanilla-clean.ts [workdir]
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { chromium } from 'playwright'
import { ROOT } from './build.ts'
const work = path.resolve(process.argv[2] ?? 'out/vanilla-clean'), app = path.join(work, 'vanilla-kopi')
const steps: { step: string; ok: boolean; ms: number }[] = []
const run = (step: string, cmd: string, args: string[], cwd: string) => { const t0 = Date.now(), r = spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28 }); steps.push({ step, ok: r.status === 0, ms: Date.now() - t0 }); console.log(`${r.status === 0 ? 'OK  ' : 'FAIL'} ${step} (${Date.now() - t0} ms)`); if (r.status !== 0) console.log((r.stdout + r.stderr).slice(-2000)); return r }
fs.rmSync(work, { recursive: true, force: true }); fs.mkdirSync(path.join(app, 'story'), { recursive: true })
run('build library', 'npm', ['run', '-s', 'build:lib'], ROOT)
const tgz = path.join(work, run('npm pack', 'npm', ['pack', '--silent', '--pack-destination', work], ROOT).stdout.trim().split('\n').pop()!)
for (const f of ['main.ts', 'package.json']) fs.copyFileSync(path.join(ROOT, 'examples/three/vanilla-kopi', f), path.join(app, f))
const kt = path.join(ROOT, 'examples/mosio/kopi-terakhir')
fs.cpSync(path.join(kt, 'characters'), path.join(app, 'characters'), { recursive: true })
fs.copyFileSync(path.join(kt, 'src/story.ts'), path.join(app, 'story/story.ts'))
run('install tarball + three + esbuild', 'npm', ['install', '--no-audit', '--no-fund', tgz], app)
run('install', 'npm', ['install', '--no-audit', '--no-fund'], app)
run('bundle (esbuild)', 'npx', ['esbuild', 'main.ts', '--bundle', '--format=iife', '--loader:.json=json', '--outfile=app.js', '--log-level=warning'], app)
const bytes = fs.existsSync(path.join(app, 'app.js')) ? fs.statSync(path.join(app, 'app.js')).size : 0
fs.writeFileSync(path.join(app, 'index.html'), '<!doctype html><body style="margin:0"><canvas width="1280" height="720"></canvas><script src="app.js"></script></body>')
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-gl=angle'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors: string[] = []
page.on('pageerror', e => errors.push(e.message))
await page.goto('file://' + path.join(app, 'index.html'))
const shot = (t: number) => page.evaluate(tt => { const w = window as unknown as { app: { renderAt(t: number): void } }; w.app.renderAt(tt); return document.querySelector('canvas')!.toDataURL('image/png') }, t)
const hash = (s: string) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16)
const probe = [20.0, 1.0, 9.1, 15.5, 4.2]
const scrambled = Object.fromEntries(await Promise.all([] as never[]).then(async () => { const o: [number, string][] = []; for (const t of probe) o.push([t, hash(await shot(t))]); return o }))
const frames = path.join(work, 'frames'); fs.mkdirSync(frames)
const fps = 30, N = Math.round(26 * fps), t0 = Date.now()
const seq: Record<string, string> = {}
for (let f = 0; f < N; f++) { const data = await shot(f / fps); fs.writeFileSync(path.join(frames, `f${String(f).padStart(4, '0')}.png`), Buffer.from(data.split(',')[1], 'base64')); if (probe.some(t => Math.abs(t * fps - f) < 1e-6)) seq[f / fps] = hash(data) }
const renderS = (Date.now() - t0) / 1000, canvases = await page.evaluate(() => document.querySelectorAll('canvas').length)
await browser.close()
const voice = path.join(kt, 'assets/audio/voice.wav'), sfx = path.join(kt, 'assets/audio/sfx.wav')
run('encode MP4 (ffmpeg)', 'ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(fps), '-i', path.join(frames, 'f%04d.png'), '-i', voice, '-i', sfx, '-filter_complex', '[1][2]amix=inputs=2:normalize=0[a]', '-map', '0:v', '-map', '[a]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-c:a', 'aac', '-shortest', path.join(work, 'vanilla-kopi.mp4')], work)
const deterministic = probe.every(t => scrambled[t] === seq[t])
const summary = { tarball: path.basename(tgz), bundleBytes: bytes, frames: N, renderSeconds: +renderS.toFixed(1), msPerFrame: +(renderS * 1000 / N).toFixed(1), deterministic, canvases, errors, steps, video: path.join(work, 'vanilla-kopi.mp4') }
fs.writeFileSync(path.join(work, 'vanilla-clean.json'), JSON.stringify(summary, null, 1))
console.log(JSON.stringify(summary, null, 1))
process.exit(steps.every(s => s.ok) && deterministic && canvases === 1 && !errors.length ? 0 : 1)
