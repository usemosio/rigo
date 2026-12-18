// The V5.3 comparative benchmark: renders the four foundation scenes (examples/foundations/*.scene.ts) with the
// same stage, light and camera, then builds one 2×2 comparison MP4, a contact sheet of the script's beats and a
// four-view sheet. Run: node tools/foundations-bench.ts [--out dir] [--skip-render]
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const FOUNDATIONS = ['stylized', 'cartoon', 'stickman', 'blocky'] as const
const BEATS: [string, number][] = [['idle', 15], ['walk', 70], ['stop', 115], ['look', 125], ['wave', 145], ['react', 180], ['speak', 220], ['object', 300], ['object', 330], ['turn', 378], ['walk away', 410]]
const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const oi = process.argv.indexOf('--out')
const out = resolve(oi > 0 ? process.argv[oi + 1] : join(root, 'out', 'foundations'))
const font = ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf'].find(existsSync)
mkdirSync(out, { recursive: true })
const cli = (args: string[]) => execFileSync(process.execPath, [join(root, 'src/cli/main.ts'), ...args], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, RIGO_OUT: out }, cwd: root }).toString()
const ff = (args: string[]) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' })
const label = (t: string) => font ? `drawtext=fontfile=${font}:text='${t}':x=16:y=14:fontsize=26:fontcolor=0x2a2520:box=1:boxcolor=0xffffffb0:boxborderw=8` : 'null'

if (!process.argv.includes('--skip-render')) for (const f of FOUNDATIONS) cli(['render', `examples/foundations/${f}.scene.ts`, '--out', join(out, `${f}.mp4`)])
// Comparison video: 2×2 grid, each tile labelled with its foundation.
const inputs = FOUNDATIONS.flatMap(f => ['-i', join(out, `${f}.mp4`)])
const tiles = FOUNDATIONS.map((f, i) => `[${i}:v]${label(f)}[v${i}]`).join(';')
ff([...inputs, '-filter_complex', `${tiles};[v0][v1][v2][v3]xstack=inputs=4:layout=0_0|w0_0|0_h0|w0_h0[g]`, '-map', '[g]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', join(out, 'foundations-comparison.mp4')])
// Contact sheet: one row per foundation, one column per beat.
for (const f of FOUNDATIONS) cli(['still', `examples/foundations/${f}.scene.ts`, '--frames', BEATS.map(([, n]) => n).join(',')])
const stills = (f: string, prefix: string, frames: number[], size: string) => frames.map(n => join(out, 'stills', `${prefix}-${f}-${size}-f${String(n).padStart(3, '0')}.png`))
const sheet = (rows: string[][], cols: number, w: number, h: number, file: string, labels: string[]) => {
  const all = rows.flat()
  const scale = all.map((_, i) => `[${i}:v]scale=${w}:${h}${i % cols === 0 ? ',' + label(labels[Math.floor(i / cols)]) : ''}[s${i}]`).join(';')
  const layout = all.map((_, i) => `${(i % cols) * w}_${Math.floor(i / cols) * h}`).join('|')
  ff([...all.flatMap(p => ['-i', p]), '-filter_complex', `${scale};${all.map((_, i) => `[s${i}]`).join('')}xstack=inputs=${all.length}:layout=${layout}`, '-frames:v', '1', file])
}
sheet(FOUNDATIONS.map(f => stills(f, 'foundation', BEATS.map(([, n]) => n), '640x640')), BEATS.length, 240, 240, join(out, 'foundations-contact-sheet.png'), [...FOUNDATIONS])
for (const f of FOUNDATIONS) cli(['still', `examples/foundations/${f}.views.scene.ts`, '--frames', '0,30,60,90'])
sheet(FOUNDATIONS.map(f => stills(f, 'views', [0, 30, 60, 90], '480x640')), 4, 240, 320, join(out, 'foundations-views.png'), [...FOUNDATIONS])
console.log(JSON.stringify({ out, video: 'foundations-comparison.mp4', sheet: 'foundations-contact-sheet.png', views: 'foundations-views.png', beats: BEATS.map(([b]) => b) }, null, 2))
