// V5.3 character system: schema, validation, generator, capabilities, basic motion path.
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CHARACTER_PARAMS, CHARACTER_SCHEMA_ID, FOUNDATION_NAMES, FOUNDATIONS, characterSchema, validateCharacter, saveCharacter, loadCharacter, generateCharacter, fromFoundation, capabilities, SCENE_ACTIONS, type CharacterSpec } from '../src/index.ts'
import { scene, evaluateScene } from '../src/scene/index.ts'
import arif from '../examples/scenes/pak-arif.character.json' with { type: 'json' }
import joni from '../examples/scenes/joni.character.json' with { type: 'json' }

test('existing definitions stay valid and keep the handling path', () => {
  for (const c of [arif, joni] as CharacterSpec[]) {
    const v = validateCharacter(c)
    assert.ok(v.ok, JSON.stringify(v.diagnostics.filter(d => d.severity === 'error')))
    assert.equal(capabilities(c).motionPath, 'handling')
  }
})

test('parameter table is the single source: unique paths, defaults inside min/max and options', () => {
  const seen = new Set<string>()
  for (const p of CHARACTER_PARAMS) {
    assert.ok(!seen.has(p.path), p.path); seen.add(p.path)
    assert.ok(p.label && p.group && p.type, p.path)
    if (p.min !== undefined && p.max !== undefined) assert.ok(p.min <= p.max, p.path)
    if (p.recommended && p.min !== undefined && p.max !== undefined) assert.ok(p.recommended[0] >= p.min && p.recommended[1] <= p.max, p.path)
    if (typeof p.default === 'number') assert.ok((p.min ?? -Infinity) <= p.default && p.default <= (p.max ?? Infinity), p.path)
    if (p.options && p.default !== undefined && typeof p.default === 'string') assert.ok(p.options.includes(p.default), p.path)
  }
  const s = characterSchema()
  assert.equal(s.id, CHARACTER_SCHEMA_ID)
  assert.deepEqual([...s.foundations], [...FOUNDATION_NAMES])
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(s)))
})

test('validation: precise diagnostics with fixes', () => {
  const bad = { id: 'x', hands: 'articulated', proportions: { height: 9, headRatio: 0.5 }, hair: { style: 'spikey' }, limbs: { arms: 'stroke' }, wings: true }
  const v = validateCharacter(bad)
  assert.equal(v.ok, false)
  const codes = (path: string) => v.diagnostics.filter(d => d.path === path).map(d => d.code)
  assert.ok(codes('proportions.height').includes('OUT_OF_RANGE'))
  assert.ok(codes('proportions.headRatio').includes('OUTSIDE_RECOMMENDED'))
  const hair = v.diagnostics.find(d => d.path === 'hair.style')!
  assert.match(hair.fix ?? '', /spiky/)
  assert.ok(codes('wings').includes('UNKNOWN_FIELD'))
  assert.ok(v.diagnostics.some(d => d.severity === 'error' && d.path.startsWith('limbs')))
  assert.equal(validateCharacter([]).ok, false)
})

test('save/load round-trips as plain JSON with stable key order', () => {
  for (const f of FOUNDATION_NAMES) {
    const { spec } = generateCharacter({ foundation: f, seed: 'round-trip' })
    const txt = saveCharacter(spec)
    assert.ok(txt.trimStart().startsWith('{\n  "schema"'))
    const back = loadCharacter(txt).spec
    assert.equal(saveCharacter(back), txt)
    assert.deepEqual(back, JSON.parse(txt))
  }
  assert.throws(() => loadCharacter('{"id":"x","proportions":{"height":"tall"}}'), /height/)
})

test('generateCharacter: deterministic, diverse, overrides win, no Math.random', () => {
  const real = Math.random
  Math.random = () => { throw new Error('Math.random used') }
  try {
    for (const f of FOUNDATION_NAMES) {
      const a = generateCharacter({ foundation: f, seed: 'ujang' }), b = generateCharacter({ foundation: f, seed: 'ujang' })
      assert.equal(saveCharacter(a.spec), saveCharacter(b.spec))
      assert.equal(a.spec.foundation, f); assert.equal(a.spec.schema, CHARACTER_SCHEMA_ID); assert.equal(a.spec.generator?.seed, 'ujang')
      const many = new Set(Array.from({ length: 12 }, (_, i) => saveCharacter({ ...generateCharacter({ foundation: f, seed: `s${i}` }).spec, id: 'x', generator: undefined })))
      assert.ok(many.size >= 11, `${f}: ${many.size} distinct of 12`)
    }
    const o = generateCharacter({ foundation: 'cartoon', seed: 'ujang', overrides: { skin: '#ffe0bd', hair: { style: 'bun' }, proportions: { height: 1.5 } } }).spec
    assert.equal(o.skin, '#ffe0bd'); assert.equal(o.hair?.style, 'bun'); assert.equal(o.proportions?.height, 1.5)
    assert.throws(() => generateCharacter({ foundation: 'stylized', seed: 'x', overrides: { limbs: { arms: 'stroke' } } }), /invalid/)
    assert.throws(() => generateCharacter({ foundation: 'robot' as never, seed: 'x' }), /foundation/)
  } finally { Math.random = real }
  assert.equal(fromFoundation('stickman', { id: 'stick' }).hands, FOUNDATIONS.stickman.base.hands)
})

