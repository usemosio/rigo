// Multi-actor scenes (scene({ actors }) + evaluateWorld): validation, targets on actors, ownership, determinism.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scene, evaluateScene, evaluateWorld, type SceneSpec } from '../src/scene/index.ts'
import type { CharacterSpec } from '../src/index.ts'
import stylized from '../examples/foundations/stylized.character.json' with { type: 'json' }
import cartoon from '../examples/foundations/cartoon.character.json' with { type: 'json' }
import stickman from '../examples/foundations/stickman.character.json' with { type: 'json' }
import cup from '../examples/scenes/pak-arif-cup.scene.ts'

const table = { center: [0, 0.735, 0] as [number, number, number], size: [1.2, 0.046, 0.4] as [number, number, number] }
const objects = [{ id: 'cup', shape: { kind: 'cylinder' as const, radius: 0.036, height: 0.095 }, at: [0.15, 0.8055, -0.05] as [number, number, number] }]
const base: SceneSpec = {
  duration: 8, fps: 30, size: [640, 360], table, objects,
  actors: {
    arif: { character: stylized as CharacterSpec, start: { at: [-2, 1], facing: Math.PI / 2 }, walks: [{ to: 'table', at: 0.3 }], actions: [{ object: 'cup', hand: 'L', use: 'drink', start: 4, end: 7.8 }], looks: [{ at: { actor: 'joni' }, start: 2.5, end: 3.8 }] },
    joni: { character: cartoon as CharacterSpec, start: { at: [0, -0.7] }, looks: [{ at: { actor: 'arif' }, start: 0.5, end: 7.5 }], actions: [{ gesture: 'wave', hand: 'R', start: 2, end: 3, target: { actor: 'arif' } }] },
    ujang: { character: stickman as CharacterSpec, start: { at: [2.2, 1.4], facing: -Math.PI / 2 }, walks: [{ to: { actor: 'arif', distance: 1.1 }, at: 3.2 }] },
  },
}

test('multi-actor scene(): precise errors', () => {
  const a = base.actors!
  assert.throws(() => scene({ ...base, character: stylized as CharacterSpec }), /either character/)
  assert.throws(() => scene({ ...base, actors: { ...a, joni: { ...a.joni, looks: [{ at: { actor: 'budi' }, start: 0, end: 1 }] } } }), /actors\.joni\.looks\[0\]\.at targets actor "budi"/)
  assert.throws(() => scene({ ...base, actors: { ...a, joni: { ...a.joni, looks: [{ at: { actor: 'joni' }, start: 0, end: 1 }] } } }), /cannot target itself/)
  assert.throws(() => scene({ ...base, actors: { ...a, joni: { ...a.joni, walks: [{ to: 'table', at: 0 }], actions: [{ object: 'cup', start: 5, end: 7 }] } } }), /handled by arif .* and joni .* at the same time/)
  assert.throws(() => scene({ ...base, actors: { ...a, arif: { ...a.arif, walks: [{ to: { actor: 'ujang' }, at: 0.3 }], actions: [] } } }), /cycle: .*arif → ujang → arif|cycle: .*ujang → arif → ujang/)
  assert.throws(() => scene({ duration: 2, character: stylized as CharacterSpec, looks: [{ at: { actor: 'x' }, start: 0, end: 1 }] }), /single-actor scene/)
  assert.throws(() => evaluateScene(scene(base)), /evaluateWorld/)
})

test('evaluateWorld: targets on actors, ownership, determinism in any order', () => {
  const w = evaluateWorld(base), w2 = evaluateWorld(base)
  assert.deepEqual(w.ids, ['arif', 'joni', 'ujang'])
  assert.ok(!w.diagnostics.some(d => d.severity === 'error'), JSON.stringify(w.diagnostics))
  // ujang walked towards arif and stopped ~1.1 m from him, facing him.
  const end = w.sample(w.frames - 1), U = end.actors.ujang.world.pelvis.p, A = end.actors.arif.world.pelvis.p
  assert.ok(Math.abs(Math.hypot(U[0] - A[0], U[2] - A[2]) - 1.1) < 0.25, `distance ${Math.hypot(U[0] - A[0], U[2] - A[2])}`)
  // The cup belongs to arif while he drinks and rests otherwise; the world props follow its owner.
  assert.equal(w.owner('cup', 6 * 30), 'arif'); assert.equal(w.owner('cup', 1 * 30), undefined)
  assert.deepEqual(w.sample(180).props.cup, w.actors.arif.sample(180).props.cup)
  assert.ok(w.sample(180).props.cup.p[1] > objects[0].at[1] + 0.05, 'cup lifted while drinking')
  // joni's gaze follows arif: his eyes turn as arif walks in (gaze channels change between 1 s and 2.5 s).
  const gaze = (f: number) => w.sample(f).actors.joni.pose.face['eye.x'] ?? 0
  assert.notEqual(gaze(30).toFixed(3), gaze(75).toFixed(3))
  const key = (e: typeof w, f: number) => JSON.stringify(e.sample(f))
  const fr = [0, 199, 57, 238, 120, 13]
  assert.deepEqual(fr.map(f => key(w, f)), [...fr].reverse().map(f => key(w2, f)).reverse())
  assert.equal(JSON.stringify(w.view(100, 16 / 9)), JSON.stringify(w2.view(100, 16 / 9)))
})

