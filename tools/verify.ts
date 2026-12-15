// Repository release gate for the fixture benchmark.
//   node tools/verify.ts core    evaluator checks + fixture audit through the supplied fixtures/verify.mjs
//   node tools/verify.ts render  + the two cup-scene MP4s (media checks)
//   node tools/verify.ts full    + reference frames and expectation files (default)
// Exits non-zero on any problem, including missing artifacts.
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { ROOT } from './build.ts'
import { parseArgs } from '../src/cli/args.ts'

const { pos, opt } = parseArgs(process.argv.slice(2))
const mode = pos[0] ?? 'full'
if (!['core', 'render', 'full'].includes(mode)) { console.error('mode must be core | render | full'); process.exit(2) }
const videos = (opt.videos ?? 'out/video/cup-scene-1080x1920.mp4,out/video/cup-scene-1920x1080.mp4').split(',').map(v => path.resolve(ROOT, v))
let failed = false
const step = (name: string, cmd: string, args: string[]) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', cwd: ROOT })
  process.stdout.write(r.stdout); process.stderr.write(r.stderr)
  console.log(`${r.status === 0 ? 'PASS' : 'FAIL'} ${name}`); if (r.status !== 0) failed = true
}
step('fixture audit', process.execPath, [path.join(ROOT, 'tools/audit.ts')])
const audit = path.join(ROOT, 'out/audit.json')
step('fixtures/verify.mjs (audit)', process.execPath, [path.join(ROOT, 'fixtures/verify.mjs'), audit, ...(mode === 'core' ? [] : videos.filter(v => fs.existsSync(v)))])
step(`rigo verify ${mode}`, process.execPath, [path.join(ROOT, 'src/cli/main.ts'), 'verify', mode, 'examples/cup-scene.ts', ...(mode === 'core' ? [] : videos)])
process.exit(failed ? 1 : 0)
