// Visual intelligence: what a viewer would see, measured without rendering pixels.
// Uses the same evaluator and camera functions as the renderer, so it runs in Node in well under a second per shot.
//
//   geometric  — poses in the world: sliding feet, discontinuities, hands in bodies or scenery, props floating
//   screen     — poses through the camera: faces hidden during expressions, actors out of frame during beats,
//                props hidden at the moment they matter, unreadable gestures, a camera inside an actor
//   judgment   — softer readability hints (an expression drawn too small to read); never errors
//
// Issues are grouped into runs (consecutive frames) and only reported when they cover most of a beat, so profiles,
// brief occlusions, entrances/exits and stylised framing are not flagged.
import { evaluateShot, stageObstacles, FOOTPRINTS, type CameraCtx, type Shot, type CameraKey } from '../shot.ts'
import { rootAt, sample, seconds, type V3, type Plan } from '../core/index.ts'

export type VisualIssue = {
  code: string
  category: 'geometric' | 'screen' | 'judgment'
  severity: 'error' | 'warning' | 'info'
  actor?: string
  /** First and last frame of the run. */
  frames: [number, number]
  /** Representative frame to inspect. */
  frame: number
  joint?: string
  object?: string
  measured?: number
  expected?: string
  unit?: string
  detail: string
  suggestion: string
}
export type InspectReport = { shot: string; frames: number; size: [number, number]; issues: VisualIssue[]; counts: Record<string, number> }

// Verbs whose purpose is to be seen in the face or hands. Custom verbs count by what they drive.
const EXPRESSIVE = new Set(['react', 'express', 'speak', 'talk', 'think', 'listen', 'nod', 'shakeHead', 'laugh'])
const GESTURE = new Set(['wave', 'pointAt', 'point', 'present', 'shrug', 'panic'])

type Proj = { px: (p: V3) => [number, number] | undefined; pos: V3; fwd: V3; up: V3; right: V3; ty: number }
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
const norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const rot = (q: readonly number[], v: V3): V3 => {
  const [x, y, z, w] = q, ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2]
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x]
}
function projector(k: CameraKey, W: number, H: number): Proj {
  const fwd = norm(sub(k.look, k.pos)), right = norm(cross(fwd, [0, 1, 0])), up = cross(right, fwd)
  const ty = Math.tan((k.fov * Math.PI) / 360), tx = ty * (W / H)
  return {
    pos: k.pos, fwd, up, right, ty,
    px: p => { const d = sub(p, k.pos), z = dot(d, fwd); if (z < 0.05) return undefined; const x = dot(d, right) / (z * tx), y = dot(d, up) / (z * ty); return [((x + 1) / 2) * W, ((1 - y) / 2) * H] },
  }
}
/** Distance from point c to the segment a→b, and the segment parameter. */
function segDist(a: V3, b: V3, c: V3): { d: number; u: number } {
  const ab = sub(b, a), L2 = Math.max(1e-12, dot(ab, ab)), u = Math.max(0, Math.min(1, dot(sub(c, a), ab) / L2))
  return { d: len(sub(c, [a[0] + ab[0] * u, a[1] + ab[1] * u, a[2] + ab[2] * u])), u }
}
/** Distance between two segments (sampled; precise enough for occlusion tests). */
function segSegDist(a: V3, b: V3, c: V3, d: V3): { d: number; u: number } {
  let best = { d: Infinity, u: 0 }
  for (let i = 0; i <= 24; i++) { const u = i / 24, p: V3 = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u], r = segDist(c, d, p); if (r.d < best.d) best = { d: r.d, u } }
  return best
}

type Body = { role: string; head: V3; headR: number; faceFwd: V3; neck: V3; pelvis: V3; torsoR: number; grips: Record<string, V3>; elbows: Record<string, V3>; soles: Record<string, V3 | undefined>; planted: Record<string, boolean>; joints: Record<string, V3>; height: number; props: Record<string, V3>; holding: string[] }

