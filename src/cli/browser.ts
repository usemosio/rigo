// Headless Chromium through Playwright (an optional peer dependency used only for stills, video and inspection).
// No machine-specific paths: set RIGO_CHROMIUM to use a specific browser executable.
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Browser, Page } from 'playwright'

function loadPlaywright(): typeof import('playwright') {
  const bases = [path.join(process.cwd(), 'package.json'), import.meta.url]
  for (const b of bases) { try { return createRequire(b)('playwright') } catch { /* try next */ } }
  throw new Error('Rendering needs Playwright. Install it in your project:\n  npm install --save-dev playwright\n  npx playwright install chromium')
}

export async function launch(o: { gpu?: boolean } = {}): Promise<Browser> {
  const pw = loadPlaywright()
  const args = o.gpu ? ['--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-gl=angle']
  try {
    return await pw.chromium.launch({ args, executablePath: process.env.RIGO_CHROMIUM || undefined })
  } catch (e) {
    const msg = (e as Error).message
    if (/Executable doesn't exist|executable/i.test(msg)) throw new Error(`Chromium for Playwright is not installed. Run:\n  npx playwright install chromium\nor set RIGO_CHROMIUM to a Chromium/Chrome executable.\n(${msg.split('\n')[0]})`)
    throw e
  }
}

export async function openPage(html: string, size: readonly [number, number], o: { gpu?: boolean; query?: string } = {}) {
  const browser = await launch(o)
  const page = await browser.newPage({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1 })
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  const t0 = performance.now()
  await page.goto(pathToFileURL(html).href + (o.query ?? ''))
  // Wait for mount, but fail fast on load errors (missing adapter, disabled module, no WebGL).
  const deadline = performance.now() + 60000
  while (!(await page.evaluate(() => (window as any).__mc !== undefined))) {
    if (errors.length || performance.now() > deadline) { await browser.close(); throw new Error(`Page never mounted. Errors: ${errors.join(' | ') || 'timeout after 60 s'}`) }
    await new Promise(r => setTimeout(r, 100))
  }
  const state = await page.evaluate(() => ({ ready: (window as any).__mc.ready, error: (window as any).__mc.error }))
  if (!state.ready) { await browser.close(); throw new Error(`Page failed to mount: ${state.error}\n${errors.join('\n')}`) }
  return { browser, page, errors, readyMs: performance.now() - t0, version: browser.version() }
}

/** Seek a frame and capture the canvas as PNG (seek() synchronises the GPU before returning). */
export async function captureFrame(page: Page, frame: number): Promise<{ png: Buffer; info: any }> {
  const info = await page.evaluate(f => (window as any).__mc.seek(f), frame)
  const png = await page.locator('#c').screenshot({ type: 'png', animations: 'disabled', scale: 'device' })
  return { png, info }
}
