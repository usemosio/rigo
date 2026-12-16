// Renders the character in character.json (or the file given) from the installed package: four views at the
// same moments (front, side, three-quarter, close-up) and a low-resolution MP4 of the whole take for review.
// Usage: node render.ts [character.json] [outdir]
import fs from 'node:fs'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { build } from 'esbuild'
import { chromium } from 'playwright'
const charFile = process.argv[2] ?? 'character.json', outDir = path.resolve(process.argv[3] ?? 'out')
fs.mkdirSync(outDir, { recursive: true })
const res = await build({ entryPoints: ['page.ts'], bundle: true, write: false, format: 'iife', platform: 'browser', define: { CHARACTER: fs.readFileSync(charFile, 'utf8'), SCENE: fs.readFileSync('scene.json', 'utf8') }, logLevel: 'warning' })
const html = path.join(outDir, 'viewer.html')
fs.writeFileSync(html, `<!doctype html><meta charset=utf-8><body style="margin:0"><canvas width=960 height=720></canvas><script>${res.outputFiles[0].text}</script>`)
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--use-gl=angle'] })
const page = await browser.newPage({ viewport: { width: 960, height: 720 } })
const errors: string[] = []; page.on('pageerror', e => errors.push(String(e)))
await page.goto('file://' + html, { timeout: 180000 })
const shot = async (n: number, v: string) => Buffer.from((await page.evaluate(([n, v]) => (window as any).renderFrame(n, v), [n, v] as const)).split(',')[1], 'base64')
const moments = [30, 104, 179, 212, 300, 330]
for (const n of moments) for (const v of ['front', 'side', 'threequarter', 'close']) fs.writeFileSync(path.join(outDir, `f${String(n).padStart(3, '0')}-${v}.png`), await shot(n, v))
const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', '24', '-i', '-', '-vf', 'scale=480:-2', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '22', path.join(outDir, 'take.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] })
for (let n = 0; n < 384; n++) ff.stdin.write(await shot(n, 'threequarter'))
ff.stdin.end(); await new Promise(r => ff.on('close', r))
const report = await page.evaluate(() => (window as any).report)
await browser.close()
spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-pattern_type', 'glob', '-i', path.join(outDir, 'f*.png'), '-vf', 'scale=320:-1,tile=4x6', '-frames:v', '1', path.join(outDir, 'sheet.jpg')])
fs.writeFileSync(path.join(outDir, 'render.json'), JSON.stringify({ errors, ...report }, null, 2))
console.log(JSON.stringify({ outDir, errors, diagnostics: report.diagnostics.map((d: any) => d.code + ':' + d.target) }))
