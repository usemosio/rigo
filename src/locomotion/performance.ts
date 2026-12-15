// One call that composes the opt-in path: procedural locomotion (baked once, 120 Hz) → object handling →
// one final pose. Joint ownership is explicit: the locomotion track owns every joint; the handling layer
// replaces the upper body orientation, the head and the handling arm, and nothing else writes them.
import type { Anchor, V3 } from '../core/math.ts'
import { qY } from '../core/math.ts'
import type { Diagnostic, Pose, Rig, Side } from '../core/types.ts'
import { type HandleAction, type HandledObject, type HandlingFrame, type HandlingPlan, type Support, finalizeWorld, planHandling, poseHandling, standPoint } from '../core/handling.ts'
import { type LocomotionTrack, bakeLocomotion, locomotionWorld } from './index.ts'

export type HandlingPerformanceOptions = {
  readonly fps: number
  readonly frames: number
  readonly seed?: number
  /** Floor point (x, z) the actor starts at. */
  readonly start: readonly [number, number]
  /** Where to stand while handling: a floor point, or 'auto' (derived from the objects, the support and the actor). */
  readonly stand?: readonly [number, number] | 'auto'
  /** Frame the walk starts. Default 0. */
  readonly walkAt?: number
  readonly objects: readonly HandledObject[]
  readonly actions: readonly HandleAction[]
  readonly supports?: readonly Support[]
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
  readonly diagnostics: readonly Diagnostic[]
  /**
   * The final pose of a frame. `adjust` lets scene direction change joints the handling layer does not hold
   * in that frame (e.g. a last head turn to camera); changing a joint the handling layer wrote throws.
   */
  sample(frame: number, adjust?: (world: Record<string, Anchor>, owners: HandlingFrame['owners']) => void): HandlingSample
}

const ARM = ['shoulder.L', 'elbow.L', 'wrist.L', 'shoulder.R', 'elbow.R', 'wrist.R']

export function handlingPerformance(rig: Rig, o: HandlingPerformanceOptions): HandlingPerformance {
  const hand: Side = o.actions[0]?.hand ?? 'L'
  const stand = o.stand === undefined || o.stand === 'auto'
    ? standPoint(rig, o.objects, hand, o.start, o.supports?.[0])
    : { position: [o.stand[0], o.stand[1]] as [number, number], heading: Math.atan2(o.stand[0] - o.start[0], o.stand[1] - o.start[1]) }
  const heading = Math.atan2(stand.position[0] - o.start[0], stand.position[1] - o.start[1])
  const track = bakeLocomotion(rig, { fps: o.fps, frames: o.frames, seed: o.seed, start: { position: o.start, heading }, walk: { to: stand.position, at: o.walkAt ?? 0 } })
  const plan = planHandling(rig, { fps: o.fps, objects: o.objects, actions: o.actions, supports: o.supports }, f => locomotionWorld(track, f))
  return {
    rig, track, plan, stand, diagnostics: [...track.diagnostics, ...plan.diagnostics],
    sample(frame, adjust) {
      const base = locomotionWorld(track, frame)
      const r = poseHandling(plan, base, frame)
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
