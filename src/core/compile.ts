// Score + rig + world → immutable plan. All planning (root path, footsteps, contact windows,
// grip bindings, blink events) happens here once; sampling a frame is a pure function of (plan, time).
import { EXPRESSIONS, resolveExpression } from './face.ts'
import { type Anchor, type Q, type V3, QI, add, addScaled, anchor, compose, dist, norm, qRotate, qX, qY, scale, sub, transformPoint, len, clamp } from './math.ts'
import { blinkEvents, type BlinkEvent } from './face.ts'
import { type FootPlan, type Placement, type RootPath, type RootSeg, type Step, footPlacement, planSteps, rootAt, travelYaw } from './locomotion.ts'
import { getVerb, type VerbDef } from './registry.ts'
import { parseSide, sideSign } from './rig.ts'
import { hash32, seconds } from './score.ts'
import type { Diagnostic, PropDef, Recipe, Rig, Score, Side, Track, WorldTargets } from './types.ts'
import { handQuat } from './gestures.ts'
import { sampleAt } from './sample.ts'
import { NEUTRAL_PERSONALITY, motionFactors, type Personality } from './personality.ts'
import { compileCarry, type HoldInterval, type PropTimeline } from './carry.ts'

export const SOLVER = 'rigo-solver@1'

export type CompiledTrack = Track & {
  readonly t0: number; readonly t1: number
  readonly def: VerbDef
  readonly side: Side
  readonly envIn: number; readonly envOut: number
  readonly priority: number
  readonly mask?: readonly string[]
}
export type SeatSeg = { readonly kind: 'sit' | 'stand'; readonly track: string; readonly t0: number; readonly t1: number; readonly seat: V3 }
export type ReachPlan = { readonly track: string; readonly side: Side; readonly t0: number; readonly t1: number; readonly targetId: string; readonly target: V3; readonly grasp: Q; readonly approach: number; readonly followedByGrip: boolean }
export type GripPlan = { readonly track: string; readonly side: Side; readonly t0: number; readonly t1: number; readonly prop: string; readonly targetId: string; readonly valid: boolean; readonly miss: number; readonly offset: V3; readonly release: Anchor; readonly grasp: Q }
export type LiftPlan = { readonly track: string; readonly t0: number; readonly t1: number; readonly delta: V3 }
export type ReleasePlan = { readonly track: string; readonly side: Side; readonly t0: number; readonly t1: number }

export type Plan = {
  readonly solver: string
  readonly key: string
  readonly actor: string
  readonly seed: number
  readonly rig: Rig
  readonly fpsNum: number; readonly fpsDen: number
  readonly durationFrames: number
  readonly timingOffset: number
  readonly baseline: string
  /** Expressions added by extensions (merged over the built-in ones). */
  readonly expressions: Readonly<Record<string, Readonly<Record<string, number>>>>
  /** Motion style from the recipe: pose held for `steps` frames; `snap` sharpens transitions. */
  readonly motion: { readonly steps: number; readonly snap: number }
  readonly world: WorldTargets
  readonly tracks: readonly CompiledTrack[]
  readonly root: RootPath
  readonly feet: FootPlan | null
  readonly blinks: readonly BlinkEvent[]
  readonly reaches: readonly ReachPlan[]
  readonly grips: readonly GripPlan[]
  readonly lifts: readonly LiftPlan[]
  readonly releases: readonly ReleasePlan[]
  readonly props: Readonly<Record<string, PropDef>>
  readonly diagnostics: readonly Diagnostic[]
  readonly maxLean: number
  readonly personality: Personality
  readonly seats: readonly SeatSeg[]
  readonly carry: Readonly<Record<string, PropTimeline>>
  readonly holds: readonly HoldInterval[]
}