function bodyAt(role: string, plan: Plan, f: number): Body {
  const s = sample(plan, f), w = s.world, d = plan.rig.dims
  const head = s.sockets['head.center'] ?? (w.head ? [w.head.p[0], w.head.p[1] + d.headCenter, w.head.p[2]] as V3 : s.pose.root.p)
  const joints: Record<string, V3> = {}
  for (const [k, a] of Object.entries(w)) joints[k] = a.p as V3
  const grips: Record<string, V3> = {}, elbows: Record<string, V3> = {}, soles: Record<string, V3 | undefined> = {}, planted: Record<string, boolean> = {}
  for (const sd of ['L', 'R']) {
    if (s.sockets[`grip.${sd}`]) grips[sd] = s.sockets[`grip.${sd}`] as V3
    if (w[`elbow.${sd}`]) elbows[sd] = w[`elbow.${sd}`].p as V3
    soles[sd] = s.sockets[`sole.${sd}`] as V3 | undefined
    planted[sd] = s.pose.contacts.some(c => c.socket === `sole.${sd}`)
  }
  return {
    role, head, headR: d.headRadius, faceFwd: w.head ? rot(w.head.q, [0, 0, 1]) : [0, 0, 1], neck: (w.neck?.p ?? head) as V3, pelvis: (w.pelvis?.p ?? s.pose.root.p) as V3,
    torsoR: d.torsoDepth ?? 0.15, grips, elbows, soles, planted, joints, height: plan.rig.height,
    props: Object.fromEntries(Object.entries(s.pose.props).map(([k, a]) => [k, a.p as V3])), holding: [...(s.pose.holding ?? [])],
  }
}

type Run = { a: number; b: number; worst: number; value: number }
function runs(flags: (number | null)[], minLen = 1): Run[] {
  const out: Run[] = []; let cur: Run | null = null
  flags.forEach((v, f) => {
    if (v === null) { if (cur) { out.push(cur); cur = null } return }
    if (!cur) cur = { a: f, b: f, worst: f, value: v }
    else { cur.b = f; if (v > cur.value) { cur.value = v; cur.worst = f } }
  })
  if (cur) out.push(cur)
  return out.filter(r => r.b - r.a + 1 >= minLen)
}

