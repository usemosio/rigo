// M10 · Render provenance: an MP4 must never verify against a source that changed after it was rendered.
// One real render (tiny size), then each mutation is compared against the recorded provenance.
// Needs Playwright's Chromium and ffmpeg; skipped (with a reason) when they are not installed.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from '../src/cli/build.ts'
import { video } from '../src/cli/render.ts'
import { computeProvenance, compareProvenance, loadProvenance, type Provenance } from '../src/cli/provenance.ts'
import { hasBinary, FFMPEG } from '../src/cli/media.ts'
import { main } from '../src/cli/main.ts'

const SRC = fileURLToPath(new URL('../src/index.ts', import.meta.url)).split(path.sep).join('/')
const FIG = fileURLToPath(new URL('../src/figure/three.ts', import.meta.url)).split(path.sep).join('/')
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'rigo-prov-'))
const proj = path.join(work, 'proj')
const out = path.join(work, 'out')
process.env.RIGO_OUT = out
// 1x1 PNGs (red / blue) used as a texture asset by a custom part.
const PNG_RED = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64')
const PNG_BLUE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADAgH/Ux0JmQAAAABJRU5ErkJggg==', 'base64')

const files = (o: { emotion?: string; frames?: number; target?: number; azimuth?: number; skin?: string; helper?: string; part?: string } = {}) => ({
  'package.json': '{ "name": "prov-test", "private": true, "type": "module" }',
  'mood.ts': o.helper ?? `export const mood = '${o.emotion ?? 'joy'}'\n`,
  'badge.png': PNG_RED,
  'parts.ts': o.part ?? `import { definePart, figureAdapterWith } from '${FIG}'
import tex from './badge.png'
export const badge = definePart('badge', c => { const t = new c.three.TextureLoader().load(tex); const m = new c.three.Mesh(new c.three.PlaneGeometry(0.05, 0.05), new c.three.MeshBasicMaterial({ map: t })); m.position.z = 0.2; c.anchors.chest.add(m) })
export default figureAdapterWith([badge])
`,
  'scene.ts': `import { shot, performance, character, framing } from '${SRC}'
import { mood } from './mood.ts'
const N = ${o.frames ?? 24}
export default shot({ name: 'prov', fps: 24, frames: N, size: [96, 160], seed: 1,
  cast: { lead: character({ id: 'ana', skin: '${o.skin ?? '#e0a36f'}', parts: [{ kind: 'badge', attach: 'chest' }] }) },
  performance: performance('lead', [['express', 0, N, { emotion: mood }], ['walkTo', 0, N, { target: 'spot' }]], { frames: N, world: { spot: [${o.target ?? 0.3}, 0, 0] } }),
  camera: framing({ role: 'lead', size: 'full', azimuth: ${o.azimuth ?? 0} }), stage: { kind: 'studio' }, adapters: ['./parts.ts'] })
`,
})
const write = (dir: string, f: Record<string, string | Buffer>) => { fs.mkdirSync(dir, { recursive: true }); for (const [k, v] of Object.entries(f)) fs.writeFileSync(path.join(dir, k), v) }
const current = async (dir = proj, size?: string): Promise<Provenance> => computeProvenance(await build({ shot: path.join(dir, 'scene.ts'), size }))

let rec: Provenance | null = null, mp4 = '', skip: string | false = !hasBinary(FFMPEG) && 'ffmpeg not installed'
test.before(async () => {
  if (skip) return
  write(proj, files())
  try { const r = await video({ shot: path.join(proj, 'scene.ts') }); mp4 = r.out; rec = loadProvenance(mp4) }
  catch (e) { const m = (e as Error).message; if (/Chromium|Executable|playwright/i.test(m)) skip = `browser not available: ${m.split('\n')[0]}`; else throw e }
})
const codes = (p: ReturnType<typeof compareProvenance>, sev = 'error') => p.filter(x => x.severity === sev).map(x => x.code).sort()
const mutate = (name: string, f: Parameters<typeof files>[0], expect: string[], extra?: (p: ReturnType<typeof compareProvenance>) => void) =>
  test(name, async t => {
    if (skip) return t.skip(skip)
    const dir = path.join(work, name.replace(/\W+/g, '-'))
    write(dir, files(f))
    const p = compareProvenance(rec!, await current(dir), mp4)
    for (const c of expect) assert.ok(codes(p).includes(c), `${name}: expected ${c}, got ${JSON.stringify(p.map(x => `${x.severity}:${x.code}`))}`)
    extra?.(p)
  })

