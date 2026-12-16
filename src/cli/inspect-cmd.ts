// rigo inspect: visual diagnostics for a shot (no MP4 needed) + a contact sheet of the frames around each issue.
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { loadShot, build } from './build.ts'
import { inspectShot, formatReport } from './inspect.ts'
import { outDir } from './paths.ts'
import { FFMPEG, hasBinary } from './media.ts'

export async function inspectCmd(shotFile: string, opt: Record<string, string>): Promise<number> {
  const { shot: maybe, scene } = await loadShot(shotFile)
  if (scene || !maybe) throw new Error('inspect supports shot files; for a scene use: rigo verify core <scene.ts> and review the stills')
  const shot = maybe
  const size = opt.size ? (opt.size.split('x').map(Number) as [number, number]) : undefined
  const s = size ? { ...shot, size } : shot
  const name = `${s.name ?? path.basename(shotFile).replace(/\.[^.]+$/, '')}-${s.size[0]}x${s.size[1]}`
  const report = inspectShot(s, { name })
  console.log(formatReport(report))
  const json = opt.json ?? outDir('inspect', `${name}.json`)
  fs.mkdirSync(path.dirname(json), { recursive: true }); fs.writeFileSync(json, JSON.stringify(report, null, 2))
  console.log(`report: ${json}`)
  // Contact sheet: for each issue (most severe first, up to 8), the first, worst and last frame of its run.
  if (opt.sheet !== 'false' && report.issues.length && hasBinary(FFMPEG)) {
    const pick = report.issues.filter(i => i.severity !== 'info').slice(0, 8)
    if (pick.length) {
      const frames = [...new Set(pick.flatMap(i => [i.frames[0], i.frame, i.frames[1]]))].sort((a, b) => a - b)
      const { openPage, captureFrame } = await import('./browser.ts')
      const b = await build({ shot: shotFile, size: size ? `${size[0]}x${size[1]}` : undefined })
      const { browser, page } = await openPage(b.html, b.size)
      const dir = outDir('inspect', `${name}-frames`); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true })
      for (const f of frames) { const { png } = await captureFrame(page, f); fs.writeFileSync(path.join(dir, `f${String(f).padStart(4, '0')}.png`), png) }
      await browser.close()
      const rows = pick.map(i => [i.frames[0], i.frame, i.frames[1]].map(f => ({ f, label: `${i.code} ${i.actor ?? ''} f${f}` })))
      const cellW = 360, cellH = Math.round((cellW * b.size[1]) / b.size[0])
      const inputs = rows.flat().flatMap(c => ['-i', path.join(dir, `f${String(c.f).padStart(4, '0')}.png`)])
      const esc = (t: string) => t.replace(/[:\\']/g, ' ')
      const cells = rows.flat().map((c, k) => `[${k}]scale=${cellW}:${cellH},drawtext=text='${esc(c.label)}':x=6:y=6:fontsize=16:fontcolor=white:box=1:boxcolor=black@0.6[c${k}]`)
      const rowF = rows.map((r, ri) => `${r.map((_, ci) => `[c${ri * 3 + ci}]`).join('')}hstack=3[r${ri}]`)
      const filter = [...cells, ...rowF, `${rows.map((_, ri) => `[r${ri}]`).join('')}${rows.length > 1 ? `vstack=${rows.length}` : 'null'}[out]`].join(';')
      const sheet = outDir('inspect', `${name}-issues.png`)
      const r = spawnSync(FFMPEG, ['-v', 'error', '-y', ...inputs, '-filter_complex', filter, '-map', '[out]', '-frames:v', '1', sheet], { encoding: 'utf8' })
      if (r.status === 0) console.log(`contact sheet: ${sheet}`); else console.error(`contact sheet failed: ${r.stderr.slice(0, 300)}`)
    }
  }
  return report.issues.some(i => i.severity === 'error') ? 1 : 0
}
