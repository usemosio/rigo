// M7 · acting system: seats, carrying, handover sockets, masks, personality, run, speech, enter/exit, keyframes.
import test from 'node:test'
import assert from 'node:assert/strict'
import { character, compile, rigFromRecipe, sample, scoreFromTuples, dist, anchor, qY, type PropDef, type Recipe, stanceWindows, seconds } from '../src/index.ts'
import type { TrackTuple } from '../src/core/score.ts'

const human = (personality?: Parameters<typeof character>[0]['personality']) => character({ id: 'tester', proportions: { height: 1.6, headRatio: 0.24 }, personality })
const plan = (r: Recipe, tracks: TrackTuple[], frames: number, world: Record<string, [number, number, number]> = {}, props: PropDef[] = []) =>
  compile({ rig: rigFromRecipe(r), score: scoreFromTuples({ fpsNum: 24, fpsDen: 1, durationFrames: frames }, tracks), world, props, seed: 5, recipe: r })

test('sit then stand: pelvis lands on the seat, feet stay planted, anticipation lean, back to standing height', () => {
  const r = human()
  const seat: [number, number, number] = [0, 0.45, -0.3]
  const p = plan(r, [['sit', 0, 60, { seat: 'chair' }], ['stand', 60, 96, {}]], 120, { chair: seat })
  const d = p.rig.dims
  const s30 = sample(p, 30), s110 = sample(p, 110)
  assert.ok(Math.abs(s30.world.pelvis.p[1] - (seat[1] + d.hipDrop + 0.03 * d.height)) < 0.01, `seated pelvis y ${s30.world.pelvis.p[1]}`)
  assert.ok(Math.abs(s30.world.pelvis.p[2] - seat[2]) < 0.02, 'pelvis over the seat')
  assert.ok(Math.abs(s110.world.pelvis.p[1] - d.pelvisHeight) < 0.02, 'standing again')
  let drift = 0
  const f0 = sample(p, 0).sockets['sole.L']
  for (let f = 0; f < 120; f++) drift = Math.max(drift, dist(sample(p, f).sockets['sole.L'], f0))
  assert.ok(drift < 1e-9, `planted sole drift ${drift}`)
  const lean = (f: number) => { const q = sample(p, f).pose.local.chest.q; return 2 * Math.asin(q[0]) }
  assert.ok(lean(66) > lean(30) + 0.1, 'leans forward before rising (anticipation)')
})

test('two-hand carry: the newspaper follows both hands (read → lap), then place leaves it at the target', () => {
  const r = human()
  const paper: PropDef = { id: 'paper', model: 'newspaper', handle: [0, 0, 0], sockets: { left: [-0.19, 0, 0], right: [0.19, 0, 0] }, rest: anchor([0, 1, 0.4]) }
  const p = plan(r, [['carry', 0, 48, { prop: 'paper', hands: 'both', at: 'read', attached: true }], ['carry', 48, 96, { prop: 'paper', hands: 'both', at: 'lap' }], ['place', 96, 132, { prop: 'paper', target: 'table' }]], 160, { table: [0.5, 0.5, 0.3] }, [paper])
  for (const f of [10, 40, 80, 100]) {
    const s = sample(p, f), a = s.pose.props.paper
    const l = [a.p[0] + 0, a.p[1], a.p[2]]
    void l
    assert.ok(s.pose.holding?.includes('paper'), `held at ${f}`)
    // Both grip sockets sit on the paper's left/right sockets (no sliding of the prop toward a hand).
    const q = a.q, rot = (v: [number, number, number]) => { const [x, y, z, w] = q; const ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2]; return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x] as [number, number, number] }
    const L = rot([-0.19, 0, 0]), R = rot([0.19, 0, 0])
    const mid = [(s.sockets['grip.L'][0] + s.sockets['grip.R'][0]) / 2, (s.sockets['grip.L'][1] + s.sockets['grip.R'][1]) / 2, (s.sockets['grip.L'][2] + s.sockets['grip.R'][2]) / 2] as const
    assert.ok(dist([a.p[0] + (L[0] + R[0]) / 2, a.p[1] + (L[1] + R[1]) / 2, a.p[2] + (L[2] + R[2]) / 2], mid) < 1e-9)
    assert.ok(dist(s.sockets['grip.L'], s.sockets['grip.R']) > 0.3, 'hands apart on the sheet')
  }
  assert.ok(sample(p, 30).pose.props.paper.p[1] > sample(p, 80).pose.props.paper.p[1] + 0.25, 'lowered from reading height to the lap')
  const end = sample(p, 150).pose
  assert.ok(!end.holding?.includes('paper'))
  assert.ok(dist(end.props.paper.p, [0.5, 0.5, 0.3]) < 1e-9, 'rests exactly at the place target')
})

test('take: the prop stays put until the hand closes on it, then follows; carry without take is diagnosed', () => {
  const r = human()
  const cupP: PropDef = { id: 'mug', model: 'cup', handle: [-0.06, 0.05, 0], rest: anchor([-0.15, 0.95, 0.35]) }
  const p = plan(r, [['take', 0, 40, { prop: 'mug', hand: 'right' }], ['carry', 40, 90, { prop: 'mug', hand: 'right', at: 'offer' }]], 100, {}, [cupP])
  assert.deepEqual(sample(p, 10).pose.props.mug.p, cupP.rest.p)
  assert.ok(!sample(p, 10).pose.holding?.includes('mug') && sample(p, 30).pose.holding?.includes('mug'))
  assert.ok(dist(sample(p, 90).pose.props.mug.p, cupP.rest.p) > 0.05, 'carried away')
  const bad = plan(r, [['carry', 0, 40, { prop: 'mug' }]], 48, {}, [cupP])
  assert.ok(bad.diagnostics.some(d => d.code === 'CARRY_WITHOUT_TAKE'))
})