test('render writes a provenance record with the artifact hash, no absolute paths and no timestamps', async t => {
  if (skip) return t.skip(skip)
  assert.ok(rec, 'provenance.json written next to the MP4')
  const txt = fs.readFileSync(mp4.replace(/\.mp4$/, '.provenance.json'), 'utf8')
  assert.ok(!txt.includes(work) && !txt.includes(os.homedir()), 'no machine paths')
  assert.ok(!/20\d\d-\d\d-\d\dT/.test(txt), 'no timestamps')
  assert.equal(rec!.artifact!.sha256.length, 64)
  assert.deepEqual(Object.keys(rec!.assets), ['badge.png'])
  assert.deepEqual(Object.keys(rec!.modules), ['mood.ts'])
  assert.deepEqual(Object.keys(rec!.render), ['parts.ts'])
})
test('unchanged source → no problems', async t => {
  if (skip) return t.skip(skip)
  assert.deepEqual(compareProvenance(rec!, await current(), mp4), [])
})
test('same project in another directory, CRLF line endings → no problems (no path or newline sensitivity)', async t => {
  if (skip) return t.skip(skip)
  const dir = path.join(work, 'moved', 'deeper')
  const f = files(); for (const k of ['scene.ts', 'mood.ts', 'parts.ts']) f[k as 'scene.ts'] = String(f[k as 'scene.ts']).replace(/\n/g, '\r\n')
  write(dir, f)
  assert.deepEqual(compareProvenance(rec!, await current(dir), mp4), [])
})
mutate('changed expression', { emotion: 'angry' }, ['STALE_RENDER', 'DEPENDENCY_CHANGED'])
mutate('changed motion', { target: 0.6 }, ['STALE_RENDER', 'SOURCE_CHANGED'])
mutate('changed camera', { azimuth: 30 }, ['STALE_RENDER', 'SOURCE_CHANGED'])
mutate('changed duration', { frames: 30 }, ['STALE_RENDER', 'CONFIG_CHANGED'])
mutate('changed character recipe', { skin: '#8d5524' }, ['STALE_RENDER'], p => assert.ok(p.some(x => x.code === 'STALE_RENDER' && /character recipes/.test(x.detail))))
mutate('changed imported module', { helper: "export const mood = 'sad'\n" }, ['STALE_RENDER', 'DEPENDENCY_CHANGED'])
mutate('changed render module (custom part code)', { part: String(files()['parts.ts']).replace('0.05, 0.05', '0.08, 0.08') }, ['STALE_RENDER', 'DEPENDENCY_CHANGED'])
mutate('comment-only edit of an imported module is info, not stale', { helper: "// tweak\nexport const mood = 'joy'\n" }, [], p => {
  assert.deepEqual(codes(p), [], JSON.stringify(p))
  assert.ok(p.some(x => x.code === 'DEPENDENCY_CHANGED' && x.severity === 'info'))
})
test('changed asset (texture used by a part) → ASSET_CHANGED + STALE_RENDER', async t => {
  if (skip) return t.skip(skip)
  const dir = path.join(work, 'asset'); write(dir, { ...files(), 'badge.png': PNG_BLUE })
  const c = codes(compareProvenance(rec!, await current(dir), mp4))
  assert.ok(c.includes('ASSET_CHANGED') && c.includes('STALE_RENDER'), c.join(','))
})
test('different render size → CONFIG_CHANGED', async t => {
  if (skip) return t.skip(skip)
  assert.ok(codes(compareProvenance(rec!, await current(proj, '120x200'), mp4)).includes('CONFIG_CHANGED'))
})
test('MP4 replaced after rendering → ARTIFACT_MISMATCH', async t => {
  if (skip) return t.skip(skip)
  const copy = path.join(work, 'tampered.mp4'); fs.copyFileSync(mp4, copy); fs.appendFileSync(copy, Buffer.from([0]))
  assert.ok(codes(compareProvenance(rec!, await current(), copy)).includes('ARTIFACT_MISMATCH'))
})
test('CLI: the reviewer case (render 24 frames joy, change to 30 frames angry) fails verify full; unchanged passes', async t => {
  if (skip) return t.skip(skip)
  const log = console.log; const lines: string[] = []; console.log = (...a: unknown[]) => { lines.push(a.join(' ')) }
  try {
    assert.equal(await main(['verify', 'full', path.join(proj, 'scene.ts'), mp4]), 0, lines.join('\n'))
    const dir = path.join(work, 'cli-stale'); write(dir, files({ frames: 30, emotion: 'angry' }))
    // Same MP4 + provenance, new source: copy them next to nothing else; verify looks up provenance by the MP4 path.
    lines.length = 0
    assert.equal(await main(['verify', 'full', path.join(dir, 'scene.ts'), mp4]), 1)
    const txt = lines.join('\n')
    for (const c of ['STALE_RENDER', 'FRAME_COUNT', 'CONFIG_CHANGED']) assert.ok(txt.includes(c), `${c} in\n${txt}`)
  } finally { console.log = log }
})
test('CLI: an MP4 without provenance fails verify full (PROVENANCE_MISSING)', async t => {
  if (skip) return t.skip(skip)
  const dir = path.join(work, 'noprov'); fs.mkdirSync(dir, { recursive: true })
  const copy = path.join(dir, 'prov-96x160.mp4'); fs.copyFileSync(mp4, copy)
  const log = console.log; const lines: string[] = []; console.log = (...a: unknown[]) => { lines.push(a.join(' ')) }
  try { assert.equal(await main(['verify', 'full', path.join(proj, 'scene.ts'), copy, '--fresh', 'false']), 1); assert.ok(lines.join('\n').includes('PROVENANCE_MISSING')) }
  finally { console.log = log }
})
