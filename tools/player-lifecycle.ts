// Player lifecycle regression (browser): host subscriptions, re-mounting, init failures, instances, disposal.
// Usage: node tools/player-lifecycle.ts   (exit 1 on failure)
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import { ROOT } from './build.ts'
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rigo-lifecycle-'))
await build({ entryPoints: [path.join(ROOT, 'test/browser/player-lifecycle.entry.ts')], bundle: true, format: 'iife', outfile: path.join(dir, 'app.js'), loader: { '.json': 'json' }, logLevel: 'warning' })
fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><body><script src="app.js"></script></body>')
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-gl=angle'] })
const page = await browser.newPage()
const warnings: string[] = []
page.on('console', m => { if (/WebGL|context|error/i.test(m.text()) && !/CONTEXT_LOST_WEBGL|WebGL context was lost|restored/i.test(m.text())) warnings.push(m.text()) })
page.on('pageerror', e => warnings.push(e.message))
page.on('console', m => { if (process.env.DEBUG) console.error('[page]', m.text()) })
await page.goto('file://' + path.join(dir, 'index.html'))
const r = await page.evaluate(() => (window as unknown as { __run(): Promise<Record<string, any>> }).__run())
await browser.close()
fs.rmSync(dir, { recursive: true, force: true })
const fail: string[] = []
const need = (ok: boolean, what: string) => { if (!ok) fail.push(what) }
need(r.unsubscribeHost.listenersAfterDispose === 0 && !r.unsubscribeHost.hostSeekAfterDisposeThrew && r.unsubscribeHost.drewBeforeDispose, 'dispose unsubscribes a host that supports it')
need(!r.mosioStyleHost.hostSeekAfterDisposeThrew && r.mosioStyleHost.holds === 1 && r.mosioStyleHost.done === 1, 'a Mosio-style host keeps an inert listener; barrier held once and released')
need(r.remount.listeners === 1 && r.remount.disposedEarlier && r.remount.latestAlive && r.remount.drew, 're-mounting on one canvas keeps one live listener and one player')
need(/figure spec/.test(r.initFailure.error) && r.initFailure.fails.includes('E_RIGO_SETUP') && r.initFailure.done === r.initFailure.holds && r.initFailure.listeners === 0 && r.initFailure.canvasReusable, 'init failure: typed failure, barrier released, no listener, canvas reusable')
need(r.instances.deterministic && r.instances.useAfterDispose === 'threw', 'independent instances, deterministic seeks, use after dispose throws')
need(r.reuseAfterDispose.clearError, 'a disposed canvas is refused with a clear error')
need(r.connectStop.listeners === 0, 'connectMosio stop() detaches (idempotent)')
need(!warnings.length, 'no WebGL/context warnings: ' + warnings.slice(0, 3).join(' | '))
console.log(JSON.stringify({ ...r, warnings, pass: !fail.length, failures: fail }, null, 1))
process.exit(fail.length ? 1 : 0)
