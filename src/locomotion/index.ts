// Opt-in procedural locomotion for Rigo rigs (entry: @usemosio/rigo/locomotion).
// Drives a skeleton built from the rig with the adopted three-procedural-locomotion v0.11.1
// (Pablo Mesquida, MIT, see src/adopted/locomotion/ORIGIN.md) at a fixed 120 Hz, stores every tick once,
// and serves random-access samples from that cache. Same inputs give the same track, bit for bit, whatever
// order frames are later asked in. The simulation owns the whole body; nothing else writes into the cache.
import * as THREE from 'three'
import { createProceduralHuman } from '../adopted/locomotion/src/index.ts'
import type { Anchor, Q, V3 } from '../core/math.ts'
import { qNorm, qSlerp, lerp3 } from '../core/math.ts'
import type { Diagnostic, Rig } from '../core/types.ts'

export type LocomotionOptions = {
  readonly fps: number
  readonly frames: number
  /** Simulation rate (ticks per second). Default 120. */
  readonly hz?: number
  /** Seed for the natural variation of the gait. */
  readonly seed?: number
  /** Simulated settling time before frame 0 (seconds). Default 0.5. */
  readonly warmup?: number
  /** Where the actor stands at frame 0 (x, z on the floor) and which way it faces (world yaw, 0 = +Z). */
  readonly start?: { readonly position: readonly [number, number]; readonly heading?: number }
  /** Walk to a floor point, starting at a frame, then stop. */
  readonly walk?: { readonly to: readonly [number, number]; readonly at?: number; readonly speed?: number }
  /** Arrival precision of the walk (metres): the library's arriveRadius / stopTolerance. Default 0.005 / 0.01. */
  readonly arrive?: { readonly radius?: number; readonly tolerance?: number }
  /** Resting abduction of the upper arms the simulation is built with (radians). */
  readonly armRest?: number
}

export type LocomotionTrack = {
  readonly fps: number
  readonly hz: number
  readonly frames: number
  readonly joints: readonly string[]
  /** ticks × joints × 7 (px, py, pz, qx, qy, qz, qw). */
  readonly data: Float64Array
  readonly ticks: number
  readonly arrival?: { readonly frame: number; readonly position: V3; readonly error: number }
  readonly diagnostics: readonly Diagnostic[]
}