test('a single-actor scene through evaluateWorld is exactly evaluateScene', () => {
  const w = evaluateWorld(cup), e = evaluateScene(cup)
  for (const f of [0, 150, 359]) {
    assert.equal(JSON.stringify(w.sample(f).actors[w.ids[0]]), JSON.stringify(e.sample(f)))
    assert.equal(JSON.stringify(w.view(f, 9 / 16)), JSON.stringify(e.view(f, 9 / 16)))
  }
})

test('action conflicts: one action per hand at a time; other channels compose', () => {
  const one = (actions: SceneSpec['actions'], extra: Partial<SceneSpec> = {}) => () => scene({ duration: 7, character: stylized as CharacterSpec, table, objects, actions, ...extra })
  assert.throws(one([{ gesture: 'wave', hand: 'R', start: 1, end: 3 }, { gesture: 'point', hand: 'R', start: 2, end: 4 }]), /both use the R hand at the same time \(2–3 s\)/)
  assert.throws(one([{ object: 'cup', start: 2.5, end: 6 }, { gesture: 'wave', hand: 'L', start: 3.5, end: 5 }]), /both use the L hand/) // objects default to L
  assert.doesNotThrow(one([{ object: 'cup', hand: 'L', start: 2.5, end: 6 }, { gesture: 'wave', start: 3.5, end: 5 }], { speech: [{ start: 3.6, text: 'Halo!' }], looks: [{ at: 'camera', start: 3, end: 5 }], walks: [{ to: 'table', at: 0 }] }))
})

