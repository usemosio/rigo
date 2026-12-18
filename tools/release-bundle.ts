// Portable release bundle: the installable tarball, the skill, the public docs, the consumer projects (sources only:
// no node_modules, outputs or generated audio), the rendered videos and the evidence, with reproduction steps.
// Usage: node tools/release-bundle.ts [outdir]   → <outdir>/rigo-release-<sha>.tar.gz
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { ROOT } from './build.ts'
const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim()
const out = path.resolve(process.argv[2] ?? 'out/release'), name = `rigo-rc-${sha}`, dir = path.join(out, name)
fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true })
execFileSync('npm', ['run', '-s', 'build:lib'], { cwd: ROOT, stdio: 'inherit' })
const tgz = execFileSync('npm', ['pack', '--silent', '--pack-destination', dir], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n').pop()!
const skip = (p: string) => /[\\/](node_modules|out|\.mosio)([\\/]|$)|shared[\\/]rigo-[\w-]+\.js$|assets[\\/]audio[\\/][^\\/]+\.wav$/.test(p)
const copy = (from: string, to: string) => { const src = path.join(ROOT, from); if (fs.existsSync(src)) fs.cpSync(src, path.join(dir, to), { recursive: true, filter: p => !skip(p) }) }
copy('skills/rigo', 'skill/rigo')
for (const f of ['README.md', 'CHANGELOG.md', 'CONTRIBUTING.md', 'SECURITY.md', 'THIRD_PARTY_NOTICES.md', 'docs/rc/AUDIT.md', 'docs/rc/BENCHMARK.md', 'docs/rc/RELEASE-CHECKLIST.md', 'docs/rc/LICENSE-RECOMMENDATION.md', 'docs/rc/REPORT.md', 'docs/API.md', 'docs/INSTALL.md', 'docs/SDK.md', 'docs/CHARACTER-SCHEMA.md', 'docs/LICENSING.md', 'docs/character.schema.json', 'docs/v54/PERFORMANCE.md', 'docs/v55/REPORT.md', 'docs/v55/CHECKLIST.md', 'docs/v55/PERFORMANCE.md']) copy(f, path.join('docs', f.replace(/^docs\//, '')))
copy('docs/v55/evidence', 'evidence/v55')
copy('docs/rc/evidence', 'evidence/rc')
copy('docs/media', 'media')
for (const p of ['examples/mosio/kopi-terakhir', 'examples/mosio/warung-kopi', 'examples/three/vanilla-kopi', 'examples/gallery']) copy(p, path.join('projects', path.basename(p)))
for (const f of ['examples/three/custom-character.ts', 'examples/acting/dialog.scene.ts', 'tools/vite-clean.ts', 'tools/vanilla-clean.ts']) copy(f, path.join('projects/singles', path.basename(f)))
fs.mkdirSync(path.join(dir, 'videos'), { recursive: true })
for (const v of ['kopi-terakhir.mp4', 'kopi-terakhir-v1.mp4', 'vanilla-kopi.mp4', 'kopi-siapa.mp4', 'gerak-tangan-overlap.mp4', 'dialog-ekspresi.mp4', 'fresh-agent-taman.mp4']) { const s = path.join(ROOT, 'out/v53', v); if (fs.existsSync(s)) fs.copyFileSync(s, path.join(dir, 'videos', v)) }
const flagship = path.join(ROOT, 'examples/mosio/kopi-terakhir/out/kopi-terakhir-rc.mp4'); if (fs.existsSync(flagship)) fs.copyFileSync(flagship, path.join(dir, 'videos', 'flagship-kopi-terakhir-720p.mp4'))
for (const v of ['raw-final.mp4', 'rigo-final.mp4']) { const s = path.join(ROOT, 'out/rc/bench', v); if (fs.existsSync(s)) fs.copyFileSync(s, path.join(dir, 'videos', `benchmark-${v}`)) }
fs.writeFileSync(path.join(dir, 'REPRODUCE.md'), `# Rigo release ${sha}

Contents:
- \`${tgz}\`: the npm package.
- \`skill/rigo\`: the agent skill.
- \`docs/\`: public documentation and the report.
- \`projects/\`: three consumer projects.
- \`videos/\`: the rendered videos.
- \`evidence/\`: contact sheets and JSON results.

## Vanilla Three.js (any machine with Node ≥ 22.18, ffmpeg and Playwright's Chromium)

1. Copy \`projects/vanilla-kopi\` and \`projects/kopi-terakhir/characters\` into a new folder.
2. Put \`projects/kopi-terakhir/src/story.ts\` at \`story/story.ts\` and \`characters/\` beside \`story/\`.
3. In that folder:

\`\`\`bash
npm install ../${tgz} three@0.187.0 esbuild@0.24.2
\`\`\`

\`\`\`bash
npx esbuild main.ts --bundle --format=iife --loader:.json=json --outfile=app.js
\`\`\`

4. Open a page with a 1280×720 \`<canvas>\` and \`app.js\`, then call \`window.app.renderAt(t)\` for each frame.
   In the repository, \`node tools/vanilla-clean.ts\` does all of this and encodes the MP4.

## Mosio (the Mosio CLI, MOSIO_HOME set)

1. Copy \`projects/kopi-terakhir\` and go into it.
2. Run these in order:

\`\`\`bash
npm install ../${tgz} esbuild@0.24.2
\`\`\`

\`\`\`bash
node build.mjs
\`\`\`

\`\`\`bash
node tools/audio.mjs
\`\`\`

\`\`\`bash
mosio check .
\`\`\`

\`\`\`bash
mosio render .
\`\`\`

Keep the project outside any folder that holds other Mosio projects: \`mosio check\` scans every \`mosio.json\` below
the folder.
`)
execFileSync('python3', ['-c', 'import shutil,sys; shutil.make_archive(sys.argv[1], "zip", sys.argv[2], sys.argv[3])', path.join(out, name), out, name])
console.log(path.join(out, `${name}.zip`), (fs.statSync(path.join(out, `${name}.zip`)).size / 1e6).toFixed(1), 'MB')
