// Shared Playwright session for the Pak Arif tools (headless Chromium, software WebGL).
import path from 'node:path'
import { chromium, type Browser, type Page } from 'playwright'

export async function openPage(html: string, width: number, height: number, query = ''): Promise<{ browser: Browser; page: Page; errors: string[] }> {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--use-gl=angle'] })
  const page = await browser.newPage({ viewport: { width, height: height + 140 } })
  const errors: string[] = []
  page.on('pageerror', e => errors.push(String(e).slice(0, 300)))
  await page.goto('file://' + path.resolve(html) + query, { timeout: 180000 })
  await page.evaluate(h => { document.querySelector('main')!.setAttribute('style', `flex:none;height:${h}px`); (window as any).onresize() }, height)
  await page.waitForTimeout(250)
  return { browser, page, errors }
}

export async function capture(page: Page, n: number, view = 0, which?: string, type: 'jpeg' | 'png' = 'jpeg'): Promise<Buffer> {
  const url = await page.evaluate(([n, v, w, t]) => { (window as any).renderFrame(n, v, w || undefined); return document.querySelector('canvas')!.toDataURL(t === 'png' ? 'image/png' : 'image/jpeg', 0.96) }, [n, view, which ?? '', type] as const)
  return Buffer.from(url.split(',')[1], 'base64')
}