test('acting: custom poses, keywords and cues are validated and used; deterministic', async () => {
  const { ACTING_POSES } = await import('../src/scene/index.ts')
  const salute = { L: ACTING_POSES.idle.L, R: { abd: 0.9, flex: 1.9, elbow: 2.2, twist: 0.4, hand: 'open' as const }, nod: -0.05, face: { smile: 0.4 } }
  const spec = (acting: SceneSpec['acting']) => ({ duration: 4, character: stylized as CharacterSpec, speech: [{ start: 0.3, end: 2.5, text: 'Siap, komandan! Laksanakan.' }], acting })
  assert.throws(() => scene(spec({ style: 'cartoon', cues: [{ pose: 'shurg', at: 1 }] })), /"shurg" is not a pose \(did you mean "shrug"/)
  assert.throws(() => scene(spec({ style: 'cartoon', poses: { bad: { ...salute, R: { ...salute.R, flex: 9 } } } })), /poses\.bad\.R\.flex must be a number/)
  assert.throws(() => scene(spec({ style: 'cartoon', keywords: [{ words: ['siap'], pose: 'nope' }] })), /keywords\[0\]\.pose "nope"/)
  const acted = { style: 'cartoon' as const, poses: { salute }, keywords: [{ words: ['siap', 'komandan'], pose: 'salute' }], cues: [{ pose: 'proud', at: 3, hold: 0.6 }] }
  const a = evaluateScene(scene(spec(acted))), b = evaluateScene(scene(spec(acted))), plain = evaluateScene(scene(spec(undefined)))
  const elbow = (e: typeof a, t: number) => e.sampleAt(t).pose.local['elbow.R'].q
  // The keyword rule put the salute (elbow bent ~2.2 rad) on the first phrase; the plain scene keeps a relaxed elbow.
  const bend = (q: readonly number[]) => 2 * Math.acos(Math.min(1, Math.abs(q[3])))
  assert.ok(bend(elbow(a, 0.9)) > 1.6, `salute elbow ${bend(elbow(a, 0.9))}`)
  assert.ok(bend(elbow(plain, 0.9)) < 0.8)
  for (const t of [0.2, 1.1, 2.9, 3.4, 3.9]) assert.equal(JSON.stringify(a.sampleAt(t).pose), JSON.stringify(b.sampleAt(t).pose))
  // hold: back to idle after 0.6 s.
  assert.ok(Math.abs(bend(elbow(a, 3.95)) - bend(elbow(plain, 3.95))) < 0.35)
})

test('a long hold stays a hold, and a held object follows the acted hand smoothly', () => {
  const sc = scene({ duration: 10, character: stylized as CharacterSpec, start: { at: [-0.32, -0.506] },
    table: { center: [0, 0.735, 0], size: [1.6, 0.046, 0.5] }, objects: [{ id: 'kopi', shape: { kind: 'cylinder', radius: 0.038, height: 0.1 }, at: [-0.18, 0.808, 0.06] }],
    actions: [{ object: 'kopi', hand: 'L', start: 0.4, end: 9.6, present: { offset: [-0.1, -0.1, -0.1] } }],
    speech: [{ start: 2, end: 6, text: 'Kopi ini? Rahasianya cuma satu, diseduh pelan-pelan.' }],
    acting: { style: 'cartoon', auto: false, timing: 'smooth', cues: [{ pose: 'present', at: 2 }, { pose: 'shrug', at: 3.5 }, { pose: 'count', at: 5 }] } })
  const e = evaluateScene(sc)
  assert.ok(!e.diagnostics.some(d => d.severity !== 'info'), JSON.stringify(e.diagnostics.map(d => d.code)))
  // Lifted from about 3 s to 7 s (reach and return at a natural pace, the rest is the hold).
  const off = (t: number) => e.sampleAt(t).metrics.offset
  for (const t of [3.2, 5, 6.8]) assert.ok(off(t) > 0.2, `held at ${t}: ${off(t)}`)
  let gap0 = -1, maxStep = 0, maxAccel = 0, prev: number[] | undefined, prevStep = 0
  for (let f = 0; f < e.frames; f++) {
    const s = e.sample(f), c = s.props.kopi.p, g = s.sockets['grip.L']
    if (s.metrics.offset > 0.2) { const gap = Math.hypot(c[0] - g[0], c[1] - g[1], c[2] - g[2]); if (gap0 < 0) gap0 = gap; assert.ok(Math.abs(gap - gap0) < 0.004, `the cup slips in the hand at ${f}: ${gap} vs ${gap0}`) }
    if (prev) { const st = Math.hypot(c[0] - prev[0], c[1] - prev[1], c[2] - prev[2]); maxStep = Math.max(maxStep, st); maxAccel = Math.max(maxAccel, Math.abs(st - prevStep)); prevStep = st }
    prev = [...c]
  }
  assert.ok(maxStep < 0.06, `cup speed ${maxStep * 30} m/s`)
  assert.ok(maxAccel < 0.012, `cup jerk: step changes by ${maxAccel} m between frames`)
})

test('acting hands never go through the head (big-headed and normal characters, every library pose and transition)', async () => {
  const { ACTING_POSE_NAMES } = await import('../src/scene/index.ts')
  const { qConj, qRotate } = await import('../src/core/math.ts')
  const big = { ...(cartoon as CharacterSpec), id: 'bighead', proportions: { ...((cartoon as CharacterSpec).proportions ?? {}), headRatio: 0.4 } }
  for (const ch of [big, stylized as CharacterSpec]) {
    const names = [...ACTING_POSE_NAMES]
    const e = evaluateScene(scene({ duration: names.length, character: ch, blinks: false, acting: { style: 'cartoon', auto: false, cues: names.map((pose, i) => ({ pose, at: i + 0.05 })) } }))
    const d = e.rig.dims, hs = ((e.recipe as unknown as { style: { figure: { head: { scale: number[] } } } }).style.figure.head.scale)
    let worst = 0, at = ''
    for (let f = 0; f < e.frames; f += 2) {
      const w = e.sample(f).world, hd = w.head, off = qRotate(hd.q, [0, d.headCenter, 0]), c = [hd.p[0] + off[0], hd.p[1] + off[1], hd.p[2] + off[2]]
      for (const side of ['L', 'R']) for (const p of [w[`wrist.${side}`].p, e.sample(f).sockets[`grip.${side}`]]) {
        const l = qRotate(qConj(hd.q), [p[0] - c[0], p[1] - c[1], p[2] - c[2]]), r = d.headRadius
        const pen = (1 - Math.hypot(l[0] / (r * hs[0]), l[1] / (r * hs[1]), l[2] / (r * hs[2]))) * r
        if (pen > worst) { worst = pen; at = `${names[Math.floor(f / 30)]} f${f}` }
      }
    }
    assert.ok(worst < 0.004, `${ch.id}: a hand is ${(worst * 1000).toFixed(0)} mm inside the head (${at})`)
  }
})

// Handover: a give on one actor and a receive (from) on the other.
import { handSdf, handSurface } from '../src/core/handmodel.ts'
import { sdfFn } from '../src/core/grasp.ts'
import { transformPoint } from '../src/core/math.ts'
const hoObjects = [{ id: 'cup', shape: { kind: 'cylinder' as const, radius: 0.036, height: 0.095 }, at: [0.12, 0.8055, -0.08] as [number, number, number] }]
const handover: SceneSpec = {
  duration: 13, fps: 30, size: [640, 360], table, objects: hoObjects,
  actors: {
    joni: { character: cartoon as CharacterSpec, start: { at: [0.05, -0.5], facing: 0 }, actions: [{ object: 'cup', hand: 'R', start: 1, end: 6.5, give: { actor: 'arif' } }] },
    arif: { character: stylized as CharacterSpec, start: { at: [0.05, 0.52], facing: Math.PI }, actions: [{ object: 'cup', hand: 'R', from: 'joni', end: 12.5, use: 'drink' }] },
  },
}

test('handover: precise errors', () => {
  const a = handover.actors!
  assert.throws(() => scene({ ...handover, actors: { ...a, arif: { ...a.arif, actions: [{ object: 'cup', hand: 'R', from: 'joni', start: 2, end: 12.5 }] } } }), /start is derived/)
  assert.throws(() => scene({ ...handover, actors: { ...a, joni: { ...a.joni, actions: [{ object: 'cup', hand: 'R', start: 1, end: 6.5 }] } } }), /joni needs exactly one action .*give: \{ actor: 'arif' \}/)
  assert.throws(() => scene({ ...handover, actors: { ...a, arif: { ...a.arif, actions: [] } } }), /arif needs an action \{ object: 'cup', from: 'joni', end \}/)
  assert.throws(() => scene({ ...handover, actors: { ...a, arif: { ...a.arif, actions: [{ object: 'cup', hand: 'R', from: 'joni', end: 6 }] } } }), /needs at least .* as its end/)
  assert.throws(() => scene({ ...handover, actors: { ...a, joni: { ...a.joni, actions: [{ object: 'cup', hand: 'R', start: 1, end: 6.5, use: 'drink', give: { actor: 'arif' } }] } } }), /cannot also drink/)
  assert.throws(() => scene({ duration: 8, table, objects: hoObjects, character: stylized as CharacterSpec, actions: [{ object: 'cup', start: 1, end: 6, give: { actor: 'x' } }] }), /single-actor scene/)
  assert.throws(() => scene({ duration: 8, table, objects: hoObjects, character: stylized as CharacterSpec, actions: [{ object: 'cup', start: 1, end: 6, place: [2, 0.8, 0] }] }), /must be on the table top/)
})

test('handover: derived timing, ownership, a still object at the exchange, no hand in a hand or in the cup, deterministic', () => {
  const sc = scene(handover), r = sc.actors!.arif.actions![0] as { start: number }
  assert.ok(r.start > 3 && r.start < 4.5, `derived start ${r.start}`)
  const w = evaluateWorld(sc), w2 = evaluateWorld(handover)
  assert.ok(!w.diagnostics.some(d => d.severity !== 'info'), JSON.stringify(w.diagnostics))
  assert.equal(w.owner('cup', 20), undefined); assert.equal(w.owner('cup', 100), 'joni'); assert.equal(w.owner('cup', 300), 'arif'); assert.equal(w.owner('cup', 385), undefined)
  // The object never jumps (≤ 5 cm per frame, the speed of a normal lift) and ends where arif put it down, on the table.
  let prev = w.sample(0).props.cup.p
  for (let f = 1; f < w.frames; f++) { const p = w.sample(f).props.cup.p; assert.ok(Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]) < 0.05, `jump at ${f}`); prev = p }
  assert.ok(Math.abs(prev[1] - 0.8055) < 1e-6 && Math.hypot(prev[0] - 0.12, prev[2] + 0.08) > 0.1, `placed at ${prev}`)
  // From arif's contact to joni's release the object is held still at the handover point (both evaluations agree).
  const still = w.actors.joni.sample(150).props.cup.p
  for (let f = 150; f <= 175; f++) { const j = w.actors.joni.sample(f).props.cup.p, a = w.actors.arif.sample(f).props.cup.p; assert.ok(Math.hypot(j[0] - still[0], j[1] - still[1], j[2] - still[2]) < 1e-3 && Math.hypot(a[0] - still[0], a[1] - still[1], a[2] - still[2]) < 1e-3, `frame ${f}`) }
  // Neither hand enters the other or the cup while both hold it.
  let inHand = 0, inCup = 0
  for (let f = 130; f < 200; f += 2) {
    const cs = sdfFn(hoObjects[0].shape, w.sample(f).props.cup)
    for (const [A, B] of [['arif', 'joni'], ['joni', 'arif']]) {
      const pa = w.actors[A].performance as any, pb = w.actors[B].performance as any, sa = pa.sample(f), sb = pb.sample(f)
      const sd = handSdf(pb.plan.hands.R, sb.world['wrist.R'], sb.hands.R)
      for (const v of handSurface(pa.plan.hands.R, sa.hands.R, true)) { const p = transformPoint(sa.world['wrist.R'], v); inHand = Math.max(inHand, -sd(p)); inCup = Math.max(inCup, -cs(p)) }
    }
  }
  assert.ok(inHand < 5e-4 && inCup < 5e-4, `hand in hand ${inHand}, hand in cup ${inCup}`)
  const fr = [0, 330, 160, 90, 175, 389]
  assert.deepEqual(fr.map(f => JSON.stringify(w.sample(f))), [...fr].reverse().map(f => JSON.stringify(w2.sample(f))).reverse())
})

