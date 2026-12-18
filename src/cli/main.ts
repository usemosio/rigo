#!/usr/bin/env node
// rigo — preview, still, render, verify and doctor for a shot file (`export default shot({...})`).
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { parseArgs } from './args.ts'

const HELP = `rigo <command> [options]

  preview <shot.ts> [--port 5173] [--size 540x960]          serve an interactive preview (scrub, play, orbit)
  still   <shot.ts> --frame 207 | --frames 0,48,207 [--out file.png]
  render  <shot.ts> [--size 1920x1080] [--out file.mp4] [--chunks 3]
          (any command also takes a scene file: export default scene({...}) from @usemosio/rigo/scene)
  verify  core   <shot.ts>                                   compile, diagnostics, determinism
  verify  render <shot.ts> <video.mp4>...                    media + provenance checks against the current shot
  verify  full   <shot.ts> <video.mp4>...                    core + render + provenance + frames re-rendered from the
                                                             current source (release gate; --fresh false skips the re-render)
  inspect <shot.ts> [--json f] [--sheet false]               visual diagnostics: hidden expressions, out-of-frame beats,
                                                             occluded props, clipping, sliding, pops (+ contact sheet)
  doctor                                                     check node, three, esbuild, playwright, chromium, ffmpeg

Common options: --cast role=grandpa|stickman|beanVendor  --camera shop|fixed|closeup|orbit:<az>[:<el>]
                --size WxH  --stage studio  --style '{"shirt":"green-plaid"}'
Outputs go to ./out (override with RIGO_OUT).`

export async function main(argv: string[]): Promise<number> {
  const { pos, opt } = parseArgs(argv)
  const [cmd, ...rest] = pos
  if (!cmd || cmd === 'help' || opt.help) { console.log(HELP); return cmd ? 0 : 2 }
  if (cmd === 'doctor') { const { doctor } = await import('./doctor.ts'); const r = await doctor(); console.log(r.lines.join('\n')); return r.ok ? 0 : 1 }
  if (cmd === 'preview') { const { preview } = await import('./preview.ts'); await preview({ shot: need(rest[0]), ...opt }); return -1 }
  if (cmd === 'still') { const { still } = await import('./render.ts'); const r = await still({ shot: need(rest[0]), ...opt }); console.log(r.outs.join('\n')); return 0 }
  if (cmd === 'render') { const { video } = await import('./render.ts'); const r = await video({ shot: need(rest[0]), ...opt }); console.log(JSON.stringify({ out: r.out, frames: r.frames, size: r.size, elapsedMs: Math.round(r.elapsedMs), errors: r.errors, frameDiagnostics: r.frameDiagnostics }, null, 2)); return r.errors.length ? 1 : 0 }
  if (cmd === 'verify') return verifyCmd(rest, opt)
  if (cmd === 'inspect') { const { inspectCmd } = await import('./inspect-cmd.ts'); return inspectCmd(need(rest[0]), opt) }
  console.error(`Unknown command "${cmd}".\n\n${HELP}`); return 2
}

function need(x: string | undefined): string { if (!x) { console.error('Missing <shot.ts>.\n\n' + HELP); process.exit(2) } return x }

type Problem = { code: string; detail: string; file?: string; severity?: 'error' | 'warning' | 'info' }

