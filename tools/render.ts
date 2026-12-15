// Stills and MP4 export through the same evaluator as preview.
// still: node tools/render.ts still --shot examples/cup-scene.ts --frame 207 [--cast lead=stickman] [--camera orbit:90] [--out out/x.png]
// video: node tools/render.ts video --shot examples/cup-scene.ts [--size 1920x1080] [--chunks 2] [--out out/x.mp4]
// The ffmpeg bridge here is a temporary encoder for the standalone harness (no host renderer available).
import fs from 'node:fs'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { build, ROOT, type BuildOptions } from './build.ts'
import { openPage, captureFrame } from './browser.ts'
import { parseArgs } from './args.ts'

export async function still(o: BuildOptions & { frame?: string; frames?: string; out?: string; gpu?: string }) {
  const b = await build({ ...o, out: undefined })
  const { browser, page, errors, version } = await openPage(b.html, b.size, { gpu: o.gpu === 'true' })
  const list = (o.frames ?? o.frame ?? '0').split(',').map(Number)
  const outs: string[] = []
  const infos: unknown[] = []
  const planDiagnostics = await page.evaluate(() => window.__mc!.diagnostics()) as Record<string, { code: string; frame: number; severity: string; suggestion: string }[]>
  reportPlan(planDiagnostics)
  for (const f of list) {
    const { png, info } = await captureFrame(page, f)
    const out = o.out && list.length === 1 ? path.resolve(o.out) : path.join(ROOT, 'out', 'stills', `${b.name}-${o.camera ? o.camera.replace(/:/g, '_') + '-' : ''}f${String(f).padStart(3, '0')}.png`)
    fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, png); outs.push(out); infos.push(info)
  }
  await browser.close()
  if (errors.length) console.error('page errors:', errors)
  return { outs, infos, browser: version, planDiagnostics }
}

/** Print plan-level diagnostics (capability gaps, unreachable targets, approaches) so authors see them in the terminal. */
function reportPlan(d: Record<string, { code: string; frame: number; severity: string; suggestion: string }[]>) {
  for (const [role, list] of Object.entries(d)) for (const x of list) console.error(`[${x.severity}] ${role} ${x.code} @frame ${x.frame}: ${x.suggestion}`)
}

async function renderChunk(b: Awaited<ReturnType<typeof build>>, from: number, to: number, out: string, gpu: boolean, keep: Set<number>, keepDir: string) {
  const { browser, page, errors, readyMs } = await openPage(b.html, b.size, { gpu })
  const planDiagnostics = await page.evaluate(() => window.__mc!.diagnostics())
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(b.fps), '-c:v', 'png', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-r', String(b.fps), out], { stdio: ['pipe', 'inherit', 'inherit'] })
  const infos: any[] = []
  const times: number[] = []
  for (let f = from; f < to; f++) {
    const t0 = performance.now()
    const { png, info } = await captureFrame(page, f)
    times.push(performance.now() - t0)
    if (keep.has(f)) fs.writeFileSync(path.join(keepDir, `raw-f${String(f).padStart(3, '0')}.png`), png)
    infos.push({ frame: f, diagnostics: info.diagnostics.map((d: any) => d.code), timing: info.timing, drawCalls: info.drawCalls, landmarks: info.landmarks, sockets: info.sockets, view: info.view })
    if (!ff.stdin.write(png)) await new Promise(r => ff.stdin.once('drain', r))
  }
  ff.stdin.end()
  await new Promise<void>((res, rej) => ff.on('close', c => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`)))))
  await browser.close()
  return { infos, times, readyMs, errors, planDiagnostics }
}

export async function video(o: BuildOptions & { out?: string; chunks?: string; gpu?: string; keep?: string }) {
  const b = await build({ ...o, out: undefined })
  const out = path.resolve(o.out ?? path.join(ROOT, 'out', 'video', `${b.name}.mp4`))
  fs.mkdirSync(path.dirname(out), { recursive: true })
  const keepDir = out.replace(/\.mp4$/, '') + '-raw'; fs.mkdirSync(keepDir, { recursive: true })
  const keep = new Set((o.keep ?? '0,48,143,207,208,209,236,267,268,269,335').split(',').map(Number))
  const n = Math.max(1, Number(o.chunks ?? 1))
  const bounds = Array.from({ length: n }, (_, i) => [Math.floor((i * b.frames) / n), Math.floor(((i + 1) * b.frames) / n)])
  // Render chunks out of order on purpose (last first) and join them in order: frames are independent.
  const order = bounds.map((_, i) => i).reverse()
  const t0 = performance.now()
  const parts: string[] = new Array(n)
  const results: any[] = new Array(n)
  await Promise.all(order.map(async i => { const p = `${out}.part${i}.mp4`; results[i] = await renderChunk(b, bounds[i][0], bounds[i][1], p, o.gpu === 'true', keep, keepDir); parts[i] = p }))
  if (n === 1) fs.renameSync(parts[0], out)
  else {
    const list = `${out}.parts.txt`; fs.writeFileSync(list, parts.map(p => `file '${p}'`).join('\n'))
    const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', out]); if (r.status !== 0) throw new Error(String(r.stderr))
    for (const p of parts) fs.unlinkSync(p); fs.unlinkSync(list)
  }
  const elapsed = performance.now() - t0
  const infos = results.flatMap(r => r.infos)
  const times = results.flatMap(r => r.times).sort((a, c) => a - c)
  const summary = { out, frames: b.frames, size: b.size, chunks: n, elapsedMs: elapsed, firstFrameReadyMs: Math.max(...results.map(r => r.readyMs)), captureMsP50: times[Math.floor(times.length * 0.5)], captureMsP95: times[Math.floor(times.length * 0.95)], errors: results.flatMap(r => r.errors), planDiagnostics: results[0].planDiagnostics, frameDiagnostics: [...new Set(infos.flatMap((i: any) => i.diagnostics))] }
  reportPlan(summary.planDiagnostics)
  fs.writeFileSync(out.replace(/\.mp4$/, '.frames.json'), JSON.stringify({ summary, frames: infos }))
  return summary
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { pos, opt } = parseArgs(process.argv.slice(2))
  const cmd = pos[0]
  const base = { shot: opt.shot ?? 'examples/cup-scene.ts', ...opt }
  ;(cmd === 'video' ? video(base) : still(base)).then(r => console.log(JSON.stringify(r, (k, v) => (k === 'infos' ? undefined : v), 2)), e => { console.error(e.stack ?? e); process.exit(1) })
}