export type CompileInput = {
  readonly rig: Rig
  readonly score: Score
  readonly world: WorldTargets
  readonly seed: number
  readonly actor?: string
  readonly recipe?: Pick<Recipe, 'timingOffset' | 'actor' | 'personality' | 'motion'> & { baseline?: string }
  /** Named expressions from extensions. */
  readonly expressions?: Readonly<Record<string, Readonly<Record<string, number>>>>
  readonly props?: readonly PropDef[]
  /** Verbs passed explicitly (extensions). Looked up before global and built-in verbs. */
  readonly verbs?: readonly VerbDef[]
  /** Extra fallbacks per verb (from extensions), tried after the verb's own fallbacks. */
  readonly fallbacks?: Readonly<Record<string, readonly string[]>>
  /** Initial root placement; defaults to world.start (or origin) facing +Z. */
  readonly start?: Placement
  /** Floor obstacles (circles on the ground) that walks detour around. */
  readonly obstacles?: readonly Obstacle[]
}
export type Obstacle = { readonly at: V3; readonly r: number; readonly id?: string }

/** One detour point around the first obstacle that blocks the straight walk from a to b (or undefined). */
export function detourVia(a: V3, b: V3, obstacles: readonly Obstacle[], bodyR: number): { via: V3; id?: string } | undefined {
  const ab: V3 = [b[0] - a[0], 0, b[2] - a[2]], L2 = ab[0] * ab[0] + ab[2] * ab[2]
  if (L2 < 1e-6) return undefined
  let best: { u: number; o: Obstacle; R: number; c: V3 } | undefined
  for (const o of obstacles) {
    const R = o.r + bodyR
    const u = ((o.at[0] - a[0]) * ab[0] + (o.at[2] - a[2]) * ab[2]) / L2
    if (u <= 0 || u >= 1) continue
    const c: V3 = [a[0] + ab[0] * u, 0, a[2] + ab[2] * u]
    const dd = Math.hypot(c[0] - o.at[0], c[2] - o.at[2])
    if (dd >= R) continue
    if (Math.hypot(a[0] - o.at[0], a[2] - o.at[2]) < R || Math.hypot(b[0] - o.at[0], b[2] - o.at[2]) < R) continue
    if (!best || u < best.u) best = { u, o, R, c }
  }
  if (!best) return undefined
  const { o, R, c } = best
  let n: V3 = [c[0] - o.at[0], 0, c[2] - o.at[2]]
  const nl = Math.hypot(n[0], n[2])
  n = nl > 1e-6 ? [n[0] / nl, 0, n[2] / nl] : [-ab[2] / Math.sqrt(L2), 0, ab[0] / Math.sqrt(L2)]
  // The curve passes through via at its middle; push via out so the whole curve clears the circle.
  const m = R * 1.25 + 0.04
  return { via: [o.at[0] + n[0] * m, 0, o.at[2] + n[2] * m], id: o.id }
}

export const MAX_LEAN = 0.45 // radians of forward lean available to a reach
/** Lean the planner aims for when it must insert an approach step (keeps big-headed actors from bowing). */
export const COMFORT_LEAN = 0.18

/** Shoulder world position for the rest rig at a root placement with forward lean λ split over spine/chest. */
export function shoulderAt(rig: Rig, root: Placement, side: Side, lean: number): V3 | undefined {
  const j = Object.fromEntries(rig.joints.map(d => [d.id, d]))
  const sh = j[`shoulder.${side}`]
  if (!sh) return undefined
  let w: Anchor = anchor(root.p, qY(root.yaw))
  w = compose(w, j.pelvis.rest)
  w = compose(w, { p: j.spine.rest.p, q: qX(0.4 * lean) })
  w = compose(w, { p: j.chest.rest.p, q: qX(0.6 * lean) })
  return transformPoint(w, sh.rest.p)
}

const armLen = (rig: Rig) => (rig.dims.upperArm + rig.dims.forearm) * 0.995

function reachable(rig: Rig, root: Placement, side: Side, wrist: V3, lean = MAX_LEAN): boolean {
  const s = shoulderAt(rig, root, side, lean)
  return !!s && dist(s, wrist) <= armLen(rig)
}

