// M13 · Visual diagnostics: each detects its problem on a synthetic shot and stays quiet on the legitimate version
// (profiles, entrances, stylised stepping, intentional framing).
import test from 'node:test'
import assert from 'node:assert/strict'
import { shot, performance, character, framing, establishing, fixedCamera, scoreFromTuples, anchor, defineVerb, defineExtension, type Performance, type TrackTuple, type Shot, type PropDef } from '../src/index.ts'
import { inspectShot } from '../src/cli/inspect.ts'

const ana = character({ id: 'ana' })
const front = fixedCamera({ pos: [0, 1.2, 4.5], look: [0, 1, 0], fov: 35 })
const one = (tracks: TrackTuple[], frames: number, o: { world?: Record<string, [number, number, number]>; camera?: Shot['camera']; props?: PropDef[]; stage?: Shot['stage']; extensions?: Shot['extensions']; recipe?: typeof ana } = {}) =>
  shot({ fps: 24, frames, size: [960, 540], seed: 1, cast: { lead: o.recipe ?? ana }, performance: performance('lead', tracks, { frames, world: o.world, props: o.props }), camera: o.camera ?? front, stage: o.stage ?? { kind: 'studio' }, extensions: o.extensions })
const codes = (s: Shot) => inspectShot(s).issues.map(i => i.code)

test('EXPRESSION_NOT_VISIBLE: joy performed with the back to the camera (the reviewed case)', () => {
  const away = one([['walkTo', 0, 48, { target: 'far' }], ['react', 52, 90, { emotion: 'joy' }]], 96, { world: { far: [0, 0, -2] } })
  const r = inspectShot(away).issues.find(i => i.code === 'EXPRESSION_NOT_VISIBLE')
  assert.ok(r, JSON.stringify(codes(away)))
  assert.equal(r!.actor, 'lead'); assert.ok(r!.frames[0] >= 52 && r!.frames[1] <= 89); assert.ok(r!.measured! > 0.6); assert.match(r!.suggestion, /turn/i)
  const turned = one([['walkTo', 0, 48, { target: 'far' }], ['turn', 48, 62, { face: '+Z' }], ['react', 64, 96, { emotion: 'joy' }]], 96, { world: { far: [0, 0, -2] } })
  assert.ok(!codes(turned).includes('EXPRESSION_NOT_VISIBLE'), JSON.stringify(codes(turned)))
})

test('a profile expression is a judgment hint (info), not a warning', () => {
  const side = one([['turn', 0, 12, { face: '+X' }], ['react', 16, 60, { emotion: 'joy' }]], 64)
  const i = inspectShot(side).issues
  assert.ok(!i.some(x => x.code === 'EXPRESSION_NOT_VISIBLE'))
  assert.ok(i.some(x => x.code === 'EXPRESSION_IN_PROFILE' && x.severity === 'info' && x.category === 'judgment'), JSON.stringify(i.map(x => x.code)))
})

test('ACTOR_OUT_OF_FRAME during a beat, but not during an entrance', () => {
  const out = one([['walkTo', 0, 40, { target: 'off' }], ['speak', 44, 90, { text: 'halo halo halo' }]], 96, { world: { off: [5, 0, 0] } })
  assert.ok(codes(out).includes('ACTOR_OUT_OF_FRAME'), JSON.stringify(codes(out)))
  const enter = one([['enter', 0, 48, { to: 'mark', from: 'left' }], ['wave', 52, 90, { hand: 'right' }]], 96, { world: { mark: [0, 0, 0] } })
  assert.ok(!codes(enter).includes('ACTOR_OUT_OF_FRAME'), JSON.stringify(codes(enter)))
})

test('FACE_OCCLUDED: another actor stands between the camera and the reacting face', () => {
  const tracks = (role: string): TrackTuple[] => role === 'a' ? [['react', 10, 60, { emotion: 'surprise' }]] : [['hold', 0, 64, {}]]
  const perf: Performance = { id: 'occ', roles: ['a', 'b'], build: role => ({ score: scoreFromTuples({ fpsNum: 24, fpsDen: 1, durationFrames: 64 }, tracks(role)), world: {}, props: [], start: { p: role === 'a' ? [0, 0, -1] : [0, 0, 1.2], yaw: 0 } }) }
  const s = shot({ fps: 24, frames: 64, size: [960, 540], seed: 1, cast: { a: ana, b: character({ id: 'bo', proportions: { height: 1.8 } }) }, performance: perf, camera: front, stage: { kind: 'studio' } })
  const i = inspectShot(s).issues.find(x => x.code === 'FACE_OCCLUDED')
  assert.ok(i && i.actor === 'a' && /b\./.test(i.object ?? ''), JSON.stringify(inspectShot(s).issues.map(x => x.code)))
})

test('IMPORTANT_PROP_OCCLUDED: the cup is taken behind the actor from the camera\'s view', () => {
  const cup: PropDef = { id: 'cup', model: 'cup', handle: [-0.062, 0.05, 0], rest: anchor([-0.1, 0.8, -0.55]) }
  const behind = one([['take', 10, 40, { prop: 'cup', hand: 'right' }]], 48, { props: [cup], world: {}, camera: fixedCamera({ pos: [0, 1.2, 3.5], look: [0, 0.9, 0], fov: 35 }) })
  // Actor faces +Z (camera); the cup is behind the actor → hidden by the torso.
  assert.ok(codes(behind).includes('IMPORTANT_PROP_OCCLUDED'), JSON.stringify(codes(behind)))
})

