// Build a self-contained page for a shot file: out/pages/<name>/index.html + app.js (offline, no network at runtime).
// The shot is also loaded in Node (bundled with esbuild) to read its cast, size and adapter modules.
import path from 'node:path'
import fs from 'node:fs'
import crypto from 'node:crypto'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import type * as Esbuild from 'esbuild'
import { CATALOG, RENDERERS, byName } from '../actors/catalog.ts'
import { EXT, SRC_DIR, outDir, rigoModule, selfSource } from './paths.ts'
import type { Shot } from '../shot.ts'
import { isScene, type Scene } from '../scene/index.ts'
import { makeVariant } from './variant.ts'

export type BuildOptions = {
  shot: string; cast?: string; size?: string; camera?: string; disable?: string; out?: string
  stage?: string; style?: string; minify?: string
}
export type BuiltPage = { dir: string; html: string; name: string; size: [number, number]; frames: number; fps: number; castIds: string[]
  /** Exactly one of shot / scene: the file's default export. */
  shot?: Shot; scene?: Scene; shotModule: string
  /** Absolute paths of every file bundled into the page (shot, its imports, adapters, framework, packages, assets). */
  pageInputs: string[]
  /** Absolute paths of the files evaluated in Node to produce the shot (shot module and its local imports). */
  shotInputs: string[]
  /** Render options that select this variant (part of the render configuration). */
  variant: { cast: Record<string, string>; size: [number, number]; camera?: string; stage?: string; style?: unknown; disable?: string }
  adapterModules: string[] }
export { makeVariant }

