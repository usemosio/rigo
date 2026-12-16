// Builds the self-contained page from the BUILT package (dist/), the way an app that installed
// @usemosio/rigo would: package entries resolve through package.json "exports" (default condition).
// Usage: npm run build:lib && node examples/handling/pak-arif/build.ts [out.html]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, type Plugin } from 'esbuild'

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../../..')
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const fromDist: Plugin = {
  name: 'rigo-from-dist',
  setup(b) {
    b.onResolve({ filter: /^@usemosio\/rigo(\/.*)?$/ }, args => {
      const sub = '.' + args.path.slice('@usemosio/rigo'.length)
      const entry = pkg.exports[sub]?.default
      if (!entry) return { errors: [{ text: `@usemosio/rigo does not export "${sub}"` }] }
      const file = path.join(root, entry)
      if (!fs.existsSync(file)) return { errors: [{ text: `${entry} is missing: run npm run build:lib first` }] }
      return { path: file }
    })
  },
}
const out = path.resolve(process.argv[2] ?? path.join(here, 'out/Pak-Arif-Engine.html'))
// Optional: another example folder that has app.ts, view.html and assets/<audio>.wav (default: this one).
const dir = path.resolve(process.argv[3] ?? here), audioFile = process.argv[4] ?? 'dialog.wav'
const res = await build({ entryPoints: [path.join(dir, 'app.ts')], bundle: true, minify: true, write: false, platform: 'browser', format: 'iife', legalComments: 'inline', plugins: [fromDist], logLevel: 'warning' })
const audio = fs.readFileSync(path.join(dir, 'assets', audioFile)).toString('base64')
let html = fs.readFileSync(path.join(dir, 'view.html'), 'utf8').replace('/*app*/', () => res.outputFiles[0].text).replace('AUDIOFILE', audio)
const licences = [
  'three-procedural-locomotion v0.11.1 (c) 2026 Pablo Mesquida, MIT. Origin https://github.com/PabloMesquida/three-procedural-locomotion commit 03e7c430c670c887c2910800521d2879ece32617\n' + fs.readFileSync(path.join(root, 'src/adopted/locomotion/LICENSE'), 'utf8'),
  'Three.js r172, MIT\n' + fs.readFileSync(path.join(root, 'node_modules/three/LICENSE'), 'utf8'),
  'Demo voice: Piper id_ID-news_tts-medium (pitch lowered, processed with FFmpeg), dataset INDspeech_NEWS_TTS, ATR Japan, Sakti et al., https://github.com/s-sakti/data_indsp_news_tts , licence CC BY-NC-SA 4.0 (non-commercial). Do not ship this voice in a commercial product. Hand articulation inspired by https://github.com/apekshik/procedural-arm-rig (technique only, no code copied).',
]
html += '<!--\n' + licences.join('\n\n').replaceAll('--', '- -') + '\n-->'
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, html)
console.log('wrote', path.relative(process.cwd(), out), (html.length / 1e6).toFixed(2), 'MB')
