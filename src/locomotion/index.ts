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
  /** Several walks (and turns) in time order: walk to `to` from frame `at`, then turn to face `face` (world yaw). A segment without `to` only turns. */
  readonly walks?: readonly WalkSegment[]
  /** Arrival precision of the walk (metres): the library's arriveRadius / stopTolerance. Default 0.005 / 0.01. */
  readonly arrive?: { readonly radius?: number; readonly tolerance?: number }
  /** Resting abduction of the upper arms the simulation is built with (radians). */
  readonly armRest?: number
}

export type WalkSegment = { readonly to?: readonly [number, number]; readonly at: number; readonly face?: number; /** Jog instead of walking. */ readonly run?: boolean; readonly chain?: boolean }

export type LocomotionTrack = {
  readonly fps: number
  readonly hz: number
  readonly frames: number
  readonly joints: readonly string[]
  /** ticks × joints × 7 (px, py, pz, qx, qy, qz, qw). */
  readonly data: Float64Array
  readonly ticks: number
  readonly arrival?: { readonly frame: number; readonly position: V3; readonly error: number }
  /** One entry per walk segment: when it arrived (frame, or -1) and how far from its destination it stopped. */
  readonly arrivals: readonly { readonly frame: number; readonly position: V3; readonly error: number }[]
  readonly diagnostics: readonly Diagnostic[]
}

/** Simulates the whole track once (deterministic). */
/**
 * Inertialization of single-tick pops in a baked track (positions, per joint). Mode switches inside the gait (walk →
 * idle settle, the first step from standing) can move a joint by millimetres to centimetres within one 120 Hz tick:
 * with near-straight legs that shows as a knee or pelvis pop. A step much larger than both neighbours is treated as a
 * discontinuity: the jump is removed at that tick and blended back in over `span` ticks (smoothstep), so the motion
 * arrives at the same place without the jolt. Ordinary fast motion (steps similar to their neighbours) is untouched.
 * Joints flagged in `skip` (the ankles: their pose holds the heel and toe on the floor) are left to the simulation;
 * moving them would slide a planted foot or push a lifting one into the floor.
 */
/** Walks due within this many seconds of the previous one's arrival are joined into one curved path. */
const CHAIN_WINDOW = 0.9
/** How close to a corner (m) the next walk of a chain takes over. */
const CHAIN_RADIUS = 0.45
/** Corners sharper than this (radians) are not joined: a U-turn stops and turns round. */
const CHAIN_MAX_BEND = (2 * Math.PI) / 3

