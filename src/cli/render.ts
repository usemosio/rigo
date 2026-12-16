// Stills and MP4 export through the same evaluator as preview. Writes, next to every MP4:
//   <name>.expect.json  — what a correct render must contain (frames, fps, size, expected motion, inspect frames)
//   <name>-raw/         — lossless reference captures of the inspect frames
//   <name>.frames.json  — per-frame diagnostics, timings and screen landmarks
//   <name>.provenance.json — fingerprints of everything that produced the MP4 (see provenance.ts)
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { build, type BuildOptions, type BuiltPage } from './build.ts'
import { openPage, captureFrame } from './browser.ts'
import { expectation, sceneExpectation } from './expect.ts'
import { FFMPEG, encoder } from './media.ts'
import { outDir } from './paths.ts'
import { computeProvenance, provenancePath, withArtifact } from './provenance.ts'

type PlanDiag = Record<string, { code: string; frame: number; severity: string; suggestion: string }[]>
export function reportPlan(d: PlanDiag): void {
  for (const [role, list] of Object.entries(d)) for (const x of list) console.error(`[${x.severity}] ${role} ${x.code} @frame ${x.frame}: ${x.suggestion}`)
}

export async function still(o: BuildOptions & { frame?: string; frames?: string; out?: string; gpu?: string }) {
  const b = await build({ ...o, out: undefined })
  const { browser, page, errors, version } = await openPage(b.html, b.size, { gpu: o.gpu === 'true' })
  const planDiagnostics = await page.evaluate(() => (window as any).__mc.diagnostics()) as PlanDiag
  reportPlan(planDiagnostics)
  const list = (o.frames ?? o.frame ?? '0').split(',').map(Number)
  for (const f of list) if (!Number.isInteger(f) || f < 0 || f >= b.frames) { await browser.close(); throw new Error(`frame ${f} is outside [0, ${b.frames})`) }
  const outs: string[] = [], infos: unknown[] = []
  for (const f of list) {
    const { png, info } = await captureFrame(page, f)
    const out = o.out && list.length === 1 ? path.resolve(o.out) : outDir('stills', `${b.name}-${o.camera ? o.camera.replace(/:/g, '_') + '-' : ''}f${String(f).padStart(3, '0')}.png`)
    fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, png); outs.push(out); infos.push(info)
  }
  await browser.close()
  if (errors.length) console.error('page errors:', errors)
  return { outs, infos, browser: version, planDiagnostics }
}

async function renderChunk(b: BuiltPage, from: number, to: number, out: string, gpu: boolean, keep: Set<number>, keepDir: string) {
  const { browser, page, errors, readyMs } = await openPage(b.html, b.size, { gpu })
  const planDiagnostics = await page.evaluate(() => (window as any).__mc.diagnostics()) as PlanDiag
  const ff = encoder(out, b.fps)
  const infos: any[] = [], times: number[] = []
  for (let f = from; f < to; f++) {
    const t0 = performance.now()
    const { png, info } = await captureFrame(page, f)
    if (b.scene && info.renderer !== 'rigo.player/articulated') throw new Error(`frame ${f} was not drawn by the scene player (renderer: ${info.renderer ?? 'unknown'}); refusing to export a fallback render`)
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
  const out = path.resolve(o.out ?? outDir('video', `${b.name}.mp4`))
  fs.mkdirSync(path.dirname(out), { recursive: true })
  const base = out.replace(/\.mp4$/i, '')
  const keepDir = `${base}-raw`
  fs.rmSync(keepDir, { recursive: true, force: true }); fs.mkdirSync(keepDir, { recursive: true })
  const keepList = o.keep ? o.keep.split(',').map(Number) : undefined
  const exp = b.scene ? sceneExpectation(b.scene, b.size, keepList) : expectation(b.shot!, keepList)
  fs.writeFileSync(`${base}.expect.json`, JSON.stringify({ ...exp, shot: path.relative(path.dirname(out), b.shotModule), refs: path.basename(keepDir) }))
  const keep = new Set(exp.inspect)
  const n = Math.max(1, Math.min(8, Number(o.chunks ?? 1)))
  const bounds = Array.from({ length: n }, (_, i) => [Math.floor((i * b.frames) / n), Math.floor(((i + 1) * b.frames) / n)])
  const t0 = performance.now()
  const parts: string[] = new Array(n), results: any[] = new Array(n)
  // Chunks render in parallel and out of order (last first), then join in order: frames are independent.
  await Promise.all(bounds.map((_, i) => i).reverse().map(async i => { const p = `${base}.part${i}.mp4`; results[i] = await renderChunk(b, bounds[i][0], bounds[i][1], p, o.gpu === 'true', keep, keepDir); parts[i] = p }))
  if (n === 1) fs.renameSync(parts[0], out)
  else {
    const list = `${base}.parts.txt`
    fs.writeFileSync(list, parts.map(p => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'))
    const r = spawnSync(FFMPEG, ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', out], { encoding: 'utf8' })
    for (const p of parts) fs.rmSync(p, { force: true }); fs.rmSync(list, { force: true })
    if (r.status !== 0) throw new Error(`joining chunks failed: ${r.stderr}`)
  }
  const infos = results.flatMap(r => r.infos)
  const times = results.flatMap(r => r.times).sort((a, c) => a - c)
  const summary = {
    out, frames: b.frames, size: b.size, chunks: n, elapsedMs: performance.now() - t0, firstFrameReadyMs: Math.max(...results.map(r => r.readyMs)),
    captureMsP50: times[Math.floor(times.length * 0.5)], captureMsP95: times[Math.floor(times.length * 0.95)], errors: results.flatMap(r => r.errors),
    planDiagnostics: results[0].planDiagnostics as PlanDiag, frameDiagnostics: [...new Set(infos.flatMap((i: any) => i.diagnostics))],
  }
  fs.writeFileSync(`${base}.frames.json`, JSON.stringify({ summary, frames: infos }))
  // Provenance: what produced this MP4 (source, modules, assets, framework, config, per-frame fingerprints, artifact hash).
  fs.writeFileSync(provenancePath(out), JSON.stringify(withArtifact(computeProvenance(b), out, keepDir), null, 1))
  reportPlan(summary.planDiagnostics)
  return summary
}
