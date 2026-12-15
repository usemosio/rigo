// Runs the supplied checks/verify.mjs on audit.json + portrait/landscape MP4, then compares
// raw captures with decoded MP4 frames at the inspect frames (lossy-aware PSNR).
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { ROOT } from './build.ts'
import { parseArgs } from './args.ts'

const { opt } = parseArgs(process.argv.slice(2))
const portrait = path.resolve(opt.portrait ?? path.join(ROOT, 'out/video/cup-scene-1080x1920.mp4'))
const landscape = path.resolve(opt.landscape ?? path.join(ROOT, 'out/video/cup-scene-1920x1080.mp4'))
const audit = path.join(ROOT, 'out/audit.json')
let r = spawnSync('node', [path.join(ROOT, 'tools/audit.ts')], { encoding: 'utf8' }); if (r.status !== 0) { console.error(r.stderr); process.exit(1) }
const vids = [portrait, landscape].filter(p => fs.existsSync(p))
r = spawnSync('node', [path.join(ROOT, 'fixtures/verify.mjs'), audit, ...vids], { encoding: 'utf8' })
process.stdout.write(r.stdout); process.stderr.write(r.stderr)
if (r.status !== 0) process.exit(r.status ?? 1)
for (const v of vids) {
  const rawDir = v.replace(/\.mp4$/, '-raw')
  if (!fs.existsSync(rawDir)) continue
  const rows: string[] = []
  for (const f of fs.readdirSync(rawDir).filter(x => x.startsWith('raw-f')).sort()) {
    const n = Number(f.slice(5, 8))
    const q = spawnSync('ffmpeg', ['-hide_banner', '-i', v, '-i', path.join(rawDir, f), '-filter_complex', `[0:v]select=eq(n\\,${n}),format=rgb24[a];[1:v]format=rgb24[b];[a][b]psnr`, '-frames:v', '1', '-f', 'null', '-'], { encoding: 'utf8' })
    const m = /average:([\d.inf]+)/.exec(q.stderr)
    rows.push(`${n}:${m ? m[1] : '?'}`)
  }
  console.log('decoded vs raw PSNR (dB)', path.basename(v), rows.join(' '))
}
