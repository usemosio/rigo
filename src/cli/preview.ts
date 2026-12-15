// Local preview server (127.0.0.1 only): builds the page and serves it with controls (?ui=1).
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { build, type BuildOptions } from './build.ts'

export async function preview(o: BuildOptions & { port?: string }) {
  const b = await build({ ...o, size: o.size ?? '540x960' })
  const port = Number(o.port ?? 5173)
  const server = http.createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://x')
    const rel = u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname).replace(/^[/\\]+/, '')
    const f = path.resolve(b.dir, rel)
    if (!f.startsWith(b.dir + path.sep) || !fs.existsSync(f)) { res.writeHead(404).end(); return }
    res.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }).end(fs.readFileSync(f))
  })
  await new Promise<void>(r => server.listen(port, '127.0.0.1', r))
  console.log(`Preview: http://127.0.0.1:${port}/?ui=1   (open a frame: ?ui=1&frame=N)`)
  return server
}
