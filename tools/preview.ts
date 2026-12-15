// Local preview server: builds the shot page and serves it with controls (?ui=1). Offline, localhost only.
// Usage: node tools/preview.ts [--shot examples/cup-scene.ts] [--cast lead=stickman] [--port 5173]
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { build } from './build.ts'
import { parseArgs } from './args.ts'

const { opt } = parseArgs(process.argv.slice(2))
const b = await build({ shot: opt.shot ?? 'examples/cup-scene.ts', cast: opt.cast, size: opt.size ?? '540x960', camera: opt.camera })
const port = Number(opt.port ?? 5173)
http.createServer((req, res) => {
  const u = new URL(req.url ?? '/', 'http://x')
  const f = path.join(b.dir, u.pathname === '/' ? 'index.html' : path.normalize(u.pathname).replace(/^(\.\.[/\\])+/, ''))
  if (!f.startsWith(b.dir) || !fs.existsSync(f)) { res.writeHead(404).end(); return }
  res.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }).end(fs.readFileSync(f))
}).listen(port, '127.0.0.1', () => console.log(`Preview: http://127.0.0.1:${port}/?ui=1   (frame N: ?ui=1&frame=N)`))
