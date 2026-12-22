// Cartoon walk: a key-pose walk generator (Richard Williams, The Animator's Survival Kit; Preston Blair).
//
// It does not decorate the procedural walk: while the character travels it *replaces* the body below and around the
// arms with a walk built the way animators build one, as a pure function of time:
//  - footprints are laid along the travelled path (the motion system's own path, so arrivals, objects and other actors
//    stay where they were), spaced so each move ends with both feet together; the phase comes from the distance
//    walked (a stride wheel), with a shorter lead-in on departure;
//  - walking lowers the hips on contact and rises gently over the support foot; sprint retains its flight;
//  - the foot picks up slowly, swings fast through the middle and puts down fast, heel first, toe last;
//  - the hips twist towards the forward leg and drop on the swing side; the shoulders oppose the hips; the body sways
//    over the standing foot at the passing position;
//  - parts follow the hips in a chain of delays: chest 2 frames, head 3, upper arm widest on the down, elbow 2 frames
//    later, hand 2 more (frames at 24 fps for a 12-frame step, scaled to the step length);
//  - a turn is led by the head; the body follows the path's curve.
// Outside a move (standing, gestures, handling) the motion system's pose is used unchanged; the walk blends in and
// out over a short time at the ends of each move.
import { SPRINT_STEP, sprintFoot } from './cartoon-sprint.ts'
import type { Pose, Rig } from '../core/types.ts'
import type { Anchor } from '../core/math.ts'
import { type Q, type V3, clamp, compose, cross, dot, invert, norm, qConj, qMul, qNorm, qRotate, qSlerp, qX, qY, qZ, smooth, sub, wrap } from '../core/math.ts'
import { worldJoints } from '../core/rig.ts'
import { solveTwoBone } from '../core/ik.ts'

export type CartoonWalkParams = {
  /** Seconds per step at the reference speed (8 frames at 24 fps = 0.333: the classic cartoon walk). */
  readonly stepTime: number
  /** Up and down of the body, as a fraction of leg length. */
  readonly bounce: number
  /** How high the swinging foot lifts, as a fraction of leg length. */
  readonly lift: number
  /** Hip twist towards the forward leg, hip drop on the swing side, sideways sway (fraction of hip width). */
  readonly hipTwist: number
  readonly hipDrop: number
  readonly sway: number
  /** Shoulders oppose the hips (fraction of the hip twist). */
  readonly counter: number
  /** Forward lean of the trunk. */
  readonly lean: number
  /** Arm swing (shoulder flexion at the widest), elbow bend on the forward swing, outward arc. */
  readonly arm: number
  readonly elbow: number
  readonly armOut: number
  /** Head nod with the bounce, and how much of the coming turn the head takes early. */
  readonly nod: number
  readonly headLead: number
  /** Step frequency multiplier at fixed travel speed. */
  readonly cadence?: number
  /** Alternating swing bias. Leaves the contact portion unchanged in sprint. */
  readonly uneven?: number
  readonly drive?: number
  readonly poise?: number
  /** Squash at the low, stretch at the high (body scale). */
  readonly stretch: number
}

export const CARTOON_WALK: CartoonWalkParams = {
  stepTime: 0.333, bounce: 0.075, lift: 0.2, hipTwist: 0.2, hipDrop: 0.09, sway: 0.35, counter: 1.2, lean: 0.12,
  arm: 0.43, elbow: 0.4, armOut: 0.07, nod: 0.12, headLead: 0.6, stretch: 0.035,
}

