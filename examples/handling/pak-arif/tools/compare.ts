// Comparison renders.
//   grip <page.html> <out.mp4>                 three close-up columns (bottle, orange, box), 108 frames, like V5's Pak-Arif-Grip.mp4
//   beforeafter <page.html> <out.mp4>          default renderer | opt-in path, same camera and timing, whole film with sound
//   stills <page.html> <v5.html> <outdir> <frame:view,...>   PNG triplets before | after | V5 reference for a sheet
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { capture, openPage } from './page.ts'

const here = path.dirname(fileURLToPath(import.meta.url))
const FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
const [mode, html, ...rest] = process.argv.slice(2)
const ff = (args: string[]) => { const r = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', ...args], { stdio: 'inherit' }); if (r.status !== 0) throw new Error('ffmpeg failed') }
const label = (t: string) => `drawtext=fontfile=${FONT}:text='${t}':fontcolor=0xfff6e4:fontsize=20:x=(w-tw)/2:y=22`

if (mode === 'grip') {
  const out = rest[0], tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'grip-'))
  const { browser, page } = await openPage(html, 432, 464)
  const titles = ['Botol · Ø 5,2 cm', 'Jeruk · Ø 10,8 cm', 'Kotak · 8,4 × 7,4 × 12 cm']
  for (let j = 0; j < 3; j++) { fs.mkdirSync(path.join(tmp, String(j))); for (let n = 0; n < 108; n++) fs.writeFileSync(path.join(tmp, String(j), `${String(n).padStart(3, '0')}.jpg`), await capture(page, n + 44 + 108 * j, 4)) }
  await browser.close()
  const inputs = [0, 1, 2].flatMap(j => ['-framerate', '24', '-i', path.join(tmp, String(j), '%03d.jpg')])
  const f = [0, 1, 2].map(j => `[${j}]pad=432:528:0:64:0x163c35,${label(titles[j].replace(/:/g, '\\:'))}[c${j}]`).join(';') + ';[c0][c1][c2]hstack=3,pad=1296:528:0:0,drawbox=x=431:y=0:w=3:h=528:color=0x163c35:t=fill,drawbox=x=863:y=0:w=3:h=528:color=0x163c35:t=fill[v]'
  ff([...inputs, '-filter_complex', f, '-map', '[v]', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '16', '-movflags', '+faststart', out])
  console.log('wrote', out)
} else if (mode === 'beforeafter') {
  const out = rest[0], tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ba-'))
  const { browser, page } = await openPage(html, 600, 450)
  const FRAMES: number = await page.evaluate(() => +(document.querySelector('input[type=range]') as HTMLInputElement).max + 1)
  for (const w of ['default', 'articulated']) { fs.mkdirSync(path.join(tmp, w)); for (let n = 0; n < FRAMES; n++) fs.writeFileSync(path.join(tmp, w, `${String(n).padStart(3, '0')}.jpg`), await capture(page, n, 0, w)) }
  await page.evaluate(() => (window as any).setRenderer('articulated'))
  await browser.close()
  const f = `[0]pad=600:514:0:64:0x163c35,${label('Sebelum · renderer bawaan')}[a];[1]pad=600:514:0:64:0x163c35,${label('Sesudah · jalur opt-in')}[b];[a][b]hstack=2[v]`
  ff(['-framerate', '24', '-i', path.join(tmp, 'default/%03d.jpg'), '-framerate', '24', '-i', path.join(tmp, 'articulated/%03d.jpg'), '-i', rest[1] ?? path.join(here, '../assets/dialog.wav'), '-filter_complex', f, '-map', '[v]', '-map', '2:a', '-c:a', 'aac', '-b:a', '128k', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '17', '-movflags', '+faststart', out])
  console.log('wrote', out)
} else if (mode === 'stills') {
  const [v5html, outdir, spec] = rest
  fs.mkdirSync(outdir, { recursive: true })
  const shots = spec.split(',').map(s => s.split(':').map(Number))
  const { browser, page } = await openPage(html, 480, 360)
  for (const [n, v] of shots) for (const w of ['default', 'articulated']) fs.writeFileSync(path.join(outdir, `f${String(n).padStart(3, '0')}-m${v}-${w}.png`), await capture(page, n, v, w, 'png'))
  await browser.close()
  const ref = await openPage(v5html, 480, 360)
  for (const [n, v] of shots) fs.writeFileSync(path.join(outdir, `f${String(n).padStart(3, '0')}-m${v}-v5.png`), await capture(ref.page, n, v, undefined, 'png'))
  await ref.browser.close()
  console.log('wrote', shots.length * 3, 'stills to', outdir)
} else { console.error('usage: compare.ts grip|beforeafter|stills …'); process.exit(2) }
