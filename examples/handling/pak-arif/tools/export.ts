// Renders the film (1200×900, 24 fps, 384 frames, with the dialogue) by sampling renderFrame(n), then checks
// random access: frames re-rendered backwards, in a shuffled order and after a page reload must be identical.
// Usage: node examples/handling/pak-arif/tools/export.ts <page.html> <out.mp4> [renderer] [view]
import fs from 'node:fs'
import crypto from 'node:crypto'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { capture, openPage } from './page.ts'

const [html, out, which = 'articulated', viewArg = '0', audioArg] = process.argv.slice(2)
const view = Number(viewArg)
const here = path.dirname(fileURLToPath(import.meta.url))
const hash = (b: Buffer) => crypto.createHash('sha256').update(b).digest('hex')
let { browser, page, errors } = await openPage(html, 1200, 900)
const FRAMES: number = await page.evaluate(() => +(document.querySelector('input[type=range]') as HTMLInputElement).max + 1)
const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', '24', '-i', '-', '-i', audioArg ?? path.join(here, '../assets/dialog.wav'), '-c:a', 'aac', '-b:a', '128k', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '15', '-metadata', 'comment=Rigo by Mosio (opt-in handling path) | three-procedural-locomotion v0.11.1 (c) Pablo Mesquida, MIT | Three.js authors, MIT | Piper id_ID news_tts, pitch adjusted, data by S. Sakti et al. https://github.com/s-sakti/data_indsp_news_tts CC BY-NC-SA 4.0 (non-commercial)', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] })
const done = new Promise<number>(r => ff.on('close', c => r(c ?? 1)))
const checks: Record<number, string> = {}
const t0 = Date.now()
for (let n = 0; n < FRAMES; n++) {
  const img = await capture(page, n, view, which)
  if (!ff.stdin.write(img)) await new Promise(r => ff.stdin.once('drain', r))
  if (n % 20 === 0 || n === FRAMES - 1) checks[n] = hash(img)
}
ff.stdin.end()
if ((await done) !== 0) throw new Error('ffmpeg failed')
const renderS = (Date.now() - t0) / 1000
const keys = Object.keys(checks).map(Number)
const backwards = [...keys].reverse()
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const shuffled = [...keys].sort(() => rnd() - 0.5)
const mismatch: string[] = []
for (const n of backwards) if (hash(await capture(page, n, view, which)) !== checks[n]) mismatch.push('backward:' + n)
for (const n of shuffled) if (hash(await capture(page, n, view, which)) !== checks[n]) mismatch.push('random:' + n)
await browser.close()
;({ browser, page, errors } = await openPage(html, 1200, 900))
for (const n of shuffled) if (hash(await capture(page, n, view, which)) !== checks[n]) mismatch.push('reload:' + n)
await browser.close()
const report = { out, frames: FRAMES, renderer: which, view, renderSeconds: renderS, checkedFrames: keys.length, orders: ['backward', 'random', 'after reload'], mismatches: mismatch, pageErrors: errors, hashes: checks }
fs.writeFileSync(out.replace(/\.mp4$/, '.export.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify({ ...report, hashes: undefined }))
if (mismatch.length || errors.length) process.exit(1)
