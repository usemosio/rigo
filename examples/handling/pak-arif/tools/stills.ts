// Stills at chosen frames/views/orbits. Usage:
//   node tools/stills.ts <page.html> <outdir> <frame:view[:yaw[:zoom]],...> [variant.json] [renderer]
import fs from 'node:fs'
import path from 'node:path'
import { capture, openPage } from './page.ts'
const [html, outdir, spec, variantFile, which] = process.argv.slice(2)
const query = variantFile && variantFile !== '-' ? '?variant=' + encodeURIComponent(fs.readFileSync(variantFile, 'utf8')) : ''
fs.mkdirSync(outdir, { recursive: true })
const { browser, page, errors } = await openPage(html, 480, 360, query)
for (const s of spec.split(',')) {
  const [n, v, y = 0, z = 1] = s.split(':').map(Number)
  await page.evaluate(([y, z]) => (window as any).setOrbit(y, z), [y, z])
  fs.writeFileSync(path.join(outdir, `f${String(n).padStart(3, '0')}-m${v}-y${y}-z${z}.png`), await capture(page, n, v, which, 'png'))
}
const meta = await page.evaluate(() => { const w = window as any; return { diagnostics: w.diagnostics, stand: w.stand, plan: w.plan } })
await browser.close()
fs.writeFileSync(path.join(outdir, 'meta.json'), JSON.stringify({ ...meta, errors }, null, 2))
console.log(JSON.stringify({ errors, diagnostics: meta.diagnostics.map((d: any) => d.code + ':' + d.target + ':' + d.observed) }))
