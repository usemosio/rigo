// Targeted-revision continuity: evaluates two versions of a story (scene modules) and reports, per actor, the largest
// joint and prop difference (metres) over every frame, and the frames where each actor changes. Usage:
//   node tools/revision-continuity.ts <before.ts> <after.ts> [out.json]
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { evaluateWorld } from '../src/scene/index.ts'
const [a, b, out] = process.argv.slice(2)
const load = async (f: string) => (await import(pathToFileURL(path.resolve(f)).href)).default
const A = evaluateWorld(await load(a)), B = evaluateWorld(await load(b))
const report: Record<string, { maxJointDiff: number; firstChange: number | null; lastChange: number | null; facesChanged: number }> = {}
for (const id of A.ids) {
  let max = 0, first: number | null = null, last: number | null = null, faces = 0
  for (let f = 0; f < Math.min(A.frames, B.frames); f++) {
    const x = A.actors[id].sample(f), y = B.actors[id].sample(f)
    let d = 0; for (const k of Object.keys(x.world)) { const p = x.world[k].p, q = y.world[k].p; d = Math.max(d, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])) }
    if (JSON.stringify(x.pose.face) !== JSON.stringify(y.pose.face)) faces++
    if (d > 1e-9) { first ??= f / A.fps; last = f / A.fps }
    max = Math.max(max, d)
  }
  report[id] = { maxJointDiff: +max.toExponential(3), firstChange: first, lastChange: last, facesChanged: faces }
}
const json = JSON.stringify(report, null, 1); console.log(json); if (out) fs.writeFileSync(out, json)
