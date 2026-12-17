// Verification modes:
//   core   — the shot compiles, has no error diagnostics, samples finite poses, and is order-independent.
//   render — an MP4 matches the shot: exists, decodes, frame count, duration, resolution, not blank, not frozen
//            where the evaluator says something moves (intentional holds are allowed).
//   full   — core + render for every listed video + reference captures and expectation files must exist and match.
// Every failure is a coded problem; the CLI exits non-zero when any problem is found.
import { evaluateWorld, type Scene } from '../scene/index.ts'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { auditRecord, sample, seconds } from '../core/index.ts'
import { evaluateShot, type Shot } from '../shot.ts'
import type { Expectation } from './expect.ts'
import { FFMPEG, FFPROBE, decodeGray, run } from './media.ts'

export type Problem = { code: string; detail: string; file?: string; severity?: 'error' | 'warning' | 'info' }
export type Report = { ok: boolean; problems: Problem[]; info: Record<string, unknown> }
const report = (problems: Problem[], info: Record<string, unknown> = {}): Report => ({ ok: problems.length === 0, problems, info })

export function verifyCore(s: Shot): Report {
  const problems: Problem[] = []
  let plans
  try { plans = evaluateShot(s).plans } catch (e) { return report([{ code: 'COMPILE_FAILED', detail: (e as Error).message }]) }
  const info: Record<string, unknown> = {}
  for (const [role, p] of Object.entries(plans)) {
    for (const d of p.diagnostics) if (d.severity === 'error') problems.push({ code: `PLAN_${d.code}`, detail: `${role} @${d.frame}: ${d.suggestion}` })
    info[role] = { diagnostics: p.diagnostics.map(d => `${d.severity}:${d.code}@${d.frame}`) }
    const frames = [...new Set([0, s.frames - 1, Math.floor(s.frames / 2), ...Array.from({ length: 12 }, (_, i) => Math.floor(((i + 0.5) * s.frames) / 12))])]
    const forward = frames.map(f => JSON.stringify(auditRecord(p.rig, sample(p, f).pose, f)))
    const reverse = [...frames].reverse().map(f => JSON.stringify(auditRecord(p.rig, sample(p, f).pose, f))).reverse()
    if (forward.some((x, i) => x !== reverse[i])) problems.push({ code: 'NONDETERMINISTIC', detail: `${role}: sampling order changed a pose` })
    for (let f = 0; f < s.frames; f++) {
      const r = auditRecord(p.rig, sample(p, f).pose, f)
      if (![...r.root, ...r.joints, ...r.face].every(Number.isFinite)) { problems.push({ code: 'NON_FINITE', detail: `${role} frame ${f}` }); break }
    }
  }
  void seconds
  return report(problems, info)
}

/** Core checks for a scene file: it evaluates, has no error diagnostics, samples identically in any order, stays finite. */
export function verifyScene(sc: Scene): Report {
  const problems: Problem[] = []
  let ev
  try { ev = evaluateWorld(sc) } catch (e) { return report([{ code: 'COMPILE_FAILED', detail: (e as Error).message }]) }
  // An authored action that will not happen (out of reach, blocked, table at shoulder height) fails the check;
  // other warnings are printed but do not fail it; info diagnostics (a corrective step) are listed in info.
  const FAILS = ['UNREACHABLE_TARGET', 'BLOCKED_APPROACH', 'SUPPORT_TOO_HIGH']
  for (const d of ev.diagnostics) problems.push({ code: `PLAN_${d.code}`, severity: d.severity === 'error' || FAILS.includes(d.code) ? 'error' : d.severity === 'info' ? 'info' : 'warning', detail: `${sc.actors ? `${d.actor}: ` : ''}${(d.frame / ev.fps).toFixed(2)} s${d.target ? ` (${d.target})` : ''}: ${d.suggestion}` })
  const key = (w: ReturnType<typeof ev.sample>) => JSON.stringify([Object.keys(w.actors), Object.values(w.actors).map(s => [s.pose.root, s.pose.local, s.pose.face]), w.props])
  const rec = (f: number) => key(ev.sample(f))
  const frames = [...new Set([0, ev.frames - 1, Math.floor(ev.frames / 2), ...Array.from({ length: 12 }, (_, i) => Math.floor(((i + 0.5) * ev.frames) / 12))])]
  const forward = frames.map(rec), reverse = [...frames].reverse().map(rec).reverse()
  if (forward.some((x, i) => x !== reverse[i])) problems.push({ code: 'NONDETERMINISTIC', detail: 'sampling order changed a pose' })
  const fresh = evaluateWorld(sc)
  if (frames.some(f => key(fresh.sample(f)) !== rec(f))) problems.push({ code: 'NONDETERMINISTIC', detail: 'a second evaluation gave different poses' })
  for (let f = 0; f < ev.frames; f++) if (rec(f).includes('null')) { problems.push({ code: 'NON_FINITE', detail: `frame ${f}` }); break }
  return { ok: !problems.some(p => (p.severity ?? 'error') === 'error'), problems, info: { diagnostics: ev.diagnostics.map(d => `${sc.actors ? `${d.actor}:` : ''}${d.severity}:${d.code}@${(d.frame / ev.fps).toFixed(2)}s`), frames: ev.frames, fps: ev.fps, actors: ev.ids } }
}

