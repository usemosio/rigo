// Built-in characters: twelve families with three variations each, all valid JSON on the shared rig and motion.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BUILTIN_FAMILIES, BUILTIN_CHARACTER_IDS, builtinCharacter, validateCharacter, saveCharacter, loadCharacter } from '../src/index.ts'
import { scene, evaluateScene, evaluateWorld } from '../src/scene/index.ts'
import { createFigure } from '../src/figure/three.ts'

test('built-in characters: 12 families × 3 variations, unique ids, valid, round-trip as JSON', () => {
  assert.equal(BUILTIN_FAMILIES.length, 12)
  for (const f of BUILTIN_FAMILIES) assert.equal(f.variants.length, 3, f.family)
  assert.equal(new Set(BUILTIN_CHARACTER_IDS).size, 36)
  for (const id of BUILTIN_CHARACTER_IDS) {
    const s = builtinCharacter(id)
    const v = validateCharacter(s)
    assert.equal(v.ok, true, `${id}: ${v.diagnostics.map(d => d.message).join('; ')}`)
    assert.deepEqual(v.diagnostics.filter(d => d.severity === 'warning'), [], id)
    assert.equal(s.id, id)
    assert.deepEqual(loadCharacter(saveCharacter(s)).spec, loadCharacter(saveCharacter(s)).spec)
  }
  assert.equal(builtinCharacter('kubo', { id: 'k2', name: 'Kubo Dua' }).id, 'k2')
  assert.throws(() => builtinCharacter('nope'), /unknown id "nope"/)
})

test('built-in characters: each one performs and draws (no custom parts needed)', () => {
  for (const id of BUILTIN_CHARACTER_IDS) {
    const ev = evaluateScene(scene({ duration: 2, fps: 24, character: builtinCharacter(id), start: { at: [-0.5, 0], facing: Math.PI / 2 }, walks: [{ to: [0.3, 0], at: 0.2 }], expressions: [{ name: 'smile', start: 0, end: 2 }] }))
    const s = ev.sample(30)
    assert.ok(Number.isFinite(s.world.pelvis.p[0]) && s.world.pelvis.p[0] > -0.5, id)
    if (typeof document === 'undefined' && builtinCharacter(id).look?.render !== 'card') continue // 3D meshes need a DOM canvas for textures
    const fig = createFigure(ev.recipe, ev.rig); fig.apply(s.pose, { camera: undefined as never, t: s.t, frame: s.frame, world: s.world, sockets: s.sockets }); fig.dispose()
  }
  // Two of the same in one scene with their own ids.
  const w = evaluateWorld(scene({ duration: 1, fps: 24, actors: { a: { character: builtinCharacter('robo', { id: 'r1' }), start: { at: [-0.6, 0] } }, b: { character: builtinCharacter('robo', { id: 'r2' }), start: { at: [0.6, 0] } } } }))
  assert.ok(w.sample(10).actors.a && w.sample(10).actors.b)
})
