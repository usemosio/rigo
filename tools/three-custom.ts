// Validation of the custom-character example (examples/three/custom-character.ts): an original Three.js character
// using selected Rigo capabilities. Renders key frames in headless Chromium, checks that seeks are deterministic in
// any order and that the frames differ over time, and writes a strip.  Usage: node tools/three-custom.ts [out.png]
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import { ROOT } from './build.ts'
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rigo-custom-'))
await build({ entryPoints: [path.join(ROOT, 'test/browser/custom-character.entry.ts')], bundle: true, format: 'iife', outfile: path.join(dir, 'app.js'), loader: { '.json': 'json' }, logLevel: 'warning' })
fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><body style="margin:0"><script src="app.js"></script></body>')
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-gl=angle'] })
const page = await browser.newPage(), errors: string[] = []
page.on('pageerror', e => errors.push(e.message))
await page.goto('file://' + path.join(dir, 'index.html'))
const ts = [0.5, 2.0, 2.7, 3.5, 4.0, 4.8, 5.3], h = (s: string) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 12)
const shot = (t: number) => page.evaluate(tt => (window as unknown as { shot(t: number): string }).shot(tt), t)
const fwd: Record<number, string> = {}, rev: Record<number, string> = {}
for (const t of ts) { const d = await shot(t); fwd[t] = h(d); fs.writeFileSync(path.join(dir, `f${t}.png`), Buffer.from(d.split(',')[1], 'base64')) }
for (const t of [...ts].reverse()) rev[t] = h(await shot(t))
await browser.close()
const out = path.resolve(process.argv[2] ?? 'out/custom-character.png')
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...ts.flatMap(t => ['-i', path.join(dir, `f${t}.png`)]), '-filter_complex', `${ts.map((_, i) => `[${i}]scale=400:-1[s${i}]`).join(';')};${ts.map((_, i) => `[s${i}]`).join('')}hstack=${ts.length}`, out])
const r = { deterministic: ts.every(t => fwd[t] === rev[t]), distinctFrames: new Set(Object.values(fwd)).size, errors, strip: out }
console.log(JSON.stringify(r, null, 1))
process.exit(r.deterministic && r.distinctFrames === ts.length && !errors.length ? 0 : 1)
