// Slow-motion clips by sampling fractional frames (the engine is a pure function of time, so 1/4 speed shows
// four real in-between poses per frame, not repeated frames).
// Usage: node tools/slowmo.ts <page.html> <out.mp4> <start-s:end-s:view[:yaw[:zoom]][;…]> [factor=4] [variant.json]
import fs from 'node:fs'
import { spawn } from 'node:child_process'
import { openPage } from './page.ts'
const [html, out, spec, factorArg = '4', variantFile] = process.argv.slice(2)
const factor = Number(factorArg)
const q = variantFile ? '?variant=' + encodeURIComponent(fs.readFileSync(variantFile, 'utf8')) : ''
const { browser, page, errors } = await openPage(html, 960, 720, q)
const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', '24', '-i', '-', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '16', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] })
const done = new Promise<number>(r => ff.on('close', c => r(c ?? 1)))
let count = 0
for (const seg of spec.split(';')) {
  const [a, b, v, y = '0', z = '1'] = seg.split(':')
  await page.evaluate(([y, z]) => (window as any).setOrbit(+y, +z), [y, z])
  for (let t = +a; t < +b; t += 1 / (24 * factor)) {
    const url = await page.evaluate(([n, v]) => { (window as any).renderFrame(n, v); return document.querySelector('canvas')!.toDataURL('image/jpeg', 0.95) }, [t * 24, +v] as const)
    if (!ff.stdin.write(Buffer.from(url.split(',')[1], 'base64'))) await new Promise(r => ff.stdin.once('drain', r))
    count++
  }
}
ff.stdin.end()
await browser.close()
if ((await done) !== 0) throw new Error('ffmpeg failed')
console.log(JSON.stringify({ out, frames: count, factor, errors }))
