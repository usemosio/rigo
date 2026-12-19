// Flat 2D (drawn card) foundation: the same rig, motion and object handling as the 3D foundations, drawn as a card.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fromFoundation, generateCharacter, validateCharacter, capabilities, character } from '../src/index.ts'
import { scene, evaluateScene, evaluateWorld } from '../src/scene/index.ts'
import { createFigure } from '../src/figure/three.ts'

test('flat2d: valid, renders as a card, keeps full object handling', () => {
  const spec = fromFoundation('flat2d', { id: 'kartu' })
  assert.equal(validateCharacter(spec).ok, true)
  assert.equal(spec.look?.render, 'card')
  assert.equal(capabilities(spec).motionPath, 'handling')
  const gen = generateCharacter({ foundation: 'flat2d', seed: 'x' }).spec
  assert.equal(validateCharacter(gen).ok, true)
  // Without a canvas (Node) the card adapter still builds, poses and disposes.
  const ev = evaluateScene(scene({ duration: 2, fps: 30, character: spec, start: { at: [0, 0] }, walks: [{ to: [1, 0], at: 0.2 }] }))
  const fig = createFigure(ev.recipe, ev.rig)
  assert.match(fig.id, /:card$/)
  const s = ev.sample(30)
  fig.apply(s.pose, { camera: undefined as never, t: s.t, frame: s.frame, world: s.world, sockets: s.sockets })
  assert.ok(fig.landmarks()['grip.R'])
  fig.dispose()
})

test('flat2d: any foundation can be drawn as a card; meshes stay the default', () => {
  const mesh = character(fromFoundation('cartoon', { id: 'm' }))
  const card = character(fromFoundation('cartoon', { id: 'c', look: { shading: 'flat', render: 'card' } }))
  assert.equal((mesh.style.figure as { render?: string }).render, undefined)
  assert.equal((card.style.figure as { render?: string }).render, 'card')
  assert.equal(validateCharacter({ ...fromFoundation('stylized', { id: 's' }), limbs: { arms: 'stroke' } }).ok, false, 'mesh figures still need tube arms for articulated hands')
})

test('flat2d: handovers work between drawn characters (handling path)', () => {
  const a = fromFoundation('flat2d', { id: 'a' }), b = fromFoundation('flat2d', { id: 'b' })
  const ev = evaluateWorld(scene({
    duration: 13, fps: 30, table: { center: [0, 0.74, 0], size: [1.2, 0.05, 0.6] },
    objects: [{ id: 'cup', shape: { kind: 'cylinder', radius: 0.036, height: 0.095 }, at: [0.12, 0.8055, -0.08] }],
    actors: {
      a: { character: a, start: { at: [0.05, -0.5], facing: 0 }, actions: [{ object: 'cup', hand: 'R', start: 1, end: 6.5, give: { actor: 'b' } }] },
      b: { character: b, start: { at: [0.05, 0.52], facing: Math.PI }, actions: [{ object: 'cup', hand: 'R', from: 'a', end: 12.5 }] },
    },
  }))
  // a carries the cup, then b holds it.
  assert.equal(ev.owner('cup', 100), 'a'); assert.equal(ev.owner('cup', 300), 'b')
})