test('handover out of reach is reported as an error with the distance to close', () => {
  const a = handover.actors!
  const w = evaluateWorld({ ...handover, actors: { ...a, arif: { ...a.arif, start: { at: [0.05, 1.4], facing: Math.PI } } } })
  const d = w.diagnostics.find(x => x.code === 'HANDOVER_INCOMPLETE')
  assert.ok(d && d.severity === 'error' && /closer/.test(d.suggestion), JSON.stringify(w.diagnostics))
})

test('space: bodies passing through each other or the table are reported with the time and a fix', () => {
  const w = evaluateWorld({ duration: 3, fps: 30, size: [320, 240], table, actors: {
    a: { character: stylized as CharacterSpec, start: { at: [-1.5, 1] }, walks: [{ to: [1.5, 1], at: 0.2 }] },
    b: { character: cartoon as CharacterSpec, start: { at: [0, 1] } },
    c: { character: stickman as CharacterSpec, start: { at: [0.3, 0] } },
  } })
  const o = w.diagnostics.find(d => d.code === 'ACTORS_OVERLAP'), t = w.diagnostics.find(d => d.code === 'ACTOR_IN_TABLE')
  assert.ok(o && o.actor === 'a' && o.target === 'b' && /do not cross/.test(o.suggestion), JSON.stringify(w.diagnostics))
  assert.ok(t && t.actor === 'c', JSON.stringify(w.diagnostics))
})

