// REVIEW B, painted surfaces: screen-space error between what each adapter draws (its landmarks) and the
// evaluator/prop positions, as a fraction of projected actor height. Landmarks are reported by the adapter,
// not detected from pixels (limitation recorded in the evidence report).
import fs from 'node:fs'
import path from 'node:path'
import { build, ROOT } from './build.ts'
import { openPage } from './browser.ts'

const out: Record<string, unknown> = {}
for (const actor of ['grandpa', 'stickman', 'beanVendor']) {
  for (const camera of ['', 'orbit:60:8', 'orbit:300:20']) {
    const b = await build({ shot: 'examples/cup-scene.ts', cast: `lead=${actor}`, size: '1080x1920', camera: camera || undefined })
    const { browser, page } = await openPage(b.html, b.size)
    const frames = [...Array.from({ length: 20 }, (_, i) => 208 + i * 3), 60, 90, 120, 170, 300]
    const rows = await page.evaluate(fs => fs.map(f => { const i = window.__mc!.seek(f); return { f, lm: i.landmarks.lead, so: i.sockets.lead } }), frames)
    await browser.close()
    const d = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1])
    let gripWorst = 0, gripAt = -1, soleWorst = 0
    for (const r of rows) {
      const height = Math.abs(r.so['sole.L'][1] - r.so['head.top'][1])
      if (r.f >= 208 && r.f < 268 && r.lm['grip.R']) { const e = d(r.lm['grip.R'], r.so['prop:cup.handle']) / height; if (e > gripWorst) { gripWorst = e; gripAt = r.f } }
      for (const s of ['sole.L', 'sole.R']) if (r.lm[s]) soleWorst = Math.max(soleWorst, d(r.lm[s], r.so[s]) / height)
    }
    out[`${actor}${camera ? ' ' + camera : ''}`] = { gripErrorMaxPctHeight: +(gripWorst * 100).toFixed(3), worstFrame: gripAt, soleErrorMaxPctHeight: +(soleWorst * 100).toFixed(3), limitPct: 2 }
  }
}
fs.writeFileSync(path.join(ROOT, 'out/evidence/landmarks.json'), JSON.stringify(out, null, 2))
console.log(JSON.stringify(out, null, 1))
