// Per-frame audit of the RENDERED upper body (every frame, every vertex of the drawn meshes).
//   Gate (V5.1 §4, hand samples): every vertex of both hands (palm, each finger, thumb) against the three
//   solids and the table top: signed distance ≥ −0.01 mm; while an object is carried: grip target (IK) error,
//   nearest hand point and final position error ≤ 1 mm; rest before the grip; no lift before the fingers
//   close; no sliding in the hand.
//   Extra (reported separately): sleeves and cuffs against the objects, the table and the torso; hands
//   against the torso; per-finger contact (thumb included); transition speeds and accelerations.
// Usage: node examples/handling/pak-arif/tools/audit.ts <page.html> <out.json> [variant.json] [fault]
import fs from 'node:fs'
import { openPage } from './page.ts'

const [html, out, variantFile, fault] = process.argv.slice(2)
const q: string[] = []
if (variantFile && variantFile !== '-') q.push('variant=' + encodeURIComponent(fs.readFileSync(variantFile, 'utf8')))
if (fault) q.push('fault=' + fault)
const { browser, page, errors } = await openPage(html, 265, 340, q.length ? '?' + q.join('&') : '')
const FRAMES: number = await page.evaluate(() => +(document.querySelector('input[type=range]') as HTMLInputElement).max + 1)
const rows: any[] = await page.evaluate((FRAMES) => {
  const w = window as any
  w.inspectOnly = true
  const objs = w.objects as any[], tb = w.table
  const tableD = (p: number[]) => Math.max(Math.abs(p[0] - tb.center[0]) - tb.size[0] / 2, Math.abs(p[1] - tb.center[1]) - tb.size[1] / 2, Math.abs(p[2] - tb.center[2]) - tb.size[2] / 2)
  // Torso (lathe about the spine, depth-scaled): radial distance to the drawn profile.
  const torsoMesh = w.scene.getObjectByProperty('name', 'torso')
  const prof: [number, number][] = torsoMesh?.geometry?.parameters?.points?.map((v: any) => [v.x, v.y]) ?? []
  const depth = torsoMesh?.userData?.depth ?? 1
  let tInv: number[] = []
  const torsoD = (p: number[]) => {
    if (!torsoMesh || !prof.length) return Infinity
    const e = tInv
    const x = e[0] * p[0] + e[4] * p[1] + e[8] * p[2] + e[12], y = e[1] * p[0] + e[5] * p[1] + e[9] * p[2] + e[13], z = e[2] * p[0] + e[6] * p[1] + e[10] * p[2] + e[14]
    if (y < prof[0][1] || y > prof[prof.length - 1][1]) return Math.min(Math.abs(y - prof[0][1]), Math.abs(y - prof[prof.length - 1][1])) + 0.01
    let R = 0
    for (let i = 1; i < prof.length; i++) { const [r0, y0] = prof[i - 1], [r1, y1] = prof[i]; if (y >= y0 && y <= y1 && y1 > y0) { R = r0 + ((r1 - r0) * (y - y0)) / (y1 - y0); break } }
    return Math.hypot(x, z / depth) - R
  }
  const parts = (side: string) => {
    const list: { kind: string; mesh: any }[] = []
    w.scene.traverse((o: any) => {
      if (!o.isMesh) return
      const n = o.name as string
      if (n.startsWith('palm.' + side) || n.startsWith('finger.' + side) || n.startsWith('thumb.' + side)) list.push({ kind: n.startsWith('finger') ? 'f' + n.split('.')[2] : n.startsWith('thumb') ? 'thumb' : 'palm', mesh: o })
      else if (n === 'sleeve.' + side) list.push({ kind: 'sleeve', mesh: o })
      else if (n === 'cuff.' + side) list.push({ kind: 'cuff', mesh: o })
    })
    return list
  }
  const P = { L: parts('L'), R: parts('R') }
  const res: any[] = []
  for (let n = 0; n < FRAMES; n++) {
    const r = w.renderFrame(n)
    const m = r.metrics
    if (torsoMesh) tInv = torsoMesh.matrixWorld.clone().invert().elements
    const rec: any = { ...m, props: r.props, joints: r.joints, hd: {}, extra: {}, finger: {}, contact: {} }
    for (const side of ['L', 'R']) {
      if (!P[side as 'L'].length) continue
      for (const { kind, mesh } of P[side as 'L']) {
        const a = mesh.geometry.attributes.position, e = mesh.matrixWorld.elements
        const isHand = kind !== 'sleeve' && kind !== 'cuff'
        const ud = mesh.userData, ring = ud?.radial ? ud.radial + 1 : 0
        for (let k = 0; k < a.count; k++) {
          const x0 = a.getX(k), y0 = a.getY(k), z0 = a.getZ(k)
          const p = [e[0] * x0 + e[4] * y0 + e[8] * z0 + e[12], e[1] * x0 + e[5] * y0 + e[9] * z0 + e[13], e[2] * x0 + e[6] * y0 + e[10] * z0 + e[14]]
          const u = ring ? Math.floor(k / ring) / ud.samples : 1
          const put = (bucket: any, key: string, v: number) => { if (!(v >= bucket[key])) bucket[key] = v }
          for (const ob of objs) {
            const v = w.sdfWorld(ob.shape, r.props[ob.id] ?? ob.rest, p)
            if (isHand) { put(rec.hd, side + '>' + ob.id, v); if (m.object === ob.id && side === (m.hand ?? 'L')) put(rec.finger, kind, v) }
            else put(rec.extra, side + ':' + kind + '>' + ob.id, v)
          }
          const tv = tableD(p)
          if (isHand) put(rec.hd, side + '>table', tv); else put(rec.extra, side + ':' + kind + '>table', tv)
          // Torso: hands, cuff, and the sleeve from mid upper arm on (its top is seated inside the torso by design).
          // Torso: hands, cuff and forearm sleeve must stay out; the upper-arm sleeve may rest against the chest (contact, reported apart).
          if (isHand || kind === 'cuff' || u > 0.6) put(rec.extra, side + ':' + (isHand ? 'hand' : kind === 'sleeve' ? 'forearm' : kind) + '>torso', torsoD(p))
          else if (kind === 'sleeve' && u > 0.3) put(rec.contact, side + ':upperarm>torso', torsoD(p))
        }
      }
    }
    res.push(rec)
  }
  w.inspectOnly = false
  return res
}, FRAMES)
const meta = await page.evaluate(() => { const w = window as any; return { diagnostics: w.diagnostics, stand: w.stand, steps: w.steps, plan: w.plan, bakeMs: w.bakeMs } })
await browser.close()