type World = Readonly<Record<string, Anchor>>
const yawQ = (a: number): Q => qY(a)
const qFromTo = (a: V3, b: V3): Q => { const u = norm(a), v = norm(b), d = dot(u, v); if (d < -0.9999) return [1, 0, 0, 0]; const c = cross(u, v); return qNorm([c[0], c[1], c[2], 1 + d]) }
const lerp = (a: number, b: number, u: number) => a + (b - a) * u
/** Periodic Catmull-Rom through keys [phase, value] on [0, 1). */
function loopCurve(keys: readonly (readonly [number, number])[]) {
  const n = keys.length
  return (x: number) => {
    x -= Math.floor(x)
    let i = n - 1; for (let k = 0; k < n; k++) if (keys[k][0] <= x) i = k
    const k0 = keys[(i - 1 + n) % n], k1 = keys[i], k2 = keys[(i + 1) % n], k3 = keys[(i + 2) % n]
    const t1 = k1[0], t2 = k2[0] + (i + 1 >= n ? 1 : 0), u = (x - t1) / Math.max(1e-6, t2 - t1)
    const p0 = k0[1], p1 = k1[1], p2 = k2[1], p3 = k3[1]
    return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u)
  }
}
// Body height over one step (phase 0 = contact): high on the contacts, low on the passing; the drop after the contact
// is fast, the rise into the next contact cushions in (Williams' bouncy walk on 8s).
const BOUNCE = loopCurve([[0, 0], [0.18, -0.35], [0.5, -1], [0.78, -0.45], [0.93, -0.06]])

/**
 * Build the cartoon walk for one actor. `motion(t)` gives the motion system's world joints at any time. The path,
 * its moves and footprints are computed once from it; the returned function is a pure function of time.
 */
