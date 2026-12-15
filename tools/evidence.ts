// Batch visual evidence: three-way comparison, orbit sheets (8 azimuths + elevated + low), key adapter-removal
// test in the browser, and the cast swap with an unchanged shot source. Writes out/evidence/*.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { build, ROOT } from './build.ts'
import { openPage, captureFrame } from './browser.ts'
import { parseArgs } from './args.ts'

const OUT = path.join(ROOT, 'out', 'evidence')
fs.mkdirSync(OUT, { recursive: true })
const ACTORS = ['grandpa', 'stickman', 'beanVendor']
const sha = (p: string) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').slice(0, 16)
const ff = (args: string[]) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args]); if (r.status !== 0) throw new Error(String(r.stderr)) }
const label = (txt: string) => `drawtext=text='${txt}':x=12:y=12:fontsize=26:fontcolor=white:box=1:boxcolor=0x00000088`

async function shots(o: Parameters<typeof build>[0], frames: number[], prefix: string) {
  const b = await build(o)
  const { browser, page, errors } = await openPage(b.html, b.size)
  const files: string[] = [], infos: any[] = []
  for (const f of frames) { const { png, info } = await captureFrame(page, f); const p = path.join(OUT, `${prefix}-f${String(f).padStart(3, '0')}.png`); fs.writeFileSync(p, png); files.push(p); infos.push(info) }
  await browser.close()
  return { files, infos, errors, inputs: JSON.parse(fs.readFileSync(path.join(b.dir, 'inputs.json'), 'utf8')) as string[] }
}

export async function threeWay() {
  const frames = [0, 24, 100, 143, 160, 207, 240, 300]
  const src = path.join(ROOT, 'examples/cup-scene.ts'), before = sha(src)
  const rows: string[] = []
  const report: Record<string, unknown> = {}
  for (const a of ACTORS) {
    const r = await shots({ shot: 'examples/cup-scene.ts', cast: `lead=${a}`, size: '360x640' }, frames, `three-way-${a}`)
    report[a] = { errors: r.errors, diagnostics: [...new Set(r.infos.flatMap((i: any) => i.diagnostics.map((d: any) => d.code)))] }
    const row = path.join(OUT, `row-${a}.png`)
    ff([...r.files.flatMap(f => ['-i', f]), '-filter_complex', `${r.files.map((_, i) => `[${i}]`).join('')}hstack=${r.files.length},${label(a)}`, row]); rows.push(row)
  }
  ff([...rows.flatMap(f => ['-i', f]), '-filter_complex', `${rows.map((_, i) => `[${i}]`).join('')}vstack=${rows.length}`, path.join(OUT, 'three-way.png')])
  return { frames, shotSourceSha: before, shotSourceShaAfter: sha(src), unchanged: before === sha(src), report }
}

export async function orbits() {
  const out: Record<string, unknown> = {}
  for (const a of ACTORS) {
    const tiles: string[] = []
    for (const [az, el] of [[0, 8], [45, 8], [90, 8], [135, 8], [180, 8], [225, 8], [270, 8], [315, 8], [25, 38], [25, -4]] as const) {
      const r = await shots({ shot: 'examples/cup-scene.ts', cast: `lead=${a}`, size: '320x420', camera: `orbit:${az}:${el}`, stage: 'studio' }, [175], `orbit-${a}-${az}-${el}`)
      const t = r.files[0].replace('.png', '-l.png'); ff(['-i', r.files[0], '-vf', label(`${az}deg el${el}${r.infos[0].view ? ' ' + r.infos[0].view : ''}`), t]); tiles.push(t)
      out[`${a}:${az}:${el}`] = r.infos[0].view ?? 'n/a'
    }
    ff([...tiles.flatMap(f => ['-i', f]), '-filter_complex', `[0][1][2][3][4]hstack=5[a];[5][6][7][8][9]hstack=5[b];[a][b]vstack`, path.join(OUT, `orbit-${a}.png`)])
  }
  return out
}

export async function keyTest() {
  // 1) stickman with the grandpa adapter replaced by a throwing module; 2) sanity: grandpa with itself disabled must fail.
  const frames = [24, 100, 165]
  const off = await shots({ shot: 'examples/stickman-alone.ts', size: '360x640', disable: 'grandpa' }, frames, 'key-stickman-no-grandpa')
  const on = await shots({ shot: 'examples/cup-scene.ts', cast: 'lead=stickman', size: '360x640' }, frames, 'key-stickman-via-swap')
  const identical = off.files.every((f, i) => sha(f) === sha(on.files[i]))
  const grandpaInputs = off.inputs.filter(p => p.includes('actors/grandpa'))
  let sanity = 'did not fail'
  try { await shots({ shot: 'examples/cup-scene.ts', cast: 'lead=grandpa', size: '360x640', disable: 'grandpa' }, [0], 'key-grandpa-disabled') } catch (e) { sanity = (e as Error).message.split('\n')[0].slice(0, 160) }
  ff([...off.files.flatMap(f => ['-i', f]), '-filter_complex', `[0][1][2]hstack=3,${label('stickman, grandpa adapter disabled')}`, path.join(OUT, 'key-stickman-no-grandpa.png')])
  return { stickmanErrors: off.errors, grandpaModulesInBundle: grandpaInputs, pixelsIdenticalToNormalBuild: identical, disablingGrandpaItselfFails: sanity }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { pos } = parseArgs(process.argv.slice(2))
  const which = pos.length ? pos : ['key', 'three', 'orbit']
  const res: Record<string, unknown> = {}
  ;(async () => {
    if (which.includes('key')) res.key = await keyTest()
    if (which.includes('three')) res.threeWay = await threeWay()
    if (which.includes('orbit')) res.orbits = await orbits()
    const p = path.join(OUT, 'evidence.json'); const prev = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {}
    fs.writeFileSync(p, JSON.stringify({ ...prev, ...res }, null, 2)); console.log(JSON.stringify(res, null, 2))
  })().catch(e => { console.error(e); process.exit(1) })
}
