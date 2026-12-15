// Environment check for rendering. Core use (compile/sample) needs none of this.
import { createRequire } from 'node:module'
import path from 'node:path'
import { FFMPEG, FFPROBE, hasBinary } from './media.ts'

export async function doctor(): Promise<{ ok: boolean; lines: string[] }> {
  const lines: string[] = []; let ok = true
  const [maj, min] = process.versions.node.split('.').map(Number)
  const nodeOk = maj > 20 || (maj === 20 && min >= 19)
  lines.push(`${nodeOk ? 'ok ' : 'BAD'} node ${process.versions.node} (need >= 20.19; tested on 22 and 24; running .ts sources directly needs >= 22.18)`); ok &&= nodeOk
  const req = (m: string) => { for (const b of [path.join(process.cwd(), 'package.json'), import.meta.url]) { try { return createRequire(b).resolve(m) } catch { /* next */ } } return null }
  for (const [m, why] of [['three', 'rendering'], ['esbuild', 'preview/still/render'], ['playwright', 'still/render/verify references']] as const) {
    const r = req(m); lines.push(`${r ? 'ok ' : 'MISSING'} ${m} — needed for ${why}${r ? '' : ` (npm install --save-dev ${m})`}`); ok &&= !!r
  }
  if (req('playwright')) {
    try {
      const pw = createRequire(path.join(process.cwd(), 'package.json'))('playwright')
      const exe = process.env.RIGO_CHROMIUM || pw.chromium.executablePath()
      const fs = await import('node:fs')
      const has = !!exe && fs.existsSync(exe)
      lines.push(`${has ? 'ok ' : 'MISSING'} chromium ${exe || ''}${has ? '' : ' — run: npx playwright install chromium (or set RIGO_CHROMIUM)'}`); ok &&= has
    } catch (e) { lines.push(`MISSING chromium — ${(e as Error).message.split('\n')[0]}`); ok = false }
  }
  for (const [bin, name] of [[FFMPEG, 'ffmpeg'], [FFPROBE, 'ffprobe']] as const) { const v = hasBinary(bin); lines.push(`${v ? 'ok ' : 'MISSING'} ${name}${v ? ` (${v.slice(0, 60)})` : ' — install ffmpeg or set FFMPEG_PATH/FFPROBE_PATH'}`); ok &&= !!v }
  return { ok, lines }
}