test('capabilities: full object handling with articulated hands, socket holding otherwise; no silent substitution', () => {
  for (const f of FOUNDATION_NAMES) {
    const c = capabilities(generateCharacter({ foundation: f, seed: 'cap' }).spec)
    assert.deepEqual(Object.keys(c.actions).sort(), [...SCENE_ACTIONS].sort())
    const art = c.hands.articulated
    assert.equal(c.motionPath, art ? 'handling' : 'basic')
    // Articulated hands: full handling. Other hands with arms: the object rides on the hand socket ('simplified', with a note).
    for (const a of ['pickUp', 'show', 'drink', 'place'] as const) assert.equal(c.actions[a].support, art ? 'full' : 'simplified', `${f} ${a}`)
    assert.equal(c.objectInteraction, art ? 'full' : 'simplified')
    for (const a of ['walk', 'wave', 'point', 'look', 'speak'] as const) assert.notEqual(c.actions[a].support, 'unsupported', `${f} ${a}`)
    for (const [a, v] of Object.entries(c.actions)) if (v.support !== 'full') assert.ok(v.note, `${f} ${a} needs a note`)
  }
  const stick = generateCharacter({ foundation: 'stickman', seed: 'cap' }).spec
  assert.throws(() => scene({ duration: 3, character: stick, actions: [{ gesture: 'fist', start: 0, end: 2 }] }), /fist[\s\S]*basic/)
})

test('basic motion path: walks, gestures and speech evaluate deterministically', () => {
  for (const f of ['stickman', 'blocky'] as const) {
    const character = generateCharacter({ foundation: f, seed: 'ujang' }).spec
    const sc = scene({ duration: 6, size: [720, 720], character, walks: [{ to: [0.6, 0.2], at: 0.2 }], actions: [{ gesture: 'wave', start: 2.4, end: 3.6 }, { gesture: 'point', start: 3.8, end: 4.8, target: [1.5, 1.2, 0] }], speech: [{ start: 4.9, text: 'halo' }], expressions: [{ name: 'happy', start: 2.4, end: 4 }] })
    const a = evaluateScene(sc), b = evaluateScene(sc)
    assert.equal(a.motionPath, 'basic')
    assert.ok(!a.diagnostics.some(d => d.severity === 'error'), JSON.stringify(a.diagnostics))
    const rec = (e: typeof a, fr: number) => JSON.stringify([e.sample(fr).pose, e.view(fr, 1)])
    for (const fr of [0, 40, 95, 130, 170]) assert.equal(rec(a, fr), rec(b, fr))
    assert.equal(rec(a, 130), (evaluateScene(sc).sample(170), rec(evaluateScene(sc), 130)))
    // The walk actually moves the root, and it ends near the target.
    const end = a.sample(a.frames - 1).world
    assert.ok(Math.hypot(end.pelvis.p[0] - 0.6, end.pelvis.p[2] - 0.2) < 0.08, `${f} ends at ${end.pelvis.p}`)
    for (const k of Object.keys(end).filter(k => /^(foot|ankle)\./.test(k))) assert.ok(end[k].p[1] < 0.12, `${f} ${k} off the floor`)
  }
})

test('a definition written as a JSON file loads through the public API', () => {
  const txt = readFileSync(new URL('../examples/scenes/joni.character.json', import.meta.url), 'utf8')
  assert.equal(loadCharacter(txt).spec.id, (joni as CharacterSpec).id)
})

test('generated character docs are up to date with the parameter table', async () => {
  const { execFileSync } = await import('node:child_process')
  assert.doesNotThrow(() => execFileSync(process.execPath, [fileURLToPath(new URL('../tools/character-docs.ts', import.meta.url)), '--check'], { stdio: 'pipe' }))
})
