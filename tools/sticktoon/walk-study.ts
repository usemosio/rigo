// Sticktoon walk study (V2): measurements on the real engine, no rendering. Run:
//   node --conditions=source tools/sticktoon/walk-study.ts > out/st/walk-study.json
// Cases: lateral travel with the face front / three-quarter / profile, both directions; turn in place; start, stop,
// interrupted strides and uneven distances; a cup in either hand; sit and stand on a seat; a two-person exchange with
// a delayed reaction. For each: planted-foot drift per stance (world coordinates), joint pops, hand-to-handle distance
// while holding, and the same seconds sampled at 24/30/60 fps.
import { scene, evaluateScene, evaluateWorld, type SceneSpec } from '../../src/scene/index.ts'
import { sticktoonCharacter } from '../../src/index.ts'

type W = Readonly<Record<string, { p: readonly number[] }>>
const det = (id = 'det') => sticktoonCharacter(id, 'detective')
const table = { center: [0, 0.74, 0.55] as [number, number, number], size: [1.4, 0.04, 0.4] as [number, number, number] }
const cup = (x: number) => ({ id: 'cup', shape: { kind: 'cylinder' as const, radius: 0.036, height: 0.095 }, at: [x, 0.8075, 0.5] as [number, number, number], look: 'cup' as const })

const cases: Record<string, (fps: number) => SceneSpec> = {
  'lateral right, face front': fps => ({ duration: 5, fps, character: det(), start: { at: [-1.4, 0], facing: Math.PI / 2 }, walks: [{ to: [1.4, 0], at: 0.4 }], looks: [{ at: 'camera', start: 0.2, end: 5 }] }),
  'lateral right, face 3/4': fps => ({ duration: 5, fps, character: det(), start: { at: [-1.4, 0], facing: Math.PI / 2 }, walks: [{ to: [1.4, 0], at: 0.4 }], looks: [{ at: [6, 1.4, 6], start: 0.2, end: 5 }] }),
  'lateral right, profile': fps => ({ duration: 5, fps, character: det(), start: { at: [-1.4, 0], facing: Math.PI / 2 }, walks: [{ to: [1.4, 0], at: 0.4 }] }),
  'lateral left, face front': fps => ({ duration: 5, fps, character: det(), start: { at: [1.4, 0], facing: -Math.PI / 2 }, walks: [{ to: [-1.4, 0], at: 0.4 }], looks: [{ at: 'camera', start: 0.2, end: 5 }] }),
  'turn in place': fps => ({ duration: 4, fps, character: det(), start: { at: [0, 0], facing: 0 }, walks: [{ to: [0.02, 0], at: 0.5, face: Math.PI }, { to: [0.03, 0], at: 2.2, face: Math.PI / 2 }] }),
  'start, stop, interrupted, uneven': fps => ({ duration: 9, fps, character: det(), start: { at: [-1.8, 0], facing: Math.PI / 2 }, walks: [{ to: [-1.4, 0], at: 0.4 }, { to: [-0.1, 0.2], at: 1.6 }, { to: [0.15, 0.2], at: 2.9 }, { to: [1.6, -0.1], at: 4.2 }, { to: [1.7, -0.1], at: 6.6 }] }),
  'cup in right hand': fps => ({ duration: 7, fps, character: det(), table, objects: [cup(-0.15)], start: { at: [0, 0.1], facing: 0 }, actions: [{ object: 'cup', hand: 'R', start: 0.5, end: 5.5 }] }),
  'cup in left hand': fps => ({ duration: 7, fps, character: det(), table, objects: [cup(0.15)], start: { at: [0, 0.1], facing: 0 }, actions: [{ object: 'cup', hand: 'L', start: 0.5, end: 5.5 }] }),
  'sit down and stand up': fps => ({ duration: 6, fps, character: det(), objects: [{ id: 'seat', shape: { kind: 'box', size: [0.4, 0.42, 0.4] }, at: [0, 0.21, -0.32], look: 'plain' }], start: { at: [0, 0], facing: 0 }, postures: [{ kind: 'sit', start: 1, end: 4.5, seat: 0.42 }] }),
}
const worldCases: Record<string, (fps: number) => SceneSpec> = {
  'exchange with delayed reaction': fps => ({ duration: 9, fps, table: { center: [0, 0.74, 0], size: [1.2, 0.04, 0.4] }, objects: [{ id: 'cup', shape: { kind: 'cylinder', radius: 0.036, height: 0.095 }, at: [0.12, 0.8075, -0.08], look: 'cup' }],
    actors: {
      a: { character: det('a'), start: { at: [0.05, -0.5], facing: 0 }, actions: [{ object: 'cup', hand: 'R', start: 1, end: 5, give: { actor: 'b' } }] },
      b: { character: sticktoonCharacter('b', 'scientist'), start: { at: [0.05, 0.52], facing: Math.PI }, actions: [{ object: 'cup', hand: 'R', from: 'a', end: 8.5 }], expressions: [{ name: 'neutral', start: 0, end: 4.6 }, { name: 'smile', start: 5.4, end: 9 }] },
    } }),
}