test('CAMERA_TOO_CLOSE: a camera inside the head', () => {
  const inside = one([['hold', 0, 24, {}]], 24, { camera: fixedCamera({ pos: [0, 1.45, 0.02], look: [0, 1.4, 1], fov: 50 }) })
  assert.ok(codes(inside).includes('CAMERA_TOO_CLOSE'))
  assert.ok(!codes(one([['hold', 0, 24, {}]], 24)).includes('CAMERA_TOO_CLOSE'))
})

test('UNEXPECTED_POSE_DISCONTINUITY: a custom verb with a step pops; smooth acting and stop-motion stepping do not', () => {
  const pop = defineVerb({ id: 't.pop@1', verb: 'pop', envelope: { in: 0, out: 0 }, body: c => ({ chestPitch: c.u > 0.5 ? 0.9 : 0 }) })
  const ext = defineExtension({ id: 't', verbs: [pop] })
  assert.ok(codes(one([['pop', 0, 48, {}]], 48, { extensions: [ext] })).includes('UNEXPECTED_POSE_DISCONTINUITY'))
  const smooth = one([['wave', 0, 40, { hand: 'right' }], ['shrug', 40, 70, {}], ['walkTo', 70, 120, { target: 'm' }]], 124, { world: { m: [1, 0, 0.5] } })
  assert.ok(!codes(smooth).includes('UNEXPECTED_POSE_DISCONTINUITY'), JSON.stringify(inspectShot(smooth).issues.map(i => i.detail)))
  const clay = one([['walkTo', 0, 60, { target: 'm' }], ['wave', 60, 96, { hand: 'right' }]], 96, { world: { m: [1, 0, 0.5] }, recipe: character({ id: 'clay', motion: { steps: 2 } }) })
  assert.ok(!codes(clay).includes('UNEXPECTED_POSE_DISCONTINUITY'), JSON.stringify(inspectShot(clay).issues.map(i => i.detail)))
})

test('HAND_CLIPPING: an arm inside a table top; FLOATING_PROP: a cup with no surface under it', () => {
  const stage = { kind: 'studio' as const, pieces: [{ kind: 'sideTable', at: [0.32, 0, 0] as [number, number, number], params: { height: 0.9 } }] }
  const clip = one([['hold', 0, 24, {}]], 24, { stage })
  const i = inspectShot(clip).issues.find(x => x.code === 'HAND_CLIPPING')
  assert.ok(i && /sideTable#0/.test(i.object ?? ''), JSON.stringify(codes(clip)))
  assert.ok(!codes(one([['hold', 0, 24, {}]], 24, { stage: { kind: 'studio', pieces: [{ kind: 'sideTable', at: [1.2, 0, 0], params: { height: 0.9 } }] } })).includes('HAND_CLIPPING'))
  const cup: PropDef = { id: 'cup', model: 'cup', handle: [0, 0, 0], rest: anchor([1.2, 1.3, 0]) }
  assert.ok(codes(one([['hold', 0, 24, {}]], 24, { stage: { kind: 'studio', pieces: [{ kind: 'sideTable', at: [1.2, 0, 0], params: { height: 0.9 } }] }, props: [cup] })).includes('FLOATING_PROP'))
  const onTable: PropDef = { id: 'cup', model: 'cup', handle: [0, 0, 0], rest: anchor([1.2, 0.9, 0]) }
  assert.ok(!codes(one([['hold', 0, 24, {}]], 24, { stage: { kind: 'studio', pieces: [{ kind: 'sideTable', at: [1.2, 0, 0], params: { height: 0.9 } }] }, props: [onTable] })).includes('FLOATING_PROP'))
})

test('a clean, well-framed performance produces no warnings', () => {
  const s = one([['wave', 0, 36, { hand: 'right', gaze: 'camera' }], ['speak', 36, 80, { text: 'halo semua' }], ['react', 80, 110, { emotion: 'joy' }]], 120, { camera: framing({ role: 'lead', size: 'full' }) })
  assert.deepEqual(inspectShot(s).issues.filter(i => i.severity !== 'info').map(i => i.code), [])
})

test('every issue carries actor, frames, severity, category, detail and a suggestion (machine-readable)', () => {
  const away = one([['walkTo', 0, 48, { target: 'far' }], ['react', 52, 90, { emotion: 'joy' }]], 96, { world: { far: [0, 0, -2] }, camera: establishing({ center: [0, 1, 0], distance: 4 }) })
  for (const i of inspectShot(away).issues) {
    assert.ok(i.code && i.category && i.severity && i.detail && i.suggestion && Number.isInteger(i.frame) && i.frames.length === 2)
  }
})

test('GESTURE_UNREADABLE: a wave whose hand stays outside an extreme close-up', () => {
  const tight = one([['wave', 4, 60, { hand: 'right' }]], 64, { camera: framing({ role: 'lead', size: 'extremeCloseup', avoid: false }) })
  assert.ok(codes(tight).includes('GESTURE_UNREADABLE'), JSON.stringify(codes(tight)))
  assert.ok(!codes(one([['wave', 4, 60, { hand: 'right' }]], 64)).includes('GESTURE_UNREADABLE'))
})

test('BODY_INTERSECTION: one actor\'s hand inside another actor\'s torso', () => {
  const perf: Performance = { id: 'overlap', roles: ['a', 'b'], build: role => ({ score: scoreFromTuples({ fpsNum: 24, fpsDen: 1, durationFrames: 24 }, [['hold', 0, 24, {}]]), world: {}, props: [], start: { p: role === 'a' ? [0, 0, 0] : [-0.24, 0, 0], yaw: 0 } }) }
  const s = shot({ fps: 24, frames: 24, size: [960, 540], seed: 1, cast: { a: ana, b: character({ id: 'bo' }) }, performance: perf, camera: front, stage: { kind: 'studio' } })
  assert.ok(codes(s).includes('BODY_INTERSECTION'), JSON.stringify(codes(s)))
})
