// The cup benchmark from fixtures.json as a pure scene description: score, world targets and the cup prop.
import { add, anchor, sub, type V3 } from '../core/math.ts'
import { scoreFromTuples, type TrackTuple } from '../core/score.ts'
import type { PropDef, Rig, Score, WorldTargets } from '../core/types.ts'

export type Fixtures = {
  seed: number; fpsNum: number; fpsDen: number; durationFrames: number
  actors: string[]; start: V3; destination: V3
  tracks: TrackTuple[]
  cup: { handleRelativeToRestRightShoulderAtDestination: V3; fixedWorldControl: V3 }
  failureCases: { target?: string; overrideWorld?: V3; removeCapability?: string; expect: string }[]
  seek: number[]; orbitDegrees: number[]; inspectFrames: number[]
}

/** Cup prop: origin at the base centre, handle sticking out toward −X (the actor's right) at mid height. */
export const CUP_HANDLE_LOCAL: V3 = [-0.062, 0.05, 0]

export type CupScene = { score: Score; world: WorldTargets; props: PropDef[] }

export function cupScene(f: Fixtures, rig: Rig, o: { fixedTarget?: boolean; handleOverride?: V3 } = {}): CupScene {
  const score = scoreFromTuples({ fpsNum: f.fpsNum, fpsDen: f.fpsDen, durationFrames: f.durationFrames }, f.tracks)
  const shoulder = rig.joints.find(j => j.id === 'shoulder.R')
  // Rest right shoulder with the root at the destination, facing +Z, bound once before any animation.
  const pelvis = rig.joints.find(j => j.id === 'pelvis')!.rest.p
  const spine = rig.joints.find(j => j.id === 'spine')!.rest.p
  const chest = rig.joints.find(j => j.id === 'chest')!.rest.p
  const restShoulder: V3 = shoulder ? add(add(add(add(f.destination, pelvis), spine), chest), shoulder.rest.p) : add(f.destination, [0, rig.height * 0.8, 0])
  const handle = o.handleOverride ?? (o.fixedTarget ? f.cup.fixedWorldControl : add(restShoulder, f.cup.handleRelativeToRestRightShoulderAtDestination))
  const cup: PropDef = { id: 'cup', handle: CUP_HANDLE_LOCAL, rest: anchor(sub(handle, CUP_HANDLE_LOCAL)) }
  // The audience point used by gaze "camera": fixed in the world, independent of the animated camera.
  const world: WorldTargets = { start: f.start, destination: f.destination, camera: [0.0, 1.25, 6.0] }
  return { score, world, props: [cup] }
}