export type MediaOptions = { blankFraction?: number; frozenRun?: number; frozenFraction?: number; motionEpsilon?: number; requireReferences?: boolean }

/** Check one MP4 against an expectation. */
export function verifyMedia(file: string, exp: Expectation & { refs?: string }, o: MediaOptions = {}): Report {
  const P = (code: string, detail: string): Problem => ({ code, detail, file })
  if (!fs.existsSync(file)) return report([P('MISSING', 'file does not exist')])
  const size = fs.statSync(file).size
  if (size === 0) return report([P('EMPTY', '0 bytes')])
  const probe = run(FFPROBE, ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,nb_read_frames,avg_frame_rate,codec_name,pix_fmt:format=duration', '-of', 'json', file])
  let st: any, fmt: any
  try { const j = JSON.parse(probe.stdout); st = j.streams?.[0]; fmt = j.format } catch { /* fallthrough */ }
  if (probe.status !== 0 || !st) return report([P('CORRUPT', `ffprobe could not read a video stream: ${probe.stderr.trim().slice(0, 200)}`)])
  const problems: Problem[] = []
  const frames = Number(st.nb_read_frames), duration = Number(fmt?.duration), [a, b] = String(st.avg_frame_rate).split('/').map(Number)
  const fps = b ? a / b : NaN
  if (st.width !== exp.width || st.height !== exp.height) problems.push(P('RESOLUTION', `${st.width}x${st.height}, expected ${exp.width}x${exp.height}`))
  if (frames !== exp.frames) problems.push(P('FRAME_COUNT', `${frames} frames, expected ${exp.frames}`))
  if (!(Math.abs(fps - exp.fps) < 1e-3)) problems.push(P('FRAME_RATE', `${fps} fps, expected ${exp.fps}`))
  if (!(Math.abs(duration - exp.frames / exp.fps) <= 1 / exp.fps + 1e-6)) problems.push(P('DURATION', `${duration} s, expected ${(exp.frames / exp.fps).toFixed(3)} s`))
  let gray: Uint8Array[]
  try { gray = decodeGray(file) } catch (e) { return report([...problems, P('CORRUPT', (e as Error).message)]) }
  if (gray.length !== frames) problems.push(P('CORRUPT', `decoded ${gray.length} frames but container reports ${frames}`))
  // Blank: a frame with (almost) no luminance range.
  const blank = gray.map(g => { let lo = 255, hi = 0; for (const v of g) { if (v < lo) lo = v; if (v > hi) hi = v } return hi - lo < 6 })
  const blankCount = blank.filter(Boolean).length
  if (blank[0] || blankCount / Math.max(1, gray.length) > (o.blankFraction ?? 0.02)) problems.push(P('BLANK', `${blankCount}/${gray.length} near-uniform frames${blank[0] ? ' (including the first)' : ''}`))
  // Frozen: decoded frame identical to the previous one while the evaluator says the pose or camera changed.
  // Pixel-space expectations (current) count motion of ≥ 3 output pixels; legacy pose-space files use a tiny epsilon.
  const eps = o.motionEpsilon ?? (exp.motionUnit === 'px' ? 3 : 1e-4)
  const flagged: number[] = []
  for (let i = 1; i < gray.length; i++) {
    if (!(exp.motion?.[i] > eps)) continue
    // Unchanged = tiny mean difference AND no local change: small movements of flat-shaded shapes barely move the
    // mean of a 96×96 downscale, but they always leave a few clearly changed pixels; a frozen frame does not.
    let d = 0, mx = 0; const p = gray[i - 1], c = gray[i]
    for (let k = 0; k < c.length; k++) { const v = Math.abs(c[k] - p[k]); d += v; if (v > mx) mx = v }
    if (d / c.length < 0.02 && mx < 4) flagged.push(i)
  }
  let run1 = 0, longest = 0
  for (let i = 0; i < flagged.length; i++) { run1 = i && flagged[i] === flagged[i - 1] + 1 ? run1 + 1 : 1; longest = Math.max(longest, run1) }
  const moving = exp.motion ? exp.motion.slice(1).filter(m => m > eps).length : 0
  if (longest >= (o.frozenRun ?? 3) || (moving && flagged.length / moving > (o.frozenFraction ?? 0.05))) problems.push(P('FROZEN', `${flagged.length} frames unchanged while motion was expected (longest run ${longest}; first at ${flagged[0]})`))
  // Reference frames: lossless captures must exist and match the decoded frame at the same index better than its neighbours.
  const refsInfo: Record<string, number> = {}
  if (o.requireReferences) {
    const dir = exp.refs ? path.resolve(path.dirname(file), exp.refs) : file.replace(/\.mp4$/i, '-raw')
    for (const f of exp.inspect) {
      const ref = path.join(dir, `raw-f${String(f).padStart(3, '0')}.png`)
      if (!fs.existsSync(ref)) { problems.push(P('REFERENCE_MISSING', ref)); continue }
      const psnr = (n: number) => { if (n < 0 || n >= frames) return -1; const r = run(FFMPEG, ['-hide_banner', '-i', file, '-i', ref, '-filter_complex', `[0:v]select=eq(n\\,${n}),format=rgb24[x];[1:v]format=rgb24[y];[x][y]psnr`, '-frames:v', '1', '-f', 'null', '-']); const m = /average:([\d.]+|inf)/.exec(r.stderr); return m ? (m[1] === 'inf' ? 99 : Number(m[1])) : -1 }
      const here = psnr(f); refsInfo[f] = here
      if (here < 30) problems.push(P('REFERENCE_MISMATCH', `frame ${f}: PSNR ${here.toFixed(1)} dB < 30`))
      else for (const nb of [f - 1, f + 1]) { if (exp.motion?.[Math.max(f, nb)] > eps && psnr(nb) > here + 0.5) problems.push(P('REFERENCE_MISALIGNED', `frame ${f} matches decoded frame ${nb} better`)) }
    }
  }
  return report(problems, { frames, fps, duration, width: st.width, height: st.height, codec: st.codec_name, pixFmt: st.pix_fmt, blankFrames: blankCount, frozenFlagged: flagged.length, refsPsnr: refsInfo })
}

/** Load `<video>.expect.json` written by `rigo render`. */
export function loadExpectation(video: string): (Expectation & { refs?: string }) | null {
  const p = video.replace(/\.mp4$/i, '.expect.json')
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null
}

/** Decode one frame (of a video, or a still image when n is undefined) to grayscale at a fixed width. */
function grayFrame(file: string, w: number, h: number, n?: number): Uint8Array | null {
  const vf = `${n === undefined ? '' : `select=eq(n\\,${n}),`}scale=${w}:${h}:flags=area,format=gray`
  const r = spawnSync(FFMPEG, ['-v', 'error', '-i', file, '-vf', vf, '-frames:v', '1', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 26 })
  return r.status === 0 && r.stdout.length === w * h ? new Uint8Array(r.stdout) : null
}

export type FreshResult = { frame: number; psnr: number; worstTile: number }
/**
 * Compare frames rendered now from the current source with the same frames decoded from the MP4.
 * Whole-frame PSNR misses small changes (an expression in a wide shot), so the worst 8×8 tile of a 192-px-wide
 * grayscale downscale is also measured: x264 noise stays well below 6 grey levels per tile, a changed face does not.
 */
export function compareFresh(mp4: string, fresh: Map<number, string>, size: readonly [number, number]): FreshResult[] {
  // Never upscale (it magnifies encoder noise): compare at ≤ 192 px wide, on 8×8 tiles.
  const w = Math.max(8, Math.min(192, Math.floor(size[0] / 8) * 8)), h = Math.max(8, Math.round((w * size[1]) / size[0] / 8) * 8)
  const out: FreshResult[] = []
  for (const [f, png] of fresh) {
    const a = grayFrame(mp4, w, h, f), b = grayFrame(png, w, h)
    if (!a || !b) { out.push({ frame: f, psnr: 0, worstTile: 255 }); continue }
    let se = 0, worst = 0
    for (let k = 0; k < a.length; k++) se += (a[k] - b[k]) ** 2
    for (let ty = 0; ty < h; ty += 8) for (let tx = 0; tx < w; tx += 8) {
      let d = 0
      for (let y = ty; y < ty + 8 && y < h; y++) for (let x = tx; x < tx + 8; x++) d += Math.abs(a[y * w + x] - b[y * w + x])
      worst = Math.max(worst, d / 64)
    }
    const mse = se / a.length
    out.push({ frame: f, psnr: mse === 0 ? 99 : 10 * Math.log10((255 * 255) / mse), worstTile: worst })
  }
  return out
}
