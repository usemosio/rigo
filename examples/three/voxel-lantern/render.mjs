// Renders the voxel example frame by frame in headless Chromium: node render.mjs [t1,t2,...] or all frames.
import { chromium } from 'playwright'
import { writeFileSync, mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const only = process.argv[2] ? process.argv[2].split(',').map(Number) : null
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
page.on('console', m => { if (m.type() === 'error') console.error('page:', m.text()) })
page.on('pageerror', e => console.error('pageerror:', e.message))
await page.goto(pathToFileURL(new URL('./index.html', import.meta.url).pathname).href)
await page.waitForFunction(() => window.app)
mkdirSync('frames', { recursive: true })
const dur = await page.evaluate(() => window.app.duration)
const times = only ?? Array.from({ length: Math.round(dur * 30) }, (_, i) => i / 30)
for (const [i, t] of times.entries()) {
  const png = await page.evaluate(t => { window.app.renderAt(t); return document.querySelector('canvas').toDataURL('image/png') }, t)
  writeFileSync(only ? `still-${t}.png` : `frames/f${String(i).padStart(4, '0')}.png`, Buffer.from(png.split(',')[1], 'base64'))
  if (!only && i % 30 === 0) console.log('frame', i)
}
await browser.close()
