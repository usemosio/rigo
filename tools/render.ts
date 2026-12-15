// Repository helper: `node tools/render.ts still|video --shot <file> ...` (same code as the `rigo` CLI).
import { pathToFileURL } from 'node:url'
import { parseArgs } from '../src/cli/args.ts'
import { still, video } from '../src/cli/render.ts'
export { still, video }
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { pos, opt } = parseArgs(process.argv.slice(2))
  const base = { shot: opt.shot ?? 'examples/cup-scene.ts', ...opt }
  ;(pos[0] === 'video' ? video(base) : still(base)).then(r => console.log(JSON.stringify(r, (k, v) => (k === 'infos' ? undefined : v), 2)), e => { console.error(e.stack ?? e); process.exit(1) })
}
