// Render provenance: what produced an MP4, recorded at render time and recomputed from the current source at verify
// time. Verification compares the two, so an old MP4 is never accepted for a source that has since changed.
//
// Recorded (all paths project-relative with "/" separators, no timestamps, no machine paths):
//   framework   package version + content hash of every framework file bundled into the page
//   source      the shot file (content hash, CRLF normalised)
//   modules     local modules evaluated with the shot  → change without effect on the output = info only
//   render      local modules used only by the page (adapters, parts, sets)  → change = stale
//   assets      bundled non-code files (images, fonts, models, JSON)  → change = stale
//   packages    third-party packages bundled into the page: name@version
//   config      frames, fps, size, seed, variant options, encoder settings
//   semantic    cast recipes, shot data (stage, props…), per-frame pose + camera fingerprints
//   artifact    sha256, bytes, frames, size of the MP4 and of its reference frames
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { auditRecord, rootAt, sample, seconds } from '../core/index.ts'
import { evaluateShot, type CameraCtx, type Shot } from '../shot.ts'
import { evaluateWorld } from '../scene/index.ts'
import { PKG_ROOT } from './paths.ts'
import { ENCODER } from './media.ts'
import type { BuiltPage } from './build.ts'

export const PROVENANCE_VERSION = 1

export type Provenance = {
  provenance: number
  framework: { name: string; version: string; hash: string; files: number }
  source: { file: string; hash: string }
  modules: Record<string, string>
  render: Record<string, string>
  assets: Record<string, string>
  packages: Record<string, string>
  config: Record<string, unknown>
  semantic: { recipes: Record<string, string>; adapters: Record<string, string>; shot: string; frames: string[]; hash: string }
  artifact?: { file: string; sha256: string; bytes: number; refs: Record<string, string> }
}

const TEXT = /\.(m?[jt]sx?|c[jt]s|json|svg|glsl|frag|vert|txt|css|html?|md)$/i
const ASSET = /\.(png|jpe?g|gif|webp|avif|svg|glb|gltf|bin|ktx2|hdr|exr|ttf|otf|woff2?|wav|mp3|ogg|json|csv|txt)$/i
const CODE = /\.(m?[jt]sx?|c[jt]s)$/i

export const sha256 = (b: Buffer | string) => crypto.createHash('sha256').update(b).digest('hex')
/** Content hash; text files are hashed with LF line endings so a Windows checkout does not invalidate a render. */
export function fileHash(abs: string): string {
  const buf = fs.readFileSync(abs)
  return sha256(TEXT.test(abs) ? buf.toString('utf8').replace(/\r\n/g, '\n') : buf)
}
const posix = (p: string) => p.split(path.sep).join('/')

/** Project root: nearest directory above the shot that has a package.json (else the shot's directory). */
export function projectRoot(shotFile: string): string {
  let d = path.dirname(path.resolve(shotFile))
  for (;;) {
    if (fs.existsSync(path.join(d, 'package.json'))) return d
    const up = path.dirname(d); if (up === d) return path.dirname(path.resolve(shotFile)); d = up
  }
}

