// Validation of the integration contract, in the browser, against the installed package:
//   1. seeking: direct, sequential, reverse, random and after a reload give identical pixels (Rigo canvas + whole page)
//   2. transparency: the Rigo canvas is see-through where nothing is drawn and the page shows the HTML layer there
//   3. two independent players at once; 20 create/dispose cycles without leaking WebGL contexts or GPU memory
//   4. preview/export consistency: page frames match the rendered MP4 (when dist/teh-pagi.mp4 exists)
import fs from 'node:fs'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
const url = pathToFileURL(new URL('composition.html', import.meta.url).pathname).href
const sha = b => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-gl=angle'] })
const results = {}, fail = []
async function open() {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 })
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' || /WebGL|context/i.test(m.text())) errors.push(m.text()) })
  await page.goto(url); await page.waitForFunction(() => window.__rigo?.ready, null, { timeout: 120000 }); await page.evaluate(() => window.__rigo.ready)
  return { page, errors }
}
const grab = async (page, t) => { await page.evaluate(x => window.__mosio.seek(x), t); const canvas = await page.evaluate(() => document.getElementById('rigo').toDataURL('image/png')); return { canvas: sha(canvas), page: sha(await page.screenshot({ type: 'png' })) } }

// 1. Seeking
const T = [0, 2.2, 4.9, 6.8, 9.7, 12.9]
let { page, errors } = await open()
const direct = {}; for (const t of T) direct[t] = await grab(page, t)
const seq = {}; for (let n = 0; n <= 390; n += 3) { const t = n / 30; await page.evaluate(x => window.__mosio.seek(x), t); const hit = T.find(x => Math.abs(x * 30 - n) < 1e-6); if (hit !== undefined) seq[hit] = await grab(page, hit) }
const rev = {}; for (const t of [...T].reverse()) rev[t] = await grab(page, t)
const rnd = {}; for (const t of [6.8, 0, 12.9, 2.2, 9.7, 4.9]) rnd[t] = await grab(page, t)
await page.close(); ({ page, errors } = await open())
const reload = {}; for (const t of [9.7, 2.2, 12.9, 0, 6.8, 4.9]) reload[t] = await grab(page, t)
const mism = T.filter(t => [seq, rev, rnd, reload].some(o => o[t].canvas !== direct[t].canvas || o[t].page !== direct[t].page))
results.seeking = { times: T, orders: ['direct', 'sequential', 'reverse', 'random', 'after reload'], mismatches: mism, hashes: direct }
if (mism.length) fail.push(`seeking mismatches at ${mism}`)

// 2. Transparency: corner of the Rigo canvas (no floor there at 0 s) is alpha 0; Pak Arif's body is opaque.
await page.evaluate(() => window.__mosio.seek(4.9))
const alpha = await page.evaluate(() => {
  const c = document.getElementById('rigo'), g = document.createElement('canvas'); g.width = c.width; g.height = c.height
  const x = g.getContext('2d'); x.drawImage(c, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data
  let clear = 0, opaque = 0, partial = 0; for (let i = 3; i < d.length; i += 4 * 97) { if (d[i] === 0) clear++; else if (d[i] === 255) opaque++; else partial++ }
  const at = (px, py) => Array.from(d.slice((py * c.width + px) * 4, (py * c.width + px) * 4 + 4))
  return { topLeft: at(20, 20), clear, opaque, partial }
})
const shot = await page.screenshot({ type: 'png', clip: { x: 20, y: 20, width: 1, height: 1 } })
fs.writeFileSync('/tmp/rigo-px.png', shot)
const px = spawnSync('ffmpeg', ['-v', 'error', '-i', '/tmp/rigo-px.png', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { encoding: 'buffer' }).stdout
results.transparency = { canvasTopLeftRGBA: alpha.topLeft, sampledPixels: { clear: alpha.clear, opaque: alpha.opaque, edge: alpha.partial }, pageTopLeftRGB: [...px] }
if (alpha.topLeft[3] !== 0 || alpha.opaque === 0) fail.push('canvas not transparent where empty, or nothing opaque drawn')
if (Math.abs(px[0] - 0xfb) > 3 || Math.abs(px[1] - 0xe3) > 3 || Math.abs(px[2] - 0xbd) > 3) fail.push(`page pixel under the empty canvas is not the HTML wall colour: ${[...px]}`)

// 3. Independent instances and cleanup (public API only: the bundle exposes createPlayer via window.__rigoApi in check mode).
const life = await page.evaluate(async () => {
  const api = window.__rigoApi, sc = window.__rigoScene
  const mk = () => { const c = document.createElement('canvas'); c.width = 270; c.height = 480; return c }
  const a = await api.createPlayer(mk(), sc, { width: 270, height: 480 }), b = await api.createPlayer(mk(), sc, { width: 270, height: 480, background: '#123456' })
  a.seek(3); b.seek(9); const pa = a.canvas.toDataURL(); b.seek(3); a.seek(9); a.seek(3)
  const same = a.canvas.toDataURL() === pa, differ = a.canvas.toDataURL() !== b.canvas.toDataURL()
  a.dispose(); b.dispose()
  const leaks = []
  for (let i = 0; i < 20; i++) { const p = await api.createPlayer(mk(), sc, { width: 270, height: 480 }); p.seek(3); const r = p.resources(); leaks.push(r.geometries); p.dispose(); if (!p.disposed) return { error: 'not disposed' } }
  let usedAfter = 'threw'; try { a.seek(1); usedAfter = 'no error' } catch { usedAfter = 'threw' }
  return { independentSame: same, backgroundsDiffer: differ, geometriesPerCycle: [...new Set(leaks)], useAfterDispose: usedAfter }
})
results.instances = { ...life, consoleErrors: errors.filter(e => /WebGL|context/i.test(e)) }
if (!life.independentSame || !life.backgroundsDiffer || life.geometriesPerCycle.length !== 1 || life.useAfterDispose !== 'threw') fail.push(`instances/cleanup: ${JSON.stringify(life)}`)
if (results.instances.consoleErrors.length) fail.push('WebGL context warnings: ' + results.instances.consoleErrors.join(' | '))

// 4. Preview/export consistency
if (fs.existsSync('dist/teh-pagi.mp4')) {
  const cmp = []
  for (const n of [0, 147, 291, 389]) {
    await page.evaluate(x => window.__mosio.seek(x), n / 30)
    fs.writeFileSync('/tmp/rigo-live.png', await page.screenshot({ type: 'png' }))
    const r = spawnSync('ffmpeg', ['-v', 'info', '-i', 'dist/teh-pagi.mp4', '-i', '/tmp/rigo-live.png', '-filter_complex', `[0:v]select=eq(n\\,${n}),format=yuv420p[a];[1:v]format=yuv420p[b];[a][b]psnr`, '-frames:v', '1', '-f', 'null', '-'], { encoding: 'utf8' })
    cmp.push({ frame: n, psnr: Number((r.stderr.match(/average:([\d.inf]+)/) ?? [])[1]) })
  }
  results.exportMatchesPreview = cmp
  if (cmp.some(c => !(c.psnr >= 35))) fail.push(`MP4 differs from the live page: ${JSON.stringify(cmp)}`)
}
await browser.close()
results.pass = !fail.length; results.failures = fail
fs.writeFileSync('dist/check.json', JSON.stringify(results, null, 2))
console.log(JSON.stringify(results, null, 1))
process.exit(fail.length ? 1 : 0)