async function verifyCmd(rest: string[], opt: Record<string, string>): Promise<number> {
  const [mode, shotFile, ...videos] = rest
  if (!['core', 'render', 'full'].includes(mode ?? '')) { console.error('verify needs a mode: core | render | full'); return 2 }
  const { loadShot, build } = await import('./build.ts')
  const { verifyCore, verifyScene, verifyMedia, loadExpectation, compareFresh } = await import('./verify.ts')
  const { expectation, sceneExpectation } = await import('./expect.ts')
  const { computeProvenance, compareProvenance, loadProvenance } = await import('./provenance.ts')
  const { shot, scene } = await loadShot(need(shotFile))
  const results: { name: string; ok: boolean; problems: Problem[]; info?: unknown }[] = []
  if (mode !== 'render') results.push({ name: 'core', ...(scene ? verifyScene(scene) : verifyCore(shot!)) })
  if (mode !== 'core') {
    if (!videos.length) results.push({ name: 'render', ok: false, problems: [{ code: 'NO_VIDEOS', detail: 'list the MP4 files to verify' }] })
    for (const v of videos) {
      const file = path.resolve(v)
      const problems: Problem[] = []
      const rec = loadProvenance(file)
      const stored = loadExpectation(file)
      // Build the CURRENT source with the variant the MP4 was rendered with (or the options given now).
      const rv = (rec?.config.variant ?? {}) as { cast?: Record<string, string>; camera?: string | null; stage?: string | null; style?: unknown; disable?: string | null }
      const recSize = rec?.config.size as [number, number] | undefined
      const castOpt = opt.cast ?? (rv.cast && Object.keys(rv.cast).length ? Object.entries(rv.cast).map(([r, n]) => `${r}=${n}`).join(',') : undefined)
      let b
      try {
        b = await build({ shot: shotFile!, cast: castOpt, size: opt.size ?? (recSize ? `${recSize[0]}x${recSize[1]}` : undefined), camera: opt.camera ?? rv.camera ?? undefined, stage: opt.stage ?? rv.stage ?? undefined, style: opt.style ?? (rv.style ? JSON.stringify(rv.style) : undefined), disable: opt.disable ?? rv.disable ?? undefined })
      } catch (e) { results.push({ name: path.basename(file), ok: false, problems: [{ code: 'BUILD_FAILED', detail: (e as Error).message, file }] }); continue }
      // Expectations always come from the current source; the stored file only names the reference frames.
      const exp = b.scene ? sceneExpectation(b.scene, b.size, stored?.inspect) : expectation(b.shot!, stored?.inspect)
      const media = verifyMedia(file, { ...exp, refs: stored?.refs }, { requireReferences: mode === 'full' })
      problems.push(...media.problems.map(p => ({ ...p, severity: 'error' as const })))
      const cur = computeProvenance(b)
      if (rec) problems.push(...compareProvenance(rec, cur, file))
      else problems.push({ code: 'PROVENANCE_MISSING', severity: mode === 'full' ? 'error' : 'warning', detail: `${file.replace(/\.mp4$/i, '.provenance.json')} not found: cannot prove this MP4 was rendered from the current source (render it with rigo render)`, file })
      // Release gate: render the inspect frames from the current source now and compare pixels with the MP4.
      let fresh: unknown
      if (mode === 'full' && opt.fresh !== 'false' && fs.existsSync(file) && !problems.some(p => ['MISSING', 'EMPTY', 'CORRUPT', 'FRAME_COUNT', 'RESOLUTION'].includes(p.code))) {
        const { openPage, captureFrame } = await import('./browser.ts')
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rigo-fresh-'))
        const { browser, page } = await openPage(b.html, b.size)
        const frames = new Map<number, string>()
        for (const f of exp.inspect) { const { png } = await captureFrame(page, f); const p = path.join(dir, `f${f}.png`); fs.writeFileSync(p, png); frames.set(f, p) }
        await browser.close()
        const r = compareFresh(file, frames, b.size)
        fs.rmSync(dir, { recursive: true, force: true })
        fresh = r
        const bad = r.filter(x => x.psnr < 30 || x.worstTile > 12)
        if (bad.length) {
          problems.push({ code: 'STALE_RENDER', severity: 'error', detail: `pixels rendered now from the current source differ from the MP4 at frame(s) ${bad.map(x => `${x.frame} (PSNR ${x.psnr.toFixed(1)} dB, worst tile Δ${x.worstTile.toFixed(1)})`).join(', ')}`, file })
        }
      }
      const ok = !problems.some(p => (p.severity ?? 'error') === 'error')
      results.push({ name: path.basename(file), ok, problems, info: { ...(media.info as object), fresh } })
    }
  }
  for (const r of results) {
    console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.name}`)
    for (const p of r.problems) console.log(`  ${p.severity && p.severity !== 'error' ? `[${p.severity}] ` : ''}${p.code}: ${p.detail}`)
  }
  if (opt.json) fs.writeFileSync(opt.json, JSON.stringify(results, null, 2))
  return results.every(r => r.ok) ? 0 : 1
}

const invoked = process.argv[1] && path.resolve(process.argv[1]).replace(/\.(ts|js)$/, '') === path.resolve(fileURLToPath(import.meta.url)).replace(/\.(ts|js)$/, '')
const isBin = process.argv[1] && /[\\/](rigo|main\.(ts|js))$/.test(process.argv[1])
if (invoked || isBin) main(process.argv.slice(2)).then(code => { if (code >= 0) process.exit(code) }, e => { console.error(e instanceof Error ? e.message : e); process.exit(1) })
