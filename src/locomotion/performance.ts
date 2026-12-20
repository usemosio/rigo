// One call that composes the opt-in path: procedural locomotion (baked once, 120 Hz) → upper-body layer
// (handling, gestures, gaze, posture) → one final pose. Joint ownership is explicit: the locomotion track owns
// every joint; the upper-body layer replaces the trunk, head, hips/knees for weight shift and the arms it
// drives, and nothing else writes them.
import type { Anchor, V3 } from '../core/math.ts'
import { qY } from '../core/math.ts'
import type { Diagnostic, Pose, Rig, Side } from '../core/types.ts'
import { type Shuffle, shuffleDuration, shuffleWorld } from '../core/shuffle.ts'
import { type ArmAction, type HandleAction, type HandledObject, type HandlingFrame, type HandlingPlan, type LookCue, type Support, finalizeWorld, isGesture, planHandling, poseHandling, standPoint } from '../core/handling.ts'
import { type LocomotionTrack, type WalkSegment, bakeLocomotion, locomotionSpeed, locomotionWorld } from './index.ts'

export type HandlingPerformanceOptions = {
  readonly fps: number
  readonly frames: number
  readonly seed?: number
  /** Floor point (x, z) the actor starts at. */
  readonly start: readonly [number, number]
  /** Where to stand while handling: a floor point, or 'auto' (derived from the objects, the support and the actor's reach). */
  readonly stand?: readonly [number, number] | 'auto'
  /** Frame the walk starts. Default 0. */
  readonly walkAt?: number
  /** World yaw the actor faces at frame 0 (0 = +Z). Default: towards the stand point (or +Z when it stands still). */
  readonly startHeading?: number
  /** World yaw the actor faces at the stand point. Default: from the objects and the support, or the walk direction. */
  readonly face?: number
  /** Jog to the stand point instead of walking. */
  readonly run?: boolean
  /** Extra walks and turns of the scene (after the walk to the stand point). */
  readonly walks?: readonly WalkSegment[]
  readonly objects: readonly HandledObject[]
  readonly actions: readonly ArmAction[]
  readonly supports?: readonly Support[]
  readonly looks?: readonly LookCue[]
  /** Step closer (sideways along the support) before an object that is out of reach from the stand point. Default true. */
  readonly corrective?: boolean
}

export type HandlingSample = {
  readonly pose: Pose
  readonly world: Readonly<Record<string, Anchor>>
  readonly sockets: Readonly<Record<string, V3>>
  readonly props: Readonly<Record<string, Anchor>>
  readonly metrics: HandlingFrame['metrics']
  readonly owners: HandlingFrame['owners']
  readonly gaze?: V3
  readonly hands: HandlingFrame['hands']
}

export type HandlingPerformance = {
  readonly rig: Rig
  readonly track: LocomotionTrack
  readonly plan: HandlingPlan
  readonly stand: { readonly position: readonly [number, number]; readonly heading: number }
  /** Corrective steps taken before handle actions (index into the handle actions, destination, arrival frame). */
  readonly steps: readonly { readonly action: number; readonly from: readonly [number, number]; readonly to: readonly [number, number]; readonly at: number; readonly arrived: number }[]
  readonly diagnostics: readonly Diagnostic[]
  /**
   * The final pose of a frame. `adjust` lets scene direction change joints the upper-body layer does not
   * hold in that frame (e.g. a last head turn to camera); changing an arm joint it drives throws.
   */
  sample(frame: number, adjust?: (world: Record<string, Anchor>, owners: HandlingFrame['owners']) => void): HandlingSample
}

const ARM = ['shoulder.L', 'elbow.L', 'wrist.L', 'shoulder.R', 'elbow.R', 'wrist.R']