test('phonesFromAlignment: TTS character timing drives the mouth at the voice\'s exact times', async () => {
  const { phonesFromAlignment } = await import('../src/scene/index.ts')
  const al = { characters: ['M', 'a', ' ', 'u', '!'], character_start_times_seconds: [0, 0.1, 0.2, 0.25, 0.4], character_end_times_seconds: [0.1, 0.2, 0.25, 0.4, 0.45] }
  const ph = phonesFromAlignment(al, 2)
  assert.deepEqual(ph.map(p => p[2]), ['m', 'a', 'u'])
  assert.deepEqual(ph.map(p => +p[0].toFixed(3)), [2, 2.1, 2.25])
  assert.throws(() => phonesFromAlignment({ ...al, character_end_times_seconds: [0] }), /same length/)
  const ev = evaluateScene({ duration: 3, character: stylized as CharacterSpec, speech: [{ start: 2, phones: ph }] })
  assert.ok((ev.sampleAt(2.15).pose.face['mouth.open'] ?? 0) > (ev.sampleAt(1).pose.face['mouth.open'] ?? 0) + 0.1)
  assert.ok((ev.sampleAt(2.03).pose.face['mouth.open'] ?? 1) < 0.1, 'lips sealed on m')
})

test('an object put somewhere else is taken from there next (single actor, and across actors after a handover)', () => {
  const single = evaluateScene({ duration: 12, fps: 30, size: [320, 240], table, objects: hoObjects, character: stylized as CharacterSpec, start: { at: [0.1, 0.5], facing: Math.PI },
    actions: [{ object: 'cup', hand: 'R', start: 0.5, end: 5, place: [0.25, 0.8055, 0.05] }, { object: 'cup', hand: 'R', start: 6, end: 11 }] })
  for (const f of [180, 200, 359]) assert.ok(Math.hypot(single.sample(f).props.cup.p[0] - 0.25, single.sample(f).props.cup.p[2] - 0.05) < 1e-6 || single.sample(f).props.cup.p[1] > 0.81, `frame ${f}`)
  assert.ok(single.sample(260).props.cup.p[1] > 0.85, 'lifted again from the new place')
  const a = handover.actors!
  const w = evaluateWorld({ ...handover, duration: 20, actors: { ...a,
    arif: { ...a.arif, actions: [{ object: 'cup', hand: 'R', from: 'joni', end: 11, place: [0.04, 0.8055, 0.02] }] },
    joni: { ...a.joni, actions: [...a.joni.actions!, { object: 'cup', hand: 'L', start: 12, end: 18 }] } } })
  assert.ok(!w.diagnostics.some(d => d.severity === 'error'), JSON.stringify(w.diagnostics.filter(d => d.severity === 'error')))
  // Same bound as a fresh take of an object resting there (this cartoon arm's presentation lift is ~6 cm per frame).
  let prev = w.sample(0).props.cup.p
  for (let f = 1; f < w.frames; f++) { const p = w.sample(f).props.cup.p; assert.ok(Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]) < 0.07, `jump at ${f}`); prev = p }
  assert.ok(w.sample(15 * 30).props.cup.p[1] > 0.85, 'joni lifts it from where arif put it')
})

