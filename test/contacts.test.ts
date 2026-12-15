// Gate B · physical and narrative checks on the evaluator (math rig). Adapter landmarks are checked in the browser.
import test from 'node:test'
import assert from 'node:assert/strict'
import { dist, sample, seconds, stanceWindows, withoutCapabilities, worldJoints } from '../src/core/index.ts'
import { fixtures, RECIPES, planFor, p95 } from './helpers.ts'

const N = fixtures.durationFrames
export const report: Record<string, unknown> = {}

for (const [id, make] of Object.entries(RECIPES)) {
  const plan = planFor(make())
  const rig = plan.rig
  const leg = rig.dims.legLength

  test(`${id}: travel ends within 1 cm of the destination at frame 144`, () => {
    const p = sample(plan, 144).pose.root.p
    assert.ok(dist(p, [fixtures.destination[0], 0, fixtures.destination[2]]) < 0.01)
    assert.ok(dist(sample(plan, 0).pose.root.p, [fixtures.start[0], 0, fixtures.start[2]]) < 0.01)
  })

  test(`${id}: at least two alternating stance windows per foot during the walk; planted soles stay put`, () => {
    const t0 = seconds(48, plan), t1 = seconds(144, plan)
    const out: Record<string, unknown> = {}
    for (const s of ['L', 'R'] as const) {
      const wins = stanceWindows(plan.feet!, s, t0, t1)
      assert.ok(wins.length >= 2, `${s} stance windows ${wins.length}`)
      const slides: number[] = [], pen: number[] = []
      const marks = ['sole', 'heel', 'toe']
      for (const [a, b] of wins) {
        const f0 = Math.ceil(a * 24 - 1e-9), f1 = Math.ceil(b * 24 - 1e-9) // frames inside [a, b)
        if (f1 <= f0) continue
        const first = Object.fromEntries(marks.map(m => [m, sample(plan, f0).sockets[`${m}.${s}`]]))
        for (let f = f0; f < f1; f++) {
          const so = sample(plan, f).sockets
          for (const m of marks) {
            const p = so[`${m}.${s}`], q = first[m]
            slides.push(Math.hypot(p[0] - q[0], p[2] - q[2]))
            pen.push(Math.max(0, -p[1]))
          }
        }
      }
      // Penetration over the whole clip, swing included.
      for (let f = 0; f < N; f++) { const so = sample(plan, f).sockets; for (const m of marks) pen.push(Math.max(0, -so[`${m}.${s}`][1])) }
      const maxSlide = Math.max(...slides), maxPen = Math.max(...pen)
      out[s] = { windows: wins.length, slideMax: maxSlide, slideP95: p95(slides), penMax: maxPen, penP95: p95(pen), slideLimit: 0.01 * leg, penLimit: 0.005 * leg }
      assert.ok(maxSlide <= 0.01 * leg, `${s} slide ${maxSlide}`)
      assert.ok(maxPen <= 0.005 * leg, `${s} penetration ${maxPen}`)
    }
    report[`${id}.feet`] = out
  })

  test(`${id}: rigid chains keep rest lengths (|len-rest|/rest <= 0.001)`, () => {
    let worst = 0, at = ''
    for (let f = 0; f < N; f += 3) {
      const w = worldJoints(rig, sample(plan, f).pose)
      for (const j of rig.joints) {
        if (!j.parent || j.id === 'pelvis') continue
        const restLen = Math.hypot(...j.rest.p)
        if (restLen < 1e-6) continue
        const e = Math.abs(dist(w[j.id].p, w[j.parent].p) - restLen) / restLen
        if (e > worst) { worst = e; at = `${j.id}@${f}` }
      }
    }
    report[`${id}.chains`] = { worst, at }
    assert.ok(worst <= 0.001, `${worst} at ${at}`)
  })

  test(`${id}: grip socket stays on the cup handle while gripping, with no snap at attach/release`, () => {
    const lim = 0.01 * rig.height
    const handleOf = (f: number) => { const c = sample(plan, f).pose.props.cup; return [c.p[0] - 0.062, c.p[1] + 0.05, c.p[2]] as const }
    let worst = 0, wf = -1
    for (let f = 208; f < 268; f++) { const d = dist(sample(plan, f).sockets['grip.R'], handleOf(f)); if (d > worst) { worst = d; wf = f } }
    const jump = (a: number, b: number) => dist(sample(plan, a).pose.props.cup.p, sample(plan, b).pose.props.cup.p)
    const rel = (f: number) => { const s = sample(plan, f); const g = s.sockets['grip.R'], c = s.pose.props.cup.p; return [c[0] - g[0], c[1] - g[1], c[2] - g[2]] as const }
    const relDrift = Math.max(...[209, 236, 267].map(f => dist(rel(f), rel(208))))
    const lift = sample(plan, 236).pose.props.cup.p[1] - sample(plan, 207).pose.props.cup.p[1]
    report[`${id}.grip`] = { worst, worstFrame: wf, limit: lim, attachJump: jump(207, 208), releaseJump: jump(267, 268), relDrift, lift, diagnostics: plan.diagnostics.map(d => d.code) }
    assert.ok(worst <= lim, `grip distance ${worst} at ${wf}`)
    assert.ok(jump(207, 208) < 1e-9 && jump(208, 209) < 0.01, 'attach must not pop')
    assert.ok(jump(267, 268) < 0.01 && jump(268, 269) < 1e-9, 'release must not pop')
    assert.ok(relDrift < 1e-9, 'hand/prop relative transform constant during grip')
    assert.ok(Math.abs(lift - 0.12) < 1e-3, `lift ${lift}`)
  })

  test(`${id}: fixed world target identical for all actors (second run) — reach or diagnose, never slide`, () => {
    const fixed = planFor(make(), { fixedTarget: true })
    const codes = fixed.diagnostics.map(d => d.code)
    const rest = fixed.props.cup.rest.p
    const moved = Math.max(...[0, 207, 236, 300].map(f => dist(sample(fixed, f).pose.props.cup.p, rest)))
    const g = fixed.grips[0]
    report[`${id}.fixedTarget`] = { codes, gripValid: g?.valid, miss: g?.miss, diagnostics: fixed.diagnostics }
    if (g?.valid) assert.ok(g.miss <= 0.01 * rig.height)
    else { assert.ok(codes.includes('UNREACHABLE_TARGET') || codes.includes('GRIP_MISS')); assert.ok(moved < 1e-12, 'prop must not slide to a missed hand') }
  })

  test(`${id}: failure cases from fixtures emit the expected diagnostics`, () => {
    const far = planFor(make(), { handleOverride: fixtures.failureCases[0].overrideWorld })
    const d1 = far.diagnostics.find(d => d.code === 'UNREACHABLE_TARGET')
    assert.ok(d1, 'UNREACHABLE_TARGET')
    assert.equal(d1!.actor, id); assert.equal(d1!.target, 'cup.handle'); assert.ok(Number.isFinite(d1!.observed!)); assert.ok(d1!.suggestion.length > 10)
    assert.ok(far.diagnostics.some(d => d.code === 'GRIP_MISS'), 'grip on a missed target is refused')
    for (let f = 200; f < 280; f += 5) assert.ok(dist(sample(far, f).pose.props.cup.p, far.props.cup.rest.p) < 1e-12, 'never slide the prop')
    const noGrip = planFor(withoutCapabilities(make(), ['grip.right']))
    const d2 = noGrip.diagnostics.find(d => d.code === 'UNSUPPORTED_CAPABILITY')
    assert.ok(d2 && d2.target === 'grip.right' && d2.frame === 208)
    report[`${id}.failures`] = [d1, d2]
  })

  test(`${id}: side labels survive — the right hand waves (band.R is on −X and raised)`, () => {
    const s = sample(plan, 24)
    const r = s.sockets['band.R'], l = s.sockets['band.L']
    assert.ok(r[1] > l[1] + 0.1, 'right wrist raised above left')
    assert.ok(r[0] < s.pose.root.p[0], 'right wrist on the −X side when facing +Z')
  })
}

test.after(() => { if (process.env.REPORT) require_write() })
function require_write() { import('node:fs').then(fs => fs.writeFileSync(process.env.REPORT!, JSON.stringify(report, null, 2))) }