/** Analyse a shot. `stride` > 1 samples every n-th frame (screen checks are coarse by nature). */
export function inspectShot(s: Shot, o: { name?: string } = {}): InspectReport {
  const { plans } = evaluateShot(s)
  const roles = Object.keys(plans)
  const [W, H] = s.size
  const N = s.frames
  const issues: VisualIssue[] = []
  const add = (x: VisualIssue) => issues.push(x)
  const obstacles = stageObstacles(s.stage)
  // Heights of stage pieces with footprints (tables, counters, seats) for hand/scenery clipping and floating props.
  const pieceTops = (s.stage.pieces ?? []).flatMap((p, i) => {
    const top = typeof p.params?.height === 'number' ? p.params.height : typeof p.params?.counterHeight === 'number' ? p.params.counterHeight : typeof p.params?.seatHeight === 'number' ? p.params.seatHeight : ({ sideTable: 0.5, stool: 0.44, armchair: 0.42, cart: 0.78 } as Record<string, number>)[p.kind]
    if (top === undefined || p.footprint === false || !(p.kind in FOOTPRINTS || p.footprint)) return []
    return obstacles.filter(ob => ob.id === `${p.kind}#${i}`).map(ob => ({ ...ob, top: top as number }))
  })

  const bodies: Record<string, Body>[] = []
  const cams: Proj[] = []
  for (let f = 0; f < N; f++) {
    const t = seconds(f, { fpsNum: s.fps, fpsDen: s.fpsDen })
    const ctx: CameraCtx = { t, frame: f, aspect: W / H, size: [W, H], root: role => rootAt(plans[role].root, t), plans, stage: s.stage }
    cams.push(projector(s.camera(f, ctx), W, H))
    bodies.push(Object.fromEntries(roles.map(r => [r, bodyAt(r, plans[r], f)])))
  }
  const inFrame = (p: [number, number] | undefined, m = 0) => !!p && p[0] >= -m && p[0] <= W + m && p[1] >= -m && p[1] <= H + m
  const occluded = (cam: Proj, target: V3, exclude: { role: string; head?: boolean; torso?: boolean }, f: number): string | undefined => {
    for (const r of roles) {
      const b = bodies[f][r]
      if (!(r === exclude.role && exclude.head) && segDist(cam.pos, target, b.head).d < b.headR * 0.95 && len(sub(b.head, target)) > b.headR * 1.05) return `${r}.head`
      if (!(r === exclude.role && exclude.torso)) {
        const sd = segSegDist(cam.pos, target, b.pelvis, b.neck)
        if (sd.d < b.torsoR * 0.8 && sd.u < 0.97 && len(sub(target, b.pelvis)) > b.torsoR * 1.1) return `${r}.torso`
      }
    }
    return undefined
  }

  for (const role of roles) {
    const plan = plans[role]
    const fr = (t: number) => Math.round((t * s.fps) / s.fpsDen)
    const moving = (f: number) => plan.root.segs.some(sg => (sg.kind === 'walk' || sg.kind === 'run') && f >= fr(sg.t0) && f < fr(sg.t1))
    const enterExit = (f: number) => plan.tracks.some(tr => (tr.verb === 'enter' || tr.verb === 'exit') && f >= tr.start && f < tr.end)
    const beats = plan.tracks.filter(tr => !tr.def.core && (EXPRESSIVE.has(tr.verb) || GESTURE.has(tr.verb) || tr.def.face || tr.def.arms))

    // ---- screen: expressions must be seen, gestures must be readable, actors in frame during beats
    for (const tr of beats) {
      const expressive = EXPRESSIVE.has(tr.verb) || (!!tr.def.face && !GESTURE.has(tr.verb))
      const a = Math.max(0, tr.start), b = Math.min(N - 1, tr.end - 1)
      if (b - a < 4) continue
      let hidden = 0, profile = 0, small = 0, occl = 0, out = 0, n = 0, worst = a, worstV = -2, occBy = ''
      let handOut = 0, handHidden = 0
      for (let f = a; f <= b; f++) {
        n++
        const cam = cams[f], body = bodies[f][role]
        const toCam = norm(sub(cam.pos, body.head)), facing = dot(body.faceFwd, toCam)
        const hp = cam.px(body.head), top = cam.px([body.head[0], body.head[1] + body.headR, body.head[2]])
        const sizePx = hp && top ? Math.abs(hp[1] - top[1]) : 0
        if (!inFrame(hp, sizePx)) { out++; continue }
        if (expressive) {
          if (facing < -0.17) hidden++; else if (facing < 0.5) profile++
          if (sizePx < 0.012 * H) small++
          const by = occluded(cam, body.head, { role, head: true, torso: false }, f)
          if (by && !by.startsWith(role)) { occl++; occBy = by }
          if (-facing > worstV) { worstV = -facing; worst = f }
        } else {
          const hand = body.grips[tr.side] ?? body.grips.R
          if (hand) {
            const hpx = cam.px(hand)
            if (!inFrame(hpx)) handOut++
            else if (occluded(cam, hand, { role, head: false, torso: false }, f)) handHidden++
          }
        }
      }
      const fracOut = out / n
      if (fracOut > 0.6 && !enterExit(a)) add({ code: 'ACTOR_OUT_OF_FRAME', category: 'screen', severity: 'warning', actor: role, frames: [a, b], frame: Math.round((a + b) / 2), joint: 'head', measured: +fracOut.toFixed(2), expected: '≤ 0.6 of the beat off-screen', detail: `"${tr.verb}" (frames ${a}–${b}) happens while ${role}'s head is out of frame ${Math.round(fracOut * 100)}% of the time`, suggestion: `Frame ${role} during the beat: framing({ role: '${role}' }) or move the beat to when the actor is in view.` })
      if (expressive) {
        const vis = n - out
        if (vis > 0 && hidden / vis > 0.6) add({ code: 'EXPRESSION_NOT_VISIBLE', category: 'screen', severity: 'warning', actor: role, frames: [a, b], frame: worst, joint: 'head', measured: +(hidden / vis).toFixed(2), expected: 'face toward camera (≤ 100° away) for most of the beat', detail: `"${tr.verb}${tr.opts.emotion ? ` ${String(tr.opts.emotion)}` : ''}" (frames ${a}–${b}): ${role} faces away from the camera ${Math.round((100 * hidden) / vis)}% of the beat`, suggestion: `Turn ${role} toward the camera first (['turn', ${Math.max(0, a - 14)}, ${a}, { face: '+Z' }] or turnTo 'camera'), or put the camera in front of the face (framing({ role: '${role}', azimuth: … })).` })
        else if (vis > 0 && (profile + hidden) / vis > 0.7) add({ code: 'EXPRESSION_IN_PROFILE', category: 'judgment', severity: 'info', actor: role, frames: [a, b], frame: worst, joint: 'head', measured: +((profile + hidden) / vis).toFixed(2), detail: `"${tr.verb}" (frames ${a}–${b}) is seen mostly in profile`, suggestion: 'Fine if intended; a three-quarter view reads expressions better.' })
        if (vis > 0 && occl / vis > 0.6) add({ code: 'FACE_OCCLUDED', category: 'screen', severity: 'warning', actor: role, frames: [a, b], frame: Math.round((a + b) / 2), joint: 'head', object: occBy, measured: +(occl / vis).toFixed(2), detail: `${role}'s face is blocked by ${occBy} during "${tr.verb}" (frames ${a}–${b})`, suggestion: 'Change the camera angle (framing avoids actors automatically unless avoid:false) or move the actors apart.' })
        if (vis > 0 && small / vis > 0.7) add({ code: 'EXPRESSION_TOO_SMALL', category: 'judgment', severity: 'info', actor: role, frames: [a, b], frame: Math.round((a + b) / 2), joint: 'head', measured: +(small / vis).toFixed(2), expected: 'head ≥ 1.2% of frame height', detail: `"${tr.verb}" (frames ${a}–${b}): ${role}'s head is drawn under ${Math.round(0.012 * H)} px`, suggestion: `A closer shot reads better: framing({ role: '${role}', size: 'medium' }).` })
      } else if (n - out > 0) {
        if ((handOut + handHidden) / (n - out) > 0.6) add({ code: 'GESTURE_UNREADABLE', category: 'screen', severity: 'warning', actor: role, frames: [a, b], frame: Math.round((a + b) / 2), joint: `grip.${tr.side}`, measured: +((handOut + handHidden) / (n - out)).toFixed(2), detail: `"${tr.verb}" (frames ${a}–${b}): the gesturing hand is ${handOut >= handHidden ? 'out of frame' : 'hidden behind a body'} most of the time`, suggestion: 'Widen the framing, use the hand nearer the camera, or turn the actor.' })
      }
    }

    // ---- screen: props at the moment they matter (take, place, start of carry)
    for (const tr of plan.tracks.filter(t => t.verb === 'take' || t.verb === 'place')) {
      const id = String(tr.opts.prop ?? ''); const a = tr.start, b = Math.min(N - 1, tr.end - 1); let bad = 0, n = 0, by = ''
      for (let f = a; f <= b; f++) {
        const p = bodies[f][role].props[id]; if (!p) continue; n++
        const cam = cams[f]
        if (!inFrame(cam.px(p))) { bad++; by = 'frame edge'; continue }
        const o = occluded(cam, p, { role, head: false, torso: false }, f); if (o) { bad++; by = o }
      }
      if (n && bad / n > 0.6) add({ code: 'IMPORTANT_PROP_OCCLUDED', category: 'screen', severity: 'warning', actor: role, frames: [a, b], frame: Math.round((a + b) / 2), object: id, measured: +(bad / n).toFixed(2), detail: `"${id}" is hidden (${by}) during "${tr.verb}" (frames ${a}–${b})`, suggestion: 'Show the object: put the camera on the hand side (framing azimuth toward the prop) or move the prop.' })
    }

    // ---- geometric: feet, discontinuities, hands in bodies/scenery, props
    const slide: (number | null)[] = [], jump: (number | null)[] = [], clipT: (number | null)[] = [], clipB: (number | null)[] = []
    const jumpJoint: Record<number, string> = {}
    let clipWhat = '', bodyWhat = ''
    for (let f = 0; f < N; f++) {
      const b = bodies[f][role], p0 = f > 0 ? bodies[f - 1][role] : undefined
      let sl: number | null = null
      if (p0) for (const sd of ['L', 'R']) if (b.planted[sd] && p0.planted[sd] && b.soles[sd] && p0.soles[sd]) { const d = len(sub(b.soles[sd]!, p0.soles[sd]!)); if (d > 0.004) sl = Math.max(sl ?? 0, d) }
      slide.push(sl)
      // Discontinuity: a joint moves far more in one frame than in the frames around it.
      let jv: number | null = null
      // Stop-motion characters (motion.steps) hold poses by design: compare pose changes at their step size.
      const st = plan.motion?.steps ?? 1
      if (st > 1 && f % st !== 0) { jump.push(null); continue }
      if (f >= 2 * st && f < N - 2 * st) {
        const at = (k: string, df: number) => bodies[f + df * st]?.[role].joints[k]
        for (const [k, p] of Object.entries(b.joints)) {
          const prev = at(k, -1); if (!prev) continue
          const d = len(sub(p, prev))
          const p2 = at(k, -2), n1 = at(k, 1), n2 = at(k, 2)
          const around = [p2 && len(sub(prev, p2)), n1 && len(sub(n1, p)), n2 && n1 && len(sub(n2, n1))].filter((x): x is number => typeof x === 'number')
          const ref = Math.max(...around, 1e-4)
          if (d > 0.05 * b.height * st && d > (st > 1 ? 8 : 4) * ref && d > (jv ?? 0)) { jv = d; jumpJoint[f] = k }
        }
      }
      jump.push(jv)
      // Hands/elbows inside a table or counter (below its top, inside its footprint).
      let ct: number | null = null
      for (const pt of [...Object.entries(b.grips), ...Object.entries(b.elbows).map(([k, v]) => [`elbow.${k}`, v] as [string, V3])]) {
        for (const top of pieceTops) {
          const [k, p] = pt as [string, V3]
          const dxz = Math.hypot(p[0] - top.at[0], p[2] - top.at[2])
          const depth = top.top - p[1]
          if (dxz < top.r * 0.92 && depth > 0.02 && depth < top.top - 0.05) { ct = Math.max(ct ?? 0, depth); clipWhat = `${k} in ${top.id}` }
        }
      }
      clipT.push(ct)
      // Hands inside another actor's torso.
      let cb: number | null = null
      for (const r2 of roles) { if (r2 === role) continue; const o = bodies[f][r2]; const low: V3 = [o.pelvis[0], o.pelvis[1] - 0.45 * o.torsoR, o.pelvis[2]]; for (const [k, p] of Object.entries(b.grips)) { const sd = segDist(low, o.neck, p); if (sd.d < o.torsoR * 0.75 && sd.u > 0.05 && sd.u < 0.95) { cb = Math.max(cb ?? 0, o.torsoR - sd.d); bodyWhat = `grip.${k} inside ${r2}` } } }
      clipB.push(cb)
    }
    for (const r of runs(slide, 2)) add({ code: 'FOOT_SLIDING', category: 'geometric', severity: 'warning', actor: role, frames: [r.a, r.b], frame: r.worst, joint: 'sole', measured: +r.value.toFixed(4), unit: 'm/frame', expected: '≤ 0.004', detail: `a planted foot moves ${r.value.toFixed(3)} m per frame (frames ${r.a}–${r.b})`, suggestion: 'Give the walk more time, or check custom root motion.' })
    const near = (f: number) => plan.tracks.filter(tr => Math.abs(tr.start - f) <= 1 || Math.abs(tr.end - f) <= 1).map(tr => `${tr.verb}[${tr.start}–${tr.end}]`).join(', ')
    for (const r of runs(jump)) add({ code: 'UNEXPECTED_POSE_DISCONTINUITY', category: 'geometric', severity: 'warning', actor: role, frames: [r.a, r.b], frame: r.worst, joint: jumpJoint[r.worst], object: near(r.worst) || undefined, measured: +r.value.toFixed(3), unit: 'm/frame', expected: `≤ ${(0.05 * bodies[0][role].height).toFixed(2)} and ≤ 4× the neighbouring frames`, detail: `${jumpJoint[r.worst] ?? 'a joint'} jumps ${r.value.toFixed(3)} m in one frame at ${r.worst}${near(r.worst) ? ` (tracks starting/ending here: ${near(r.worst)})` : ''}`, suggestion: 'Look for a track that starts or ends without a ramp (in/out), overlapping verbs that disagree, or a custom verb with a step.' })
    for (const r of runs(clipT, 2)) add({ code: 'HAND_CLIPPING', category: 'geometric', severity: 'warning', actor: role, frames: [r.a, r.b], frame: r.worst, object: clipWhat, measured: +r.value.toFixed(3), unit: 'm', expected: 'hands and elbows above table tops', detail: `${clipWhat} — ${r.value.toFixed(2)} m below the surface (frames ${r.a}–${r.b})`, suggestion: 'Stand the actor further from the piece, or reach from the other side.' })
    for (const r of runs(clipB, 2)) add({ code: 'BODY_INTERSECTION', category: 'geometric', severity: 'warning', actor: role, frames: [r.a, r.b], frame: r.worst, object: bodyWhat, measured: +r.value.toFixed(3), unit: 'm', detail: `${bodyWhat} (frames ${r.a}–${r.b})`, suggestion: 'Move the actors apart or change the handover point.' })

    // ---- geometric: props resting in the air (not held, not on any known surface)
    for (const [id, p] of Object.entries(bodies[0][role].props)) {
      if (bodies[0][role].holding.includes(id) || p[1] < 0.03) continue
      const surface = pieceTops.find(tp => Math.hypot(p[0] - tp.at[0], p[2] - tp.at[2]) < tp.r * 1.05 && Math.abs(p[1] - tp.top) < 0.04)
      if (!surface && pieceTops.length && !(s.stage.kind === 'shop')) add({ code: 'FLOATING_PROP', category: 'geometric', severity: 'info', actor: role, frames: [0, 0], frame: 0, object: id, measured: +p[1].toFixed(2), unit: 'm', detail: `"${id}" rests at ${p[1].toFixed(2)} m with no known surface under it`, suggestion: 'Place it on a table piece (match the table height) or give the stage piece a footprint.' })
    }
  }

  // ---- screen: camera inside or too close to an actor
  const close: (number | null)[] = []; let closeWho = ''
  for (let f = 0; f < N; f++) {
    let v: number | null = null
    for (const r of roles) {
      const b = bodies[f][r], cam = cams[f]
      const dh = len(sub(cam.pos, b.head)) - b.headR, dt = segDist(b.pelvis, b.neck, cam.pos).d - b.torsoR
      const m = Math.min(dh, dt)
      if (m < 0.12) { v = Math.max(v ?? 0, 0.12 - m); closeWho = r }
    }
    close.push(v)
  }
  for (const r of runs(close, 2)) add({ code: 'CAMERA_TOO_CLOSE', category: 'screen', severity: 'warning', actor: closeWho, frames: [r.a, r.b], frame: r.worst, measured: +(0.12 - r.value).toFixed(3), unit: 'm', expected: '≥ 0.12 m from any actor surface', detail: `the camera is ${Math.max(0, 0.12 - r.value).toFixed(2)} m from ${closeWho}'s body (frames ${r.a}–${r.b})`, suggestion: 'Pull the camera back or raise the shot size.' })

  // Plan diagnostics that describe visible problems.
  for (const role of roles) for (const d of plans[role].diagnostics) if (d.code === 'UNREACHABLE_TARGET' || d.code === 'PROP_IN_BODY') add({ code: d.code, category: 'geometric', severity: d.severity === 'error' ? 'error' : 'warning', actor: role, frames: [d.frame, d.frame], frame: d.frame, object: d.target, measured: d.observed, unit: d.unit, detail: d.suggestion, suggestion: d.suggestion })

  issues.sort((a, b) => (a.severity === b.severity ? a.frame - b.frame : a.severity === 'error' ? -1 : b.severity === 'error' ? 1 : a.severity === 'warning' ? -1 : 1))
  const counts: Record<string, number> = {}
  for (const i of issues) counts[i.code] = (counts[i.code] ?? 0) + 1
  return { shot: o.name ?? s.name ?? 'shot', frames: N, size: [W, H], issues, counts }
}

export function formatReport(r: InspectReport): string {
  if (!r.issues.length) return `inspect ${r.shot}: no visual issues found (${r.frames} frames)`
  const lines = [`inspect ${r.shot}: ${r.issues.length} issue(s) — ${Object.entries(r.counts).map(([k, v]) => `${k}×${v}`).join(', ')}`]
  for (const i of r.issues) {
    lines.push(`  [${i.severity}] ${i.code} (${i.category}) ${i.actor ?? ''} frames ${i.frames[0]}–${i.frames[1]} → inspect frame ${i.frame}`)
    lines.push(`      ${i.detail}${i.measured !== undefined ? ` [measured ${i.measured}${i.unit ? ' ' + i.unit : ''}${i.expected ? `; expected ${i.expected}` : ''}]` : ''}`)
    lines.push(`      fix: ${i.suggestion}`)
  }
  return lines.join('\n')
}
