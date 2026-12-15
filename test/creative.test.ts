// M12 · Creative freedom: look (shading, detail, strokes), limb styles, torso silhouettes, custom expressions and
// motion styles flow from character()/extensions into the figure spec and the evaluator — with no character-specific code.
import test from 'node:test'
import assert from 'node:assert/strict'
import { character, compile, rigFromRecipe, sample, scoreFromTuples, defineExtension, shot, performance, evaluateShot, type TrackTuple } from '../src/index.ts'
import type { FigureSpec } from '../src/author/figure.ts'

test('look, limbs and silhouette options reach the figure spec', () => {
  const r = character({ id: 'x', look: { shading: 'lowpoly', detail: 0.25, stroke: { color: '#111', width: 0.02 } }, limbs: { arms: 'segments', legs: 'stroke', armRadius: 0.05 }, shoes: null, proportions: { torsoShape: 'stroke', torsoDepth: 0.6, torsoProfile: [[0, 0.8], [1, 0.6]] } })
  const f = r.style.figure as FigureSpec
  assert.equal(f.shading, 'lowpoly'); assert.equal(f.detail, 0.25); assert.deepEqual(f.stroke, { color: '#111', width: 0.02 })
  assert.equal(f.arms.style, 'segments'); assert.equal(f.arms.radius, 0.05); assert.equal(f.legs.limb, 'stroke'); assert.equal(f.legs.shoe, null)
  assert.equal(f.torso.shape, 'stroke'); assert.equal(f.torso.depth, 0.6); assert.deepEqual(f.torso.profile, [[0, 0.8], [1, 0.6]])
  assert.equal(JSON.stringify(JSON.parse(JSON.stringify(r))), JSON.stringify(r), 'still plain data')
})

test('extensions add expressions usable by express/react; unknown names are diagnosed', () => {
  const smug = defineExtension({ id: 'sitcom', expressions: { smug: { smile: 0.4, 'brow.L': 0.5, 'brow.R': -0.2, squint: 0.4, 'mouth.side': 0.8 } } })
  const s = shot({ fps: 24, frames: 48, size: [64, 64], seed: 1, camera: () => ({ pos: [0, 1, 4], look: [0, 1, 0], fov: 30 }), cast: { lead: character({ id: 'a' }) }, extensions: [smug],
    performance: performance('lead', [['express', 0, 48, { emotion: 'smug' }], ['react', 24, 48, { emotion: 'nope' }]], { frames: 48 }) })
  const { plans } = evaluateShot(s)
  const face = sample(plans.lead, 20).pose.face
  assert.ok(face['brow.L'] > 0.3 && face['mouth.side'] > 0.5, JSON.stringify(face))
  assert.ok(plans.lead.diagnostics.some(d => d.code === 'UNKNOWN_EXPRESSION' && d.target === 'nope'))
  assert.ok(!plans.lead.diagnostics.some(d => d.code === 'UNKNOWN_EXPRESSION' && d.target === 'smug'))
})

const walk: TrackTuple[] = [['walkTo', 0, 48, { target: 'fwd' }], ['wave', 48, 96, { hand: 'right' }]]
const planFor = (motion?: { steps?: number; snap?: number }) => { const r = character({ id: 'm', motion }); return compile({ rig: rigFromRecipe(r), recipe: r, score: scoreFromTuples({ fpsNum: 24, fpsDen: 1, durationFrames: 96 }, walk), world: { fwd: [0, 0, 1.2] }, seed: 1 }) }

test('motion.steps holds each pose for N frames (stop-motion) and stays deterministic', () => {
  const p = planFor({ steps: 2 })
  for (const f of [10, 30, 60]) assert.deepEqual(sample(p, f).pose, sample(p, f + 1).pose, `frame ${f} = ${f + 1}`)
  assert.notDeepEqual(sample(p, 11).pose, sample(p, 12).pose)
})

test('motion.snap shortens transitions (mechanical timing)', () => {
  const soft = planFor(), snappy = planFor({ snap: 1 })
  const wave = (p: typeof soft) => p.tracks.find(t => t.verb === 'wave')!
  assert.ok(wave(snappy).envIn < wave(soft).envIn * 0.5 && wave(snappy).envOut < wave(soft).envOut * 0.5)
})
