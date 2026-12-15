// Pixel evidence for the painted hand: count skin-coloured pixels inside a radius of 2% projected height
// around the cup handle on screen, for the bean card during the grip. Also a negative control far from the hand.
import fs from 'node:fs'
import path from 'node:path'
import { build, ROOT } from './build.ts'
import { openPage } from './browser.ts'

const res: Record<string, unknown> = {}
for (const camera of ['', 'orbit:60:8', 'orbit:300:20']) {
  const b = await build({ shot: 'examples/cup-scene.ts', cast: 'lead=beanVendor', size: '1080x1920', camera: camera || undefined })
  const { browser, page } = await openPage(b.html, b.size)
  const rows = await page.evaluate(() => {
    const out: any[] = []
    const cv = document.getElementById('c') as HTMLCanvasElement
    const gl = cv.getContext('webgl2')!
    for (let f = 208; f < 268; f += 6) {
      const i = window.__mc!.seek(f)
      const h = i.sockets.lead['prop:cup.handle'], so = i.sockets.lead
      const height = Math.abs(so['sole.L'][1] - so['head.top'][1]), r = Math.max(4, Math.round(0.02 * height))
      const count = (cx: number, cy: number) => {
        const x0 = Math.round(cx - r), y0 = Math.round(cv.height - cy - r), n = 2 * r
        const px = new Uint8Array(n * n * 4); gl.readPixels(x0, y0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, px)
        let skin = 0
        for (let k = 0; k < px.length; k += 4) { const R = px[k], G = px[k + 1], B = px[k + 2]; if (Math.abs(R - 233) < 28 && Math.abs(G - 178) < 30 && Math.abs(B - 124) < 34) skin++ }
        return skin
      }
      out.push({ f, r, nearHandle: count(h[0], h[1]), h })
    }
    // Negative control: the same screen point after the hand has left (frame 300).
    window.__mc!.seek(300)
    for (const o of out) { const x0 = Math.round(o.h[0] - o.r), y0 = Math.round(cv.height - o.h[1] - o.r), n = 2 * o.r; const px = new Uint8Array(n * n * 4); gl.readPixels(x0, y0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, px); let k2 = 0; for (let k = 0; k < px.length; k += 4) if (Math.abs(px[k] - 233) < 28 && Math.abs(px[k + 1] - 178) < 30 && Math.abs(px[k + 2] - 124) < 34) k2++; o.control = k2 }
    return out
  })
  await browser.close()
  res[camera || 'shop camera'] = { framesWithSkinAtHandle: rows.filter(x => x.nearHandle > 10).length, frames: rows.length, minSkinPx: Math.min(...rows.map(x => x.nearHandle)), controlMaxSkinPx: Math.max(...rows.map(x => x.control)), radiusPx: rows[0].r }
}
fs.writeFileSync(path.join(ROOT, 'out/evidence/pixelgrip.json'), JSON.stringify(res, null, 2))
console.log(JSON.stringify(res, null, 1))