function inertialize(data: Float64Array, ticks: number, nj: number, span: number, skip: readonly boolean[]): void {
  const step = (k: number, j: number) => { const a = (k * nj + j) * 7, b = ((k - 1) * nj + j) * 7; return Math.hypot(data[a] - data[b], data[a + 1] - data[b + 1], data[a + 2] - data[b + 2]) }
  for (let j = 0; j < nj; j++) {
    if (skip[j]) continue
    for (let k = 2; k < ticks - 1; k++) {
      const s = step(k, j)
      if (s < 0.002 || s < 3 * Math.max(step(k - 1, j), step(k + 1, j))) continue
      // Jump beyond what the previous velocity predicts.
      const a = (k * nj + j) * 7, b = ((k - 1) * nj + j) * 7, c = ((k - 2) * nj + j) * 7
      const o = [0, 1, 2].map(i => -((data[a + i] - data[b + i]) - (data[b + i] - data[c + i])))
      for (let m = k; m < Math.min(ticks, k + span); m++) { const u = (m - k) / span, w = 1 - u * u * (3 - 2 * u), x = (m * nj + j) * 7; for (let i = 0; i < 3; i++) data[x + i] += o[i] * w }
    }
  }
}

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
  const segs: WalkSegment[] = [...(opt.walk ? [{ to: opt.walk.to, at: opt.walk.at ?? 0 }] : []), ...(opt.walks ?? [])].sort((a, b) => a.at - b.at)
  const startTick = segs.map(sg => Math.round((sg.at * hz) / fps))
  const arrivedTicks = segs.map(() => -1)
  const chained = segs.map(() => false)
  // Bend at the corner between walk i-1 and walk i (from where walk i-1 starts; the first from the start point).
  const chainBend = segs.map((sg, i) => {
    if (i === 0 || !sg.to || !segs[i - 1].to) return Math.PI
    const from = i >= 2 && segs[i - 2].to ? segs[i - 2].to! : (opt.start?.position ?? [0, 0]), c = segs[i - 1].to!, e = sg.to
    const u = [c[0] - from[0], c[1] - from[1]], v = [e[0] - c[0], e[1] - c[1]], nu = Math.hypot(u[0], u[1]), nv = Math.hypot(v[0], v[1])
    return nu < 1e-6 || nv < 1e-6 ? Math.PI : Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / (nu * nv))))
  })
  const faceAfter: (number | undefined)[] = segs.map(sg => sg.face)
  let active = -1
  const turnTo = (yaw: number) => { human.targetHeading = Math.atan2(Math.sin(yaw - heading), Math.cos(yaw - heading)) }
  human.on('arrive', () => { if (active >= 0 && arrivedTicks[active] < 0) { arrivedTicks[active] = tick; const f = faceAfter[active]; if (f !== undefined) turnTo(f) } })
  const p = new THREE.Vector3(), q = new THREE.Quaternion()
  let tick = -warm
  for (; tick < ticks; tick++) {
    // Back-to-back walks are one path: if the next walk is due within CHAIN_WINDOW and the body is already within
    // CHAIN_RADIUS of this walk's destination, the next one starts now, so the corner is walked as a curve instead of
    // stop, pivot, go (the robotic turn). A walk scheduled later (a deliberate pause) is not touched.
    const nx = active + 1
    if (active >= 0 && nx < segs.length && segs[nx].chain !== false && tick >= 0 && segs[active].to && segs[nx].to && startTick[nx] > tick && startTick[nx] - tick <= CHAIN_WINDOW * hz && chainBend[nx] < CHAIN_MAX_BEND) {
      bones.pelvis.getWorldPosition(p)
      const dest = segs[active].to!
      if (Math.hypot(p.x - dest[0], p.z - dest[1]) < CHAIN_RADIUS) { if (arrivedTicks[active] < 0) arrivedTicks[active] = tick; chained[active] = true; startTick[nx] = tick }
    }
    segs.forEach((sg, i) => {
      if (tick !== startTick[i]) return
      active = i
      if (sg.to) human.moveTo(new THREE.Vector3(sg.to[0], 0, sg.to[1]), sg.run ? { run: true } : undefined)
      else { arrivedTicks[i] = tick; if (sg.face !== undefined) turnTo(sg.face) }
    })
    human.update(1 / hz)
    if (tick < 0) continue
    model.updateMatrixWorld(true)
    let o = tick * joints.length * 7
    for (const id of joints) {
      const b = bones[id]; b.getWorldPosition(p); b.getWorldQuaternion(q)
      data[o++] = p.x; data[o++] = p.y; data[o++] = p.z; data[o++] = q.x; data[o++] = q.y; data[o++] = q.z; data[o++] = q.w
    }
  }
  inertialize(data, ticks, joints.length, Math.round(0.12 * hz), joints.map(id => id.startsWith('ankle')))
  const diagnostics: Diagnostic[] = []
  const pel = joints.indexOf('pelvis')
  const at = (tk: number): V3 => { const o = (Math.max(0, Math.min(ticks - 1, tk)) * joints.length + pel) * 7; return [data[o], data[o + 1], data[o + 2]] }
  const arrivals = segs.map((sg, i) => {
    const next = i + 1 < segs.length ? startTick[i + 1] - 1 : ticks - 1
    const pos = at(next)
    const err = sg.to && !chained[i] ? Math.hypot(pos[0] - sg.to[0], pos[2] - sg.to[1]) : 0
    if (sg.to && arrivedTicks[i] < 0) diagnostics.push({ code: 'WALK_NOT_ARRIVED', actor: rig.id, frame: Math.min(opt.frames - 1, Math.round((next * fps) / hz)), observed: +err.toFixed(3), unit: 'm', severity: 'warning', suggestion: 'A walk did not reach its destination before the next one (or the end of the shot); start it earlier or shorten it.' })
    return { frame: arrivedTicks[i] >= 0 ? (arrivedTicks[i] * fps) / hz : -1, position: pos, error: err }
  })
  const arrival = opt.walk ? arrivals[segs.findIndex(sg => sg.to === opt.walk!.to)] : undefined
  for (const b of Object.values(bones)) b.removeFromParent()
  ground.geometry.dispose()
  return { fps, hz, frames: opt.frames, joints, data, ticks, arrival, arrivals, diagnostics }
}

/** Horizontal speed of the pelvis (m/s) around a frame, from the cache. */
export function locomotionSpeed(track: LocomotionTrack, frame: number): number {
  const a = locomotionWorld(track, frame - 0.5).pelvis.p, b = locomotionWorld(track, frame + 0.5).pelvis.p
  return Math.hypot(b[0] - a[0], b[2] - a[2]) * track.fps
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

export { handlingPerformance, type HandlingPerformance, type HandlingPerformanceOptions, type HandlingSample } from './performance.ts'
