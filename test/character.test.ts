// M6 · character() authoring API: valid rigs, serializable recipes, proportional parts, anatomy families, personality.
import test from 'node:test'
import assert from 'node:assert/strict'
import { character, compile, rigFromRecipe, sample, scoreFromTuples, shot, performance, evaluateShot, PERSONALITIES } from '../src/index.ts'
import { nenek } from '../examples/characters/nenek.ts'
import { vendor } from '../examples/characters/vendor.ts'
import { robot } from '../examples/characters/robot.ts'

const score = scoreFromTuples({ fpsNum: 24, fpsDen: 1, durationFrames: 96 }, [['wave', 0, 40, {}], ['walkTo', 40, 96, { target: 'mark' }]])

for (const [name, r] of Object.entries({ nenek, vendor, robot })) {
  test(`${name}: recipe is JSON-serializable and round-trips to the same plan`, () => {
    const json = JSON.parse(JSON.stringify(r))
    const a = compile({ rig: rigFromRecipe(r), score, world: { mark: [0.8, 0, 0] }, seed: 1, recipe: r })
    const b = compile({ rig: rigFromRecipe(json), score, world: { mark: [0.8, 0, 0] }, seed: 1, recipe: json })
    assert.equal(a.key, b.key)
    assert.deepEqual(sample(a, 60).pose, sample(b, 60).pose)
  })
  test(`${name}: rig is valid, feet plant, no error diagnostics`, () => {
    const p = compile({ rig: rigFromRecipe(r), score, world: { mark: [0.8, 0, 0] }, seed: 1, recipe: r })
    assert.equal(p.diagnostics.filter(d => d.severity === 'error').length, 0, JSON.stringify(p.diagnostics))
    assert.ok(Math.abs(sample(p, 95).pose.root.p[0] - 0.8) < 0.01)
    assert.ok(p.rig.dims.legLength > 0 && p.rig.dims.armLength > 0)
  })
}

test('head size scales the figure head and leaves part specs relative (glasses/hijab follow automatically)', () => {
  const small = character({ id: 'a', proportions: { headRatio: 0.2 }, accessories: [{ kind: 'glasses' }], headwear: { kind: 'hijab' } })
  const large = character({ id: 'a', proportions: { headRatio: 0.38 }, accessories: [{ kind: 'glasses' }], headwear: { kind: 'hijab' } })
  const fs = small.style.figure as { head: { radius: number }; parts: { kind: string; params?: Record<string, unknown> }[] }
  const fl = large.style.figure as typeof fs
  assert.ok(fl.head.radius > fs.head.radius * 1.7)
  assert.deepEqual(fs.parts.map(p => p.kind), fl.parts.map(p => p.kind))
  for (const p of fl.parts) for (const v of Object.values(p.params ?? {})) assert.ok(typeof v !== 'number' || v <= 2, `part ${p.kind} has an absolute size ${v}`)
})

test('roller anatomy: no leg joints, walkTo glides, travel increases', () => {
  const r = character({ id: 'rolly', anatomy: 'roller', parts: [{ kind: 'wheel' }] })
  const rig = rigFromRecipe(r)
  assert.ok(!rig.joints.some(j => j.id.startsWith('hip.')))
  const p = compile({ rig, score, world: { mark: [0.8, 0, 0] }, seed: 1, recipe: r })
  assert.equal(p.feet, null)
  assert.ok((sample(p, 95).pose.travel ?? 0) > 0.79 && (sample(p, 30).pose.travel ?? 1) === 0)
})

test('personality changes timing but not identity or rig', () => {
  const a = character({ id: 'x', personality: 'energetic' }), b = character({ id: 'x', personality: 'elderly' })
  assert.deepEqual(a.proportions, b.proportions)
  assert.notDeepEqual(a.personality, b.personality)
  assert.ok((b.timingOffset ?? 0) > (a.timingOffset ?? 0))
  assert.ok(Object.keys(PERSONALITIES).includes('nervous'))
})

test('errors are actionable', () => {
  assert.throws(() => character({ id: 'bad id' }), /simple identifier/)
  assert.throws(() => character({ id: 'x', anatomy: 'octopus' }), /Unknown anatomy "octopus".*defineAnatomy/)
  assert.throws(() => character({ id: 'x', personality: 'grumpy' as never }), /Unknown personality/)
})

test('a shot with a character() cast evaluates in Node without Three.js', () => {
  const s = shot({ fps: 24, frames: 48, size: [320, 240], seed: 1, cast: { lead: robot }, performance: performance('lead', [['wave', 0, 48, {}]], { frames: 48 }), camera: () => ({ pos: [0, 1, 4], look: [0, 1, 0], fov: 30 }) })
  const { plans } = evaluateShot(s)
  assert.ok(plans.lead.diagnostics.every(d => d.severity !== 'error'))
})

test('hijab covers the hair: no hair part, a bun becomes a covered bump, drape is configurable', () => {
  const r = character({ id: 'sari', hair: { style: 'bun', color: '#222' }, headwear: { kind: 'hijab', drape: 'cape' } })
  const parts = (r.style.figure as { parts: { kind: string; params?: Record<string, unknown> }[] }).parts
  assert.equal(parts.some(p => p.kind === 'hair'), false)
  const h = parts.find(p => p.kind === 'hijab')!
  assert.equal(h.params?.bun, true)
  assert.equal(h.params?.drape, 'cape')
  const bare = character({ id: 'ana', hair: { style: 'bun' } })
  assert.equal((bare.style.figure as { parts: { kind: string }[] }).parts.some(p => p.kind === 'hair'), true)
})