/** name@version of the package that contains a file, or undefined for project files. */
function packageOf(abs: string): { name: string; version: string; root: string } | undefined {
  const i = abs.lastIndexOf(`${path.sep}node_modules${path.sep}`)
  if (i < 0) return undefined
  const rest = abs.slice(i + 14).split(path.sep)
  const name = rest[0].startsWith('@') ? `${rest[0]}/${rest[1]}` : rest[0]
  const root = path.join(abs.slice(0, i + 14), ...name.split('/'))
  try { const pj = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')); return { name, version: String(pj.version), root } } catch { return { name, version: '?', root } }
}
const inside = (abs: string, dir: string) => { const r = path.relative(dir, abs); return !!r && !r.startsWith('..') && !path.isAbsolute(r) }

/** Round floats so the fingerprint ignores last-bit differences between platforms. */
const q = (x: number) => (Number.isFinite(x) ? Math.round(x * 1e5) / 1e5 : String(x))
/** Stable JSON of plain data: sorted keys, rounded numbers, functions replaced by their ids (or dropped). */
export function stable(v: unknown): string {
  if (typeof v === 'number') return JSON.stringify(q(v))
  if (v === null || typeof v !== 'object') return typeof v === 'function' ? JSON.stringify(`fn:${(v as { id?: string }).id ?? ''}`) : JSON.stringify(v ?? null)
  if (Array.isArray(v) || ArrayBuffer.isView(v)) return `[${Array.from(v as ArrayLike<unknown>, stable).join(',')}]`
  return `{${Object.keys(v).sort().filter(k => (v as Record<string, unknown>)[k] !== undefined).map(k => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}`
}

/** Per-frame fingerprints of everything the evaluator decides: every role's pose (root, joints, face, props) and the camera. */
export function semanticFrames(s: Shot): string[] {
  const { plans } = evaluateShot(s)
  const roles = Object.keys(plans).sort()
  const [W, H] = s.size
  const out: string[] = []
  for (let f = 0; f < s.frames; f++) {
    const t = seconds(f, { fpsNum: s.fps, fpsDen: s.fpsDen })
    const parts: unknown[] = []
    for (const r of roles) { const a = auditRecord(plans[r].rig, sample(plans[r], f).pose, f); parts.push(r, a.root, a.joints, a.face) }
    const ctx: CameraCtx = { t, frame: f, aspect: W / H, size: [W, H], root: role => rootAt(plans[role].root, t), plans, stage: s.stage }
    const k = s.camera(f, ctx); parts.push(k.pos, k.look, k.fov)
    out.push(sha256(stable(parts)).slice(0, 16))
  }
  return out
}

/** Provenance of a built page (no artifact section). Same inputs on another machine or checkout → same result. */
export function computeProvenance(b: BuiltPage): Provenance {
  const root = projectRoot(b.shotModule)
  const shotSet = new Set(b.shotInputs.map(p => path.resolve(p)))
  const fw: Record<string, string> = {}, modules: Record<string, string> = {}, render: Record<string, string> = {}, assets: Record<string, string> = {}, packages: Record<string, string> = {}
  for (const abs0 of b.pageInputs) {
    const abs = path.resolve(abs0)
    if (!fs.existsSync(abs)) continue
    if (inside(abs, path.join(PKG_ROOT, 'src')) || inside(abs, path.join(PKG_ROOT, 'dist')) || inside(abs, path.join(PKG_ROOT, 'fixtures'))) { fw[posix(path.relative(PKG_ROOT, abs))] = fileHash(abs); continue }
    const pkg = packageOf(abs)
    if (pkg) { packages[pkg.name] = pkg.version; continue }
    if (abs === path.resolve(b.shotModule)) continue
    const rel = posix(path.relative(root, abs))
    if (ASSET.test(abs) && !CODE.test(abs)) assets[rel] = fileHash(abs)
    else if (shotSet.has(abs)) modules[rel] = fileHash(abs)
    else render[rel] = fileHash(abs)
  }
  let fwPkg = { name: '@usemosio/rigo', version: '?' }
  try { fwPkg = JSON.parse(fs.readFileSync(path.join(PKG_ROOT, 'package.json'), 'utf8')) } catch { /* keep */ }
  if (b.scene) {
    // Scene file: the character spec is the recipe; per-frame fingerprints of the final pose, props and camera.
    const sc = b.scene, ev = evaluateWorld(sc)
    const frames: string[] = []
    for (let f = 0; f < ev.frames; f++) {
      const w = ev.sample(f), v = ev.view(f, b.size[0] / b.size[1]), x = w.actors[ev.ids[0]]
      frames.push(sha256(stable(sc.actors ? [ev.ids.map(id => [w.actors[id].pose.root, w.actors[id].pose.local, w.actors[id].pose.face]), w.props, v] : [x.pose.root, x.pose.local, x.pose.face, x.props, v])).slice(0, 16))
    }
    const { character: ch, actors: cast, ...rest } = sc as unknown as Record<string, unknown>
    const recipes = cast ? Object.fromEntries(Object.entries(cast as Record<string, { character: unknown }>).map(([id, a]) => [id, sha256(stable(a.character)).slice(0, 16)])) : { lead: sha256(stable(ch)).slice(0, 16) }
    const adapters = Object.fromEntries(Object.keys(recipes).map(id => [id, 'rigo.player/articulated']))
    const shotHash = cast ? sha256(stable({ ...rest, actors: Object.fromEntries(Object.entries(cast as Record<string, Record<string, unknown>>).map(([id, a]) => [id, { ...a, character: undefined }])) })).slice(0, 16) : sha256(stable(rest)).slice(0, 16)
    return {
      provenance: PROVENANCE_VERSION,
      framework: { name: fwPkg.name, version: fwPkg.version, hash: sha256(stable(fw)).slice(0, 16), files: Object.keys(fw).length },
      source: { file: posix(path.relative(root, b.shotModule)), hash: fileHash(b.shotModule) },
      modules, render, assets, packages,
      config: { frames: sc.frames, fps: sc.fps, fpsDen: 1, size: [...b.size], seed: sc.seed ?? 1, variant: { cast: {}, camera: null, stage: null, style: null, disable: null }, encoder: ENCODER },
      semantic: { recipes, adapters, shot: shotHash, frames, hash: sha256(frames.join('')).slice(0, 16) },
    }
  }
  const s = b.shot!
  const frames = semanticFrames(s)
  const recipes = Object.fromEntries(Object.keys(s.cast).sort().map(r => [r, sha256(stable(s.cast[r])).slice(0, 16)]))
  const adapters = Object.fromEntries(Object.keys(s.cast).sort().map(r => [r, s.cast[r].id]))
  const { cast: _c, camera: _cam, performance: _p, ...rest } = s as unknown as Record<string, unknown>
  const shotData = sha256(stable(rest)).slice(0, 16)
  return {
    provenance: PROVENANCE_VERSION,
    framework: { name: fwPkg.name, version: fwPkg.version, hash: sha256(stable(fw)).slice(0, 16), files: Object.keys(fw).length },
    source: { file: posix(path.relative(root, b.shotModule)), hash: fileHash(b.shotModule) },
    modules, render, assets, packages,
    config: { frames: s.frames, fps: s.fps, fpsDen: s.fpsDen, size: [...b.size], seed: s.seed, variant: { cast: b.variant.cast, camera: b.variant.camera ?? null, stage: b.variant.stage ?? null, style: b.variant.style ?? null, disable: b.variant.disable ?? null }, encoder: ENCODER },
    semantic: { recipes, adapters, shot: shotData, frames, hash: sha256(frames.join('')).slice(0, 16) },
  }
}

export function withArtifact(p: Provenance, mp4: string, refsDir: string): Provenance {
  const refs: Record<string, string> = {}
  if (fs.existsSync(refsDir)) for (const f of fs.readdirSync(refsDir).sort()) refs[f] = sha256(fs.readFileSync(path.join(refsDir, f))).slice(0, 16)
  return { ...p, artifact: { file: path.basename(mp4), sha256: sha256(fs.readFileSync(mp4)), bytes: fs.statSync(mp4).size, refs } }
}

export const provenancePath = (mp4: string) => mp4.replace(/\.mp4$/i, '.provenance.json')
export function loadProvenance(mp4: string): Provenance | null {
  const p = provenancePath(mp4)
  try { return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null } catch { return null }
}

export type ProvenanceProblem = { code: string; severity: 'error' | 'warning' | 'info'; detail: string; file?: string }

function diffMaps(a: Record<string, string>, b: Record<string, string>): { changed: string[]; added: string[]; removed: string[] } {
  const changed: string[] = [], added: string[] = [], removed: string[] = []
  for (const k of Object.keys(b)) if (!(k in a)) added.push(k); else if (a[k] !== b[k]) changed.push(k)
  for (const k of Object.keys(a)) if (!(k in b)) removed.push(k)
  return { changed, added, removed }
}
const describe = (d: ReturnType<typeof diffMaps>) => [d.changed.length && `changed: ${d.changed.join(', ')}`, d.added.length && `added: ${d.added.join(', ')}`, d.removed.length && `removed: ${d.removed.join(', ')}`].filter(Boolean).join('; ')
const any = (d: ReturnType<typeof diffMaps>) => d.changed.length + d.added.length + d.removed.length > 0

function ranges(idx: number[]): string {
  const out: string[] = []
  for (let i = 0; i < idx.length; i++) { const a = idx[i]; let b = a; while (idx[i + 1] === b + 1) { b++; i++ } out.push(a === b ? `${a}` : `${a}–${b}`) }
  return out.length > 6 ? `${out.slice(0, 6).join(', ')}, …` : out.join(', ')
}

/**
 * Compare the provenance recorded with an MP4 against the provenance of the current source.
 * Errors make the render stale; a change to an evaluated module that has no effect on any frame, recipe or setting is
 * reported as info (comments, refactors), so unrelated edits do not invalidate renders.
 */
export function compareProvenance(rec: Provenance, cur: Provenance, mp4: string): ProvenanceProblem[] {
  const out: ProvenanceProblem[] = []
  const E = (code: string, detail: string) => out.push({ code, severity: 'error', detail, file: mp4 })
  const I = (code: string, detail: string) => out.push({ code, severity: 'info', detail, file: mp4 })
  // Artifact integrity: the file on disk must be the one this provenance describes.
  if (rec.artifact) {
    if (!fs.existsSync(mp4)) E('ARTIFACT_MISMATCH', 'the MP4 recorded in the provenance is missing')
    else {
      const h = sha256(fs.readFileSync(mp4))
      if (h !== rec.artifact.sha256) E('ARTIFACT_MISMATCH', `MP4 content differs from the rendered artifact (sha256 ${h.slice(0, 12)} ≠ ${rec.artifact.sha256.slice(0, 12)}): it was modified or replaced after rendering`)
    }
    const refsDir = mp4.replace(/\.mp4$/i, '-raw')
    for (const [f, h] of Object.entries(rec.artifact.refs ?? {})) {
      const p = path.join(refsDir, f)
      if (fs.existsSync(p) && sha256(fs.readFileSync(p)).slice(0, 16) !== h) E('ARTIFACT_MISMATCH', `reference frame ${f} differs from the one written at render time`)
    }
  } else E('ARTIFACT_MISMATCH', 'provenance has no artifact record')
  // Configuration.
  const cfg: string[] = []
  for (const k of new Set([...Object.keys(rec.config), ...Object.keys(cur.config)])) if (stable(rec.config[k]) !== stable(cur.config[k])) cfg.push(`${k}: ${stable(rec.config[k])} → ${stable(cur.config[k])}`)
  if (cfg.length) E('CONFIG_CHANGED', cfg.join('; '))
  // Framework and third-party packages bundled into the page.
  if (rec.framework.hash !== cur.framework.hash || rec.framework.version !== cur.framework.version) E('DEPENDENCY_CHANGED', `framework ${rec.framework.name} ${rec.framework.version} (${rec.framework.hash}) → ${cur.framework.version} (${cur.framework.hash})`)
  const pk = diffMaps(rec.packages, cur.packages)
  if (any(pk)) E('DEPENDENCY_CHANGED', `packages ${pk.changed.map(n => `${n} ${rec.packages[n]} → ${cur.packages[n]}`).concat(pk.added.map(n => `+${n}@${cur.packages[n]}`), pk.removed.map(n => `-${n}`)).join(', ')}`)
  // Render-only modules and assets cannot be checked semantically: any change makes the render stale.
  const rd = diffMaps(rec.render, cur.render)
  if (any(rd)) E('DEPENDENCY_CHANGED', `render modules ${describe(rd)}`)
  const as = diffMaps(rec.assets, cur.assets)
  if (any(as)) E('ASSET_CHANGED', describe(as))
  // Semantic: what the evaluator produces from the current source.
  const sem: string[] = []
  const rc = diffMaps(rec.semantic.recipes, cur.semantic.recipes)
  if (any(rc)) sem.push(`character recipes ${describe(rc)}`)
  const ad = diffMaps(rec.semantic.adapters, cur.semantic.adapters)
  if (any(ad)) sem.push(`renderers ${describe(ad)}`)
  if (rec.semantic.shot !== cur.semantic.shot) sem.push('shot data (stage, props, settings)')
  const n = Math.max(rec.semantic.frames.length, cur.semantic.frames.length)
  const changedFrames: number[] = []
  for (let f = 0; f < n; f++) if (rec.semantic.frames[f] !== cur.semantic.frames[f]) changedFrames.push(f)
  if (changedFrames.length) sem.push(`pose/camera of ${changedFrames.length} frame(s): ${ranges(changedFrames)}`)
  const srcChanged = rec.source.hash !== cur.source.hash
  const md = diffMaps(rec.modules, cur.modules)
  if (sem.length) {
    if (srcChanged) E('SOURCE_CHANGED', `${cur.source.file} changed since the render`)
    if (any(md)) E('DEPENDENCY_CHANGED', `imported modules ${describe(md)}`)
  } else {
    if (srcChanged) I('SOURCE_CHANGED', `${cur.source.file} changed, but no frame, recipe or setting changed (no re-render needed)`)
    if (any(md)) I('DEPENDENCY_CHANGED', `imported modules ${describe(md)} changed without effect on the output`)
  }
  const stale = out.some(p => p.severity === 'error' && p.code !== 'ARTIFACT_MISMATCH') || sem.length > 0
  if (stale) out.unshift({ code: 'STALE_RENDER', severity: 'error', detail: `the MP4 no longer matches the current source${sem.length ? ` — ${sem.join('; ')}` : ''}. Re-render: rigo render ${cur.source.file}`, file: mp4 })
  return out
}
