// Cross-platform library build: clean dist/, compile with tsc (ESM + .d.ts), mark the CLI executable.
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { ROOT } from './build.ts'
fs.rmSync(path.join(ROOT, 'dist'), { recursive: true, force: true })
const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc')
const r = spawnSync(process.execPath, [tsc, '-p', path.join(ROOT, 'tsconfig.build.json')], { stdio: 'inherit' })
if (r.status !== 0) process.exit(r.status ?? 1)
const bin = path.join(ROOT, 'dist/src/cli/main.js')
try { fs.chmodSync(bin, 0o755) } catch { /* Windows */ }
console.log('built', path.relative(ROOT, path.join(ROOT, 'dist')))
