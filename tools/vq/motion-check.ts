// Motion quality numbers for the visual-regression scenes (tools/vq/scenes.ts), per foundation:
//  - fps equivalence: the same timestamps sampled from the 24, 30 and 60 fps scenes (max joint distance, mm);
//  - pops: a single 120 Hz step of a joint larger than 2.5× both neighbours (excess, cm); wrist snaps likewise (deg);
//  - jitter: largest second difference of any joint during idle (mm per step²) — noise shows up here;
//  - foot sliding: horizontal travel of a sole during one contact (< 1 cm high for ≥ 0.15 s), worst contact, cm.
// Usage: node --conditions=source tools/vq/motion-check.ts [--json out.json]
import { evaluateScene } from '../../src/scene/index.ts'
import { motion, MOTION_DURATION, type Foundation } from './scenes.ts'

const FOUNDATIONS: Foundation[] = ['stylized', 'cartoon', 'stickman', 'blocky']
const d3 = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const angle = (a: readonly number[], b: readonly number[]) => { const dot = Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]); return 2 * Math.acos(Math.min(1, dot)) * 180 / Math.PI }

const out: Record<string, unknown> = {}
for (const f of FOUNDATIONS) {
  const ev = Object.fromEntries([24, 30, 60].map(fps => [fps, evaluateScene(motion(f, fps))])) as Record<number, ReturnType<typeof evaluateScene>>
  // fps equivalence on a shared grid (every 1/6 s is a whole frame at 24, 30 and 60) and off-grid times.
  let grid = 0, off = 0
  for (let k = 0; k <= MOTION_DURATION * 6; k++) {
    const t = k / 6, a = ev[60].sampleAt(t).world
    for (const fps of [24, 30]) { const b = ev[fps].sampleAt(t).world; for (const j in a) if (b[j]) grid = Math.max(grid, d3(a[j].p, b[j].p)) }
    const t2 = Math.min(MOTION_DURATION, t + 0.0371), c = ev[60].sampleAt(t2).world, e = ev[24].sampleAt(t2).world
    for (const j in c) if (e[j]) off = Math.max(off, d3(c[j].p, e[j].p))
  }
  // 120 Hz trace from the 60 fps scene (fractional frames) for pops, jitter and sliding.
  const dt = 1 / 120, N = Math.round(MOTION_DURATION / dt)
  const S = Array.from({ length: N + 1 }, (_, i) => ev[60].sampleAt(i * dt))
  const joints = Object.keys(S[0].world)
  // Pop: a step much larger than both neighbours (a position discontinuity, not just fast motion).
  let pop = 0, popAt = 0, popJoint = '', wrist = 0, wristAt = 0, jitter = 0
  for (let i = 2; i < N; i++) for (const j of joints) {
    const a = d3(S[i - 1].world[j].p, S[i - 2].world[j].p), b = d3(S[i].world[j].p, S[i - 1].world[j].p), c = d3(S[i + 1].world[j].p, S[i].world[j].p)
    const excess = b - 2.5 * Math.max(a, c, 0.002); if (excess > pop) { pop = excess; popAt = i * dt; popJoint = j }
    if (i * dt < 1.4) jitter = Math.max(jitter, Math.hypot(...[0, 1, 2].map(k => S[i].world[j].p[k] - 2 * S[i - 1].world[j].p[k] + S[i - 2].world[j].p[k])))
  }
  // Wrist snap: angular step much larger than its neighbours (deg).
  for (let i = 2; i < N; i++) for (const w of ['wrist.L', 'wrist.R']) {
    const a = angle(S[i - 1].world[w].q, S[i - 2].world[w].q), b = angle(S[i].world[w].q, S[i - 1].world[w].q), c = angle(S[i + 1].world[w].q, S[i].world[w].q)
    const excess = b - 2.5 * Math.max(a, c, 0.5); if (excess > wrist) { wrist = excess; wristAt = i * dt }
  }
  // Foot sliding: horizontal travel of a sole during each contact (sole < 1 cm high for ≥ 0.15 s), worst span (cm).
  let slide = 0, slideAt = 0
  for (const s of ['sole.L', 'sole.R']) {
    let from = -1
    for (let i = 0; i <= N; i++) {
      const down = S[i].sockets[s][1] < 0.01
      if (down && from < 0) from = i
      if ((!down || i === N) && from >= 0) {
        const to = down ? i : i - 1
        if ((to - from) * dt >= 0.15) { let path = 0; for (let k = from + 1; k <= to; k++) path += Math.hypot(S[k].sockets[s][0] - S[k - 1].sockets[s][0], S[k].sockets[s][2] - S[k - 1].sockets[s][2]); if (path > slide) { slide = path; slideAt = from * dt } }
        from = -1
      }
    }
  }
  const r = { fpsGridMm: +(grid * 1000).toFixed(3), fpsOffGridMm: +(off * 1000).toFixed(3), popExcessCm: +(pop * 100).toFixed(2), popAt: +popAt.toFixed(2), popJoint, wristSnapDeg: +wrist.toFixed(2), wristAt: +wristAt.toFixed(2), idleJitterMm: +(jitter * 1000).toFixed(4), plantedSlideCm: +(slide * 100).toFixed(2), slideAt: +slideAt.toFixed(2), diagnostics: ev[30].diagnostics.map(d => d.code) }
  out[f] = r; console.log(f.padEnd(9), JSON.stringify(r))
}
const j = process.argv.indexOf('--json'); if (j > 0) { const { writeFileSync } = await import('node:fs'); writeFileSync(process.argv[j + 1], JSON.stringify(out, null, 2)) }