// FACS catalog, head gestures, listening, and low-level overrides.
test('facial catalog: names, custom AUs, beats, speech precedence, precise errors', () => {
  const base = { duration: 6, fps: 30, size: [320, 240] as [number, number], character: cartoon as CharacterSpec }
  const ev = evaluateScene({ ...base, expressions: [{ name: 'skeptical', start: 0.5, end: 3 }, { name: 'wink', start: 4 }, { aus: { AU12_L: 0.6 }, start: 5, end: 6 }] })
  const f1 = ev.sampleAt(2).pose.face, f2 = ev.sampleAt(4.3).pose.face
  assert.ok((f1['brow.L'] ?? 0) - (f1['brow.R'] ?? 0) > 0.3, 'skeptical raises one brow')
  assert.ok((f2['lid.L'] ?? 0) > 0.8 && (f2['lid.R'] ?? 0) < 0.3, 'wink closes one eye')
  assert.ok((ev.sampleAt(5.1).pose.face['lid.L'] ?? 0) < 0.3, 'the wink beat is over')
  assert.ok((ev.sampleAt(5.6).pose.face.smile ?? 0) > 0.2)
  // While speaking, the mouth part of an expression gives way to the lip-sync.
  const quiet = evaluateScene({ ...base, expressions: [{ name: 'curious', start: 0, end: 6 }] }), talking = evaluateScene({ ...base, expressions: [{ name: 'curious', start: 0, end: 6 }], speech: [{ start: 1, end: 5, text: 'aaaa aaaa' }] })
  assert.ok(Math.abs((quiet.sampleAt(3).pose.face['brow.L'] ?? 0) - (talking.sampleAt(3).pose.face['brow.L'] ?? 0)) < 1e-9, 'brows unaffected by speech')
  assert.throws(() => scene({ ...base, expressions: [{ name: 'skeptic', start: 0, end: 1 }] }), /unknown expression "skeptic" \(did you mean "skeptical"\?\)/)
  assert.throws(() => scene({ ...base, expressions: [{ aus: { AU99: 1 }, start: 0, end: 1 }] }), /unknown Action Unit AU99/)
  // Classic names keep their classic preset (backward compatible).
  const happy = evaluateScene({ ...base, expressions: [{ name: 'happy', start: 0, end: 6 }] }).sampleAt(3).pose.face.smile ?? 0
  assert.ok(Math.abs(happy - 0.62) < 0.05, `classic happy ${happy}`)
})

test('head gestures: a nod pitches the head down and back; overlaps refused; deterministic', () => {
  const base = { duration: 4, fps: 30, size: [320, 240] as [number, number], character: stylized as CharacterSpec, blinks: false as const }
  const plain = evaluateScene(base), nod = evaluateScene({ ...base, head: [{ gesture: 'nod', at: 1 }] })
  const fwdY = (e: typeof plain, t: number) => { const q = e.sampleAt(t).world.head.q, x = q[0], y = q[1], z = q[2], w = q[3]; return 2 * (y * z - w * x) }
  assert.ok(fwdY(nod, 1.26) < fwdY(plain, 1.26) - 0.1, 'head pitched down at the nod')
  assert.ok(Math.abs(fwdY(nod, 2.5) - fwdY(plain, 2.5)) < 1e-9, 'back after the nod')
  assert.equal(JSON.stringify(nod.sampleAt(1.3)), JSON.stringify(evaluateScene({ ...base, head: [{ gesture: 'nod', at: 1 }] }).sampleAt(1.3)))
  assert.throws(() => scene({ ...base, head: [{ gesture: 'shake', at: 1 }, { gesture: 'nod', at: 1.5 }] }), /one head gesture at a time/)
  assert.throws(() => scene({ ...base, head: [{ gesture: 'nood', at: 1 }] }), /did you mean "nod"/)
})

