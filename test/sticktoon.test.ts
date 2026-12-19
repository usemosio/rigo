// Sticktoon Classic: presets as configuration of one rig, the 16 expressions, postures with planted feet,
// independent actors in one world, and seek order independence.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { STICKTOON_PRESETS, STICKTOON_EXPRESSION_NAMES, sticktoonCharacter, validateCharacter, character, capabilities } from '../src/index.ts'
import { scene, evaluateScene, evaluateWorld } from '../src/scene/index.ts'

test('sticktoon: eight presets and a new profession share one rig and validate', () => {
  const rigs = new Set<string>()
  const specs = [...Object.keys(STICKTOON_PRESETS).map(n => sticktoonCharacter(n, n as keyof typeof STICKTOON_PRESETS)), sticktoonCharacter('painter', { skin: '#c68863', costume: { coat: { kind: 'overalls', color: '#f4f1ea', shirt: '#2f80ed' }, hat: { kind: 'beanie', color: '#e74c3c' } } })]
  for (const s of specs) {
    const v = validateCharacter(s)
    assert.equal(v.ok, true, `${s.id}: ${v.diagnostics.map(d => d.message).join('; ')}`)
    assert.equal(capabilities(s).motionPath, 'handling')
    rigs.add(JSON.stringify(character(s).proportions))
  }
  assert.equal(rigs.size, 1, 'every costume uses the same rig measurements')
  // A costume override merges into the preset (the coat keeps its tie and lapels).
  const blue = sticktoonCharacter('d2', 'detective', { costume: { coat: { color: '#264653' } } })
  const coat = (blue.look?.card?.costume as { coat: Record<string, unknown> }).coat
  assert.equal(coat.color, '#264653'); assert.equal(coat.tie, '#3b2412')
  assert.throws(() => sticktoonCharacter('x', 'astronaut' as never), /unknown preset "astronaut"/)
})

test('sticktoon: the 16 expressions resolve, own recipes win for this character only', () => {
  const det = sticktoonCharacter('d', 'detective')
  const face = (name: string, who = det) => evaluateScene(scene({ duration: 2, fps: 30, character: who, start: { at: [0, 0] }, blinks: false, expressions: [{ name, start: 0, end: 2 }] })).sampleAt(1).pose.face
  for (const n of STICKTOON_EXPRESSION_NAMES) assert.ok(face(n), n)
  assert.ok(face('proud').squint > 0.9, 'proud: closed happy eyes in the stick-cartoon set')
  assert.ok(face('wink')['lid.L'] > 0.9 && face('wink')['lid.R'] < 0.2)
  assert.ok(face('worried')['mouth.wave'] > 0.9)
  // A wink without an end is a short beat.
  const beat = evaluateScene(scene({ duration: 4, fps: 30, character: det, start: { at: [0, 0] }, blinks: false, expressions: [{ name: 'wink', start: 1 }] }))
  assert.ok(beat.sampleAt(1.6).pose.face['lid.L'] > 0.9 && beat.sampleAt(3.5).pose.face['lid.L'] < 0.1)
})

test('sticktoon: crouch and sit keep the feet planted and come back up', () => {
  const ev = evaluateScene(scene({ duration: 6, fps: 30, character: sticktoonCharacter('d', 'detective'), start: { at: [0, 0] }, blinks: false,
    postures: [{ kind: 'crouch', start: 0.5, end: 2.5, depth: 0.5 }, { kind: 'sit', start: 3.2, end: 5.4 }] }))
  const a0 = ev.sampleAt(0.2).world
  let drift = 0, low = Infinity
  for (let t = 0.2; t < 6; t += 1 / 30) {
    const w = ev.sampleAt(t).world
    for (const s of ['L', 'R']) drift = Math.max(drift, Math.hypot(w[`ankle.${s}`].p[0] - a0[`ankle.${s}`].p[0], w[`ankle.${s}`].p[1] - a0[`ankle.${s}`].p[1], w[`ankle.${s}`].p[2] - a0[`ankle.${s}`].p[2]))
    low = Math.min(low, w.pelvis.p[1])
  }
  assert.ok(drift < 0.004, `ankle drift ${(drift * 1000).toFixed(1)} mm`)
  assert.ok(low < a0.pelvis.p[1] - 0.15, 'the body goes down')
  assert.ok(Math.abs(ev.sampleAt(5.95).world.pelvis.p[1] - a0.pelvis.p[1]) < 0.01, 'and stands up again')
  assert.throws(() => scene({ duration: 2, character: sticktoonCharacter('d', 'detective'), postures: [{ kind: 'kneel' as never, start: 0, end: 1 }] }), /postures\[0\]\.kind/)
})