export function handlingPerformance(rig: Rig, o: HandlingPerformanceOptions): HandlingPerformance {
  const handles = o.actions.filter((a): a is HandleAction => !isGesture(a)).sort((a, b) => a.start - b.start)
  const hand: Side = handles[0]?.hand ?? 'L'
  const stand = o.stand === undefined || o.stand === 'auto'
    ? standPoint(rig, o.objects, hand, o.start, o.supports?.[0])
    : { position: [o.stand[0], o.stand[1]] as [number, number], heading: Math.atan2(o.stand[0] - o.start[0], o.stand[1] - o.start[1]), deficit: 0 }
  const moves = Math.hypot(stand.position[0] - o.start[0], stand.position[1] - o.start[1]) > 1e-6
  const heading = o.face ?? (moves || o.stand === undefined || o.stand === 'auto' ? stand.heading : o.startHeading ?? 0)
  const objectOf = (a: HandleAction) => o.objects.filter(x => x.id === a.object)
  const startHeading = o.startHeading ?? (moves ? Math.atan2(stand.position[0] - o.start[0], stand.position[1] - o.start[1]) : heading)
  // Corrective steps. An object out of reach from where the actor stands, or one the arm cannot reach without
  // passing through a neighbour, gets its own standing spot (the object in front of the handling shoulder),
  // reached with a short walk that starts as the previous action releases; the reach waits for the arrival.
  const corrective: { action: number; to: [number, number]; at: number; from: readonly [number, number] }[] = []
  const SHUFFLE_MAX = 0.45 * (rig.dims.height / 1.5)
  const build = () => {
    const walks: WalkSegment[] = [{ to: stand.position, at: o.walkAt ?? 0, face: heading, ...(o.run ? { run: true } : {}) }, ...(o.walks ?? [])]
    const shuffles: Shuffle[] = []
    const ends: number[] = []
    for (const c of corrective) {
      const dist = Math.hypot(c.to[0] - c.from[0], c.to[1] - c.from[1])
      if (dist <= SHUFFLE_MAX) { const end = c.at + shuffleDuration(dist, rig.dims.height) * o.fps; shuffles.push({ start: c.at, end, from: c.from, to: c.to }); ends.push(end) }
      else { walks.push({ to: c.to, at: c.at, face: heading }); ends.push(NaN) }
    }
    const track = bakeLocomotion(rig, { fps: o.fps, frames: o.frames, seed: o.seed, start: { position: o.start, heading: startHeading }, walks })
    const sorted = [...walks].sort((a, b) => a.at - b.at)
    const steps = corrective.map((c, j) => { const arrived = Number.isNaN(ends[j]) ? track.arrivals[sorted.findIndex(w => w.to === c.to)]?.frame ?? -1 : ends[j]; return { ...c, arrived } })
    const baseAt = (f: number) => shuffleWorld(rig, locomotionWorld(track, f), shuffles, f, o.fps)
    const delays = handles.map((a, i) => { const st = steps.find(x => x.action === i); return st && st.arrived >= 0 ? Math.max(0, (st.arrived - a.start) / o.fps + 0.1) : 0 })
    const plan = planHandling(rig, { fps: o.fps, objects: o.objects, actions: [...handles, ...o.actions.filter(isGesture)], supports: o.supports, looks: o.looks, delays }, f => baseAt(f).world)
    return { track, plan, steps, baseAt, shuffles }
  }
  let built = build()
  if (o.corrective !== false && o.supports?.[0]) {
    // Severity: an unreachable target counts as 1 m of shortfall; clearance shortfalls in metres.
    const bad = (b: typeof built) => b.plan.diagnostics.reduce((acc, dg) => acc + (dg.code === 'UNREACHABLE_TARGET' || dg.code === 'BLOCKED_APPROACH' ? 1 : dg.code === 'APPROACH_CLEARANCE' ? Math.max(0, -(dg.observed ?? 0)) / 1000 : 0), 0)
    const tried = new Set<number>()
    // Greedy, in action order: a step is kept only if the whole performance gets better with it.
    for (let iter = 0; iter < 6; iter++) {
      const failing = handles.map((a, i) => ({ a, i })).filter(({ a, i }) => !tried.has(i) && !a.from && !a.give && !a.pause && built.plan.diagnostics.some(dg => (dg.code === 'UNREACHABLE_TARGET' || dg.code === 'BLOCKED_APPROACH' || dg.code === 'APPROACH_CLEARANCE') && dg.target === a.object && Math.abs(dg.frame - a.start) < 1e-6))
      if (!failing.length) break
      const { a, i } = failing[0]
      tried.add(i)
      const here = [...corrective].filter(c => c.action < i).at(-1)?.to ?? stand.position
      const alt = standPoint(rig, objectOf(a), a.hand ?? 'L', here, o.supports![0])
      if (Math.hypot(alt.position[0] - here[0], alt.position[1] - here[1]) < 0.03) continue
      const prev = handles.slice(0, i).filter(x => (x.hand ?? 'L') === (a.hand ?? 'L')).at(-1)
      const at = prev ? Math.min(a.start, prev.start + (4.05 / 4.5) * (prev.end - prev.start)) : a.start
      corrective.push({ action: i, to: alt.position, at, from: here })
      corrective.sort((x, y) => x.action - y.action)
      // A later step started from where an earlier one stood; re-anchor them on the new chain.
      for (let k = 0; k < corrective.length; k++) corrective[k] = { ...corrective[k], from: k ? corrective[k - 1].to : stand.position }
      const next = build()
      if (bad(next) < bad(built)) built = next
      else { const k = corrective.findIndex(c => c.action === i); corrective.splice(k, 1); for (let m = 0; m < corrective.length; m++) corrective[m] = { ...corrective[m], from: m ? corrective[m - 1].to : stand.position } }
    }
  }
  const { track, plan, steps, baseAt, shuffles } = built
  const diagnostics: Diagnostic[] = [...track.diagnostics, ...plan.diagnostics]
  for (const st of steps) diagnostics.push({ code: 'CORRECTIVE_STEP', actor: rig.id, frame: handles[st.action].start, target: handles[st.action].object, observed: +(Math.hypot(st.to[0] - stand.position[0], st.to[1] - stand.position[1])).toFixed(3), unit: 'm', severity: 'info', suggestion: `Stepped to [${st.to.map(x => x.toFixed(3)).join(', ')}] to bring "${handles[st.action].object}" within reach; the reach starts after the step.` })
  return {
    rig, track, plan, stand, steps, diagnostics,
    sample(frame, adjust) {
      const sh = baseAt(frame)
      const r = poseHandling(plan, sh.world, frame, { speed: Math.max(locomotionSpeed(track, frame), sh.moving) })
      if (sh.active || shuffles.some(x => frame >= x.start)) for (const j of ['hip.L', 'hip.R', 'knee.L', 'knee.R', 'ankle.L', 'ankle.R', 'pelvis']) (r.owners as Record<string, string>)[j] = 'handling'
      if (adjust) {
        const held = ARM.filter(j => r.owners[j] === 'handling').map(j => [j, r.world[j]] as const)
        adjust(r.world, r.owners)
        for (const [j, a] of held) if (r.world[j] !== a) throw new Error(`handlingPerformance: scene direction changed "${j}", which the handling layer drives in frame ${frame}.`)
      }
      const pel = r.world.pelvis.p
      const root: Anchor = { p: [pel[0], 0, pel[2]], q: qY(heading) }
      const { local, sockets } = finalizeWorld(rig, root, r.world)
      const pose: Pose = { root, local, face: r.face, contacts: [], props: r.props, gazeWorld: r.gaze, holding: r.metrics.lift > 0 && r.metrics.object ? [r.metrics.object] : [] }
      return { pose, world: r.world, sockets, props: r.props, metrics: r.metrics, owners: r.owners, gaze: r.gaze, hands: r.hands }
    },
  }
}
