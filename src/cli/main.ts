#!/usr/bin/env node
// rigo — preview, still, render, verify and doctor for a shot file (`export default shot({...})`).
import path from 'node:path'
import { parseArgs } from './args.ts'

const HELP = `rigo <command> [options]

  preview <shot.ts> [--port 5173] [--size 540x960]          serve an interactive preview (scrub, play, orbit)
  still   <shot.ts> --frame 207 | --frames 0,48,207 [--out file.png]
  render  <shot.ts> [--size 1920x1080] [--out file.mp4] [--chunks 3]
  verify  core   <shot.ts>                                   compile, diagnostics, determinism
  verify  render <shot.ts> <video.mp4>...                    media checks against the shot
  verify  full   <shot.ts> <video.mp4>...                    core + render + reference frames (release gate)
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
  console.error(`Unknown command "${cmd}".\n\n${HELP}`); return 2
}

function need(x: string | undefined): string { if (!x) { console.error('Missing <shot.ts>.\n\n' + HELP); process.exit(2) } return x }

async function verifyCmd(rest: string[], opt: Record<string, string>): Promise<number> {
  const [mode, shotFile, ...videos] = rest
  if (!['core', 'render', 'full'].includes(mode ?? '')) { console.error('verify needs a mode: core | render | full'); return 2 }
  const { loadShot } = await import('./build.ts')
  const { makeVariant } = await import('./variant.ts')
  const { verifyCore, verifyMedia, loadExpectation } = await import('./verify.ts')
  const { expectation } = await import('./expect.ts')
  const { shot } = await loadShot(need(shotFile))
  const results: { name: string; ok: boolean; problems: { code: string; detail: string; file?: string }[]; info?: unknown }[] = []
  if (mode !== 'render') results.push({ name: 'core', ...verifyCore(shot) })
  if (mode !== 'core') {
    if (!videos.length) results.push({ name: 'render', ok: false, problems: [{ code: 'NO_VIDEOS', detail: 'list the MP4 files to verify' }] })
    for (const v of videos) {
      const file = path.resolve(v)
      let exp = loadExpectation(file)
      const problems: { code: string; detail: string; file?: string }[] = []
      if (!exp) {
        if (mode === 'full') problems.push({ code: 'EXPECTATION_MISSING', detail: `${file.replace(/\.mp4$/i, '.expect.json')} (written by rigo render)`, file })
        const size = opt.size ? (opt.size.split('x').map(Number) as [number, number]) : undefined
        exp = expectation(makeVariant(shot, { size, cast: opt.cast ? Object.fromEntries(opt.cast.split(',').map(kv => kv.split('='))) : undefined, camera: opt.camera }))
      }
      const r = verifyMedia(file, exp, { requireReferences: mode === 'full' })
      results.push({ name: path.basename(file), ok: r.ok && !problems.length, problems: [...problems, ...r.problems], info: r.info })
    }
  }
  for (const r of results) {
    console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.name}`)
    for (const p of r.problems) console.log(`  ${p.code}: ${p.detail}`)
  }
  if (opt.json) (await import('node:fs')).writeFileSync(opt.json, JSON.stringify(results, null, 2))
  return results.every(r => r.ok) ? 0 : 1
}

const invoked = process.argv[1] && path.resolve(process.argv[1]).replace(/\.(ts|js)$/, '') === path.resolve(new URL(import.meta.url).pathname).replace(/\.(ts|js)$/, '')
const isBin = process.argv[1] && /[\\/](rigo|main\.(ts|js))$/.test(process.argv[1])
if (invoked || isBin) main(process.argv.slice(2)).then(code => { if (code >= 0) process.exit(code) }, e => { console.error(e instanceof Error ? e.message : e); process.exit(1) })
