// Clothed arm with an articulated hand (opt-in: character({ hands: 'articulated' })).
// The sleeve is one tapered tube from a seat inside the torso, over a shoulder cap that rides on the torso's
// shoulder line, through a rounded elbow, to a cuff at the wrist; it overlaps the torso instead of being
// skinned to it, so the torso keeps its shape whatever the arm does. The hand is built from the core hand
// model (src/core/handmodel.ts) and posed from the per-phalanx channels the core solved, so what is drawn is
// what was checked against the objects.
// Adapted from the clothed-arm study of the Pak Arif V5 reference (trio/sleeve.ts): the same construction,
// with scene-specific timing, object indices and contact maths moved out of the renderer.
import * as THREE from 'three'
import type { Rig, Side } from '../core/types.ts'
import { type HandModel, type HandPose, handModel, handPoseFromChannels, relaxedHand, sleeveRadius } from '../core/handmodel.ts'
import { TaperedTube, addOutline, outlineMaterial } from '../model/index.ts'

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const W = (a: readonly number[]) => v3(a[0], a[1], a[2])
type World = Readonly<Record<string, { readonly p: readonly number[]; readonly q: readonly number[] }>>

export type ClothedArmOptions = {
  readonly root: THREE.Group
  readonly wrist: THREE.Group
  readonly side: Side
  readonly rig: Rig
  readonly torsoRadius: number
  /** The torso silhouette actually drawn: [radius, height] from its bottom, and its total height. */
  readonly profile: readonly (readonly [number, number])[]
  readonly torsoBottom: number // relative to the spine joint
  readonly torsoHeight: number
  readonly cloth: THREE.Material
  readonly skin: THREE.Material
  readonly handLength: number
  readonly detail?: number
  /** Ink outline (inverted hull) for the sleeve and, thinner, for the hand; undefined = none. */
  readonly outline?: { readonly color: string; readonly width: number }
}

/** Radius of the drawn torso at a height (linear between profile points). */
function profileAt(profile: readonly (readonly [number, number])[], y: number): number {
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1], [r1, y1] = profile[i]
    if (y >= y0 && y <= y1 && y1 > y0) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0)
  }
  return profile[profile.length - 1][0]
}

