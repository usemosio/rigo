// REVIEW D: startup, pose sampling, apply and render time (p50/p95 after 30 warm-up frames, 240 measured),
// draw calls for one vs three actors, and 20 build/dispose cycles with resource counts. Software rendering.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { build, ROOT } from './build.ts'
import { openPage } from './browser.ts'

const pct = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return +s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))].toFixed(2) }
async function run(shot: string, size: string, label: string) {
  const b = await build({ shot, size })
  const { browser, page, readyMs, version } = await openPage(b.html, b.size)
  const res = await page.evaluate(() => {
    const m = window.__mc!; const rows: any[] = []
    for (let i = 0; i < 30; i++) m.seek(i)
    for (let i = 30; i < 270; i++) { const t0 = performance.now(); const info = m.seek(i); rows.push({ total: performance.now() - t0, ...info.timing, calls: info.drawCalls, tris: info.triangles }) }
    const gl = (document.getElementById('c') as HTMLCanvasElement).getContext('webgl2')
    const dbg = gl?.getExtension('WEBGL_debug_renderer_info')
    return { rows, gpu: dbg ? gl!.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : "unknown", resources0: m.mounted.resources(), cycles: m.cycle!(20) as any[] }
  })
  await browser.close()
  const col = (k: string) => res.rows.map((r: any) => r[k])
  return { label, shot, size: b.size, browser: version, gpu: res.gpu, startupMs: +readyMs.toFixed(0), sampleMs: { p50: pct(col('sampleMs'), 0.5), p95: pct(col('sampleMs'), 0.95) }, applyMs: { p50: pct(col('applyMs'), 0.5), p95: pct(col('applyMs'), 0.95) }, renderMs: { p50: pct(col('renderMs'), 0.5), p95: pct(col('renderMs'), 0.95) }, seekTotalMs: { p50: pct(col('total'), 0.5), p95: pct(col('total'), 0.95) }, drawCalls: pct(col('calls'), 0.5), triangles: pct(col('tris'), 0.5), resourcesAfterMount: res.resources0, resourcesPerCycle: { first: res.cycles[0], last: res.cycles[res.cycles.length - 1] } }
}
const out = { machine: { cpus: os.cpus().length, cpu: os.cpus()[0]?.model, mem: Math.round(os.totalmem() / 2 ** 30) + ' GB', node: process.version }, runs: [] as unknown[] }
for (const [shot, size, label] of [['examples/cup-scene.ts', '1920x1080', '1 actor (grandpa)'], ['examples/stickman-alone.ts', '1920x1080', '1 actor (stickman)'], ['examples/trio.ts', '1920x1080', '3 actors']] as const) out.runs.push(await run(shot, size, label))
fs.mkdirSync(path.join(ROOT, 'out/evidence'), { recursive: true })
fs.writeFileSync(path.join(ROOT, 'out/evidence/profile.json'), JSON.stringify(out, null, 2))
console.log(JSON.stringify(out, null, 1))