test('overrides: faceKeys and poseKeys win over procedural motion, blend back, follow held objects, stay seekable', () => {
  const base = { duration: 5, fps: 30, size: [320, 240] as [number, number], character: stylized as CharacterSpec, blinks: false as const, expressions: [{ name: 'happy' as const, start: 0, end: 5 }] }
  const ev = evaluateScene({ ...base, faceKeys: [{ channel: 'smile', keys: [[1, -0.8], [2, -0.8]] }, { channel: 'body.stretch', keys: [[3, 0.3]], ease: 'step' }], poseKeys: [{ joint: 'elbow.R', keys: [[1, [-1.2, 0, 0]], [2, [-1.2, 0, 0]]] }] })
  const plain = evaluateScene(base)
  assert.ok(Math.abs((ev.sampleAt(1.5).pose.face.smile ?? 0) + 0.8) < 1e-9, 'override wins inside the keys')
  assert.ok(Math.abs((ev.sampleAt(2.5).pose.face.smile ?? 0) - (plain.sampleAt(2.5).pose.face.smile ?? 0)) < 1e-9, 'procedural after the blend')
  assert.ok(Math.abs((ev.sampleAt(3).pose.face['body.stretch'] ?? 0) - 0.3) < 1e-9)
  const w = (e: typeof ev, t: number) => e.sampleAt(t).world['wrist.R'].p
  assert.ok(Math.hypot(...w(ev, 1.5).map((v, i) => v - w(plain, 1.5)[i]) as [number, number, number]) > 0.05, 'elbow override moves the hand')
  assert.ok(Math.hypot(...ev.sampleAt(1.5).sockets['grip.R'].map((v, i) => v - w(ev, 1.5)[i]) as [number, number, number]) < 0.2, 'sockets follow the overridden pose')
  assert.equal(JSON.stringify(ev.sampleAt(1.7)), JSON.stringify(evaluateScene({ ...base, faceKeys: [{ channel: 'smile', keys: [[1, -0.8], [2, -0.8]] }, { channel: 'body.stretch', keys: [[3, 0.3]], ease: 'step' }], poseKeys: [{ joint: 'elbow.R', keys: [[1, [-1.2, 0, 0]], [2, [-1.2, 0, 0]]] }] }).sampleAt(1.7)))
})

test('listening: nods at the speaker\'s phrase ends and looks at them, never over authored cues', () => {
  const spec: SceneSpec = { duration: 8, fps: 30, size: [320, 240], actors: {
    a: { character: stylized as CharacterSpec, start: { at: [-0.6, 0], facing: 1.3 }, speech: [{ start: 0.5, end: 3, text: 'Halo, apa kabar? Aku baik.' }] },
    b: { character: cartoon as CharacterSpec, start: { at: [0.6, 0], facing: -1.3 }, listen: true, head: [{ gesture: 'shake', at: 2.5 }] },
  } }
  const w = evaluateWorld(spec), bs = w.actors.b.scene
  const nods = (bs.head ?? []).filter(h => h.gesture === 'nod_small')
  assert.ok(nods.length >= 1, JSON.stringify(bs.head))
  assert.ok((bs.head ?? []).some(h => h.gesture === 'shake' && h.at === 2.5), 'authored gesture kept')
  assert.ok((bs.expressions ?? []).some(e => e.name === 'raise_eyebrows'), 'brow flash after the question')
  assert.ok((bs.looks ?? []).some(l => typeof l.at === 'object' && !Array.isArray(l.at) && (l.at as { actor: string }).actor === 'a'))
  assert.throws(() => scene({ duration: 2, character: stylized as CharacterSpec, listen: true } as SceneSpec), /single-actor scene/)
})

