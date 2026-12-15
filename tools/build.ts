// Bundle a shot into a self-contained page (out/<name>/index.html + app.js). Offline: no network at runtime.
// Usage: node tools/build.ts --shot examples/cup-scene.ts [--cast lead=stickman] [--size 1920x1080]
//        [--camera shop|fixed|orbit:90:8|closeup] [--disable grandpa] [--out out/page]
import path from 'node:path'
import fs from 'node:fs'
import { pathToFileURL, fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'
import { parseArgs } from './args.ts'
import { CATALOG, byName } from '../src/actors/catalog.ts'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export type BuildOptions = { shot: string; cast?: string; size?: string; camera?: string; disable?: string; out?: string; frames?: string; stage?: string; style?: string }

export async function build(o: BuildOptions): Promise<{ dir: string; html: string; name: string; size: [number, number]; frames: number; fps: number; castIds: string[] }> {
  const shotPath = path.resolve(o.shot)
  const base = (await import(pathToFileURL(shotPath).href)).default
  const overrides: Record<string, string> = {}
  for (const kv of (o.cast ?? '').split(',').filter(Boolean)) { const [role, name] = kv.split('='); if (!byName(name)) throw new Error(`Unknown actor "${name}". Known: ${Object.values(CATALOG).map(c => c.name).join(', ')}`); overrides[role] = name }
  const castIds = Object.entries(base.cast as Record<string, { id: string }>).map(([role, r]) => (overrides[role] ? byName(overrides[role])![0] : r.id))
  const size: [number, number] = o.size ? (o.size.split('x').map(Number) as [number, number]) : base.size
  const name = o.out ? path.basename(o.out) : `${base.name ?? path.basename(shotPath, '.ts')}${o.cast ? '-' + Object.values(overrides).join('-') : ''}${o.stage ? '-' + o.stage : ''}${o.style ? '-styled' : ''}${o.disable ? '-no-' + o.disable : ''}-${size[0]}x${size[1]}`
  const dir = path.resolve(o.out ?? path.join(ROOT, 'out', 'pages', name))
  fs.mkdirSync(dir, { recursive: true })
  const imp = (p: string) => JSON.stringify(path.resolve(ROOT, p))
  const adapterImports = [...new Set(castIds.map(id => CATALOG[id]?.adapter).filter(Boolean))].map(p => `import ${imp(p!)}`)
  const extra = ((base.modules ?? []) as string[]).map(p => `import ${imp(p)}`)
  const recipeImports = Object.entries(overrides).map(([role, n]) => { const [, c] = byName(n)!; return `import { ${c.factory} as __r_${role} } from ${imp(c.recipe)}` })
  const castExpr = `{ ...base.cast${Object.keys(overrides).map(role => `, ${JSON.stringify(role)}: __r_${role}()`).join('')} }`
  const cam = o.camera ?? ''
  const camExpr = !cam ? 'base.camera' : cam === 'fixed' ? 'S.fixedCamera()' : cam === 'shop' ? 'S.shopCamera()' : cam === 'closeup' ? 'S.shopCamera({ closeUps: [{ from: 150, to: 200 }] })'
    : cam.startsWith('orbit') ? `S.orbitCamera({ azimuth: ${Number(cam.split(':')[1] ?? 0)}, elevation: ${Number(cam.split(':')[2] ?? 8)}${cam.split(':')[3] ? `, distance: ${Number(cam.split(':')[3])}, lookAt: ${Number(cam.split(':')[4] ?? 0.5)}` : ''} })` : 'base.camera'
  const entry = [
    `import base from ${JSON.stringify(shotPath)}`,
    `import * as S from ${imp('src/shot.ts')}`,
    `import { boot } from ${imp('src/render/boot.ts')}`,
    ...adapterImports, ...extra, ...recipeImports,
    `const cast0 = ${castExpr}`,
    `const style = ${o.style ? o.style : '{}'}`,
    `const cast = Object.fromEntries(Object.entries(cast0).map(([k, r]) => [k, { ...r, style: { ...r.style, ...style } }]))`,
    `const s = S.shot({ ...base, cast, size: ${JSON.stringify(size)}, camera: ${camExpr}${o.stage === 'studio' ? ", stage: { kind: 'studio', post: null, shelf: false, tableUnder: ['cup'] }" : ''} })`,
    `boot(s)`,
  ].join('\n')
  const disabled = (o.disable ?? '').split(',').filter(Boolean)
  const plugin: esbuild.Plugin = {
    name: 'disable-adapters',
    setup(b) {
      for (const n of disabled) {
        const c = byName(n)?.[1]; if (!c) throw new Error(`--disable: unknown actor ${n}`)
        // Every module of that actor (recipe and adapter) becomes a module that throws when loaded.
        const dirAbs = path.dirname(path.resolve(ROOT, c.adapter))
        b.onLoad({ filter: new RegExp(dirAbs.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '/.*\\.ts$') }, () => ({ contents: `throw new Error(${JSON.stringify(`actor ${n} disabled for this build`)})`, loader: 'js' }))
      }
    },
  }
  const result = await esbuild.build({
    stdin: { contents: entry, resolveDir: ROOT, sourcefile: 'entry.ts', loader: 'ts' },
    bundle: true, format: 'iife', target: 'es2022', outfile: path.join(dir, 'app.js'), write: true, minify: false, sourcemap: false, logLevel: 'silent', plugins: [plugin], metafile: true,
  })
  const inputs = Object.keys(result.metafile!.inputs)
  fs.writeFileSync(path.join(dir, 'inputs.json'), JSON.stringify(inputs, null, 1))
  const html = `<!doctype html><html><head><meta charset=utf-8><title>${name}</title>
<style>html,body{margin:0;background:#2a2320;height:100%}canvas{display:block;margin:0 auto;max-width:100vw;max-height:100vh;object-fit:contain;width:auto;height:100vh}</style></head>
<body><canvas id=c width=${size[0]} height=${size[1]}></canvas><script src="./app.js"></script></body></html>`
  fs.writeFileSync(path.join(dir, 'index.html'), html)
  return { dir, html: path.join(dir, 'index.html'), name, size, frames: base.frames, fps: base.fps / (base.fpsDen ?? 1), castIds }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { opt } = parseArgs(process.argv.slice(2))
  build({ shot: opt.shot ?? 'examples/cup-scene.ts', ...opt }).then(r => console.log(JSON.stringify(r, null, 2)), e => { console.error(e.message); process.exit(1) })
}
