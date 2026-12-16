// Renders the composition (HTML/CSS layers + Rigo canvas) to MP4 by seeking the host timeline frame by frame.
// Usage: node render.mjs [out.mp4] [fps=30]
import fs from 'node:fs'
import crypto from 'node:crypto'
import { spawn } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
const out = process.argv[2] ?? 'dist/teh-pagi.mp4', fps = Number(process.argv[3] ?? 30)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-gl=angle'] })
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 })
const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
await page.goto(pathToFileURL(new URL('composition.html', import.meta.url).pathname).href)
await page.waitForFunction(() => window.__rigo?.ready, null, { timeout: 120000 })
await page.evaluate(() => window.__rigo.ready)
const duration = await page.evaluate(() => Number(document.body.dataset.duration))
const frames = Math.round(duration * fps)
const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '17', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] })
const hashes = {}, t0 = Date.now()
for (let n = 0; n < frames; n++) {
  await page.evaluate(t => window.__mosio.seek(t), n / fps)
  const png = await page.screenshot({ type: 'png' })
  if (n % 30 === 0 || n === frames - 1) hashes[n] = crypto.createHash('sha256').update(png).digest('hex').slice(0, 16)
  if (!ff.stdin.write(png)) await new Promise(r => ff.stdin.once('drain', r))
}
ff.stdin.end(); await new Promise(r => ff.on('close', r))
await browser.close()
const report = { out, frames, fps, seconds: (Date.now() - t0) / 1000, errors, hashes }
fs.writeFileSync(out.replace(/\.mp4$/, '.render.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify(report))
if (errors.length) process.exit(1)
