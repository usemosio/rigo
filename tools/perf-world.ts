// Evaluation cost for 1, 2 and 4 actors (Node, no rendering): preparation (planning, locomotion, targets on actors),
// per-frame sampling of the whole world, and what a colour change or a camera change costs.
// Usage: node tools/perf-world.ts
import { readFileSync } from 'node:fs'
import { scene, evaluateWorld, type ActorSpec } from '../src/scene/index.ts'
import { loadCharacter } from '../src/index.ts'
import story from '../examples/mosio/warung-kopi/src/story.ts'
import terakhir from '../examples/mosio/kopi-terakhir/src/story.ts'
import stylizedF from '../examples/foundations/stylized.character.json' with { type: 'json' }
import cartoonF from '../examples/foundations/cartoon.character.json' with { type: 'json' }
const A = story.actors!
const pick = (ids: string[]) => scene({ ...story, actors: Object.fromEntries(ids.map(id => [id, strip(A[id], ids)])) })
// Drop targets on actors that are not in this subset.
function strip(a: ActorSpec, ids: string[]): ActorSpec {
  const keep = (x: unknown) => !(x && typeof x === 'object' && !Array.isArray(x) && 'actor' in (x as object)) || ids.includes((x as { actor: string }).actor)
  return { ...a, looks: (a.looks ?? []).filter(l => keep(l.at)), walks: (a.walks ?? []).filter(w => keep(w.to)), actions: (a.actions ?? []).map(x => 'gesture' in x && !keep(x.target) ? { ...x, target: undefined } : x) }
}
const time = <T,>(f: () => T): [T, number] => { const t = performance.now(), r = f(); return [r, performance.now() - t] }
const out: Record<string, unknown> = {}
for (const ids of [['arif'], ['arif', 'joni'], ['arif', 'joni', 'ujang', 'blok']]) {
  const sc = pick(ids)
  const runs = [0, 1, 2].map(() => time(() => evaluateWorld(sc))[1])
  const w = evaluateWorld(sc)
  const [, all] = time(() => { for (let f = 0; f < w.frames; f++) w.sample(f) })
  const order = Array.from({ length: w.frames }, (_, i) => (i * 7919) % w.frames)
  const [, scrambled] = time(() => { for (const f of order) w.sample(f) })
  out[`${ids.length} actor(s)`] = { prepareMs: { median: +runs.sort((a, b) => a - b)[1].toFixed(0), runs: runs.map(x => +x.toFixed(0)) }, sampleMsPerFrame: +(all / w.frames).toFixed(3), sampleMsPerFrameScrambled: +(scrambled / w.frames).toFixed(3), frames: w.frames, heapMB: +(process.memoryUsage().heapUsed / 1e6).toFixed(0) }
}
// A colour change: the story is evaluated again (about the same cost); poses are identical.
const recoloured = scene({ ...story, actors: { ...A, joni: { ...A.joni, character: { ...A.joni.character, top: { ...A.joni.character.top, color: '#123456' } } } } })
const [w1, t1] = time(() => evaluateWorld(story)), [w2, t2] = time(() => evaluateWorld(recoloured))
let same = true; for (let f = 0; f < w1.frames; f += 5) if (JSON.stringify(w1.sample(f).actors) !== JSON.stringify(w2.sample(f).actors)) { same = false; break }
out.colourChange = { prepareMs: [+t1.toFixed(0), +t2.toFixed(0)], posesIdentical: same, note: 'the host rebuilds the character meshes; motion is re-planned (not cached) and comes out identical' }
// Two handovers (V5.5): four actors, the receivers' fingers avoid the givers' hands while both hold the cup.
{
  const runs = [0, 1].map(() => time(() => evaluateWorld(terakhir))[1]), w = evaluateWorld(terakhir)
  const [, all] = time(() => { for (let f = 0; f < w.frames; f++) w.sample(f) })
  out['kopi-terakhir (4 actors, 2 handovers)'] = { prepareMs: runs.map(x => +x.toFixed(0)), sampleMsPerFrame: +(all / w.frames).toFixed(3), frames: w.frames }
}
// Scalability probe: 8 and 16 actors walking and looking at each other (no hard-coded limit).
for (const n of [8, 16]) {
  const actors = Object.fromEntries(Array.from({ length: n }, (_, i) => [`a${i}`, { character: { ...((i % 2 ? cartoonF : stylizedF) as object), id: `a${i}` } as never, start: { at: [-6 + (12 * i) / n, i % 2 ? 1.5 : -1.5] as [number, number] }, walks: [{ to: [-6 + (12 * i) / n + 0.8, i % 2 ? 0.8 : -0.8] as [number, number], at: 0.5 }], looks: [{ at: { actor: `a${(i + 1) % n}` }, start: 2, end: 5 }] }]))
  const sc = scene({ duration: 6, fps: 30, size: [640, 360], actors })
  const [w, prep] = time(() => evaluateWorld(sc))
  const [, all] = time(() => { for (let f = 0; f < w.frames; f++) w.sample(f) })
  out[`${n} actors (walk + look)`] = { prepareMs: +prep.toFixed(0), sampleMsPerFrame: +(all / w.frames).toFixed(3) }
}
out.cameraOrLightChange = { prepareMs: 0, note: 'host-side only: the evaluation is not touched' }
console.log(JSON.stringify(out, null, 1))