export function compile(input: CompileInput): Plan {
  const { rig, score, world, seed } = input
  const actor = input.actor ?? input.recipe?.actor ?? rig.id
  const clock = { fpsNum: score.fpsNum, fpsDen: score.fpsDen }
  const diags: Diagnostic[] = []
  const has = (c: string) => rig.capabilities.includes(c)
  const props: Record<string, PropDef> = Object.fromEntries((input.props ?? []).map(p => [p.id, p]))

  // Targets: world targets plus prop sockets ("cup.handle").
  const targets: Record<string, V3> = { ...world }
  for (const p of Object.values(props)) targets[`${p.id}.handle`] = transformPoint(p.rest, p.handle)
  const resolve = (id: unknown): V3 | undefined => (Array.isArray(id) ? (id as unknown as V3) : typeof id === 'string' ? targets[id] : undefined)

  // 1. Resolve verbs, capabilities and explicit fallbacks.
  const tracks: CompiledTrack[] = []
  for (const tr of score.tracks) {
    let def = getVerb(tr.verb, input.verbs)
    if (!def) { diags.push({ code: 'UNKNOWN_VERB', actor, frame: tr.start, severity: 'error', suggestion: `Pass a verb named "${tr.verb}" (defineVerb) in an extension (shot({ extensions })) or fix the score.` }); continue }
    const missing = (d: VerbDef) => (d.requires?.(tr.opts) ?? []).filter(c => !has(c))
    let miss = missing(def)
    if (miss.length) {
      const alt = [...(def.fallbacks ?? []), ...(input.fallbacks?.[def.verb] ?? [])].map(v => getVerb(v, input.verbs)).find(d => d && missing(d).length === 0)
      if (alt) {
        diags.push({ code: 'CAPABILITY_FALLBACK', actor, frame: tr.start, severity: 'info', suggestion: `"${tr.verb}" needs ${miss.join(', ')}; using declared fallback "${alt.verb}".` })
        def = alt; miss = []
      } else {
        diags.push({ code: 'UNSUPPORTED_CAPABILITY', actor, frame: tr.start, severity: 'warning', target: miss.join(','), suggestion: `Track ${tr.id} "${tr.verb}" needs ${miss.join(', ')} which rig ${rig.id} does not declare. Declare a fallback verb or remove the track.` })
        continue
      }
    }
    if (['walkTo', 'runTo', 'enter', 'exit', 'turn', 'turnTo'].includes(def.verb) && !has('locomotion.biped') && !has('locomotion.roll')) {
      diags.push({ code: 'UNSUPPORTED_CAPABILITY', actor, frame: tr.start, severity: 'warning', target: 'locomotion.biped|locomotion.roll', suggestion: `Track ${tr.id} "${tr.verb}" needs a locomotion capability (biped or roll).` })
      continue
    }
    for (const v of def.validate?.(tr.opts, rig) ?? []) diags.push({ ...v, actor, frame: tr.start })
    const t0 = seconds(tr.start, clock), t1 = seconds(tr.end, clock)
    const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d)
    const snapK = 1 - 0.65 * clamp(input.recipe?.motion?.snap ?? 0)
    tracks.push({ ...tr, verb: def.verb, t0, t1, def, side: parseSide(tr.opts.hand), envIn: num(tr.opts.in, (def.envelope?.in ?? 0.2) * snapK), envOut: num(tr.opts.out, (def.envelope?.out ?? 0.3) * snapK), priority: num(tr.opts.priority, def.priority ?? 0), mask: Array.isArray(tr.opts.mask) ? (tr.opts.mask as string[]) : typeof tr.opts.mask === 'string' ? [tr.opts.mask] : undefined })
  }

  // Emotion names must resolve to a built-in or extension expression.
  for (const tr of tracks) if (tr.opts.emotion !== undefined && !resolveExpression(tr.opts.emotion, input.expressions ?? {}))
    diags.push({ code: 'UNKNOWN_EXPRESSION', actor, frame: tr.start, severity: 'warning', target: String(tr.opts.emotion), suggestion: `Unknown expression "${String(tr.opts.emotion)}". Built-in: ${Object.keys(EXPRESSIONS).join(', ')}${Object.keys(input.expressions ?? {}).length ? `; extensions: ${Object.keys(input.expressions!).join(', ')}` : ''}. Add one with defineExtension({ expressions: { name: { smile: 0.5, ... } } }).` })

  // 2. Root path: locomotion tracks and reach approaches in time order.
  let start: Placement = input.start ?? { p: world.start ?? [0, 0, 0], yaw: 0 }
  const yawOfFace = (f: unknown, fallback: number): number => {
    const dirs: Record<string, number> = { '+Z': 0, '-Z': Math.PI, '+X': Math.PI / 2, '-X': -Math.PI / 2 }
    return typeof f === 'number' ? f : typeof f === 'string' && f in dirs ? dirs[f] : fallback
  }
  const LOCO = new Set(['walkTo', 'runTo', 'enter', 'exit', 'turn', 'turnTo', 'march'])
  const firstLoco = [...tracks].filter(t => LOCO.has(t.verb)).sort((a, b) => a.t0 - b.t0)[0]
  // A scene that opens seated places the actor in front of the seat, facing away from it.
  const firstSit = [...tracks].filter(t => t.verb === 'sit').sort((a, b) => a.t0 - b.t0)[0]
  if (!input.start && firstSit && firstSit.t0 === 0 && resolve(firstSit.opts.seat)) {
    const seat = resolve(firstSit.opts.seat)!, yaw = yawOfFace(firstSit.opts.facing, 0)
    start = { p: [seat[0] + Math.sin(yaw) * rig.dims.thigh * 0.95, 0, seat[2] + Math.cos(yaw) * rig.dims.thigh * 0.95], yaw }
  }
  // enter: the actor starts off-screen (from a target or 3.4 m left/right of the destination) and walks in.
  if (!input.start && firstLoco?.verb === 'enter') {
    const to = resolve(firstLoco.opts.to) ?? start.p, f = firstLoco.opts.from ?? 'left'
    const from = resolve(f) ?? [to[0] + (f === 'right' ? 3.4 : -3.4), 0, to[2]]
    start = { p: [from[0], 0, from[2]], yaw: travelYaw(from as V3, to, 0) }
  }
  const segs: RootSeg[] = []
  const path = (): RootPath => ({ start, segs: [...segs].sort((a, b) => a.t0 - b.t0) })
  const overlaps = (t0: number, t1: number) => segs.some(s => t0 < s.t1 && s.t0 < t1)
  const reaches: ReachPlan[] = []
  const timeline = [...tracks].sort((a, b) => a.t0 - b.t0 || (a.id < b.id ? -1 : 1))
  for (const tr of timeline) {
    const here = rootAt(path(), tr.t0)
    if (LOCO.has(tr.verb)) {
      if (overlaps(tr.t0, tr.t1)) { diags.push({ code: 'LOCOMOTION_OVERLAP', actor, frame: tr.start, severity: 'error', suggestion: `Track ${tr.id} overlaps another locomotion track; it was skipped. Shift it in time.` }); continue }
      if (tr.verb === 'walkTo' || tr.verb === 'runTo' || tr.verb === 'enter' || tr.verb === 'exit') {
        const dest = tr.verb === 'enter' ? resolve(tr.opts.to) : tr.verb === 'exit' ? (resolve(tr.opts.to) ?? [here.p[0] + (tr.opts.to === 'left' ? -3.6 : 3.6), 0, here.p[2]] as V3) : resolve(tr.opts.target)
        if (!dest) { diags.push({ code: 'UNKNOWN_TARGET', actor, frame: tr.start, severity: 'error', target: String(tr.opts.target), suggestion: 'Add the target to the world targets.' }); continue }
        const p1: V3 = [dest[0], 0, dest[2]]
        const face = tr.opts.faceTravel !== false
        const yaw1 = face ? travelYaw(here.p, p1, here.yaw) : here.yaw
        const dur = tr.t1 - tr.t0
        const run = tr.verb === 'runTo' || tr.opts.gait === 'run'
        // A path through a corner (`via`: a world target, e.g. chained scene walks) curves like an obstacle detour.
        const viaPt = tr.opts.via !== undefined ? resolve(tr.opts.via) : undefined
        const det = viaPt ? { via: [viaPt[0], 0, viaPt[2]] as V3, id: undefined } : input.obstacles?.length && tr.opts.avoid !== false ? detourVia(here.p, p1, input.obstacles, Math.max(0.15, (rig.dims.torsoDepth ?? 0.15) * 1.1)) : undefined
        if (det && !viaPt) diags.push({ code: 'PATH_DETOUR', actor, frame: tr.start, severity: 'info', target: det.id, suggestion: `walk curves around obstacle ${det.id ?? ''} (pass avoid:false to walk straight).` })
        segs.push({ kind: run ? 'run' : 'walk', track: tr.id, t0: tr.t0, t1: tr.t1, p0: here.p, p1, yaw0: here.yaw, yaw1, yawT0: tr.t0, yawT1: tr.t0 + Math.min(run ? 0.3 : 0.5, 0.3 * dur), ...(det ? { via: det.via, yaw1: face ? Math.atan2(p1[0] - (2 * det.via[0] - 0.5 * (here.p[0] + p1[0])), p1[2] - (2 * det.via[2] - 0.5 * (here.p[2] + p1[2]))) : yaw1 } : {}) })
      } else if (tr.verb === 'turn' || tr.verb === 'turnTo') {
        const f = tr.verb === 'turnTo' ? tr.opts.target : tr.opts.face
        const dirs: Record<string, number> = { '+Z': 0, '-Z': Math.PI, '+X': Math.PI / 2, '-X': -Math.PI / 2 }
        const tgt = typeof f === 'string' && !(f in dirs) ? resolve(f) : undefined
        const yaw1 = typeof f === 'number' ? f : typeof f === 'string' && f in dirs ? dirs[f] : tgt ? travelYaw(here.p, tgt, here.yaw) : here.yaw
        segs.push({ kind: 'turn', track: tr.id, t0: tr.t0, t1: tr.t1, p0: here.p, p1: here.p, yaw0: here.yaw, yaw1, yawT0: tr.t0, yawT1: tr.t1 })
      } else {
        segs.push({ kind: 'march', track: tr.id, t0: tr.t0, t1: tr.t1, p0: here.p, p1: here.p, yaw0: here.yaw, yaw1: here.yaw, yawT0: tr.t0, yawT1: tr.t0 })
      }
    } else if (tr.verb === 'reach') {
      const targetId = String(tr.opts.target ?? '')
      const target = resolve(tr.opts.target)
      if (!target) { diags.push({ code: 'UNKNOWN_TARGET', actor, frame: tr.start, severity: 'error', target: targetId, suggestion: 'Add the target to the world targets or props.' }); continue }
      const side = tr.side, s = sideSign(side)
      const endRoot = rootAt(path(), tr.t1)
      const sh = shoulderAt(rig, endRoot, side, 0)!
      let fwd = sub(target, sh); fwd = [fwd[0], 0, fwd[2]]
      const fingers = len(fwd) > 1e-6 ? norm(fwd) : qRotate(qY(endRoot.yaw), [0, 0, 1])
      const palm = qRotate(qY(endRoot.yaw), [-s, 0, 0])
      const grasp = handQuat(fingers, palm, side)
      const wristFor = (_r: Placement): V3 => addScaled(target, fingers, -rig.dims.gripDistance)
      let approach = 0
      if (!reachable(rig, endRoot, side, wristFor(endRoot), COMFORT_LEAN) && (has('locomotion.biped') || has('locomotion.roll')) && tr.opts.approach !== 'none') {
        const wr0 = wristFor(endRoot)
        // Step so that the shoulder (not the root) moves toward the wrist target.
        const dirH = norm([wr0[0] - sh[0], 0, wr0[2] - sh[2]], [0, 0, 1])
        const maxApproach = 1.5 * rig.dims.legLength
        const moved = (d: number): Placement => ({ p: addScaled(endRoot.p, dirH, d), yaw: endRoot.yaw })
        // Scan for the first reachable approach distance (moving too far overshoots), then refine.
        const ok = (m: number) => reachable(rig, moved(m), side, wristFor(moved(m)), COMFORT_LEAN) || (m >= maxApproach - 1e-9 && reachable(rig, moved(m), side, wristFor(moved(m))))
        let hit = -1
        for (let i = 1; i <= 64; i++) { if (ok((maxApproach * i) / 64)) { hit = i; break } }
        if (hit > 0) {
          let lo = (maxApproach * (hit - 1)) / 64, hi = (maxApproach * hit) / 64
          for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m }
          approach = hi + 0.005
          const dur = Math.min(0.75, 0.5 * (tr.t1 - tr.t0))
          if (overlaps(tr.t0, tr.t0 + dur)) {
            diags.push({ code: 'APPROACH_BLOCKED', actor, frame: tr.start, severity: 'warning', target: targetId, observed: approach, unit: 'm', suggestion: 'A locomotion track overlaps the reach; move it or walk closer beforehand.' })
            approach = 0
          } else {
            const p1 = moved(approach).p
            segs.push({ kind: 'approach', track: tr.id, t0: tr.t0, t1: tr.t0 + dur, p0: endRoot.p, p1, yaw0: endRoot.yaw, yaw1: endRoot.yaw, yawT0: tr.t0, yawT1: tr.t0 })
            diags.push({ code: 'REACH_APPROACH', actor, frame: tr.start, severity: 'info', target: targetId, observed: approach, limit: maxApproach, unit: 'm', suggestion: `Target is outside arm + lean reach; inserted a ${approach.toFixed(3)} m approach step. Pass approach:"none" to forbid it.` })
          }
        }
      }
      const finalRoot = rootAt(path(), tr.t1)
      if (!reachable(rig, finalRoot, side, wristFor(finalRoot))) {
        const shMax = shoulderAt(rig, finalRoot, side, MAX_LEAN)!
        const over = dist(shMax, wristFor(finalRoot)) - armLen(rig)
        const maxY = Math.max(shMax[1], shoulderAt(rig, finalRoot, side, 0)![1]) + armLen(rig) + rig.dims.gripDistance
        diags.push({
          code: 'UNREACHABLE_TARGET', actor, frame: tr.start, severity: 'error', target: targetId, observed: over, limit: 0, unit: 'm',
          suggestion: target[1] > maxY
            ? `Target is ${(target[1] - maxY).toFixed(2)} m above the highest grip point (${maxY.toFixed(2)} m). Lower it, or give ${actor} something to stand on.`
            : `Target is ${over.toFixed(2)} m beyond reach after lean${approach ? ' and approach' : ''}. Add a walkTo closer to it before the reach.`,
        })
      }
      const followedByGrip = tracks.some(g => g.verb === 'grip' && g.side === side && g.start === tr.end)
      reaches.push({ track: tr.id, side, t0: tr.t0, t1: tr.t1, targetId, target, grasp, approach, followedByGrip })
    } else if (tr.verb === 'take') {
      // Taking a prop that is out of reach: step toward it first (like reach), or diagnose.
      const prop = props[String(tr.opts.prop ?? '')]
      if (!prop) continue
      const target = transformPoint(prop.rest, prop.handle)
      const sides: Side[] = tr.opts.hands === 'both' ? ['L', 'R'] : [parseSide(tr.opts.hand ?? tr.opts.hands)]
      const tGrip = tr.t0 + 0.6 * (tr.t1 - tr.t0)
      const wristOf = (_r: Placement): V3 => [target[0], target[1] + rig.dims.gripDistance * 0.5, target[2]]
      const okAt = (r: Placement, lean = COMFORT_LEAN) => sides.every(sd => !shoulderAt(rig, r, sd, 0) || reachable(rig, r, sd, wristOf(r), lean))
      let root0 = rootAt(path(), tGrip)
      if (!okAt(root0) && (has('locomotion.biped') || has('locomotion.roll')) && tr.opts.approach !== 'none') {
        const dur = Math.min(0.75, 0.55 * (tGrip - tr.t0))
        if (!overlaps(tr.t0, tr.t0 + dur) && dur > 0.15) {
          const sh0 = shoulderAt(rig, root0, sides[0], 0)!
          const dirH = norm([target[0] - sh0[0], 0, target[2] - sh0[2]], [0, 0, 1])
          const max = 1.5 * rig.dims.legLength
          const moved = (m: number): Placement => ({ p: addScaled(root0.p, dirH, m), yaw: root0.yaw })
          let hit = -1
          for (let i = 1; i <= 48; i++) if (okAt(moved((max * i) / 48))) { hit = i; break }
          if (hit > 0) {
            const m = (max * hit) / 48 + 0.005
            segs.push({ kind: 'approach', track: tr.id, t0: tr.t0, t1: tr.t0 + dur, p0: root0.p, p1: moved(m).p, yaw0: root0.yaw, yaw1: root0.yaw, yawT0: tr.t0, yawT1: tr.t0 })
            diags.push({ code: 'REACH_APPROACH', actor, frame: tr.start, severity: 'info', target: prop.id, observed: m, limit: max, unit: 'm', suggestion: `"${prop.id}" was out of comfortable reach; inserted a ${m.toFixed(2)} m step toward it. Pass approach:"none" to forbid it.` })
            root0 = rootAt(path(), tGrip)
          }
        }
      }
      if (!sides.every(sd => !shoulderAt(rig, root0, sd, 0) || reachable(rig, root0, sd, wristOf(root0))))
        diags.push({ code: 'UNREACHABLE_TARGET', actor, frame: tr.start, severity: 'warning', target: prop.id, suggestion: `"${prop.id}" is beyond reach at the grip (frame ${Math.round(tGrip * score.fpsNum / score.fpsDen)}). Walk closer before the take, or move the prop.` })
    }
  }
  const root = path()

  // 3. Footsteps, continuing planted feet across segments.
  let feet: FootPlan | null = null
  if (has('locomotion.biped')) {
    const cur: Record<Side, Placement> = { L: footPlacement(root.start, 'L', rig.dims.stanceWidth), R: footPlacement(root.start, 'R', rig.dims.stanceWidth) }
    const initial = { ...cur }
    const steps: Step[] = []
    const mf = motionFactors(input.recipe?.personality ?? NEUTRAL_PERSONALITY)
    for (const seg of root.segs) steps.push(...planSteps(root, seg, cur, { legLength: rig.dims.legLength, stanceWidth: rig.dims.stanceWidth, footLength: rig.dims.footLength, stride: mf.stride, tempo: mf.tempo }))
    steps.sort((a, b) => a.t0 - b.t0)
    feet = { initial, steps }
  }

  // 4. Lift/lower deltas and releases.
  const lifts: LiftPlan[] = tracks.filter(t => t.verb === 'lift' || t.verb === 'lower').map(t => ({ track: t.id, t0: t.t0, t1: t.t1, delta: (t.opts.delta as V3) ?? [0, t.verb === 'lift' ? 0.1 : -0.1, 0] }))
  const releases: ReleasePlan[] = tracks.filter(t => t.verb === 'release').map(t => ({ track: t.id, side: t.side, t0: t.t0, t1: t.t1 }))

  // 5. Seats (sit/stand) and prop carrying.
  const seats: SeatSeg[] = []
  let lastSeat: V3 | undefined
  for (const tr of timeline) {
    if (tr.verb === 'sit') {
      const seat = resolve(tr.opts.seat)
      if (!seat) { diags.push({ code: 'UNKNOWN_TARGET', actor, frame: tr.start, severity: 'error', target: String(tr.opts.seat), suggestion: 'sit needs { seat: <world target id> } (a point on the seat surface).' }); continue }
      seats.push({ kind: 'sit', track: tr.id, t0: tr.t0, t1: tr.t1, seat }); lastSeat = seat
    } else if (tr.verb === 'stand') {
      if (!lastSeat) { diags.push({ code: 'STAND_WITHOUT_SIT', actor, frame: tr.start, severity: 'warning', suggestion: 'stand has no preceding sit; it was ignored.' }); continue }
      seats.push({ kind: 'stand', track: tr.id, t0: tr.t0, t1: tr.t1, seat: lastSeat })
    }
  }
  const carry = compileCarry(tracks, props, targets, rig, actor)
  diags.push(...carry.diags)

  const base: Plan = {
    solver: SOLVER, key: '', actor, seed, rig, ...clock, durationFrames: score.durationFrames,
    timingOffset: input.recipe?.timingOffset ?? 0, baseline: input.recipe?.baseline ?? 'happy',
    world: targets, tracks, root, feet, blinks: blinkEvents(seed, actor, seconds(score.durationFrames, clock)),
    reaches, grips: [], lifts, releases, props, diagnostics: diags, maxLean: MAX_LEAN, personality: input.recipe?.personality ?? NEUTRAL_PERSONALITY,
    seats, carry: carry.timelines, holds: carry.holds,
    expressions: input.expressions ?? {}, motion: { steps: Math.max(1, Math.round(input.recipe?.motion?.steps ?? 1)), snap: clamp(input.recipe?.motion?.snap ?? 0) },
  }

  // 5. Grip bindings: probe the pose (props off) at grip start; bind once; never slide the prop.
  const grips: GripPlan[] = []
  for (const tr of tracks.filter(t => t.verb === 'grip')) {
    const targetId = String(tr.opts.target ?? '')
    const propId = targetId.split('.')[0]
    const prop = props[propId]
    const reach = reaches.find(r => r.side === tr.side && r.t1 === tr.t0)
    if (!prop || !reach) {
      diags.push({ code: 'GRIP_WITHOUT_REACH', actor, frame: tr.start, severity: 'error', target: targetId, suggestion: 'A grip must start where a reach to the same prop handle ends, on the same hand.' })
      continue
    }
    const provisional: GripPlan = { track: tr.id, side: tr.side, t0: tr.t0, t1: tr.t1, prop: propId, targetId, valid: false, miss: 0, offset: [0, 0, 0], release: prop.rest, grasp: reach.grasp }
    const probe = sampleAt({ ...base, grips: [provisional] }, tr.t0, { probe: true, forceGrip: tr.id })
    const sock = probe.sockets[`grip.${tr.side}`]
    const handle = targets[targetId]
    const miss = sock ? dist(sock, handle) : Infinity
    const limit = 0.01 * rig.height
    const valid = miss <= limit
    if (!valid) diags.push({ code: 'GRIP_MISS', actor, frame: tr.start, severity: 'error', target: targetId, observed: miss, limit, unit: 'm', suggestion: `Hand is ${miss.toFixed(3)} m from ${targetId} at grip start; the prop stays put. Fix the reach (see UNREACHABLE_TARGET) instead of moving the prop.` })
    const offset = sub(prop.rest.p, sock ?? handle)
    grips.push({ track: tr.id, side: tr.side, t0: tr.t0, t1: tr.t1, prop: propId, targetId, valid, miss, offset, release: prop.rest, grasp: reach.grasp })
  }
  // Release anchor: where the prop is when the grip ends (probe with the grip active, just before the end).
  const withGrips: Plan = { ...base, grips }
  const finalGrips = grips.map(g => {
    if (!g.valid) return g
    const at = sampleAt(withGrips, g.t1, { probe: true, forceGrip: g.track })
    return { ...g, release: { p: add(at.sockets[`grip.${g.side}`]!, g.offset), q: props[g.prop].rest.q } }
  })
  const plan: Plan = { ...base, grips: finalGrips }
  const key = hash32(JSON.stringify([SOLVER, rig, score, targets, seed, Object.values(props), plan.timingOffset, plan.baseline, plan.personality])).toString(16)
  return { ...plan, key }
}