export function clothedArm(o: ClothedArmOptions) {
  const { side, rig, cloth, skin } = o
  const s = side === 'L' ? 1 : -1, d = rig.dims, H = d.height, tr = o.torsoRadius, L = d.upperArm + d.forearm
  const det = o.detail ?? 1, seg = (n: number, min = 6) => Math.max(min, Math.round(n * det))
  const sr = sleeveRadius(d, tr), r = sr.base
  const bottom = o.torsoBottom, h = o.torsoHeight
  const seatY = (14 / 18) * h, seatR = profileAt(o.profile, seatY)
  const ball = (parent: THREE.Object3D, m: THREE.Material, c: readonly number[], radii: readonly number[]) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, seg(22), seg(16, 4)), m)
    mesh.scale.set(radii[0], radii[1], radii[2]); mesh.position.set(c[0], c[1], c[2]); parent.add(mesh); return mesh
  }
  // The sleeve's root is seated inside the torso: no outline there, or its hull pokes through the shirt as stray ticks.
  const tube = new TaperedTube(seg(58), seg(24, 6), sr.at).outlineFade(0.06, 0.16)
  const ink = o.outline ? outlineMaterial(o.outline.color, o.outline.width, 1.5) : undefined
  const inkHand = o.outline ? outlineMaterial(o.outline.color, Math.min(o.outline.width * 0.3, 0.004)) : undefined
  const sleeve = new THREE.Mesh(tube.geometry, cloth); sleeve.frustumCulled = false; sleeve.name = `sleeve.${side}`; sleeve.userData = { samples: tube.samples, radial: tube.radial }; o.root.add(sleeve)
  if (ink) addOutline(sleeve, ink).frustumCulled = false
  const cuff = ball(o.root, cloth, [0, 0, 0], [sr.wrist * 1.04, r * 0.3, sr.wrist * 1.04]); cuff.name = `cuff.${side}`
  if (ink) addOutline(cuff, ink)

  // Hand: palm, phalanges, thumb, from the shared model.
  const m: HandModel = handModel(d, side, o.handLength)
  const hand = new THREE.Group(); hand.name = `hand-mesh.${side}`; o.wrist.add(hand)
  m.palm.forEach((e, k) => { const b = ball(hand, skin, e.center, e.radii); b.name = `palm.${side}.${k}`; if (inkHand) addOutline(b, inkHand) })
  const fingers = m.fingers.map(f => {
    const group = new THREE.Group(); group.position.set(f.base[0], f.base[1], f.base[2]); hand.add(group)
    let parent: THREE.Object3D = group
    const joints = f.sections.map(sec => {
      const joint = new THREE.Group(); parent.add(joint)
      const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(sec.radius, sec.length, seg(6, 2), seg(14, 6)), skin)
      mesh.name = `finger.${side}.${f.index}`
      if (inkHand) addOutline(mesh, inkHand)
      mesh.position.y = -sec.length / 2; joint.add(mesh)
      const end = new THREE.Group(); end.position.y = -sec.length; joint.add(end); parent = end
      return joint
    })
    return { f, group, joints }
  })
  const thumb = new THREE.Group(); thumb.position.set(m.thumb.base[0], m.thumb.base[1], m.thumb.base[2]); hand.add(thumb)
  const tp = ball(thumb, skin, m.thumb.proximal.center, m.thumb.proximal.radii); tp.name = `thumb.${side}`; if (inkHand) addOutline(tp, inkHand)
  const thumbTip = new THREE.Group(); thumbTip.position.set(m.thumb.tipJoint[0], m.thumb.tipJoint[1], m.thumb.tipJoint[2]); thumb.add(thumbTip)
  const td = ball(thumbTip, skin, m.thumb.distal.center, m.thumb.distal.radii); td.name = `thumb.${side}`; if (inkHand) addOutline(td, inkHand)

  const up = v3(0, 1, 0)
  // Rest position of the shoulder joint in the chest frame (to show the girdle's elevation on the sleeve).
  const shoulderJoint = rig.joints.find(j => j.id === `shoulder.${side}`)
  const restShoulder = shoulderJoint ? W(shoulderJoint.rest.p) : v3()
  const parentIsChest = shoulderJoint?.parent === 'chest'
  function update(world: World, face: Readonly<Record<string, number>>, t: number) {
    const A = W(world[`shoulder.${side}`].p), E = W(world[`elbow.${side}`].p), B = W(world[`wrist.${side}`].p)
    const spine = W(world.spine.p), q = new THREE.Quaternion(...(world.spine.q as [number, number, number, number]))
    const forward = v3(0, 0, 1).applyQuaternion(q), axis = v3(0, 1, 0).applyQuaternion(q)
    // Seat the inner ring well inside the drawn torso, below the neckline.
    const seat = v3(s * 0.47 * seatR, bottom + seatY, 0).applyQuaternion(q).add(spine)
    // The visible shoulder rides on the torso's shoulder line and rises a little as the arm lifts.
    const lift = THREE.MathUtils.smoothstep(E.clone().sub(A).normalize().dot(axis), -0.9, 0.8)
    // Shoulder girdle elevation (clavicle) carried by the rig: raise the visible shoulder by the same amount.
    let elevate = 0
    if (parentIsChest && world.chest) {
      const cq = new THREE.Quaternion(...(world.chest.q as [number, number, number, number])), local = A.clone().sub(W(world.chest.p)).applyQuaternion(cq.clone().invert())
      elevate = THREE.MathUtils.clamp(local.y - restShoulder.y, -0.01, 0.06)
    }
    A.addScaledVector(axis, bottom + h - r * (1.46 - 0.84 * lift) - A.clone().sub(spine).dot(axis) + 0.8 * elevate)
    A.lerp(seat, 0.06)
    A.addScaledVector(forward, 0.024 * Math.max(0, E.clone().sub(A).normalize().dot(forward)))
    const inset = seat.clone().addScaledVector(A.clone().sub(seat), 0.52)
    inset.y += 0.24 * r + 0.21 * (A.y - seat.y)
    const u = E.clone().sub(A).normalize(), v = B.clone().sub(E).normalize()
    const bend = Math.acos(THREE.MathUtils.clamp(u.dot(v), -1, 1))
    const cut = Math.min(0.37 * Math.min(A.distanceTo(E), E.distanceTo(B)), r * (0.65 + 0.48 * bend))
    const arc = new THREE.QuadraticBezierCurve3(E.clone().addScaledVector(u, -cut), E, E.clone().addScaledVector(v, cut))
    const cap = new THREE.QuadraticBezierCurve3(inset, A, A.clone().addScaledVector(u, Math.min(r * 1.25, A.distanceTo(E) * 0.34)))
    const pts = [seat, ...cap.getPoints(7), ...arc.getPoints(8), B]
    tube.update(pts, forward)
    // Forearm roll: the sleeve's cross-section turns with the wrist, spread along the forearm (radius and
    // ulna roll over each other), none at the elbow. Measured against the transported frame at the wrist.
    const wq = new THREE.Quaternion(...(world[`wrist.${side}`].q as [number, number, number, number]))
    const palmAxis = v3(1, 0, 0).applyQuaternion(wq), tE = tube.endFrame.t, xE = tube.endFrame.x
    const pa = palmAxis.clone().addScaledVector(tE, -palmAxis.dot(tE))
    if (pa.lengthSq() > 1e-8) {
      pa.normalize()
      // Stateless (random access): the roll is measured in (−π, π] and limited to the forearm's range.
      const roll = Math.atan2(xE.clone().cross(pa).dot(tE), xE.dot(pa))
      let len = 0, elbowAt = 0
      for (let i = 1; i < pts.length; i++) { len += pts[i].distanceTo(pts[i - 1]); if (i === 1 + 8 + 4) elbowAt = len }
      const uE = elbowAt / Math.max(len, 1e-6), amount = THREE.MathUtils.clamp(roll, -1.6, 1.6) * 0.85
      tube.update(pts, forward, u => amount * THREE.MathUtils.smoothstep(u, uE, 1))
    }
    cuff.position.copy(B).addScaledVector(v, -0.1 * r)
    cuff.quaternion.setFromUnitVectors(up, v)
    // Fingers: the solved articulation when present, otherwise a relaxed hand.
    const pose: HandPose = handPoseFromChannels(side, face) ?? relaxedHand(side, t, face[`hand.${side}.open`] ?? 0.55)
    for (const { f, group, joints } of fingers) {
      group.rotation.set(-f.lateral * pose.spread, 0, 0)
      joints.forEach((j, k) => { j.rotation.set(0, 0, -s * pose.curls[f.index][k]) })
    }
    thumb.rotation.set(pose.thumb.x, 0, pose.thumb.z)
    thumbTip.rotation.set(0, 0, pose.thumb.tip)
  }
  return { update, model: m, hand }
}
