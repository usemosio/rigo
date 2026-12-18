// Scene authoring API (@usemosio/rigo/scene): validation, determinism, handling quality through the public path.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scene, evaluateScene, phonesFromText, type SceneSpec } from '../src/scene/index.ts'
import { handPoints, sdfWorld, supportDistance } from '../src/index.ts'
import cup from '../examples/scenes/pak-arif-cup.scene.ts'
import arif from '../examples/scenes/pak-arif.character.json' with { type: 'json' }
import type { CharacterSpec } from '../src/index.ts'

const base: SceneSpec = { duration: 4, character: arif as CharacterSpec }

test('scene(): defaults and precise errors', () => {
  const s = scene(base)
  assert.equal(s.fps, 30); assert.deepEqual(s.size, [1080, 1920]); assert.equal(s.frames, 120); assert.equal(s.version, 1)
  assert.throws(() => scene({ ...base, actions: [{ object: 'teh', start: 0, end: 2 }] }), /not in objects/)
  assert.throws(() => scene({ ...base, actions: [{ gesture: 'wave', start: 3, end: 5 }] }), /end ≤ duration/)
  // Non-articulated hands take the basic motion path. Since the RC they hold objects on the hand socket (reported as
  // 'simplified'); a body without arms is still refused with a diagnostic, never substituted.
  assert.doesNotThrow(() => scene({ ...base, character: { ...(arif as CharacterSpec), hands: 'cartoon' } }))
  const teh = [{ id: 'teh', shape: { kind: 'cylinder' as const, radius: 0.036, height: 0.095 }, at: [0.3, 0.8, 0.4] as [number, number, number] }]
  assert.doesNotThrow(() => scene({ ...base, table: { center: [0, 0.7, 0.4], size: [1, 0.05, 0.4] }, character: { ...(arif as CharacterSpec), hands: 'cartoon' }, objects: teh, actions: [{ object: 'teh', start: 0, end: 2.9 }] }))
  assert.throws(() => scene({ ...base, table: { center: [0, 0.7, 0.4], size: [1, 0.05, 0.4] }, character: { ...(arif as CharacterSpec), hands: 'none', limbs: { arms: 'none' } }, objects: teh, actions: [{ object: 'teh', start: 0, end: 2.9 }] }), /no arms to hold an object/)
  assert.throws(() => scene({ ...base, walks: [{ to: 'table', at: 0 }] }), /table with objects/)
  assert.throws(() => scene({ ...base, expressions: [{ name: 'smug' as never, start: 0, end: 1 }] }), /unknown expression/)
  assert.throws(() => scene({ ...base, version: 2 as never }), /version 2/)
})

test('evaluateScene(): any order, fresh evaluation and fractional frames are deterministic', () => {
  const a = evaluateScene(cup), b = evaluateScene(cup)
  const rec = (e: ReturnType<typeof evaluateScene>, f: number) => JSON.stringify([e.sample(f).pose, e.sample(f).props, e.view(f, 9 / 16)])
  const frames = [0, 37, 150, 210, 299, 359]
  const fwd = frames.map(f => rec(a, f)), rev = [...frames].reverse().map(f => rec(a, f)).reverse(), fresh = frames.map(f => rec(b, f))
  assert.deepEqual(rev, fwd); assert.deepEqual(fresh, fwd)
  assert.equal(rec(a, 150.5), rec(b, 150.5))
  assert.equal(JSON.stringify(a.sampleAt(5).pose), JSON.stringify(a.sample(150).pose))
  // Time outside the scene clamps instead of throwing (hosts may seek past the end).
  assert.equal(JSON.stringify(a.sampleAt(99).pose), JSON.stringify(a.sample(a.frames - 1).pose))
})

test('the scene path keeps the V5.1 hand gate (walk to the table, drink, put back)', () => {
  const e = evaluateScene(cup)
  assert.ok(!e.diagnostics.some(d => d.severity !== 'info'), JSON.stringify(e.diagnostics.map(d => d.code)))
  const o = cup.objects![0], table = { id: 'table', center: cup.table!.center, size: cup.table!.size }
  let held = 0, minHand = Infinity, gap = 0, ik = 0, minTable = Infinity
  for (let f = 0; f < e.frames; f++) {
    const s = e.sample(f), pts = handPoints(e.performance.plan.hands.L, s.world['wrist.L'], e.performance.sample(f).hands.L)
    const d = Math.min(...pts.map(q => sdfWorld(o.shape, s.props[o.id], q)))
    minHand = Math.min(minHand, d); minTable = Math.min(minTable, ...pts.map(q => supportDistance(table, q)))
    if (s.metrics.lift > 0) { held++; gap = Math.max(gap, d); ik = Math.max(ik, s.metrics.ikMiss) }
  }
  assert.ok(held > 30, `held ${held}`)
  assert.ok(minHand >= -0.00001 && minTable >= -0.00001 && gap <= 0.001 && ik <= 0.001, JSON.stringify({ minHand, minTable, gap, ik }))
  const last = e.sample(e.frames - 1).props[o.id].p
  assert.ok(Math.hypot(last[0] - o.at[0], last[1] - o.at[1], last[2] - o.at[2]) < 0.001, 'cup back where it was')
})

test('speech: text becomes timed mouth shapes inside the line; phones drive the mouth', () => {
  const ph = phonesFromText('Halo, selamat pagi!', 1, 2.2)
  assert.ok(ph.length > 10 && ph[0][0] >= 1 && ph.at(-1)![1] <= 2.2 + 1e-9)
  const e = evaluateScene({ ...base, speech: [{ start: 1, end: 2.2, text: 'Halo, selamat pagi!' }], blinks: false })
  const open = [...Array(120).keys()].map(f => e.sample(f).pose.face['mouth.open'])
  assert.ok(Math.max(...open.slice(33, 63)) > 0.3 && Math.max(...open.slice(0, 25)) < 0.05 && Math.max(...open.slice(80)) < 0.05)
})

test('camera: keys are eased, portrait frames the same visible height as landscape at least', () => {
  const e = evaluateScene(cup)
  const p = e.view(0, 9 / 16), l = e.view(0, 16 / 9)
  assert.ok(p.height > l.height)
  assert.ok(Math.abs(l.height - 2.4) < 1e-9)
})