test('sticktoon: four actors with different timings; changing one leaves the others unchanged; seek order free', () => {
  const actors = (detStart: number, farmerSkin = '#fde3cc') => ({
    det: { character: sticktoonCharacter('det', 'detective'), start: { at: [-1.5, 0] as [number, number], facing: 0.3 }, walks: [{ to: [0, 0.3] as [number, number], at: detStart }], postures: [{ kind: 'crouch' as const, start: detStart + 2.5, end: detStart + 4.5 }] },
    sci: { character: sticktoonCharacter('sci', 'scientist'), start: { at: [1, 0.4] as [number, number], facing: -0.4 }, expressions: [{ name: 'curious', start: 1.2, end: 4 }] },
    bld: { character: sticktoonCharacter('bld', 'builder'), start: { at: [1.8, -0.2] as [number, number], facing: -0.6 }, expressions: [{ name: 'shocked', start: 2.4, end: 4 }] },
    frm: { character: sticktoonCharacter('frm', 'farmer', { skin: farmerSkin }), start: { at: [2.6, 0.5] as [number, number], facing: -0.8 }, actions: [{ gesture: 'point' as const, hand: 'R' as const, start: 3, end: 5, target: [0, 0.2, 0.3] as [number, number, number] }] },
  })
  const A = evaluateWorld(scene({ duration: 7, fps: 30, actors: actors(0.5) }))
  const B = evaluateWorld(scene({ duration: 7, fps: 30, actors: actors(1.2, '#8a5a3c') }))
  for (const n of [0, 40, 90, 150, 200]) for (const id of ['sci', 'bld']) assert.equal(JSON.stringify(B.sample(n).actors[id].world), JSON.stringify(A.sample(n).actors[id].world), `${id} at frame ${n}`)
  // The farmer only changed colour: same motion.
  assert.equal(JSON.stringify(B.sample(120).actors.frm.world), JSON.stringify(A.sample(120).actors.frm.world))
  assert.notEqual(JSON.stringify(B.sample(90).actors.det.world), JSON.stringify(A.sample(90).actors.det.world))
  const order = [17, 3, 199, 88, 0, 150, 42, 120], seq = [...order].sort((a, b) => a - b)
  const C = evaluateWorld(scene({ duration: 7, fps: 30, actors: actors(0.5) }))
  const shuffled = Object.fromEntries(order.map(n => [n, JSON.stringify(C.sample(n))]))
  for (const n of seq) assert.equal(JSON.stringify(A.sample(n)), shuffled[n], `frame ${n}`)
})

test('stick styles: every style is valid configuration, draws in Node without a canvas, and keeps full handling', async () => {
  const { STICK_STYLES } = await import('../src/index.ts')
  const { createFigure } = await import('../src/figure/three.ts')
  for (const name of Object.keys(STICK_STYLES)) {
    const spec = sticktoonCharacter(`s-${name}`, name as never)
    const v = validateCharacter(spec)
    assert.equal(v.ok, true, `${name}: ${v.diagnostics.map(d => d.message).join('; ')}`)
    assert.equal(capabilities(spec).motionPath, 'handling', name)
    const ev = evaluateScene(scene({ duration: 1, fps: 24, character: spec, start: { at: [0, 0] } }))
    const fig = createFigure(ev.recipe, ev.rig); const s = ev.sample(10)
    fig.apply(s.pose, { camera: undefined as never, t: s.t, frame: s.frame, world: s.world, sockets: s.sockets }); fig.dispose()
  }
  // Stop-motion and pixel styles hold poses (steps), the others move every frame.
  assert.equal(sticktoonCharacter('p', 'paperCut').motion?.steps, 2)
  assert.equal(sticktoonCharacter('c', 'cozy').motion, undefined)
})