// ---- evaluation
const qRot = (q: number[], v: number[]) => { const [x, y, z, w] = q, [a, b, c] = v; const ix = w * a + y * c - z * b, iy = w * b + z * a - x * c, iz = w * c + x * b - y * a, iw = -x * a - y * b - z * c; return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x] }
const local = (wr: any, p: number[]) => qRot([-wr.q[0], -wr.q[1], -wr.q[2], wr.q[3]], [p[0] - wr.p[0], p[1] - wr.p[1], p[2] - wr.p[2]])
const mm = (v: number) => +(v * 1000).toFixed(4)
const worst = (list: any[], f: (r: any) => number, n = 3, max = false) => [...list].sort((a, b) => (max ? f(b) - f(a) : f(a) - f(b))).slice(0, n).map(r => ({ frame: r.frame, mm: mm(f(r)) }))
const report: any = { frames: rows.length, fault: fault ?? null, pageErrors: errors, ...meta, gate: {}, extra: {}, motion: {} }
const ids = [...new Set(rows.filter(r => r.object).map(r => r.object as string))]
const objIds = Object.keys(rows[0].hd).filter(k => k.startsWith('L>')).map(k => k.slice(2))
for (const id of ids) {
  const mine = rows.filter(r => r.object === id), held = mine.filter(r => r.lift > 0)
  const side = mine.find(r => r.hand)?.hand ?? 'L'
  const first = held[0], ref = first ? local(first.joints[`wrist.${side}`], first.props[id].p) : null
  let slide = 0
  for (const r of held) { const l = local(r.joints[`wrist.${side}`], r.props[id].p); slide = Math.max(slide, Math.hypot(l[0] - ref![0], l[1] - ref![1], l[2] - ref![2])) }
  const before = first ? mine.filter(r => r.frame < first.frame && r.lift === 0) : mine
  const releaseStart = first ? mine.find(r => r.frame > held[held.length - 1].frame && r.gripMin < 0.999) : undefined
  const handMin = Math.min(...rows.map(r => Math.min(...Object.entries(r.hd).filter(([k]) => k.endsWith('>' + id)).map(([, v]) => v as number))))
  const handMinRow = worst(rows, r => Math.min(...Object.entries(r.hd).filter(([k]) => k.endsWith('>' + id)).map(([, v]) => v as number)), 1)[0]
  const fingers: Record<string, number> = {}
  for (const k of ['palm', 'f0', 'f1', 'f2', 'f3', 'thumb']) fingers[k] = held.length ? +(held.filter(r => (r.finger[k] ?? 1) <= 0.001).length / held.length).toFixed(3) : 0
  const g = {
    reachable: mine[0].reachable,
    heldFrames: held.length,
    rest_offset_before_grip_mm: mm(Math.max(0, ...before.map(r => r.offset))),
    lift_before_fingers_closed_frames: held.filter(r => r.gripMin < 0.999).map(r => r.frame),
    slide_while_held_mm: mm(slide),
    offset_when_release_starts_mm: releaseStart ? mm(releaseStart.offset) : null,
    final_offset_mm: mm(mine[mine.length - 1].offset),
    max_grip_target_error_mm: held.length ? mm(Math.max(...held.map(r => r.ikMiss))) : null,
    hand: side,
    max_nearest_hand_point_held_mm: held.length ? mm(Math.max(...held.map(r => r.hd[side + '>' + id]))) : null,
    min_hand_signed_distance_mm: mm(handMin), worst_hand_frame: handMinRow,
    peak_wrist_deg: +Math.max(...mine.map(r => r.wristDeg)).toFixed(2),
    worst_wrist_frames: worst(mine, r => r.wristDeg / 1000, 3, true).map(x => ({ frame: x.frame, deg: x.mm })),
    contact_fraction_while_held: fingers,
  } as any
  g.pass = g.reachable
    ? g.rest_offset_before_grip_mm === 0 && g.lift_before_fingers_closed_frames.length === 0 && g.slide_while_held_mm <= 0.1 && g.offset_when_release_starts_mm !== null && g.offset_when_release_starts_mm <= 1 && g.final_offset_mm <= 1 && g.max_grip_target_error_mm <= 1 && g.max_nearest_hand_point_held_mm <= 1 && g.min_hand_signed_distance_mm >= -0.01
    : g.heldFrames === 0 && g.final_offset_mm === 0 && g.min_hand_signed_distance_mm >= -0.01
  report.gate[id] = g
}
const tableMin = Math.min(...rows.map(r => Math.min(r.hd['L>table'] ?? Infinity, r.hd['R>table'] ?? Infinity)))
report.gate.table = { min_hand_signed_distance_mm: mm(tableMin), worst: worst(rows, r => Math.min(r.hd['L>table'] ?? Infinity, r.hd['R>table'] ?? Infinity), 1)[0], pass: tableMin >= -0.00001 }
// Right hand against every object (it never handles in this scene but must not pass through anything).
const allHand = (side: string) => Math.min(...rows.map(r => Math.min(...objIds.map(id => r.hd[side + '>' + id] ?? Infinity))))
report.gate.leftHandAll = { min_signed_distance_mm: mm(allHand('L')), pass: allHand('L') >= -0.00001 }
report.gate.rightHandAll = { min_signed_distance_mm: mm(allHand('R')), pass: allHand('R') >= -0.00001 }
// Extra measurements.
const keys = [...new Set(rows.flatMap(r => Object.keys(r.extra)))]
for (const k of keys) { const v = Math.min(...rows.map(r => r.extra[k] ?? Infinity)); report.extra[k] = { min_mm: mm(v), worst: worst(rows, r => r.extra[k] ?? Infinity, 2) } }
const ck = [...new Set(rows.flatMap(r => Object.keys(r.contact ?? {})))]
report.contact = Object.fromEntries(ck.map(k => [k, { min_mm: mm(Math.min(...rows.map(r => r.contact?.[k] ?? Infinity))) }]))
report.extraPenetrations = Object.entries(report.extra).filter(([, v]: any) => v.min_mm < 0).map(([k, v]: any) => `${k} ${v.min_mm} mm @${v.worst[0].frame}`)
// Motion: wrist speed and acceleration (m/s, m/s²) and the largest frame-to-frame jump of the acceleration.
for (const j of ['wrist.L', 'elbow.L', 'shoulder.L', 'head', 'pelvis']) {
  const P = rows.map(r => r.joints[j].p as number[]), v: number[] = [], a: number[] = []
  for (let i = 1; i < P.length; i++) v.push(Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]) * 24)
  for (let i = 1; i < P.length - 1; i++) a.push(Math.hypot(P[i + 1][0] - 2 * P[i][0] + P[i - 1][0], P[i + 1][1] - 2 * P[i][1] + P[i - 1][1], P[i + 1][2] - 2 * P[i][2] + P[i - 1][2]) * 576)
  const vi = v.indexOf(Math.max(...v)), ai = a.indexOf(Math.max(...a))
  report.motion[j] = { max_speed_ms: +Math.max(...v).toFixed(3), at: vi + 1, max_accel_ms2: +Math.max(...a).toFixed(2), accel_at: ai + 1 }
}
report.pass = Object.values<any>(report.gate).every(o => o.pass) && errors.length === 0
fs.writeFileSync(out, JSON.stringify(report, null, 2))
console.log(JSON.stringify({ pass: report.pass, fault: report.fault, gate: Object.fromEntries(Object.entries<any>(report.gate).map(([k, o]) => [k, { pass: o.pass, min: o.min_hand_signed_distance_mm ?? o.min_signed_distance_mm, gap: o.max_nearest_hand_point_held_mm, ik: o.max_grip_target_error_mm, fin: o.final_offset_mm, slide: o.slide_while_held_mm, wrist: o.peak_wrist_deg }])), extraPenetrations: report.extraPenetrations, steps: meta.steps?.length, diagnostics: meta.diagnostics?.map((d: any) => d.code + ':' + d.target + ':' + d.observed), errors }))