export function cartoonWalk(rig: Rig, p: CartoonWalkParams, motion: (t: number) => World, duration: number, free: (side: 'L' | 'R', t: number) => number, sprintWeight?: (t: number) => number) {
  const d = rig.dims, leg = d.thigh + d.shin, HZ = 60, N = Math.ceil(duration * HZ) + 1
  // 1. The travelled path (pelvis over the floor), lightly smoothed, with its arc length.
  const headings: number[] = []
  const raw = Array.from({ length: N }, (_, i) => {
    const w = motion(Math.min(duration, i / HZ))
    const f = qRotate(w.pelvis.q, [0, 0, 1])
    headings.push(Math.atan2(f[0], f[2]))
    return [w.pelvis.p[0], w.pelvis.p[2]] as [number, number]
  })
  const xz = raw.map((_, i) => { let x = 0, z = 0, ws = 0; for (let k = -6; k <= 6; k++) { const j = Math.min(N - 1, Math.max(0, i + k)), w = 7 - Math.abs(k); x += raw[j][0] * w; z += raw[j][1] * w; ws += w } return [x / ws, z / ws] as [number, number] })
  // Measure net travel over a stance, not arc length of the side-to-side weight shift.
  const travel = (i: number) => {
    const a = Math.max(0, i - 10), b = Math.min(N - 1, i + 10)
    return Math.hypot(xz[b][0]-xz[a][0], xz[b][1]-xz[a][1]) * HZ / (b-a)
  }
  // Average facing on the circle so crossing +/- pi does not cause a flip.
  const facingAt = (t: number) => {
    let x = 0, z = 0
    for (let k = -10; k <= 10; k++) {
      const a = headings[clamp(Math.round(t * HZ) + k, 0, N - 1)]
      x += (11 - Math.abs(k)) * Math.sin(a)
      z += (11 - Math.abs(k)) * Math.cos(a)
    }
    return Math.atan2(x, z)
  }
  const D = new Float64Array(N); for (let i = 1; i < N; i++) D[i] = D[i - 1] + Math.hypot(xz[i][0] - xz[i - 1][0], xz[i][1] - xz[i - 1][1])
  const atT = (t: number) => { const x = clamp(t * HZ, 0, N - 1), i = Math.min(N - 2, Math.floor(x)), u = x - i; return { i, u } }
  const distAt = (t: number) => { const { i, u } = atT(t); return lerp(D[i], D[i + 1], u) }
  const posAt = (dist: number): [number, number] => {
    let lo = 0, hi = N - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (D[m] <= dist) lo = m; else hi = m }
    const seg = D[hi] - D[lo], u = seg > 1e-9 ? clamp((dist - D[lo]) / seg) : 0
    return [lerp(xz[lo][0], xz[hi][0], u), lerp(xz[lo][1], xz[hi][1], u)]
  }
  // Direction of travel over ±12 cm of path (by distance, so it is smooth in t and defined at the ends).
  const pointAt = (dist: number): { x: number; z: number; yaw: number } => {
    const total = D[N - 1], h = 0.12, a = clamp(dist - h, 0, Math.max(0, total - 2 * h)), b = Math.min(total, a + 2 * h)
    const pa = posAt(a), pb = posAt(b), p0 = posAt(dist)
    return { x: p0[0], z: p0[1], yaw: Math.atan2(pb[0] - pa[0], pb[1] - pa[1]) }
  }
  const rate=clamp(p.cadence??1,.8,1.3)
  const uneven=clamp(p.uneven??0,0,.12)
  // 2. Moves: stretches where the body travels; each gets a whole number of steps so it ends with the feet together.
  const speed = (i: number) => (D[Math.min(N - 1, i + 3)] - D[Math.max(0, i - 3)]) * HZ / (Math.min(N - 1, i + 3) - Math.max(0, i - 3) || 1)
  type Stand = { x: number; z: number; yaw: number }
  type Move = { t0: number; t1: number; d0: number; d1: number; S: number; n: number; stepDur: number; start: Record<'L' | 'R', Stand>; end: Record<'L' | 'R', Stand> }
  // Where the motion system's feet stand at a time (the first and last prints of a move land exactly there).
  const standAt = (t: number): Record<'L' | 'R', Stand> => { const w = motion(clamp(t, 0, duration)); const f = (s: 'L' | 'R') => { const a = w[`ankle.${s}`], fw = qRotate(a.q, [0, 0, 1]); return { x: a.p[0], z: a.p[2], yaw: Math.atan2(fw[0], fw[2]) } }; return { L: f('L'), R: f('R') } }
  // Turning in place moves the pelvis even when the root has stopped.
  const travelling = (i: number) => sprintWeight ? speed(i) >= .06 : travel(i) >= .26
  const moves: Move[] = []
  let i = 0
  while (i < N) {
    while (i < N && !travelling(i)) i++
    if (i >= N) break
    let j = i; let still = 0
    while (j < N - 1 && still < 0.35 * HZ) { j++; still = !travelling(j) ? still + 1 : 0 }
    const end = j - still, d0 = D[i], d1 = D[end], len = d1 - d0
    if (len > 0.15 * leg) {
      const t0 = i / HZ, t1 = end / HZ, v = len / Math.max(0.2, t1 - t0)
      const S0 = clamp(v * p.stepTime, (sprintWeight ? .35 : .48) * leg, (sprintWeight ? 1.05 : .76) * leg), n = Math.max(1, Math.round(len / S0 * rate)), S = len / n
      const stepDur = Math.min(.38, S / Math.max(0.2, v))
      moves.push({ t0, t1, d0, d1, S, n, stepDur, start: standAt(t0 - 0.05), end: standAt(t1 + stepDur * .6) })
      // The previous move ends standing where this one starts, if they are close.
      const prev = moves[moves.length - 2]
      if (prev && prev.t1 + prev.stepDur + 0.6 > t0 - 0.05) prev.end = standAt(Math.max(prev.t1, t0 - 0.05))
    }
    i = j + 1
  }
  // Phase from distance: 0 at rest, the first step a little faster (the pelvis lags the leading foot), n + 0.5 at the
  // end of the move; after the move, the trailing foot closes in during the last half step.
  const phaseOf = (m: Move, t: number) => {
    if (t <= m.t1) {
      const x = (distAt(t) - m.d0) / m.S
      const lead = !sprintWeight && m.n > 2 ? .22 * (1-smooth((x-.65)/1.25)) : 0
      return x + (.5 + lead) * smooth(Math.min(1, x / (sprintWeight ? 1 : .56)))
    }
    return m.n + 0.5 + Math.min(0.5, (t - m.t1) / (m.stepDur * 1.2)) // closing step
  }
  const movesAt = (t: number) => moves.filter(m => t >= m.t0 - 0.3 && t <= m.t1 + m.stepDur * 0.6 + 0.35)
  // Footprint of a foot after step k of a move (k = 0: where it stood).
  const print = (m: Move, k: number, side: 'L' | 'R'): Stand => {
    if (k <= 0) return m.start[side]
    if (k >= m.n - 1 && k >= (side === 'L' ? 1 : 2) && k + 2 > m.n + 1) return m.end[side] // this foot's last step
    const dist = m.d0 + clamp(k, 0, m.n) * m.S, pt = pointAt(dist), s = side === 'L' ? 1 : -1, half = d.stanceWidth * 0.52
    return { x: pt.x + Math.cos(pt.yaw) * s * half, z: pt.z - Math.sin(pt.yaw) * s * half, yaw: pt.yaw }
  }
  // Foot of `side` at phase φ: steps alternate L (odd k) and R (even k); step k runs over [k-1, k), the closing step
  // n+1 over [n, n+1).
  const foot = (m: Move, phi: number, side: 'L' | 'R') => {
    const first = side === 'L' ? 1 : 2, last = m.n + 1
    // Steps this foot takes: first, first+2, ... ≤ last.
    let kk = first; while (kk + 2 <= last && phi >= kk) kk += 2
    const from = print(m, Math.max(0, kk - 2), side), to = print(m, Math.min(kk, m.n), side)
    if (phi < kk - 1) return { ...from, lift: 0, pitch: 0 } // standing on the previous print
    const isClosing = kk === last
    // Keep a short double-support interval while weight crosses the stance.
    // Only change swing timing. Keep planted prints fixed in world space.
    const dwell=clamp(.055+.18*(1-rate)+(side==='L'?1:-1)*uneven,.015,.18)
    const progress=clamp((phi-(kk-1)-dwell)/(1-2*dwell))
    const u=progress+(rate-1)*progress*(1-progress)
    if (u >= 1) return { ...to, lift: 0, pitch: 0 }
    // Allow the trailing foot the full beat, including the half-step after arrival.
    const e = u*u*u*(10 + u*(-15 + 6*u))
    const reach = Math.hypot(to.x - from.x, to.z - from.z)
    const energy = clamp(reach / (1.12 * leg)) * (isClosing ? .72 : 1)
    const h = p.lift * leg * .34 * energy * Math.sin(Math.PI * u) ** .94
    const pitch = energy * .15 * Math.sin(2 * Math.PI * u) * Math.sin(Math.PI * u)
    return { x: lerp(from.x, to.x, e), z: lerp(from.z, to.z, e), yaw: from.yaw + wrap(to.yaw - from.yaw) * e, lift: h, pitch }
  }

  // At a stop, use the settled stance rather than chasing each balance correction.
  // Turn on alternate feet as the pelvis passes through the requested facing.
  const pauses = sprintWeight ? [] : moves.flatMap((m,i) => {
    const next = moves[i+1]
    const start = m.t1 + m.stepDur * .6, end = next ? next.t0 - .05 : duration
    if (end - start < .52) return []
    const j = Math.min(N-1, Math.round(start*HZ))
    const last = Math.min(N-1,Math.round(end*HZ))
    const yaw = headings[j]
    let peak = j
    for(let k=j+1;k<=last;k++) if(Math.abs(wrap(headings[k]-yaw))>Math.abs(wrap(headings[peak]-yaw))) peak=k
    const angle = wrap(facingAt(peak/HZ)-yaw)
    const turn = Math.abs(angle) > .45
    let mid=j
    while (mid<peak && Math.abs(wrap(headings[mid]-yaw))<Math.abs(angle)*.5) mid++
    const span = Math.min(.84,end-start-.08)
    const pivot = clamp(mid/HZ-span/2,start,end-span)
    const ref = Math.min(last,Math.round((start+.4)*HZ))
    const [x,z] = xz[ref]
    function stance(a:number){
      const at = (sign:number) => ({x:x+sign*Math.cos(a)*d.stanceWidth*.55,z:z-sign*Math.sin(a)*d.stanceWidth*.55,yaw:a})
      return {L:at(1),R:at(-1)}
    }
    const from = stance(yaw), to = turn ? stance(yaw+angle) : from
    m.end = from
    if(next) next.start = to
    const departure = next && Math.abs(wrap(facingAt(next.t0+.25) - facingAt(next.t0-.5))) > .5
    return [{start,end,pivot,span,angle,from,to,x,z,departure}]
  })
  // Moves whose blends overlap are applied one after the other, each blending from the previous result.
  return (t: number, pose: Pose, base: World): { pose: Pose; world: Record<string, Anchor> } | undefined => {
    let out: { pose: Pose; world: Record<string, Anchor> } | undefined
    for (const m of movesAt(t)) { const r = one(m, t, out?.pose ?? pose, out?.world ?? base); if (r) out = r }
    const pause = pauses.find(p => t >= p.start && t <= p.end)
    if (!pause) return out
    const src = out ?? {pose,world:base}
    const targets: LegTarget[] = []
    const pivot = clamp((t - pause.pivot) / pause.span)
    const turn = pause.from !== pause.to
    const shift = turn ? -Math.sign(pause.angle) * .12 * d.hipWidth * Math.sin(2*Math.PI*pivot) : 0
    const facing = facingAt(t)
    const weight = smooth((t-pause.start)/.24)*smooth((pause.end-t)/.24)
    const root = src.world.pelvis
    // Settle around the stance centre, moving towards the planted leg before each pivot.
    const center: Anchor = {
      p: [lerp(root.p[0],pause.x+Math.cos(facing)*shift,weight),
        lerp(root.p[1],rig.joints[0].rest.p[1]-.012*leg,weight),
        lerp(root.p[2],pause.z-Math.sin(facing)*shift,weight)],
      q: root.q,
    }
    const local: Record<string, Anchor> = {...src.pose.local, pelvis:compose(invert(src.pose.root),center)}
    // Let the head lead the planted turn gradually instead of snapping to the path.
    const leaving = pause.departure ? smooth((t-pause.end+.54)/.24)*smooth((pause.end-t)/.16) : 0
    if ((turn || leaving) && local.head) {
      const h = src.world.head
      const parent = qMul(h.q,qConj(local.head.q))
      const dir = qRotate(h.q,[0,0,1])
      const delta = wrap(facingAt(t+.19+.21*leaving)-Math.atan2(dir[0],dir[2]))
      const pivotLead = turn ? smooth((t-pause.pivot+.44)/.26) * (1-smooth((t-pause.pivot-pause.span+.12)/.32)) : 0
      const blend = Math.max(pivotLead,leaving) * smooth((t-pause.start)/.24)
      const q = qMul(qConj(parent),qMul(qY(delta*blend*.87),h.q))
      local.head = {...local.head,q:qNorm(q)}
    }
    const standing = {...src.pose,local}
    for (const s of ['L','R'] as const) {
      const a = pause.from[s], b = pause.to[s]
      const first = (pause.angle > 0) === (s === 'L')
      const u = clamp((pivot*2 - (first ? 0 : 1) - .1)/.82)
      const e = smooth(u), yaw = a.yaw + (b.yaw-a.yaw)*e
      const lift = a===b ? 0 : .036*leg*Math.sin(Math.PI*u)**2
      const aim: Anchor = {p:[lerp(a.x,b.x,e),d.ankleHeight+lift,lerp(a.z,b.z,e)],q:yawQ(yaw)}
      targets.push({s,aim,pole:[Math.sin(facing),0,Math.cos(facing)]})
    }
    return solveStance(standing,worldJoints(rig,standing),targets)
  }
  function one(m: Move, t: number, pose: Pose, base: World): { pose: Pose; world: Record<string, Anchor> } | undefined {
    // Blend in over the first 0.25 s of the move, out over the last 0.3 s after the closing step.
    const tEnd = m.t1 + m.stepDur * 0.6
    // A sprint is an opt-in layer. Fade back to the original gait at rest or on a turn.
    const run = sprintWeight ? sprintWeight(t) * smooth((speed(atT(t).i) / leg - 2.1) / 1.6) : 0
    const strength = sprintWeight ? run : 1
    const w = strength * smooth((t - (m.t0 - 0.05)) / 0.25) * (1 - smooth((t - tEnd) / 0.3))
    const fromPause = t >= m.t0 - .05 && t < m.t0 + .2 && pauses.some(p => p.to === m.start)
    if (w <= 1e-4 && !fromPause) return undefined
    const stepDelay = (frames: number) => frames / 24 * (m.stepDur / 0.5) // a delay of `frames` at 24 fps on 12s, scaled
    const phi = phaseOf(m, t)
    const stride = (distAt(t) - m.d0) * rate / (SPRINT_STEP * leg)
    const cycle = (stride / 2) % 1
    const beat = Math.cos(2 * Math.PI * (stride - .27))
    const amp = smooth(Math.min(1, phi)) * (1 - smooth((phi - m.n) / 0.5)) // stride energy: none at rest
    const phaseAt = (dt: number) => phaseOf(m, t - dt)
    const dist = t <= m.t1 ? distAt(t) : m.d1, here = pointAt(dist)
    // Sides: during step k the moving foot is L when k is odd; the planted foot is the other.
    const cyc = (x: number) => { const k = Math.floor(x); return { k, u: x - k, swingL: (k + 1) % 2 === 1 } }
    const c = cyc(phi)
    const sgn = c.swingL ? 1 : -1 // + when the left foot swings (right foot standing)
    // Pelvis: path position, bounce, sway over the standing foot (largest at the passing), twist and drop.
    const effort = sprintWeight ? 1 : clamp(m.S / (.68 * leg), .4, 1)
    const bounce = sprintWeight ? BOUNCE(phi) * p.bounce * leg * amp * .62
      : -.24 * p.bounce * leg * amp * effort * Math.cos(Math.PI * c.u) ** 2
    const swayX = -p.sway * d.hipWidth * amp * (sprintWeight ? sgn * Math.sin(Math.PI * c.u)
      : .32 * effort * Math.sin(Math.PI * (phi + .08)))
    const twist = sgn * (sprintWeight ? 1 : .33) * p.hipTwist * Math.cos(Math.PI * c.u) * amp // towards the leg that is forward
    const drop = (sprintWeight ? 1 : .35) * -sgn * p.hipDrop * Math.sin(Math.PI * c.u) * amp // the swing side goes down
    // Reach: lower the body as far as the longest stride needs (the legs must reach both prints at the contact).
    const reachDrop = leg - Math.sqrt(Math.max(0, leg * leg - Math.pow((sprintWeight ? .55 : .60) * m.S, 2)))
    const restY = rig.joints[0].rest.p[1]
    const headAhead = clamp(sprintWeight ? wrap(pointAt(dist + 0.8 * m.S).yaw - here.yaw)
      : wrap(facingAt(t+.17)-facingAt(t)), -1, 1) * p.headLead * amp
    const yaw = sprintWeight ? here.yaw : facingAt(t)
    const drive=p.drive??1, poise=p.poise??0
    const lean = lerp(p.lean * (sprintWeight ? 1 : .6 * effort), .25, run)
    const posture=(.09*(1-drive)-.19*poise)*amp
    const side: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
    const pelvisW: Anchor = {
      p: [here.x + side[0] * swayX, lerp(restY - reachDrop * amp + bounce - (sprintWeight ? 0 : .012 * leg),restY + leg * (-.06 - .085 * beat), run), here.z + side[2] * swayX],
      q: qNorm(qMul(qMul(qMul(yawQ(yaw), qY(twist)), qZ(drop)), qX(lean * 0.4 * amp))),
    }
    // Blend the pelvis with the motion system's.
    const bp = base.pelvis
    const pel: Anchor = { p: [lerp(bp.p[0], pelvisW.p[0], w), lerp(bp.p[1], pelvisW.p[1], w), lerp(bp.p[2], pelvisW.p[2], w)], q: qSlerp(bp.q, pelvisW.q, w) }
    const local: Record<string, Anchor> = { ...pose.local }
    local.pelvis = compose(invert(pose.root), pel)
    const L = (id: string) => local[id]
    const setQ = (id: string, q: Q) => { const j = L(id); if (j) local[id] = { p: j.p, q: qSlerp(j.q, q, w) } }
    // Trunk: lean, shoulders opposing the hips (2 frames behind), roll with the hips; head 3 frames behind, nodding
    // with the bounce and leading the turn.
    const cChest = cyc(phaseAt(stepDelay(2))), sChest = cChest.swingL ? 1 : -1
    const chestTwist = -sChest * (sprintWeight ? 1 : .55) * p.hipTwist * p.counter * Math.cos(Math.PI * cChest.u) * amp
    setQ('spine', qMul(qX(lean * 0.6 * amp+posture), qY(-twist * 0.5)))
    setQ('chest', qMul(qMul(qX(lean * 0.4 * amp), qY(chestTwist - twist * 0.5)), qZ(-drop * 0.8)))
    const pHead = phaseAt(stepDelay(3))
    const nod = (sprintWeight ? 1 : .32) * -BOUNCE(pHead + 0.1) * p.nod * amp
    setQ('neck', qMul(qX(-lean * 0.6 * amp + nod * 0.4), qY(headAhead * 0.4 - chestTwist * 0.5)))
    setQ('head', qMul(qMul(qX(nod * 0.6*drive-.11*poise*amp), qY(headAhead * 0.6 - chestTwist * 0.3)), qZ(drop * 0.5)))
    // Arms: opposite the legs, widest just after the contact (in step with the feet); elbow 2 frames later, hand 2
    // more; the forward swing bends the elbow, the hand swings out in an arc.
    for (const s of ['L', 'R'] as const) {
      const fw = free(s, t) * w; if (fw <= 0) continue
      const sg = s === 'L' ? 1 : -1
      const swingAt = (dt: number) => { const x = phaseAt(dt) - 0.08, cc = cyc(x), legFwd = cc.swingL ? 1 : -1; return sg * legFwd * Math.cos(Math.PI * cc.u) * amp } // + = arm forward
      const sw = swingAt(0), se = swingAt(stepDelay(2)), sh = swingAt(stepDelay(4))
      const pump = sg * Math.cos(2 * Math.PI * (cycle - .035))
      const shoulder = qNorm(qMul(qZ(sg * (0.08 + .1*poise + p.armOut * Math.abs(sw)*drive)), qX(lerp(-p.arm * sw*drive, .29 + .91 * pump*drive, run))))
      const elbow = qX(-lerp(0.2 + p.elbow * drive * Math.max(0, se), 1.29 - .28 * drive * pump, run))
      const wrist = qX(0.25 * sh)
      for (const [id, q] of [[`shoulder.${s}`, shoulder], [`elbow.${s}`, elbow], [`wrist.${s}`, wrist]] as const) { const j = L(id); if (j) local[id] = { p: j.p, q: qSlerp(j.q, q, fw) } }
    }
    // Legs: feet on their prints (lifted, rolled), legs re-solved to them.
    const out: Pose = { ...pose, local, face: p.stretch ? { ...pose.face, 'body.stretch': (pose.face['body.stretch'] ?? 0) + (BOUNCE(phaseAt(stepDelay(1))) + 0.5) * p.stretch * amp * w * (sprintWeight ? 1 : .12) } : pose.face }
    const world = worldJoints(rig, out)
    const targets: LegTarget[] = []
    for (const s of ['L', 'R'] as const) {
      const f = foot(m, phi, s), A0 = base[`ankle.${s}`]
      if (!A0 || !world[`hip.${s}`]) continue
      if (run > 0) {
        const phase = (cycle + (s === 'L' ? 0 : .5)) % 1
        const flight=clamp((phase-.27)/.73)
        const arc = sprintFoot(phase+(s==='L'?1:-1)*uneven*Math.sin(Math.PI*flight)**2)
        const point = pointAt(dist + leg * arc.forward / rate)
        const gap = (s === 'L' ? 1 : -1) * d.stanceWidth * .53
        f.x = point.x + Math.cos(point.yaw) * gap
        f.z = point.z - Math.sin(point.yaw) * gap
        f.lift = leg * arc.lift
        f.pitch = arc.pitch
      }
      const ankleQ = qNorm(qMul(yawQ(f.yaw), qX(f.pitch)))
      // The ankle sits above the heel; a toe-down pitch raises it about the toe, toe-up about the heel.
      const raise = f.pitch > 0 ? Math.sin(f.pitch) * d.footLength * 0.55 : 0
      const target: V3 = [f.x, d.ankleHeight + f.lift + raise, f.z]
      // Transfer the foot in an arc if two gaits disagree about the planted location.
      const gap = Math.hypot(f.x-A0.p[0], f.z-A0.p[2])
      const transfer = sprintWeight ? Math.min(.09*leg, .24*gap) * 4*w*(1-w) : 0
      const contact = fromPause ? 1 : w
      const A: Anchor = { p: [lerp(A0.p[0], target[0], contact), lerp(A0.p[1], target[1], contact) + transfer, lerp(A0.p[2], target[2], contact)], q: qSlerp(A0.q, ankleQ, contact) }
      const fwd = qRotate(yawQ(sprintWeight ? f.yaw : yaw), [0, 0, 1])
      targets.push({s,aim:A,pole:norm([fwd[0] + side[0] * 0.15 * (s === 'L' ? 1 : -1), 0, fwd[2] + side[2] * 0.15 * (s === 'L' ? 1 : -1)])})
    }
    return solveStance(out,world,targets)
  }

  type LegTarget = {s:'L'|'R'; aim:Anchor; pole:V3}
  function solveStance(pose:Pose,world:World,targets:LegTarget[]) {
    // A planted ankle must be reachable before IK. Lower the pelvis once for
    // both legs, leaving a small bend in the knee. Sprint keeps its flight.
    let lower = 0
    if (!sprintWeight) for (const {s,aim} of targets) {
      const length = Math.hypot(...pose.local['knee.'+s].p) + Math.hypot(...pose.local['ankle.'+s].p)
      const [x,y,z] = sub(world['hip.'+s].p,aim.p)
      const allowed = Math.sqrt(Math.max(0,(.998*length)**2 - x*x - z*z))
      lower = Math.max(lower, Math.min(leg*.13, y-allowed))
    }
    const fixed = {...pose.local}
    if (lower > 0) {
      const {p,q} = world.pelvis
      fixed.pelvis = compose(invert(pose.root),{p:[p[0],p[1]-lower,p[2]],q})
      world = worldJoints(rig,{...pose,local:fixed})
    }
    for (const {s,aim,pole} of targets) placeLeg(world,pose.local,fixed,s,aim,pole)
    const out = {...pose,local:fixed}
    return {pose:out,world:worldJoints(rig,out)}
  }
  function placeLeg(world: World,local: Pose['local'],fixed: Record<string, Anchor>,s:'L'|'R',A:Anchor,pole:V3) {
      const hip = world[`hip.${s}`], knee = world[`knee.${s}`], ankle = world[`ankle.${s}`]
      // Sampled local translations can differ from the rest lengths during a pivot.
      const thigh = Math.hypot(...local['knee.'+s].p), shin = Math.hypot(...local['ankle.'+s].p)
      const sol = solveTwoBone(hip.p, A.p, thigh, shin, pole)
      const hipQ = qNorm(qMul(qFromTo(sub(knee.p, hip.p), sub(sol.mid, hip.p)), hip.q))
      const kneeA = qNorm(qMul(qMul(hipQ, qConj(hip.q)), knee.q))
      const kneeQ = qNorm(qMul(qFromTo(qRotate(kneeA, qRotate(qConj(knee.q), sub(ankle.p, knee.p))), sub(sol.end, sol.mid)), kneeA))
      const parent = world.pelvis
      fixed[`hip.${s}`] = { p: local[`hip.${s}`].p, q: qNorm(qMul(qConj(parent.q), hipQ)) }
      fixed[`knee.${s}`] = { p: local[`knee.${s}`].p, q: qNorm(qMul(qConj(hipQ), kneeQ)) }
      fixed[`ankle.${s}`] = { p: local[`ankle.${s}`].p, q: qNorm(qMul(qConj(kneeQ), A.q)) }
  }
}
