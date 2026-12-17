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