test('basic-path characters (stickman, blocky) hold objects on the hand socket; handovers refused with a fix', () => {
  const tableB = { center: [0, 0.6, 0.45] as [number, number, number], size: [1.4, 0.05, 0.5] as [number, number, number] }
  const objs = [{ id: 'box', shape: { kind: 'box' as const, size: [0.12, 0.12, 0.12] as [number, number, number] }, at: [0.35, 0.685, 0.35] as [number, number, number] }]
  const w = evaluateWorld({ duration: 6, fps: 30, size: [320, 240], table: tableB, objects: objs, actors: { s: { character: stickman as CharacterSpec, start: { at: [0.45, -0.1] }, actions: [{ object: 'box', hand: 'L', start: 0.8, end: 5.2, place: [0.5, 0.685, 0.5] }] } } })
  assert.equal(w.owner('box', 90), 's')
  const f = w.sampleAt(3), g = f.actors.s.sockets['grip.L']
  assert.ok(Math.hypot(g[0] - f.props.box.p[0], g[1] - f.props.box.p[1], g[2] - f.props.box.p[2]) < 1e-6, 'the box is on the hand socket')
  const end = w.sampleAt(5.9).props.box.p
  assert.ok(Math.hypot(end[0] - 0.5, end[2] - 0.5) < 1e-6 && Math.abs(end[1] - 0.685) < 1e-6, `placed at ${end}`)
  assert.throws(() => scene({ duration: 8, fps: 30, size: [320, 240], table: tableB, objects: objs, actors: {
    s: { character: stickman as CharacterSpec, start: { at: [0.45, -0.1] }, actions: [{ object: 'box', hand: 'L', start: 0.5, end: 5, give: { actor: 'c' } }] },
    c: { character: cartoon as CharacterSpec, start: { at: [-0.45, -0.1] }, actions: [{ object: 'box', hand: 'R', from: 's', end: 7.9 }] } } }), /handovers need articulated hands/)
})

test('appearance-only changes reuse the motion plan (identical poses, new look); motion changes plan again', () => {
  const base: SceneSpec = { duration: 6, fps: 30, size: [320, 240], table, objects: hoObjects, character: stylized as CharacterSpec, start: { at: [0.1, 0.5], facing: Math.PI }, actions: [{ object: 'cup', hand: 'R', start: 0.5, end: 5 }] }
  const a = evaluateScene(base)
  const recolour = { ...base, character: { ...(stylized as CharacterSpec), top: { ...(stylized as CharacterSpec).top, color: '#123456' }, hair: { style: 'bob' as const, color: '#ff0000' } } }
  const t0 = performance.now(), b = evaluateScene(recolour), dt = performance.now() - t0
  assert.ok(dt < 100, `recolour re-evaluated in ${dt.toFixed(0)} ms`)
  assert.notEqual(a.recipe, b.recipe)
  for (const f of [0, 60, 150]) assert.equal(JSON.stringify(a.sample(f)), JSON.stringify(b.sample(f)))
  const moved = evaluateScene({ ...base, actions: [{ object: 'cup', hand: 'R', start: 0.8, end: 5 }] })
  assert.notEqual(JSON.stringify(moved.sample(60).world), JSON.stringify(a.sample(60).world))
})

test('acting quiet windows: no automatic poses inside, validated; null overrides remove generated fields', async () => {
  const { generateCharacter } = await import('../src/index.ts')
  const lines = [{ start: 0.5, end: 3.5, text: 'Ini contoh kalimat yang cukup panjang untuk pose.' }]
  const loud = evaluateScene({ duration: 5, character: stylized as CharacterSpec, speech: lines, acting: 'cartoon' })
  const calm = evaluateScene({ duration: 5, character: stylized as CharacterSpec, speech: lines, acting: { style: 'cartoon', quiet: [{ start: 0, end: 4 }] } })
  const idle = evaluateScene({ duration: 5, character: stylized as CharacterSpec, speech: lines, acting: { style: 'cartoon', auto: false } })
  const wr = (e: typeof loud, t: number) => e.sampleAt(t).world['wrist.R'].p
  const d = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
  assert.ok(d(wr(calm, 2.5), wr(idle, 2.5)) < 0.03 && d(wr(loud, 2.5), wr(idle, 2.5)) > d(wr(calm, 2.5), wr(idle, 2.5)), 'quiet keeps the arms near idle')
  assert.throws(() => scene({ duration: 5, character: stylized as CharacterSpec, acting: { style: 'cartoon', quiet: [{ start: 3, end: 2 }] } }), /quiet\[0\]/)
  let seed = 0; while (!generateCharacter({ foundation: 'stylized', seed }).spec.headwear) seed++
  const plain = generateCharacter({ foundation: 'stylized', seed, overrides: { headwear: null, accessories: [] } }).spec
  assert.ok(!('headwear' in plain) && plain.accessories!.length === 0)
})
