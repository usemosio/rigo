// Headless Chromium for stills/export. Uses the preinstalled Playwright; WebGL through SwiftShader unless --gpu.
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const require = createRequire(import.meta.url)
let pw: typeof import('playwright')
try { pw = require('playwright') } catch { pw = require('/opt/node-tools/node_modules/playwright') }

export async function openPage(html: string, size: [number, number], o: { gpu?: boolean; query?: string } = {}) {
  const args = o.gpu ? ['--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-gl=angle']
  const browser = await pw.chromium.launch({ args })
  const page = await browser.newPage({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1 })
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  const t0 = performance.now()
  await page.goto(pathToFileURL(html).href + (o.query ?? ''))
  // Wait for mount, but fail fast on load errors (missing asset, disabled module, no WebGL).
  const deadline = performance.now() + 60000
  while (!(await page.evaluate(() => window.__mc !== undefined))) {
    if (errors.length || performance.now() > deadline) { await browser.close(); throw new Error(`Page never mounted. Errors: ${errors.join(' | ') || 'timeout after 60 s'}`) }
    await new Promise(r => setTimeout(r, 100))
  }
  const state = await page.evaluate(() => ({ ready: window.__mc!.ready, error: window.__mc!.error }))
  if (!state.ready) { await browser.close(); throw new Error(`Page failed to mount: ${state.error}\n${errors.join('\n')}`) }
  const readyMs = performance.now() - t0
  return { browser, page, errors, readyMs, version: browser.version() }
}

/** Seek a frame and capture the canvas as PNG bytes (after the draw completed: seek() calls gl.finish()). */
export async function captureFrame(page: import('playwright').Page, frame: number): Promise<{ png: Buffer; info: any }> {
  const info = await page.evaluate(f => window.__mc!.seek(f), frame)
  const png = await page.locator('#c').screenshot({ type: 'png', animations: 'disabled', scale: 'device' })
  return { png, info }
}