test('masks: a speak gesture limited to the right arm leaves the left arm alone', () => {
  const r = human()
  const a = plan(r, [['talk', 0, 72, {}]], 72), b = plan(r, [['talk', 0, 72, { mask: ['arm.R', 'face'] }]], 72), none = plan(r, [], 72)
  assert.ok(dist(sample(a, 40).sockets['grip.L'], sample(none, 40).sockets['grip.L']) > 0.05)
  assert.ok(dist(sample(b, 40).sockets['grip.L'], sample(none, 40).sockets['grip.L']) < 1e-9)
  assert.ok(dist(sample(b, 40).sockets['grip.R'], sample(none, 40).sockets['grip.R']) > 0.05)
})

test('personality: the same walk intent differs (elderly: shorter, more steps and a stoop; energetic: fewer, bouncier)', () => {
  const walk: TrackTuple[] = [['walkTo', 0, 96, { target: 'm' }]]
  const el = plan(human('elderly'), walk, 96, { m: [1.6, 0, 0] }), en = plan(human('energetic'), walk, 96, { m: [1.6, 0, 0] })
  assert.ok(el.feet!.steps.length > en.feet!.steps.length, `${el.feet!.steps.length} vs ${en.feet!.steps.length}`)
  const pitch = (p: typeof el) => 2 * Math.asin(sample(p, 48).pose.local.spine.q[0])
  assert.ok(pitch(el) > pitch(en) + 0.05, 'elderly stoops')
  assert.ok(Math.abs(sample(el, 95).pose.root.p[0] - 1.6) < 0.01 && Math.abs(sample(en, 95).pose.root.p[0] - 1.6) < 0.01, 'both arrive')
})

test('runTo: higher cadence with flight phases; arrives on time', () => {
  const r = human()
  const p = plan(r, [['runTo', 0, 48, { target: 'm' }]], 48, { m: [3, 0, 0] })
  const t0 = 0, t1 = seconds(48, { fpsNum: 24, fpsDen: 1 })
  assert.ok(p.root.segs[0].kind === 'run')
  const steps = p.feet!.steps.length / (t1 - t0)
  assert.ok(steps > 2.4, `cadence ${steps}/s`)
  let flight = 0
  for (let f = 4; f < 44; f++) { const c = sample(p, f).pose.contacts.filter(x => x.target === 'floor').length; if (c === 0) flight++ }
  assert.ok(flight > 0, 'both feet off the ground at times')
  assert.ok(stanceWindows(p.feet!, 'L', t0, t1).length >= 2)
})

test('speak: timed visemes shape the mouth; without them the compiler says it is not lip sync', () => {
  const r = human()
  const lip = plan(r, [['speak', 0, 48, { visemes: [{ t: 0.0, v: 'M' }, { t: 0.5, v: 'A' }, { t: 1.0, v: 'O' }, { t: 1.5, v: 'M' }] }]], 48)
  assert.ok(!lip.diagnostics.some(d => d.code === 'PROCEDURAL_MOUTH'))
  assert.ok(sample(lip, 15).pose.face['mouth.open'] > 0.5, 'A is open')
  assert.ok(sample(lip, 28).pose.face['mouth.round'] > 0.5, 'O is round')
  const proc = plan(r, [['speak', 0, 48, { text: 'Halo semua' }]], 48)
  assert.ok(proc.diagnostics.some(d => d.code === 'PROCEDURAL_MOUTH' && d.severity === 'info'))
})

test('enter starts off-screen and walks in; exit leaves the frame', () => {
  const r = human()
  const p = plan(r, [['enter', 0, 72, { to: 'mark', from: 'left' }], ['exit', 96, 168, { to: 'right' }]], 168, { mark: [0, 0, 0] })
  assert.ok(sample(p, 0).pose.root.p[0] < -3)
  assert.ok(Math.abs(sample(p, 72).pose.root.p[0]) < 0.01)
  assert.ok(sample(p, 167).pose.root.p[0] > 3)
})

test('nod, shakeHead and glanceAt move the head and return; pose keyframes interpolate', () => {
  const r = human()
  const none = plan(r, [], 96)
  const nod = plan(r, [['nod', 0, 36, { count: 2 }]], 96), shake = plan(r, [['shakeHead', 0, 36, {}]], 96)
  const head = (p: typeof none, f: number) => sample(p, f).pose.local.head.q
  assert.ok(Math.abs(head(nod, 5)[0] - head(none, 5)[0]) > 0.02, 'nod pitches the head')
  assert.ok(Math.abs(head(shake, 5)[1] - head(none, 5)[1]) > 0.02, 'shake yaws the head')
  const g = plan(r, [['glanceAt', 10, 30, { target: 'side' }]], 60, { side: [3, 1.4, 1] })
  assert.ok(Math.abs(sample(g, 20).pose.face['eye.x']) > 0.2 || Math.abs(head(g, 20)[1]) > 0.05)
  assert.ok(Math.abs(head(g, 50)[1] - head(none, 50)[1]) < 1e-9, 'returns after the glance')
  const kp = plan(r, [['pose', 0, 48, { keys: [{ at: 0, face: { smile: -0.5 } }, { at: 1, face: { smile: 0.9 } }] }]], 48)
  assert.ok(sample(kp, 40).pose.face.smile > sample(kp, 12).pose.face.smile)
})
