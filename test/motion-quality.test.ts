// Motion quality regressions found in the visual hardening pass: frame-rate independence of the basic path, pops at
// walk start and stop, and the hand jumping as a wave crosses the head-clearance sphere.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scene, evaluateScene } from '../src/scene/index.ts'
import { fromFoundation, type CharacterSpec } from '../src/index.ts'

const look = { hair: { style: 'short', color: '#2b1d16' }, top: { kind: 'shirt', color: '#c4613d' }, bottom: { kind: 'pants', color: '#3f5f8c' } }
const who = (f: 'stylized' | 'blocky' | 'stickman'): CharacterSpec => fromFoundation(f, { id: `mq-${f}`, ...(f === 'stickman' ? {} : look) } as never)
const spec = (f: 'stylized' | 'blocky' | 'stickman', fps: number) => scene({
  name: `mq-${f}-${fps}`, duration: 9, fps, size: [320, 320], seed: 11, character: who(f),
  start: { at: [-0.9, 0], facing: 0.5 },
  walks: [{ to: [0.9, 0.3], at: 1.5 }, { to: [0, 0.2], at: 4.2, face: 0.35 }],
  actions: [{ gesture: 'wave', hand: 'R', start: 6.6, end: 8.2 }],
})
const d3 = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
/** Largest 120 Hz step of a joint that is much larger than both neighbours (a discontinuity, not fast motion). */
function worstPop(ev: ReturnType<typeof evaluateScene>, joints: readonly string[], skip: readonly string[] = []): { excess: number; joint: string; t: number } {
  const dt = 1 / 120, S = Array.from({ length: Math.round(ev.duration / dt) + 1 }, (_, i) => ev.sampleAt(i * dt).world)
  let worst = { excess: 0, joint: '', t: 0 }
  for (const j of joints) {
    if (skip.includes(j)) continue
    for (let i = 2; i < S.length - 1; i++) {
      const a = d3(S[i - 1][j].p, S[i - 2][j].p), b = d3(S[i][j].p, S[i - 1][j].p), c = d3(S[i + 1][j].p, S[i][j].p)
      const excess = b - 2.5 * Math.max(a, c, 0.002); if (excess > worst.excess) worst = { excess, joint: j, t: i * dt }
    }
  }
  return worst
}

test('basic path: the same timestamps give the same pose at 24, 30 and 60 fps (sub-millimetre)', () => {
  for (const f of ['blocky', 'stickman'] as const) {
    const ev = [24, 30, 60].map(fps => evaluateScene(spec(f, fps)))
    let worst = 0
    for (let k = 0; k <= 9 * 6; k++) {
      const t = k / 6, a = ev[2].sampleAt(t).world
      for (const e of ev.slice(0, 2)) { const b = e.sampleAt(t).world; for (const j in a) worst = Math.max(worst, d3(a[j].p, b[j].p)) }
    }
    assert.ok(worst < 0.001, `${f}: ${(worst * 1000).toFixed(2)} mm apart (was ~70 mm when the plan followed the output rate)`)
  }
})

test('basic path: no pelvis or knee pop when a walk stops (the leg-reach drop is smoothed)', () => {
  const ev = evaluateScene(spec('blocky', 30))
  const p = worstPop(ev, ['pelvis', 'knee.L', 'knee.R', 'hip.L', 'hip.R'])
  assert.ok(p.excess < 0.004, `${p.joint} jumps ${(p.excess * 100).toFixed(2)} cm beyond its neighbours at ${p.t.toFixed(2)} s`)
})

test('articulated path: no pop at walk start, walk stop or mid-wave (body and arms)', () => {
  const ev = evaluateScene(spec('stylized', 30))
  const joints = Object.keys(ev.sampleAt(0).world)
  // Ankles are left to the simulation (see bakeLocomotion). Known residual (docs/rc/VISUAL-HARDENING.md): an in-place
  // turn ends with a foot tap where a knee moves ~1.5 cm in one 120 Hz tick (before: 12 cm pops at walk start/stop).
  const p = worstPop(ev, joints, ['ankle.L', 'ankle.R'])
  assert.ok(p.excess < 0.018, `${p.joint} jumps ${(p.excess * 100).toFixed(2)} cm beyond its neighbours at ${p.t.toFixed(2)} s`)
  // Walk start: the trailing heel rises from flat (it appeared half raised, a 6 cm ankle step, in one frame).
  let start = 0; for (let i = 176; i < 184; i++) start = Math.max(start, d3(ev.sampleAt((i + 1) / 120).world['ankle.R'].p, ev.sampleAt(i / 120).world['ankle.R'].p))
  assert.ok(start < 0.015, `the trailing ankle moves ${(start * 100).toFixed(1)} cm in one 120 Hz step as the walk starts`)
})
