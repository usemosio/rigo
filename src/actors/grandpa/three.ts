// Pak Arif · full procedural 3D adapter (Three.js). Geometry ported from the legacy PoC (built in PoC
// units, 1 u = 0.4 m) but every transform now comes from the sampled pose. No motion math lives here.
import * as THREE from 'three'
import type { Pose, Recipe, Rig, V3 } from '../../core/index.ts'
import { type ActorAdapter, type ApplyContext, defineAdapter } from '../../render/adapter.ts'
import { PLAIDS, disposeDeep, flat, mat, plaid, radialShadow, setAnchor } from '../../render/util.ts'

const U = 0.4
const P = Math.PI
const { sin, cos, sqrt } = Math

export function createGrandpa(recipe: Recipe, rig: Rig): ActorAdapter {
  const st = recipe.style as { shirt?: string; sarong?: string; hat?: { kind?: string; side?: string; color?: string } | null; raincoat?: boolean }
  const d = rig.dims
  const root = new THREE.Group(); root.name = 'grandpa'
  const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
  const at = <T extends THREE.Object3D>(p: THREE.Object3D, o: T, x = 0, y = 0, z = 0): T => { p.add(o); o.position.set(x, y, z); return o }
  const group = (p: THREE.Object3D, x = 0, y = 0, z = 0) => at(p, new THREE.Group(), x, y, z)
  const mesh = (p: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => at(p, new THREE.Mesh(g, m), x, y, z)
  const ball = (p: THREE.Object3D, m: THREE.Material, x: number, y: number, z: number, w: number, h = w, dd = w) => { const o = mesh(p, new THREE.SphereGeometry(1, 40, 28), m, x, y, z); o.scale.set(w, h, dd); return o }
  const tube = (p: THREE.Object3D, m: THREE.Material, w: number, pts: number[][], loop = false) => mesh(p, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(q => v(q[0], q[1], q[2])), loop), Math.max(24, pts.length * 2), w, 8, loop), m)
  const lathe = (p: THREE.Object3D, m: THREE.Material, pts: number[][], dz = 1) => { const o = mesh(p, new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(q[0], q[1])), 72), m); o.scale.z = dz; return o }
  const arr = <T,>(n: number, f: (t: number, i: number) => T) => Array.from({ length: n }, (_, i) => f(i / n, i))

  const shirtPlaid = PLAIDS[st.shirt ?? 'red-plaid'] ?? PLAIDS['red-plaid']
  const sarongPlaid = PLAIDS[st.sarong ?? 'blue-check'] ?? PLAIDS['blue-check']
  const coat = !!st.raincoat
  const skin = mat(0xffa152), ink = flat(0x24151a), black = flat(0x150e14), white = flat(0xfff2d5), hair = mat(0xffedcd)
  const cloth = coat ? mat(0xf2c230, { roughness: 0.32, metalness: 0.0 }) : mat(0xffffff, { map: plaid(shirtPlaid.base, shirtPlaid.stripes, shirtPlaid.n) })
  const sarongMat = mat(0xffffff, { map: plaid(sarongPlaid.base, sarongPlaid.stripes, sarongPlaid.n) })
  const capMat = mat(0xa99b8f), trim = coat ? mat(0xc79410, { roughness: 0.4 }) : mat(0x8c1618), gold = mat(0xffdd91), blush = flat(0xf47e50), pink = flat(0xed6853)

  // ---- pelvis: sarong (deformed toward the feet every frame) ----
  const pelvisG = group(root), pelvisU = group(pelvisG); pelvisU.scale.setScalar(U)
  const sarongBody = group(pelvisU, 0, -d.pelvisHeight / U, 0)
  const sarong = lathe(sarongBody, sarongMat, [[0, 0.125], [0.46, 0.125], [0.51, 0.16], [0.53, 0.23], [0.51, 0.85], [0.48, 1.12], [0, 1.15]], 0.87)
  const sarongPos = sarong.geometry.attributes.position as THREE.BufferAttribute
  const sarongRest = (sarongPos.array as Float32Array).slice()
  if (coat) { const hem = lathe(sarongBody, cloth, [[0, 0.55], [0.56, 0.55], [0.58, 0.62], [0.6, 1.0], [0.58, 1.2], [0, 1.2]], 0.9); hem.renderOrder = 1 }

  // ---- spine: shirt ----
  const spineG = group(root), spineU = group(spineG); spineU.scale.setScalar(U)
  const torso = group(spineU, 0, 1 - (d.pelvisHeight + d.spine) / U, 0)
  lathe(torso, cloth, [[0, -0.06], [0.48, -0.06], [0.54, -0.023], [0.585, 0.09], [0.6, 0.27], [0.58, 0.5], [0.52, 0.8], [0.44, 1.02], [0.27, 1.14], [0, 1.14]], 0.89)
  tube(torso, trim, 0.017, [[0, -0.04, 0.47], [0, 0.26, 0.54], [0, 0.55, 0.515], [0, 0.88, 0.445], [0, 1, 0.41]])
  for (let i = 0; i < 3; i++) ball(torso, gold, 0.042, 0.115 + 0.296 * i, [0.535, 0.536, 0.497][i], 0.061, 0.061, 0.028)

  // ---- head (built around the visual head centre) ----
  const headG = group(root), headU = group(headG); headU.scale.setScalar(U)
  const head = group(headU, 0, d.headCenter / U, 0)
  ball(head, skin, 0, 0, 0, 1.075, 1, 1)
  const Z = (x: number, y: number) => sqrt(Math.max(0.001, 1 - (x / 1.075) ** 2 - y * y))
  const F = (x: number, y: number, dd = 0.015) => [x, y, Z(x, y) + dd]
  const line = (m: THREE.Material, w: number, pts: number[][], dd = 0.025, loop = false) => tube(head, m, w, pts.map(([x, y]) => F(x, y, dd)), loop)
  const oval = (m: THREE.Material, x: number, y: number, w: number, h: number, dd: number) => { const o = group(head, ...(F(x, y, dd) as [number, number, number])); o.rotation.y = Math.atan2(x / 1.15, Z(x, y)); o.rotation.x = -Math.asin(y); ball(o, m, 0, 0, 0, w, h, 0.026); return o }
  const hatG = group(head)
  const hat = st.hat
  if (!hat) {
    const cap = mesh(hatG, new THREE.SphereGeometry(1, 80, 32, 0, 2 * P, 0, 1.025), capMat, 0, 0.015, 0); cap.scale.set(1.113, 1.052, 1.038)
    const rib = mat(0x70635d)
    for (let i = 0; i < 42; i++) { const a = (i * P) / 21; tube(hatG, rib, 0.011, arr(19, u => { const b = 0.06 + 1.018 * u; return [1.11 * sin(b) * cos(a), 0.015 + 1.05 * cos(b), 1.036 * sin(b) * sin(a)] })) }
    ball(hatG, capMat, 0, 0.556, 0, 0.951, 0.032, 0.888)
    tube(hatG, mat(0x88776a), 0.013, arr(80, t => [0.948 * sin(t * 2 * P), 0.56, 0.884 * cos(t * 2 * P)]), true)
  } else {
    // One-sided beret: an attachment authored as data (style.hat), no core change.
    const side = hat.side === 'right' ? -1 : 1
    const bm = mat(hat.color ?? '#2d3f7a', { roughness: 0.9 })
    const tilt = group(hatG, side * 0.18, 0.78, 0); tilt.rotation.z = -side * 0.38; tilt.rotation.x = -0.08
    ball(tilt, bm, 0, 0, 0, 1.0, 0.36, 0.98)
    ball(tilt, bm, side * 0.35, 0.05, 0, 0.75, 0.3, 0.8)
    ball(tilt, mat(0x1b1b2a), 0, 0.33, 0, 0.06, 0.12, 0.06)
    tube(tilt, mat(0x1b1b2a), 0.03, arr(64, t => [0.92 * sin(t * 2 * P), -0.12, 0.9 * cos(t * 2 * P)]), true)
  }
  const beard = mesh(head, new THREE.SphereGeometry(1, 64, 24, 0, 2 * P, 2.385, P - 2.385), hair); beard.scale.set(1.094, 1.015, 1.015)
  const beardLine = mat(0xc59d85)
  for (let i = -9; i <= 9; i++) { const a = i * 0.148; tube(head, beardLine, 0.006, arr(12, u => { const b = 2.39 + 0.68 * u; return [1.095 * sin(b) * sin(a), 1.015 * cos(b), 1.016 * sin(b) * cos(a)] })) }
  type Eye = { eye: THREE.Group; pupil: THREE.Group; brow: THREE.Group; s: number; lid: THREE.Mesh; tear: THREE.Group; cheek: THREE.Group }
  const eyes: Eye[] = []
  for (const s of [-1, 1]) {
    ball(head, hair, s * 0.832, 0.354, 0.439, 0.13, 0.228, 0.108) // white temples
    ball(head, skin, s * 1.015, -0.1, 0, 0.125, 0.16, 0.105) // ears
    const x = s * 0.368, y = 0.028
    // Glasses sit closer to the skull than the legacy PoC (which floated them 0.07 u off the surface).
    line(black, 0.027, arr(60, t => [x + 0.316 * cos(2 * P * t), y + 0.365 * sin(2 * P * t)]), 0.03, true)
    tube(head, black, 0.017, [[s * 0.681, 0.04, 0.78], [s * 0.916, 0.06, 0.55], [s * 1.06, 0.05, 0.23], [s * 1.07, 0.008, -0.024]])
    const eye = group(head, ...(F(x, y, -0.012) as [number, number, number])); eye.rotation.y = s * 0.335; eye.rotation.x = -0.03
    ball(eye, black, 0, 0, 0, 0.264, 0.337, 0.04)
    ball(eye, white, 0, 0, 0.01, 0.244, 0.318, 0.04)
    const pupil = group(eye, 0, 0, 0.034)
    ball(pupil, black, 0, 0, 0, 0.18, 0.241, 0.022)
    ball(pupil, white, -0.073, 0.115, 0.028, 0.058, 0.061, 0.01); ball(pupil, white, 0.062, 0.046, 0.032, 0.021)
    ball(pupil, flat(0xffb455), 0, -0.186, 0.02, 0.078, 0.026, 0.009)
    const brow = group(head, ...(F(x, 0.45, 0.04) as [number, number, number])); brow.rotation.y = s * 0.38
    const bpts = [[-0.145, 0, 0], [0, 0.038, 0.01], [0.145, 0, 0]]
    tube(brow, black, 0.038, bpts); for (const i of [0, 2]) ball(brow, black, bpts[i][0], bpts[i][1], bpts[i][2], 0.038)
    const cheek = oval(blush, s * 0.643, -0.334, 0.154, 0.077, 0.012)
    const blushLine = flat(0xde603f)
    for (let k = -1; k <= 1; k++) line(blushLine, 0.006, [[s * 0.64 + 0.035 * k - 0.014, -0.36], [s * 0.64 + 0.035 * k + 0.014, -0.31]], 0.046)
    const moust = oval(ink, s * 0.105, -0.392, 0.106, 0.037, 0.022); moust.rotation.z = s * 0.22
    const mu = oval(hair, s * 0.105, -0.392, 0.095, 0.027, 0.035); mu.rotation.z = s * 0.22
    const lid = line(black, 0.025, arr(21, t => [x + (t - 0.5) * 0.38, 0.01 + 0.086 * sin(P * t)]), 0.06)
    const tear = group(head, ...(F(s * 0.435, -0.303, 0.06) as [number, number, number])); ball(tear, flat(0x70cfec), 0, 0, 0, 0.043, 0.079, 0.04); ball(tear, white, -0.014, 0.024, 0.038, 0.012)
    eyes.push({ eye, pupil, brow, s, lid, tear, cheek })
  }
  line(black, 0.018, [[-0.068, 0.064], [0, 0.085], [0.068, 0.064]], 0.084) // nose bridge of the glasses
  const mouth = group(head, ...(F(0, -0.54, 0.025) as [number, number, number])); mouth.rotation.x = 0.57
  const lips = ball(mouth, black, 0, 0, 0, 0.205, 0.089, 0.034), teeth = ball(mouth, white, 0, 0.043, 0.029, 0.158, 0.026, 0.01), tongue = ball(mouth, pink, 0, -0.042, 0.032, 0.105, 0.023, 0.01)
  const mouthGeo = [lips, teeth, tongue].map(o => [o, o.geometry.attributes.position as THREE.BufferAttribute, (o.geometry.attributes.position.array as Float32Array).slice()] as const)

  // ---- arms: continuous sleeves through the elbow, rigid hands ----
  type Arm = { side: 'L' | 'R'; s: number; sleeve: THREE.Mesh; pos: THREE.BufferAttribute; geo: THREE.BufferGeometry; shoulder: THREE.Mesh; hand: THREE.Group; digits: { finger: THREE.Group; tip: THREE.Group; j: number }[]; thumb: THREE.Group }
  const arms: Arm[] = []
  for (const side of ['L', 'R'] as const) {
    if (!rig.joints.some(j => j.id === `shoulder.${side}`)) continue
    const s = side === 'L' ? 1 : -1
    const geo = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(25 * 21 * 3), 3), uv: number[] = [], idx: number[] = []
    for (let i = 0; i <= 24; i++) for (let j = 0; j <= 20; j++) { uv.push((j / 20) * 0.27, (i / 24) * 0.58); const n = i * 21 + j; if (i < 24 && j < 20) idx.push(n, n + 1, n + 21, n + 1, n + 22, n + 21) }
    geo.setAttribute('position', pos); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx)
    const sleeve = mesh(root, geo, cloth); sleeve.frustumCulled = false
    const shoulder = mesh(root, new THREE.SphereGeometry(0.145 * U, 32, 20), cloth)
    const hand = group(root), handU = group(hand); handU.scale.setScalar(U)
    ball(handU, trim, 0, 0, 0, 0.139, 0.055, 0.14) // cuff
    const palm = group(handU, 0, -0.093, 0)
    ball(palm, skin, 0, -0.02, 0, 0.092, 0.14, 0.143)
    const digits: Arm['digits'] = []
    for (let j = -1; j <= 1; j++) {
      const finger = group(palm, 0, -0.093, j * 0.084), tip = group(finger, 0, -0.093, 0)
      ball(finger, skin, 0, -0.039, 0, 0.05, 0.089, 0.049); ball(tip, skin, 0, -0.026, 0, 0.048, 0.073 - 0.015 * Math.abs(j), 0.047)
      digits.push({ finger, tip, j })
    }
    const thumb = group(palm, -s * 0.03, 0.014, 0.089); ball(thumb, skin, 0, -0.076, 0.0, 0.062, 0.111, 0.061)
    arms.push({ side, s, sleeve, pos, geo, shoulder, hand, digits, thumb })
  }

  // ---- feet + contact shadows ----
  const shadowTex = radialShadow()
  const bodyShadow = mesh(root, new THREE.PlaneGeometry(0.9, 0.62), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })); bodyShadow.rotation.x = -P / 2; bodyShadow.renderOrder = 1
  const feet: Record<'L' | 'R', { foot: THREE.Group; shadow: THREE.Mesh }> = {} as never
  for (const side of ['L', 'R'] as const) {
    const foot = group(root), fu = group(foot); fu.scale.setScalar(U)
    ball(fu, ink, 0, 0, 0.1, 0.175, 0.098, 0.256)
    const shadow = mesh(root, new THREE.PlaneGeometry(0.22, 0.26), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })); shadow.rotation.x = -P / 2; shadow.renderOrder = 1
    feet[side] = { foot, shadow }
  }

  const tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3()
  const W = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2])
  const landmarks: Record<string, THREE.Vector3> = {}

  function sleevePose(a: Arm, S: THREE.Vector3, E: THREE.Vector3, Wr: THREE.Vector3, chestFwd: THREE.Vector3) {
    const upper = E.clone().sub(S).normalize(), lower = Wr.clone().sub(E).normalize()
    const ref = chestFwd.clone().addScaledVector(upper, -chestFwd.dot(upper))
    let prev = ref.lengthSq() > 1e-6 ? ref.normalize() : new THREE.Vector3(1, 0, 0)
    for (let i = 0; i <= 24; i++) {
      const u = i / 24, h = Math.min(1, Math.max(0, (u - 0.34) / 0.32))
      const dd = upper.clone().lerp(lower, h).normalize()
      const pt = S.clone().lerp(E, Math.min(1, u * 2)); if (u > 0.5) pt.copy(E).lerp(Wr, 2 * u - 1)
      if (h > 0 && h < 1) pt.addScaledVector(lower.clone().sub(upper), 0.061 * U * Math.pow(1 - Math.abs(2 * h - 1), 2))
      const x = prev.clone().cross(dd).normalize(), z = dd.clone().cross(x).normalize()
      prev = z
      const r = U * (0.145 - 0.024 * u + 0.008 * sin(P * u) + 0.005 * cos(10 * P * u) * Math.exp(-40 * (u - 0.55) ** 2))
      for (let j = 0; j <= 20; j++) { const t = (j * P) / 10; const q = pt.clone().addScaledVector(x, r * cos(t)).addScaledVector(z, r * sin(t)); a.pos.setXYZ(i * 21 + j, q.x, q.y, q.z) }
    }
    a.pos.needsUpdate = true; a.geo.computeVertexNormals(); a.geo.computeBoundingSphere()
  }

  function apply(pose: Pose, ctx: ApplyContext) {
    const w = ctx.world, f = pose.face
    setAnchor(pelvisG, w.pelvis); setAnchor(spineG, w.spine); setAnchor(headG, w.head)
    // Sarong follows the pelvis and bends toward each foot.
    const inv = new THREE.Matrix4().compose(W(w.pelvis.p), tmpQ.set(...(w.pelvis.q as [number, number, number, number])), new THREE.Vector3(1, 1, 1)).invert()
    const restAnk = (s: number) => new THREE.Vector3(s * d.hipWidth, -(d.pelvisHeight - d.ankleHeight), 0)
    const disp = { L: new THREE.Vector3(), R: new THREE.Vector3() }
    for (const side of ['L', 'R'] as const) { const s = side === 'L' ? 1 : -1; const a = w[`ankle.${side}`]; if (a) disp[side].copy(W(a.p).applyMatrix4(inv)).sub(restAnk(s)).divideScalar(U) }
    const arrP = sarongPos.array as Float32Array
    const spread = Math.abs(disp.L.z - disp.R.z)
    for (let i = 0; i < sarongPos.count; i++) {
      const x = sarongRest[i * 3], y = sarongRest[i * 3 + 1], z = sarongRest[i * 3 + 2] * 0.87
      const h = Math.min(1, Math.max(0, (0.85 - y) / 0.72)) ** 1.3
      const wl = Math.min(1, Math.max(0, (x + 0.35) / 0.7)), wr = 1 - wl
      arrP[i * 3] = x + h * 0.85 * (wl * disp.L.x + wr * disp.R.x)
      arrP[i * 3 + 1] = y + h * 0.4 * Math.max(wl * disp.L.y, wr * disp.R.y, 0)
      arrP[i * 3 + 2] = (z * (1 + 0.35 * h * spread) + h * 0.85 * (wl * disp.L.z + wr * disp.R.z)) / 0.87
    }
    sarongPos.needsUpdate = true; sarong.geometry.computeVertexNormals()

    // Face channels.
    const open = (s: number) => 1 - (s > 0 ? f['lid.L'] : f['lid.R'])
    for (const e of eyes) {
      const op = open(e.s), sq = f.squint ?? 0
      const closed = sq > 0.63 || op < 0.32
      e.lid.visible = closed; e.eye.visible = !closed
      e.eye.scale.y = Math.max(0.05, op * (1 - 0.6 * sq))
      e.pupil.scale.set(f.pupil ?? 1, f.pupil ?? 1, 1) // keep depth so a small pupil stays in front of the eye white
      e.pupil.position.set(0.06 * (f['eye.x'] ?? 0), 0.06 * (f['eye.y'] ?? 0), 0.034)
      const raise = e.s > 0 ? f['brow.L'] : f['brow.R'], ang = f.browAngle ?? 0
      e.brow.rotation.z = e.s * (0.62 * Math.max(0, ang) - 0.7 * Math.max(0, -ang) - 0.55 * Math.max(0, raise) * (1 - Math.max(0, ang)))
      const by = 0.436 + 0.07 * raise - 0.12 * Math.max(0, ang)
      e.brow.position.set(...(F(e.s * 0.36, by, 0.049) as [number, number, number]))
      e.tear.scale.setScalar(0.001 + (f.tear ?? 0))
      e.tear.position.y = -0.33 - 0.1 * (f.tear ?? 0) * (0.5 + 0.5 * sin(ctx.t * 3))
      e.cheek.scale.setScalar(0.7 + 0.5 * (f.cheek ?? 0))
    }
    const mo = f['mouth.open'] ?? 0, sm = f.smile ?? 0
    mouth.scale.set(1 + 0.18 * Math.max(0, sm) - 0.35 * mo * (1 - Math.max(0, sm)) - 0.25 * Math.max(0, -sm), 0.55 + 0.45 * Math.max(0, sm) + 1.6 * mo - 0.3 * Math.max(0, -sm), 1)
    teeth.visible = sm > 0.15 && mo < 0.7; tongue.visible = mo > 0.25
    for (const [o, pos, orig] of mouthGeo) {
      for (let i = 0; i < pos.count; i++) { const x = (orig[3 * i] * o.scale.x) / 0.205; pos.setY(i, orig[i * 3 + 1] + (x * x * (0.12 * Math.max(0, sm) + 0.17 * Math.min(0, sm))) / o.scale.y) }
      pos.needsUpdate = true
    }

    // Arms and hands from world joints.
    const chestQ = new THREE.Quaternion(...(w.chest.q as [number, number, number, number]))
    const chestFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(chestQ)
    for (const a of arms) {
      const S = W(w[`shoulder.${a.side}`].p), E = W(w[`elbow.${a.side}`].p), Wr = W(w[`wrist.${a.side}`].p)
      sleevePose(a, S, E, Wr, chestFwd)
      a.shoulder.position.copy(S)
      setAnchor(a.hand, w[`wrist.${a.side}`])
      const op = f[`hand.${a.side}.open`] ?? 0.55, pt = f[`hand.${a.side}.point`] ?? 0
      for (const { finger, tip, j } of a.digits) {
        const index = j === 1 ? pt : 0
        const curl = (1 - op) * (1 - index)
        finger.rotation.set(0.1 * j * op, 0, -a.s * (curl * 1.0 + 0.08))
        tip.rotation.set(0, 0, -a.s * (curl * 1.15 + 0.1))
      }
      a.thumb.rotation.set(-0.4 - 0.5 * (1 - op), 0, -a.s * 0.3)
      landmarks[`grip.${a.side}`] = a.hand.localToWorld(new THREE.Vector3(0, -d.gripDistance, 0))
    }
    for (const side of ['L', 'R'] as const) {
      const ank = w[`ankle.${side}`]; if (!ank) continue
      setAnchor(feet[side].foot, ank)
      const sole = ctx.sockets[`sole.${side}`]
      landmarks[`sole.${side}`] = W(sole)
      const lift = Math.max(0, sole[1])
      feet[side].shadow.position.set(sole[0], 0.002, sole[2]);
      (feet[side].shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - lift * 8)
      feet[side].shadow.scale.setScalar(1 + lift * 2)
    }
    bodyShadow.position.set(w.pelvis.p[0], 0.001, w.pelvis.p[2])
    landmarks['head.top'] = W(ctx.sockets['head.top'])
    void tmpV
  }

  return {
    id: 'mosio.grandpa.three@1', object: root, apply,
    landmarks: () => ({ ...landmarks }),
    dispose: () => { disposeDeep(root); root.removeFromParent() },
  }
}

/** Pass to mount()/boot(): `{ adapters: [grandpaAdapter] }`. */
export const grandpaAdapter = defineAdapter('mosio.grandpa@1', (r, rig) => createGrandpa(r, rig))