/** Simulates the whole track once (deterministic). */
export function bakeLocomotion(rig: Rig, opt: LocomotionOptions): LocomotionTrack {
  const hz = opt.hz ?? 120, fps = opt.fps
  const d = rig.dims
  const model = new THREE.Group()
  const [sx, sz] = opt.start?.position ?? [0, 0]
  const heading = opt.start?.heading ?? 0
  model.position.set(sx, 0, sz); model.rotation.y = heading
  const bones: Record<string, THREE.Bone> = {}
  const add = (id: string, parent: string | null, p: readonly number[]) => { const b = new THREE.Bone(); b.name = id; b.position.set(p[0], p[1], p[2]); (parent ? bones[parent] : model).add(b); bones[id] = b }
  for (const j of rig.joints) add(j.id, j.parent, j.rest.p)
  const armRest = opt.armRest ?? 0.75
  for (const s of ['L', 'R'] as const) {
    add(`toe.${s}`, `ankle.${s}`, [0, -d.ankleHeight * 0.8, d.footLength * 0.64])
    bones[`shoulder.${s}`].rotation.z = (s === 'L' ? 1 : -1) * armRest
  }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200)); ground.rotation.x = -Math.PI / 2; ground.updateMatrixWorld(); model.updateMatrixWorld(true)
  const leg = (s: string) => ({ thigh: `hip.${s}`, shin: `knee.${s}`, foot: `ankle.${s}`, toe: `toe.${s}` })
  const arm = (s: string) => ({ upperArm: `shoulder.${s}`, forearm: `elbow.${s}`, hand: `wrist.${s}` })
  const human = createProceduralHuman({ model, ground: [ground], seed: opt.seed ?? 19, config: { arriveRadius: opt.arrive?.radius ?? 0.005, stopTolerance: opt.arrive?.tolerance ?? 0.01 }, forward: new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading)), mapping: { hips: 'pelvis', spine: 'spine', chest: 'chest', neck: 'neck', head: 'head', left: leg('L'), right: leg('R'), leftArm: arm('L'), rightArm: arm('R') } })
  const joints = rig.joints.map(j => j.id)
  const ticks = Math.ceil((opt.frames - 1) * hz / fps) + 2
  const data = new Float64Array(ticks * joints.length * 7)
  const warm = Math.round((opt.warmup ?? 0.5) * hz)
  const walkAt = opt.walk ? Math.round((opt.walk.at ?? 0) * hz / fps) : Infinity
  let arrivedTick = -1
  human.on('arrive', () => { if (arrivedTick < 0) arrivedTick = tick })
  const p = new THREE.Vector3(), q = new THREE.Quaternion()
  let tick = -warm
  for (; tick < ticks; tick++) {
    if (tick === walkAt && opt.walk) human.moveTo(new THREE.Vector3(opt.walk.to[0], 0, opt.walk.to[1]))
    human.update(1 / hz)
    if (tick < 0) continue
    model.updateMatrixWorld(true)
    let o = tick * joints.length * 7
    for (const id of joints) {
      const b = bones[id]; b.getWorldPosition(p); b.getWorldQuaternion(q)
      data[o++] = p.x; data[o++] = p.y; data[o++] = p.z; data[o++] = q.x; data[o++] = q.y; data[o++] = q.z; data[o++] = q.w
    }
  }
  const diagnostics: Diagnostic[] = []
  let arrival: LocomotionTrack['arrival']
  if (opt.walk) {
    const pel = joints.indexOf('pelvis'), lastT = ticks - 1, o = (lastT * joints.length + pel) * 7
    const pos: V3 = [data[o], data[o + 1], data[o + 2]]
    const err = Math.hypot(pos[0] - opt.walk.to[0], pos[2] - opt.walk.to[1])
    arrival = { frame: arrivedTick >= 0 ? (arrivedTick * fps) / hz : -1, position: pos, error: err }
    if (arrivedTick < 0) diagnostics.push({ code: 'WALK_NOT_ARRIVED', actor: rig.id, frame: opt.frames - 1, observed: +err.toFixed(3), unit: 'm', severity: 'warning', suggestion: 'The walk did not reach its destination within the shot; start it earlier or shorten it.' })
  }
  for (const b of Object.values(bones)) b.removeFromParent()
  ground.geometry.dispose()
  return { fps, hz, frames: opt.frames, joints, data, ticks, arrival, diagnostics }
}

/** World joint transforms at a (possibly fractional) frame. Pure lookup into the cache. */
export function locomotionWorld(track: LocomotionTrack, frame: number): Record<string, Anchor> {
  const x = Math.min(Math.max(0, (frame * track.hz) / track.fps), track.ticks - 1)
  const i0 = Math.floor(x), i1 = Math.min(track.ticks - 1, i0 + 1), u = x - i0
  const out: Record<string, Anchor> = {}
  const n = track.joints.length, D = track.data
  track.joints.forEach((id, j) => {
    const a = (i0 * n + j) * 7, b = (i1 * n + j) * 7
    const pa: V3 = [D[a], D[a + 1], D[a + 2]], qa: Q = [D[a + 3], D[a + 4], D[a + 5], D[a + 6]]
    if (u === 0) { out[id] = { p: pa, q: qa }; return }
    const pb: V3 = [D[b], D[b + 1], D[b + 2]], qb: Q = [D[b + 3], D[b + 4], D[b + 5], D[b + 6]]
    out[id] = { p: lerp3(pa, pb, u), q: qNorm(qSlerp(qa, qb, u)) }
  })
  return out
}

export { handlingPerformance, type HandlingPerformance, type HandlingPerformanceOptions } from './performance.ts'
