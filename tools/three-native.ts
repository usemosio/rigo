// Native Three.js integration regression (browser): a host-owned scene with four Rigo actors, deterministic seeks,
// shared depth, parent transforms, sockets, bindProp, disposal that spares host resources, and timings for
// 1, 2 and 4 actors.  Usage: node tools/three-native.ts   (exit 1 on failure)
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import { ROOT } from './build.ts'
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rigo-three-'))
await build({ entryPoints: [path.join(ROOT, 'test/browser/three-native.entry.ts')], bundle: true, format: 'iife', outfile: path.join(dir, 'app.js'), loader: { '.json': 'json' }, logLevel: 'warning' })
fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><body><script src="app.js"></script></body>')
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-gl=angle', '--enable-precise-memory-info'] })
const page = await browser.newPage()
const errors: string[] = []
page.on('pageerror', e => errors.push(e.message))
page.on('console', m => { if ((m.type() === 'error' || /WebGL|THREE\./.test(m.text())) && !/GL Driver Message .*Performance/.test(m.text())) errors.push(m.text()) })
await page.goto('file://' + path.join(dir, 'index.html'))
const r = await page.evaluate(() => (window as unknown as { __run(): Promise<Record<string, any>> }).__run())
await browser.close()
fs.rmSync(dir, { recursive: true, force: true })
const fail: string[] = []
const need = (ok: boolean, what: string) => { if (!ok) fail.push(what) }
need(r.deterministic, 'four actors: identical pixels for sequential, scrambled and reverse seeks')
need(r.canvases === 1, 'Rigo creates no canvas of its own (only the host canvas exists)')
need(r.socketWorldError < 1e-9 && r.socketMoved, 'sockets are reported in host world space through the parent transform')
need(r.bindProp && r.owner === 'arif', 'a host object follows a scene object; ownership reported')
need(r.occludedByHost, 'a host object in front hides the actors (shared depth)')
need(r.dispose.idempotent && r.dispose.detached && !r.dispose.hostCupDisposed && r.dispose.floorAlive && r.dispose.geometriesAfter < r.dispose.geometriesBefore, 'dispose frees Rigo resources only and is idempotent')
need(r.useAfterDispose, 'use after dispose throws')
need(r.bareActor, 'a bare character works as an actor')
need(r.orthoDrawn > 2000, 'actors render through a host orthographic camera inside nested groups')
need(r.hostTransformKept && r.hostVisibilityKept, 'evaluate() never overwrites the host transform or visibility of actor objects')
need(JSON.stringify(r.handoverOwners) === JSON.stringify([null, 'joni', 'arif', null]), 'handover ownership in a native cast (joni → arif)')
need(r.remount.stable, 'repeated mount/unmount returns resources to the same count')
need(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '))
console.log(JSON.stringify({ ...r, errors, pass: !fail.length, failures: fail }, null, 1))
process.exit(fail.length ? 1 : 0)