function stanceDrift(frames: W[], fps: number) {
  // A stance: the ankle low and slow; drift = farthest the ankle gets from where the stance began (horizontal).
  const out: { foot: string; start: number; frames: number; driftMm: number }[] = []
  for (const s of ['L', 'R']) {
    let st = -1
    const low = Math.min(...frames.map(w => w[`ankle.${s}`].p[1])) + 0.012
    const close = (a: number) => { if (st >= 0 && a - st >= Math.round(0.08 * fps)) { const p0 = frames[st][`ankle.${s}`].p; let m = 0; for (let k = st; k < a; k++) { const p = frames[k][`ankle.${s}`].p; m = Math.max(m, Math.hypot(p[0] - p0[0], p[2] - p0[2])) } out.push({ foot: s, start: +(st / fps).toFixed(2), frames: a - st, driftMm: +(m * 1000).toFixed(1) }) } st = -1 }
    for (let k = 1; k < frames.length; k++) {
      const p = frames[k][`ankle.${s}`].p, q = frames[k - 1][`ankle.${s}`].p
      const planted = p[1] < low && Math.hypot(p[0] - q[0], p[2] - q[2]) * fps < 0.12
      if (planted && st < 0) st = k; else if (!planted) close(k)
    }
    close(frames.length)
  }
  return out
}
function pops(frames: W[], fps: number) {
  let m = 0, at = 0, joint = ''
  for (let k = 2; k < frames.length; k++) for (const j of ['pelvis', 'head', 'wrist.L', 'wrist.R', 'knee.L', 'knee.R', 'ankle.L', 'ankle.R']) {
    const a = frames[k][j].p, b = frames[k - 1][j].p, c = frames[k - 2][j].p
    const v = Math.hypot(a[0] - 2 * b[0] + c[0], a[1] - 2 * b[1] + c[1], a[2] - 2 * b[2] + c[2]) * (fps / 30) ** 2
    if (v > m) { m = v; at = k / fps; joint = j }
  }
  return { maxAccelMmPerFrame30: +(m * 1000).toFixed(1), at: +at.toFixed(2), joint }
}

