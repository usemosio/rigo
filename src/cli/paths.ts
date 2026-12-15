// Locations of Rigo's own modules, valid both in the repository (src/*.ts) and in the installed package (dist/src/*.js).
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
export const EXT = import.meta.url.endsWith('.ts') ? '.ts' : '.js'
/** `src/` in the repository, `dist/src/` in the package. */
export const SRC_DIR = path.resolve(here, '..')
export const PKG_ROOT = EXT === '.ts' ? path.resolve(SRC_DIR, '..') : path.resolve(SRC_DIR, '..', '..')
export const rigoModule = (rel: string) => path.join(SRC_DIR, rel + EXT)
/** Where outputs go: `out/` under the current working directory unless overridden. */
export const outDir = (...p: string[]) => path.resolve(process.env.RIGO_OUT ?? path.join(process.cwd(), 'out'), ...p)

/**
 * In the repository (running from TypeScript sources), map `@usemosio/rigo[/sub]` imports to the `source` entries of
 * the package's exports, so examples written against the public API run without a build. Installed packages resolve
 * normally (to dist/) and this returns undefined.
 */
let exportsMap: Record<string, unknown> | null = null
export function selfSource(spec: string): string | undefined {
  if (EXT !== '.ts') return undefined
  if (!exportsMap) { try { exportsMap = JSON.parse(fs.readFileSync(path.join(PKG_ROOT, 'package.json'), 'utf8')) } catch { exportsMap = {} } }
  const pj = exportsMap as { name?: string; exports?: Record<string, { source?: string }> }
  if (!pj.name || !(spec === pj.name || spec.startsWith(pj.name + '/'))) return undefined
  const key = '.' + spec.slice(pj.name.length)
  const src = pj.exports?.[key]?.source
  return src ? path.join(PKG_ROOT, src) : undefined
}
