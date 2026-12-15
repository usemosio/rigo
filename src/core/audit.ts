// Stable flat numeric records for the audit JSON consumed by checks/verify.mjs.
import { qCanon } from './math.ts'
import { FACE_CHANNELS } from './face.ts'
import type { Pose, Rig } from './types.ts'

export function auditRecord(rig: Rig, pose: Pose, frame: number) {
  const joints: number[] = []
  for (const j of rig.joints) {
    const a = pose.local[j.id]
    const q = qCanon(a.q)
    joints.push(q[0], q[1], q[2], q[3])
    if (j.id === 'pelvis') joints.push(a.p[0], a.p[1], a.p[2])
  }
  const rq = qCanon(pose.root.q)
  joints.push(rq[0], rq[1], rq[2], rq[3])
  const face = FACE_CHANNELS.map(c => pose.face[c] ?? 0)
  const props = Object.keys(pose.props).sort().flatMap(k => [...pose.props[k].p, ...qCanon(pose.props[k].q)])
  return { frame, root: [pose.root.p[0], pose.root.p[1], pose.root.p[2]], joints: joints.concat(props), face }
}
