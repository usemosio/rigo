// Bundles src/main.ts with the installed @usemosio/rigo into dist/rigo-scene.js and copies GSAP next to it.
import fs from 'node:fs'
import { build } from 'esbuild'
await build({ entryPoints: ['src/main.ts'], bundle: true, format: 'iife', target: 'es2022', outfile: 'dist/rigo-scene.js', loader: { '.json': 'json' }, logLevel: 'warning' })
fs.mkdirSync('dist', { recursive: true })
fs.copyFileSync('node_modules/gsap/dist/gsap.min.js', 'dist/gsap.min.js')
// A single-file interactive preview (host controls on): every script inlined.
const html = fs.readFileSync('composition.html', 'utf8')
  .replace('<script src="host/mosio-contract-host.js"></script>', () => `<script>${fs.readFileSync('host/mosio-contract-host.js', 'utf8')}</script>`)
  .replace('<script src="dist/gsap.min.js"></script>', () => `<script>${fs.readFileSync('dist/gsap.min.js', 'utf8')}</script>`)
  .replace('<script src="dist/rigo-scene.js"></script>', () => `<script>${fs.readFileSync('dist/rigo-scene.js', 'utf8').replace(/<\/script/g, '<\\/script')}</script>`)
  .replace('<html>', '<html><!-- open with ?ui (preview controls) -->')
fs.writeFileSync('dist/teh-pagi-preview.html', html.replace("new URLSearchParams(location.search).has('ui')", 'true'))
console.log('built dist/rigo-scene.js', (fs.statSync('dist/rigo-scene.js').size / 1e6).toFixed(2), 'MB')
