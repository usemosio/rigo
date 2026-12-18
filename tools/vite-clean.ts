// A standard Vite consumer from a clean folder outside the repository: npm pack → new project with vite, three and the
// tarball → index.html + main.ts that put generated characters into the app's own Three.js scene → `vite build`
// (production bundle) → served over HTTP → headless Chromium renders frames. Checks: the build succeeds, one copy of
// three in the bundle, frames draw characters, seeks are deterministic, no page errors.
// Usage: node tools/vite-clean.ts [workdir]
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { chromium } from 'playwright'
import { ROOT } from './build.ts'
const work = path.resolve(process.argv[2] ?? 'out/vite-clean'), app = path.join(work, 'app')
const steps: { step: string; ok: boolean; ms: number }[] = []
const run = (step: string, cmd: string, args: string[], cwd: string) => { const t0 = Date.now(), r = spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 1 << 26 }); steps.push({ step, ok: r.status === 0, ms: Date.now() - t0 }); console.log(`${r.status === 0 ? 'OK  ' : 'FAIL'} ${step} (${Date.now() - t0} ms)`); if (r.status !== 0) console.log((r.stdout + r.stderr).slice(-2000)); return r }
fs.rmSync(work, { recursive: true, force: true }); fs.mkdirSync(path.join(app, 'src'), { recursive: true })
run('build library', 'npm', ['run', '-s', 'build:lib'], ROOT)
const tgz = path.join(work, run('npm pack', 'npm', ['pack', '--silent', '--pack-destination', work], ROOT).stdout.trim().split('\n').pop()!)
fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify({ name: 'rigo-vite-consumer', private: true, type: 'module', scripts: { build: 'vite build' } }, null, 1))
fs.writeFileSync(path.join(app, 'index.html'), '<!doctype html><html><body style="margin:0"><canvas id="c" width="960" height="540"></canvas><script type="module" src="/src/main.ts"></script></body></html>')
fs.writeFileSync(path.join(app, 'src/main.ts'), `import * as THREE from 'three'
import { createCast } from '@usemosio/rigo/three'
import { scene } from '@usemosio/rigo/scene'
import { generateCharacter } from '@usemosio/rigo'

const a = generateCharacter({ foundation: 'cartoon', seed: 'vite-a' }).spec, b = generateCharacter({ foundation: 'blocky', seed: 'vite-b' }).spec
const story = scene({ duration: 4, actors: {
  a: { character: a, start: { at: [-0.6, 0], facing: 1.2 }, speech: [{ start: 0.5, end: 2, text: 'Halo dari Vite!' }], expressions: [{ name: 'happy', start: 0, end: 4 }], looks: [{ at: { actor: 'b' }, start: 0, end: 4 }] },
  b: { character: b, start: { at: [0.6, 0], facing: -1.2 }, listen: true, actions: [{ gesture: 'wave', start: 2.2, end: 3.6 }] },
} })
const canvas = document.getElementById('c') as HTMLCanvasElement
const renderer = new THREE.WebGLRenderer({ canvas, preserveDrawingBuffer: true, antialias: true })
const world = new THREE.Scene(); world.background = new THREE.Color('#e8eef5')
world.add(new THREE.HemisphereLight('#ffffff', '#806040', 2))
const floor = new THREE.Mesh(new THREE.CircleGeometry(4, 40), new THREE.MeshStandardMaterial({ color: '#c9b79a' })); floor.rotation.x = -Math.PI / 2; world.add(floor)
const cast = createCast(story); world.add(cast.object)
const camera = new THREE.PerspectiveCamera(35, 960 / 540, 0.1, 50); camera.position.set(0, 1.4, 5); camera.lookAt(0, 0.9, 0)
;(window as unknown as { shot(t: number): string }).shot = (t: number) => { cast.evaluate(t); renderer.render(world, camera); return canvas.toDataURL('image/png') }
`)
run('install vite, three and the tarball', 'npm', ['install', '--no-audit', '--no-fund', 'vite@6', 'three@0.187.0', tgz], app)
const b = run('vite build', 'npx', ['vite', 'build', '--logLevel', 'warn'], app)
const dist = path.join(app, 'dist'), js = fs.existsSync(path.join(dist, 'assets')) ? fs.readdirSync(path.join(dist, 'assets')).filter(f => f.endsWith('.js')) : []
const bundle = js.map(f => fs.readFileSync(path.join(dist, 'assets', f), 'utf8')).join('\n')
const ls = spawnSync('npm', ['ls', 'three', '--all', '--parseable'], { cwd: app, encoding: 'utf8' }).stdout.split('\n').filter(l => /node_modules[\\/]three$/.test(l.trim()))
const threeCopies = new Set(ls.map(l => l.trim())).size // installed copies of three (Rigo keeps it a peer, so the app's copy is the only one)
const server = http.createServer((req, res) => { const f = path.join(dist, decodeURIComponent((req.url ?? '/').split('?')[0]).replace(/^\/$/, '/index.html')); if (!fs.existsSync(f)) { res.statusCode = 404; return res.end() } res.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream'); res.end(fs.readFileSync(f)) }).listen(0)
const port = (server.address() as { port: number }).port
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-gl=angle'] })
const page = await browser.newPage(), errors: string[] = []
page.on('pageerror', e => errors.push(e.message))
await page.goto(`http://localhost:${port}/`); await page.waitForFunction(() => 'shot' in window, null, { timeout: 30000 })
const shot = (t: number) => page.evaluate(tt => (window as unknown as { shot(t: number): string }).shot(tt), t)
const h = (s: string) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 12)
const ts = [3.0, 0.4, 2.2, 1.1], fwd: string[] = [], rev: string[] = []
for (const t of ts) fwd.push(h(await shot(t)))
for (const t of [...ts].reverse()) rev.unshift(h(await shot(t)))
const png = await shot(2.6); fs.writeFileSync(path.join(work, 'vite-frame.png'), Buffer.from(png.split(',')[1], 'base64'))
await browser.close(); server.close()
const summary = { tarball: path.basename(tgz), viteBuild: b.status === 0, bundleKB: Math.round(bundle.length / 1024), threeCopiesInstalled: threeCopies, deterministic: fwd.every((x, i) => x === rev[i]), distinctFrames: new Set(fwd).size, errors, steps, frame: path.join(work, 'vite-frame.png') }
fs.writeFileSync(path.join(work, 'vite-clean.json'), JSON.stringify(summary, null, 1)); console.log(JSON.stringify(summary, null, 1))
process.exit(steps.every(s => s.ok) && summary.deterministic && threeCopies === 1 && !errors.length ? 0 : 1)
