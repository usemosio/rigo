// Packs the library, installs the tarball into a clean folder with the consumer example, and runs
// validate + render for the original character and each agent edit. Nothing from the repo's src is used.
// Usage: node tools/consumer-run.ts <workdir>
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { ROOT } from './build.ts'
const work = path.resolve(process.argv[2] ?? 'out/consumer-run')
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const run = (cmd: string, args: string[], cwd: string) => { const t0 = Date.now(); const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 1 << 26, env: { ...process.env } }); console.log(`${r.status === 0 ? 'OK  ' : 'FAIL'} ${[cmd, ...args].join(' ').slice(0, 120)} (${Date.now() - t0} ms)`); if (r.status !== 0) console.log((r.stdout + r.stderr).slice(-2000)); return r }
fs.rmSync(work, { recursive: true, force: true }); fs.mkdirSync(work, { recursive: true })
run(npm, ['run', '-s', 'build:lib'], ROOT)
const pack = run(npm, ['pack', '--silent', '--pack-destination', work], ROOT)
const tgz = path.join(work, pack.stdout.trim().split('\n').pop()!)
const app = path.join(work, 'consumer')
fs.cpSync(path.join(ROOT, 'examples/handling/consumer-authoring'), app, { recursive: true })
run(npm, ['install', '--no-audit', '--no-fund', tgz, 'three@0.172.0', 'esbuild@0.24', 'playwright@1.63.0'], app)
// The consumer resolves @usemosio/rigo from node_modules (the packed build), never from the repo.
const resolved = spawnSync(process.execPath, ['-e', "console.log(require.resolve('@usemosio/rigo/package.json'))"], { cwd: app, encoding: 'utf8' }).stdout.trim()
console.log('resolves @usemosio/rigo to', path.relative(work, resolved))
const results: any = { tarball: path.basename(tgz), resolved: path.relative(work, resolved), characters: {} }
for (const name of ['character', 'character.agent-a', 'character.agent-b']) {
  const v = run(process.execPath, ['validate.ts', `${name}.json`, `out/${name}.validate.json`], app)
  const r = run(process.execPath, ['render.ts', `${name}.json`, `out/${name}`], app)
  results.characters[name] = { validate: fs.existsSync(path.join(app, `out/${name}.validate.json`)) ? JSON.parse(fs.readFileSync(path.join(app, `out/${name}.validate.json`), 'utf8')) : null, validateExit: v.status, renderExit: r.status }
}
fs.writeFileSync(path.join(work, 'consumer-results.json'), JSON.stringify(results, null, 2))
console.log(JSON.stringify(Object.fromEntries(Object.entries<any>(results.characters).map(([k, v]) => [k, { pass: v.validate?.pass, exit: v.validateExit, render: v.renderExit, steps: v.validate?.steps?.length, warnings: v.validate?.diagnostics?.filter((d: any) => d.severity !== 'info').map((d: any) => d.code + ':' + d.target) }]))))