const report: Record<string, unknown> = {}
for (const [name, mk] of Object.entries(cases)) {
  const per: Record<string, unknown> = {}
  const evs = Object.fromEntries([24, 30, 60].map(fps => [fps, evaluateScene(scene(mk(fps)))]))
  for (const fps of [24, 30, 60]) {
    const ev = evs[fps], frames: W[] = []
    for (let n = 0; n < ev.frames; n++) frames.push(ev.sample(n).world)
    const st = stanceDrift(frames, fps)
    let hand: number | undefined
    if (name.startsWith('cup')) { let worst = 0, tilt = 0; for (let n = 0; n < ev.frames; n++) { const f = ev.sample(n); const m = f.metrics; if (!m.object || m.grip < 0.99) continue; const h = f.sockets[`grip.${m.hand}`], c = f.props.cup.p; worst = Math.max(worst, Math.hypot(h[0] - c[0], h[1] - c[1], h[2] - c[2])); const q = f.props.cup.q; tilt = Math.max(tilt, Math.acos(Math.min(1, Math.abs(1 - 2 * (q[0] ** 2 + q[2] ** 2)))) * 180 / Math.PI) } hand = worst * 1000; per[`${fps}fps cupTiltMaxDeg`] = +tilt.toFixed(1) }
    per[`${fps}fps`] = { stances: st.length, maxStanceDriftMm: st.length ? Math.max(...st.map(s => s.driftMm)) : 0, pops: pops(frames, fps), ...(hand !== undefined ? { gripToCupCentreMaxMm: +hand.toFixed(1) } : {}) }
    if (fps === 30) per.stanceDetail = st
  }
  // Same seconds across frame rates.
  let seek = 0
  for (let t = 0; t <= evs[24].duration - 0.05; t += 0.5) { const a = evs[24].sampleAt(t).world, b = evs[30].sampleAt(t).world, c = evs[60].sampleAt(t).world; for (const j of Object.keys(a)) for (const o of [b, c]) seek = Math.max(seek, Math.hypot(a[j].p[0] - o[j].p[0], a[j].p[1] - o[j].p[1], a[j].p[2] - o[j].p[2])) }
  per.sameSecondMaxDiffMm = +(seek * 1000).toFixed(2)
  // Anatomical hands: the right hand stays on the body's right side.
  const e30 = evs[30]; let swapped = 0
  for (let n = 0; n < e30.frames; n += 3) { const w = e30.sample(n).world; const pq = w.pelvis as unknown as { q: number[] }; const q = pq.q; const right = [-(1 - 2 * (q[1] ** 2 + q[2] ** 2)), -(2 * (q[0] * q[1] + q[3] * q[2])), -(2 * (q[0] * q[2] - q[3] * q[1]))]; const d = [w['wrist.R'].p[0] - w.pelvis.p[0], 0, w['wrist.R'].p[2] - w.pelvis.p[2]]; if (d[0] * right[0] + d[2] * right[2] < -0.02) swapped++ }
  per.rightHandOnLeftSideFrames = swapped
  report[name] = per
}
for (const [name, mk] of Object.entries(worldCases)) {
  const per: Record<string, unknown> = {}
  for (const fps of [24, 30, 60]) {
    const ev = evaluateWorld(scene(mk(fps)))
    let worst = 0, owner = ''
    for (let n = 0; n < ev.frames; n++) { const o = ev.owner('cup', n); if (!o) continue; owner += o === owner.slice(-1) ? '' : o; const f = ev.sample(n), a = f.actors[o]; if ((a.metrics as { grip: number }).grip < 0.99) continue; const h = a.sockets[`grip.R`], c = f.props.cup.p; worst = Math.max(worst, Math.hypot(h[0] - c[0], h[1] - c[1], h[2] - c[2])) }
    const fr: W[] = [], fb: W[] = []
    for (let n = 0; n < ev.frames; n++) { const f = ev.sample(n); fr.push(f.actors.a.world); fb.push(f.actors.b.world) }
    per[`${fps}fps`] = { owners: owner, gripToCupCentreMaxMm: +(worst * 1000).toFixed(1), popsA: pops(fr, fps), popsB: pops(fb, fps), maxStanceDriftMmA: Math.max(0, ...stanceDrift(fr, fps).map(s => s.driftMm)), maxStanceDriftMmB: Math.max(0, ...stanceDrift(fb, fps).map(s => s.driftMm)) }
  }
  report[name] = per
}
console.log(JSON.stringify(report, null, 1))
