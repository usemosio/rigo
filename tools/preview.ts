import { parseArgs } from '../src/cli/args.ts'
import { preview } from '../src/cli/preview.ts'
const { opt } = parseArgs(process.argv.slice(2))
await preview({ shot: opt.shot ?? 'examples/cup-scene.ts', ...opt })
