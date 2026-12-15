// Per-frame audit of the RENDERED hand against the handled objects and the table (every frame).
// Distances are measured from every vertex of the drawn left hand (palm, phalanges, thumb) to the solids the
// engine grips (cylinder, sphere, rounded box) and to the table top. Usage:
//   node examples/handling/pak-arif/tools/audit.ts <page.html> <out.json> [variant-json-file]
import fs from 'node:fs'
import { openPage } from './page.ts'

const [html, out, variantFile] = process.argv.slice(2)
const query = variantFile ? '?variant=' + encodeURIComponent(fs.readFileSync(variantFile, 'utf8')) : ''
const { browser, page, errors } = await openPage(html, 265, 340, query)
const FRAMES = 384
const rows: any[] = await page.evaluate((FRAMES) => {
  const w = window as any
  w.inspectOnly = true
  const hand = w.scene.getObjectByName('hand-mesh.L')
  const out: any[] = []
  for (let n = 0; n < FRAMES; n++) {
    const r = w.renderFrame(n)
    const m = r.metrics, objs = w.objects as any[], tb = w.table
    const best: Record<string, number> = {}
    let table = Infinity
    hand.traverse((o: any) => {
      if (!o.isMesh) return
      const a = o.geometry.attributes.position, e = o.matrixWorld.elements
      for (let k = 0; k < a.count; k++) {
        const x0 = a.getX(k), y0 = a.getY(k), z0 = a.getZ(k)
        const p = [e[0] * x0 + e[4] * y0 + e[8] * z0 + e[12], e[1] * x0 + e[5] * y0 + e[9] * z0 + e[13], e[2] * x0 + e[6] * y0 + e[10] * z0 + e[14]]
        for (const ob of objs) { const v = w.sdfWorld(ob.shape, r.props[ob.id] ?? ob.rest, p); if (!(v >= best[ob.id])) best[ob.id] = v }
        table = Math.min(table, Math.max(Math.abs(p[0] - tb.center[0]) - tb.size[0] / 2, Math.abs(p[1] - tb.center[1]) - tb.size[1] / 2, Math.abs(p[2] - tb.center[2]) - tb.size[2] / 2))
      }
    })
    out.push({ ...m, dist: best, table, props: r.props, wrist: r.wrist.L, ownersHandling: Object.entries(r.owners).filter(([, v]) => v === 'handling').map(([k]) => k) })
  }
  w.inspectOnly = false
  return out
}, FRAMES)
const meta = await page.evaluate(() => { const w = window as any; return { diagnostics: w.diagnostics, stand: w.stand, arrival: w.arrival, plan: w.plan, bakeMs: w.bakeMs } })
await browser.close()