/** Assets imported by shots, parts and sets are inlined (and fingerprinted in the render provenance). */
export const ASSET_LOADERS: Record<string, Esbuild.Loader> = Object.fromEntries(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.svg', '.glb', '.gltf', '.bin', '.ktx2', '.hdr', '.ttf', '.otf', '.woff', '.woff2', '.wav', '.mp3', '.ogg'].map(e => [e, 'dataurl' as const]))

function loadEsbuild(): typeof Esbuild {
  for (const b of [path.join(process.cwd(), 'package.json'), import.meta.url]) { try { return createRequire(b)('esbuild') } catch { /* next */ } }
  throw new Error('Building pages needs esbuild. Install it in your project:\n  npm install --save-dev esbuild')
}
const actorAdapter = (name: string) => path.join(SRC_DIR, 'actors', name, `three${EXT}`)

/** Repository mode: resolve `@usemosio/rigo` imports to TypeScript sources (see selfSource). */
const selfPlugin: Esbuild.Plugin = { name: 'rigo-self-source', setup(b) { b.onResolve({ filter: /^@usemosio\/rigo(\/.*)?$/ }, a => { const p = selfSource(a.path); return p ? { path: p } : undefined }) } }

/** Load a shot file in Node: bundle it (bare imports stay external), import it, return the default export. */
export async function loadShot(shotFile: string): Promise<{ shot?: Shot; scene?: Scene; module: string; inputs: string[] }> {
  const esbuild = loadEsbuild()
  const abs = path.resolve(shotFile)
  if (!fs.existsSync(abs)) throw new Error(`Shot file not found: ${abs}`)
  const cache = outDir('.cache'); fs.mkdirSync(cache, { recursive: true })
  const outfile = path.join(cache, `shot-${crypto.createHash('sha1').update(abs).digest('hex').slice(0, 10)}.mjs`)
  const r = await esbuild.build({ entryPoints: [abs], bundle: true, platform: 'node', format: 'esm', target: 'node18', outfile, packages: 'external', logLevel: 'silent', loader: { ...ASSET_LOADERS, '.json': 'json' }, metafile: true, absWorkingDir: process.cwd(), plugins: [selfPlugin] })
  const inputs = Object.keys(r.metafile!.inputs).map(p => path.resolve(process.cwd(), p.replace(/^[a-z-]+:/, '')))
  const mod = await import(pathToFileURL(outfile).href + `?t=${Date.now()}`)
  if (isScene(mod.default)) return { scene: mod.default, module: abs, inputs }
  const shot = mod.default as Shot
  if (!shot || typeof shot !== 'object' || !shot.cast) throw new Error(`${shotFile} must "export default shot({...})" or "export default scene({...})"`)
  return { shot, module: abs, inputs }
}

export async function build(o: BuildOptions): Promise<BuiltPage> {
  const esbuild = loadEsbuild()
  const shotPath = path.resolve(o.shot)
  const loaded = await loadShot(shotPath)
  if (loaded.scene) return buildScene(o, shotPath, loaded.scene, loaded.inputs)
  const base = loaded.shot!, shotInputs = loaded.inputs
  const overrides: Record<string, string> = {}
  for (const kv of (o.cast ?? '').split(',').filter(Boolean)) {
    const [role, name] = kv.split('=')
    if (!byName(name)) throw new Error(`Unknown built-in actor "${name}". Known: ${Object.values(CATALOG).map(c => c.name).join(', ')}`)
    overrides[role] = name
  }
  const castIds = Object.entries(base.cast).map(([role, r]) => (overrides[role] ? byName(overrides[role])![0] : r.id))
  const size: [number, number] = o.size ? (o.size.split('x').map(Number) as [number, number]) : [base.size[0], base.size[1]]
  const name = o.out ? path.basename(o.out) : `${base.name ?? path.basename(shotPath).replace(/\.[^.]+$/, '')}${o.cast ? '-' + Object.values(overrides).join('-') : ''}${o.stage ? '-' + o.stage : ''}${o.style ? '-styled' : ''}${o.disable ? '-no-' + o.disable : ''}-${size[0]}x${size[1]}`
  const dir = path.resolve(o.out ?? outDir('pages', name))
  fs.mkdirSync(dir, { recursive: true })
  const q = (p: string) => JSON.stringify(p)
  // Adapters are imported as module namespaces and handed to boot() explicitly: nothing relies on module
  // side effects, so tree shaking cannot drop an adapter that the cast needs.
  // Author-supplied adapter modules first, so they win over built-ins for the same recipe id.
  const adapterModules = [...new Set([
    ...(base.adapters ?? []).map(p => path.resolve(path.dirname(shotPath), p)),
    ...(base.modules ?? []).map(p => path.resolve(p)),
    ...castIds.map(id => CATALOG[id]?.name).filter((x): x is string => !!x).map(actorAdapter),
    ...castIds.map(id => RENDERERS[id]).filter((x): x is string => !!x).map(rigoModule),
  ])]
  const variant = { cast: overrides, size, camera: o.camera, stage: o.stage, style: o.style ? JSON.parse(o.style) : undefined }
  const entry = [
    `import base from ${q(shotPath)}`,
    `import { makeVariant } from ${q(rigoModule('cli/variant'))}`,
    `import { boot, collectExtras } from ${q(rigoModule('render/index'))}`,
    ...adapterModules.map((p, i) => `import * as __A${i} from ${q(p)}`),
    `boot(makeVariant(base, ${JSON.stringify(variant)}), collectExtras([${adapterModules.map((_, i) => `__A${i}`).join(', ')}]))`,
  ].join('\n')
  const disabled = (o.disable ?? '').split(',').filter(Boolean)
  const plugin: Esbuild.Plugin = {
    name: 'rigo-disable-actors',
    setup(b) {
      for (const n of disabled) {
        if (!byName(n)) throw new Error(`--disable: unknown actor ${n}`)
        const dirAbs = path.join(SRC_DIR, 'actors', n)
        const esc = dirAbs.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
        b.onLoad({ filter: new RegExp(`${esc}[\\\\/].*\\.(ts|js)$`) }, () => ({ contents: `throw new Error(${q(`actor ${n} disabled for this build`)})`, loader: 'js' }))
      }
    },
  }
  const result = await esbuild.build({
    stdin: { contents: entry, resolveDir: path.dirname(shotPath), sourcefile: 'rigo-entry.ts', loader: 'ts' },
    bundle: true, format: 'iife', target: 'es2022', outfile: path.join(dir, 'app.js'), write: true,
    minify: o.minify === 'true', treeShaking: true, sourcemap: false, logLevel: 'silent', plugins: [selfPlugin, plugin], metafile: true, absWorkingDir: process.cwd(),
    loader: { ...ASSET_LOADERS, '.json': 'json' },
  })
  fs.writeFileSync(path.join(dir, 'inputs.json'), JSON.stringify(Object.keys(result.metafile!.inputs), null, 1))
  const html = `<!doctype html><html><head><meta charset=utf-8><title>${name}</title>
<style>html,body{margin:0;background:#2a2320;height:100%}canvas{display:block;margin:0 auto;max-width:100vw;max-height:100vh;object-fit:contain;width:auto;height:100vh}</style></head>
<body><canvas id=c width=${size[0]} height=${size[1]}></canvas><script src="./app.js"></script></body></html>`
  fs.writeFileSync(path.join(dir, 'index.html'), html)
  const shot = makeVariant(base, variant)
  const pageInputs = Object.keys(result.metafile!.inputs).filter(p => !p.startsWith('<stdin>')).map(p => path.resolve(process.cwd(), p.replace(/^[a-z-]+:/, '')))
  return { dir, html: path.join(dir, 'index.html'), name, size, frames: shot.frames, fps: shot.fps / (shot.fpsDen ?? 1), castIds, shot, shotModule: shotPath,
    pageInputs, shotInputs, variant: { ...variant, disable: o.disable }, adapterModules }
}

/** A scene file (export default scene({...})): the page boots the scene player; no adapters or actor swaps. */
async function buildScene(o: BuildOptions, shotPath: string, sc: Scene, shotInputs: string[]): Promise<BuiltPage> {
  for (const k of ['cast', 'camera', 'stage', 'style', 'disable'] as const) if (o[k]) throw new Error(`--${k} applies to shot files; ${path.basename(shotPath)} is a scene (edit the scene instead)`)
  const esbuild = loadEsbuild()
  const size: [number, number] = o.size ? (o.size.split('x').map(Number) as [number, number]) : [sc.size[0], sc.size[1]]
  const name = o.out ? path.basename(o.out) : `${sc.name ?? path.basename(shotPath).replace(/\.[^.]+$/, '')}-${size[0]}x${size[1]}`
  const dir = path.resolve(o.out ?? outDir('pages', name))
  fs.mkdirSync(dir, { recursive: true })
  const q = (p: string) => JSON.stringify(p)
  const entry = [`import base from ${q(shotPath)}`, `import { bootScene } from ${q(rigoModule('player/boot'))}`, `bootScene(base, { size: ${JSON.stringify(size)} })`].join('\n')
  const result = await esbuild.build({
    stdin: { contents: entry, resolveDir: path.dirname(shotPath), sourcefile: 'rigo-entry.ts', loader: 'ts' },
    bundle: true, format: 'iife', target: 'es2022', outfile: path.join(dir, 'app.js'), write: true,
    minify: o.minify === 'true', treeShaking: true, sourcemap: false, logLevel: 'silent', plugins: [selfPlugin], metafile: true, absWorkingDir: process.cwd(),
    loader: { ...ASSET_LOADERS, '.json': 'json' },
  })
  fs.writeFileSync(path.join(dir, 'inputs.json'), JSON.stringify(Object.keys(result.metafile!.inputs), null, 1))
  const html = `<!doctype html><html><head><meta charset=utf-8><title>${name}</title>
<style>html,body{margin:0;background:#2a2320;height:100%}canvas{display:block;margin:0 auto;max-width:100vw;max-height:100vh;object-fit:contain;width:auto;height:100vh}</style></head>
<body><canvas id=c width=${size[0]} height=${size[1]}></canvas><script src="./app.js"></script></body></html>`
  fs.writeFileSync(path.join(dir, 'index.html'), html)
  const pageInputs = Object.keys(result.metafile!.inputs).filter(p => !p.startsWith('<stdin>')).map(p => path.resolve(process.cwd(), p.replace(/^[a-z-]+:/, '')))
  return { dir, html: path.join(dir, 'index.html'), name, size, frames: sc.frames, fps: sc.fps, castIds: ['rigo.player/articulated'], scene: sc, shotModule: shotPath,
    pageInputs, shotInputs, variant: { cast: {}, size }, adapterModules: [] }
}
