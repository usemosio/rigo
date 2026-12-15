// Builds a rest rig from measurements and evaluates forward kinematics.
import { type Anchor, type V3, QI, compose, anchor, transformPoint } from './math.ts'
import type { Capability, JointDef, Pose, Proportions, Rig, SocketDef } from './types.ts'

export const SIDES = ['L', 'R'] as const
/** X sign of a side: anatomical left is +X, right is −X (actor faces +Z). */
export const sideSign = (s: 'L' | 'R'): number => (s === 'L' ? 1 : -1)
export const sideWord = (s: 'L' | 'R'): 'left' | 'right' => (s === 'L' ? 'left' : 'right')
export const parseSide = (x: unknown, fallback: 'L' | 'R' = 'R'): 'L' | 'R' =>
  x === 'left' || x === 'L' ? 'L' : x === 'right' || x === 'R' ? 'R' : fallback

export function buildRig(id: string, version: number, m: Proportions, capabilities: readonly Capability[]): Rig {
  const legLength = m.pelvisHeight - m.hipDrop - m.ankleHeight
  if (!(legLength > 0)) throw new Error(`rig ${id}: pelvisHeight too small for hipDrop + ankleHeight`)
  const thigh = legLength * m.thighRatio, shin = legLength - thigh
  const j: JointDef[] = []
  const add = (id: string, parent: string | null, p: V3) => j.push({ id, parent, rest: anchor(p, QI) })
  add('pelvis', null, [0, m.pelvisHeight, 0])
  add('spine', 'pelvis', [0, m.spine, 0])
  add('chest', 'spine', [0, m.chest, 0])
  add('neck', 'chest', [0, m.neck, 0])
  add('head', 'neck', [0, m.headPivot, 0])
  const has = (c: Capability) => capabilities.includes(c)
  const sockets: Record<string, SocketDef> = {
    'head.center': { joint: 'head', local: anchor([0, m.headCenter, 0]) },
    'head.top': { joint: 'head', local: anchor([0, m.headCenter + m.headRadius, 0]) },
    'chest.front': { joint: 'chest', local: anchor([0, 0, m.torsoDepth ?? 0.1]) },
  }
  for (const s of ['L', 'R'] as const) {
    const x = s === 'L' ? 1 : -1
    const word = s === 'L' ? 'left' : 'right'
    if (has(`arm.${word}`)) {
      add(`shoulder.${s}`, 'chest', [x * m.shoulderWidth, m.shoulderHeight, 0])
      add(`elbow.${s}`, `shoulder.${s}`, [0, -m.upperArm, 0])
      add(`wrist.${s}`, `elbow.${s}`, [0, -m.forearm, 0])
      sockets[`grip.${s}`] = { joint: `wrist.${s}`, local: anchor([0, -m.gripDistance, 0]) }
      // Asymmetric wristband marker: lets tests prove side labels survive every basis conversion.
      sockets[`band.${s}`] = { joint: `wrist.${s}`, local: anchor([x * 0.01, 0.01, 0]) }
    }
    if (has('locomotion.biped')) {
      add(`hip.${s}`, 'pelvis', [x * m.hipWidth, -m.hipDrop, 0])
      add(`knee.${s}`, `hip.${s}`, [0, -thigh, 0])
      add(`ankle.${s}`, `knee.${s}`, [0, -shin, 0])
      sockets[`sole.${s}`] = { joint: `ankle.${s}`, local: anchor([0, -m.ankleHeight, 0]) }
      sockets[`heel.${s}`] = { joint: `ankle.${s}`, local: anchor([0, -m.ankleHeight, -0.3 * m.footLength]) }
      sockets[`toe.${s}`] = { joint: `ankle.${s}`, local: anchor([0, -m.ankleHeight, 0.7 * m.footLength]) }
    }
  }
  const upper = has('arm.left') || has('arm.right')
  return {
    id, version, height: m.height, joints: j, sockets, capabilities,
    dims: { ...m, legLength, thigh, shin, armLength: upper ? m.upperArm + m.forearm : 0 },
  }
}

export const restLocal = (rig: Rig): Record<string, Anchor> => Object.fromEntries(rig.joints.map(d => [d.id, d.rest]))

/** World transform of every joint: world = root × parent × local. Joints are listed parent-first. */
export function worldJoints(rig: Rig, pose: Pose): Record<string, Anchor> {
  const w: Record<string, Anchor> = {}
  for (const d of rig.joints) {
    const local = pose.local[d.id] ?? d.rest
    w[d.id] = compose(d.parent ? w[d.parent] : pose.root, local)
  }
  return w
}

export function socketWorld(rig: Rig, world: Record<string, Anchor>, socket: string): Anchor | undefined {
  const s = rig.sockets[socket]
  if (!s || !world[s.joint]) return undefined
  return compose(world[s.joint], s.local)
}

export const socketPoint = (rig: Rig, world: Record<string, Anchor>, socket: string): V3 | undefined => {
  const s = rig.sockets[socket]
  return s && world[s.joint] ? transformPoint(world[s.joint], s.local.p) : undefined
}