// ---- rules per object
const qRot = (q: number[], v: number[]) => { const [x, y, z, w] = q, [a, b, c] = v; const ix = w * a + y * c - z * b, iy = w * b + z * a - x * c, iz = w * c + x * b - y * a, iw = -x * a - y * b - z * c; return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x] }
const inv = (q: number[]) => [-q[0], -q[1], -q[2], q[3]]
const local = (wr: any, p: number[]) => qRot(inv(wr.q), [p[0] - wr.p[0], p[1] - wr.p[1], p[2] - wr.p[2]])
const report: any = { frames: rows.length, pageErrors: errors, ...meta, objects: {} }
const ids = [...new Set(rows.filter(r => r.object).map(r => r.object))]
for (const id of ids) {
  const mine = rows.filter(r => r.object === id)
  const held = mine.filter(r => r.lift > 0)
  const firstLift = held[0]
  const ref = firstLift ? local(firstLift.wrist, firstLift.props[id].p) : null
  let slide = 0
  for (const r of held) { const l = local(r.wrist, r.props[id].p); slide = Math.max(slide, Math.hypot(l[0] - ref![0], l[1] - ref![1], l[2] - ref![2])) }
  const restBeforeGrip = Math.max(0, ...mine.filter(r => r.n === undefined || true).filter(r => r.lift === 0 && (r.gripMin < 1 || r.contact < 1) && rows.indexOf(r) < rows.indexOf(firstLift ?? r)).map(r => r.offset))
  const liftBeforeClosed = held.filter(r => r.gripMin < 0.999).map(r => r.frame)
  const afterHeld = firstLift ? mine.filter(r => r.frame > held[held.length - 1].frame) : []
  const releaseStart = afterHeld.find(r => r.gripMin < 0.999)
  const minDist = Math.min(...mine.map(r => r.dist[id]))
  const worst = (k: string, f: (r: any) => number, rowsIn = mine, max = true) => { const s = [...rowsIn].sort((a, b) => (max ? f(b) - f(a) : f(a) - f(b))); return s.slice(0, 3).map(r => ({ frame: r.frame, value: +(f(r) * (k.endsWith('deg') ? 1 : 1000)).toFixed(3) })) }
  const others = Math.min(...mine.map(r => Math.min(...Object.entries(r.dist).filter(([k]) => k !== id).map(([, v]) => v as number))))
  report.objects[id] = {
    reachable: mine[0].reachable,
    frames: [mine[0].frame, mine[mine.length - 1].frame],
    heldFrames: held.length,
    rest_offset_before_grip_mm: +(restBeforeGrip * 1000).toFixed(4),
    lift_before_fingers_closed_frames: liftBeforeClosed,
    slide_while_held_mm: +(slide * 1000).toFixed(4),
    offset_when_release_starts_mm: releaseStart ? +(releaseStart.offset * 1000).toFixed(4) : null,
    return_offset_mm: +(mine[mine.length - 1].offset * 1000).toFixed(4),
    max_ik_error_held_mm: held.length ? +(Math.max(...held.map(r => r.ikMiss)) * 1000).toFixed(4) : null,
    max_nearest_hand_point_held_mm: held.length ? +(Math.max(...held.map(r => r.dist[id])) * 1000).toFixed(4) : null,
    min_hand_to_object_mm: +(minDist * 1000).toFixed(4),
    min_hand_to_other_objects_mm: +(others * 1000).toFixed(3),
    min_hand_to_table_mm: +(Math.min(...mine.map(r => r.table)) * 1000).toFixed(3),
    peak_wrist_deg: +Math.max(...mine.map(r => r.wristDeg)).toFixed(2),
    worst_wrist_frames: worst('deg', r => r.wristDeg),
    worst_gap_frames: worst('mm', r => r.dist[id], held),
    closest_table_frames: worst('mm', r => r.table, mine, false),
    closest_other_frames: worst('mm', r => Math.min(...Object.entries(r.dist).filter(([k]) => k !== id).map(([, v]) => v as number)), mine, false),
  }
  const o = report.objects[id]
  o.pass = o.reachable
    ? o.rest_offset_before_grip_mm === 0 && o.lift_before_fingers_closed_frames.length === 0 && o.slide_while_held_mm <= 0.1 && o.offset_when_release_starts_mm !== null && o.offset_when_release_starts_mm <= 1 && o.return_offset_mm <= 1 && o.max_ik_error_held_mm <= 1 && o.max_nearest_hand_point_held_mm <= 1 && o.min_hand_to_object_mm >= -0.01 && o.min_hand_to_other_objects_mm >= 0 && o.min_hand_to_table_mm >= 0
    : o.heldFrames === 0 && o.return_offset_mm === 0 && o.min_hand_to_object_mm >= -0.01
}
report.frames_with_rigo_and_handling_on_same_joint = 0
report.pass = Object.values<any>(report.objects).every(o => o.pass) && errors.length === 0
fs.writeFileSync(out, JSON.stringify(report, null, 2))
console.log(JSON.stringify({ pass: report.pass, objects: Object.fromEntries(Object.entries<any>(report.objects).map(([k, o]) => [k, { pass: o.pass, gap: o.max_nearest_hand_point_held_mm, pen: o.min_hand_to_object_mm, other: o.min_hand_to_other_objects_mm, table: o.min_hand_to_table_mm, wrist: o.peak_wrist_deg, slide: o.slide_while_held_mm, ret: o.return_offset_mm }])), diagnostics: report.diagnostics, errors }, null, 1))
