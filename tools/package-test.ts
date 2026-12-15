// Consumer test: pack the library, install the tarball into an empty project, import it by package name.
// Checks the pure entry in Node and that a browser bundle resolves the render + adapter entries.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execSync } from 'node:child_process'
import { ROOT } from './build.ts'
import { openPage, captureFrame } from './browser.ts'

const sh = (cmd: string, cwd: string) => execSync(cmd, { cwd, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' })
const tgz = sh('npm pack --silent', ROOT).trim().split('\n').pop()!
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-consumer-'))
fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'consumer', private: true, type: 'module' }))
sh(`npm install --silent ${path.join(ROOT, tgz)} three@0.172.0 @types/three@0.172.0 esbuild@0.24`, dir)
fs.writeFileSync(path.join(dir, 'node-use.mjs'), `
import { shot, cupScene, shopCamera, evaluateShot, sample, stickman, grandpa, SOLVER } from 'mosio-character'
const s = shot({ fps: 24, frames: 336, size: [1080, 1920], seed: 1729, cast: { lead: stickman() }, performance: cupScene('lead'), camera: shopCamera() })
const { plans } = evaluateShot(s)
const p = plans.lead, a = sample(p, 24), b = sample(p, 144)
console.log(JSON.stringify({ solver: SOLVER, joints: p.rig.joints.length, waveRaised: a.sockets['band.R'][1] > a.sockets['band.L'][1], rootAt144: b.pose.root.p, diagnostics: p.diagnostics.map(d => d.code), grandpaHeight: grandpa().proportions.height }))
`)
const nodeOut = sh('node node-use.mjs', dir).trim()
fs.writeFileSync(path.join(dir, 'browser-use.ts'), `
import { shot, cupScene, shopCamera, beanVendor } from 'mosio-character'
import { boot, registeredAdapters } from 'mosio-character/render'
import 'mosio-character/actors/beanVendor/three'
boot(shot({ fps: 24, frames: 336, size: [540, 960], seed: 1729, cast: { lead: beanVendor() }, performance: cupScene('lead'), camera: shopCamera() }))
;(window as any).__adapters = registeredAdapters()
`)
sh('npx esbuild browser-use.ts --bundle --format=iife --outfile=app.js --log-level=error', dir)
const bundle = fs.statSync(path.join(dir, 'app.js')).size
const hasOtherAdapters = /grandpa\.three|stickman\.three/.test(fs.readFileSync(path.join(dir, 'app.js'), 'utf8'))
fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions: { module: 'NodeNext', moduleResolution: 'NodeNext', strict: true, noEmit: true, skipLibCheck: false, lib: ['ES2022', 'DOM'], types: [] }, files: ['browser-use.ts'] }))
let types = 'ok'
try { sh(`${path.join(ROOT, 'node_modules/.bin/tsc')} -p .`, dir) } catch (e) { types = String((e as { stdout?: string }).stdout ?? e).slice(0, 800) }
fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><canvas id=c width=540 height=960></canvas><script src="./app.js"></script>')
const { browser, page, errors } = await openPage(path.join(dir, 'index.html'), [540, 960])
const { png, info } = await captureFrame(page, 208)
const adapters = await page.evaluate(() => (window as any).__adapters)
await browser.close()
fs.writeFileSync(path.join(ROOT, 'out', 'package-consumer-f208.png'), png)
console.log(JSON.stringify({ tarball: tgz, consumer: dir, node: JSON.parse(nodeOut), browserBundleBytes: bundle, bundleContainsOtherAdapters: hasOtherAdapters, consumerTypecheck: types, browserRender: { adapters, frame: info.frame, diagnostics: info.diagnostics.map((d: { code: string }) => d.code), pageErrors: errors, still: 'out/package-consumer-f208.png' } }, null, 2))
fs.unlinkSync(path.join(ROOT, tgz))
