// Stickman · minimal 3D strokes. Imports nothing from any other actor: it reads only its own pose.
import * as THREE from 'three'
import type { Pose, Recipe, Rig } from '../../core/index.ts'
import { type ActorAdapter, type ApplyContext, defineAdapter } from '../../render/adapter.ts'
import { disposeDeep, flat, radialShadow, setAnchor } from '../../render/util.ts'

const U = 0.4
const P = Math.PI

export function createStickman(recipe: Recipe, rig: Rig): ActorAdapter {
  const st = recipe.style as { scarf?: string; ink?: string }
  const d = rig.dims
  const root = new THREE.Group(); root.name = 'stickman'
  const coal = flat(st.ink ?? '#201d26'), paper = flat(0xfffdf6), orange = flat(st.scarf ?? '#f45827'), orangeDark = flat(new THREE.Color(st.scarf ?? '#f45827').multiplyScalar(0.72))
  const up = new THREE.Vector3(0, 1, 0)
  const sphere = new THREE.SphereGeometry(1, 28, 18)
  const ball = (p: THREE.Object3D, m: THREE.Material, r: number, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(sphere, m); o.scale.set(r * sx, r * sy, r * sz); p.add(o); return o }
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 14)
  const link = (w: number, m: THREE.Material = coal) => {
    const o = new THREE.Mesh(cyl, m); root.add(o)
    return (a: THREE.Vector3, b: THREE.Vector3) => { o.position.copy(a).lerp(b, 0.5); const dd = b.clone().sub(a); o.scale.set(w, Math.max(1e-6, dd.length()), w); o.quaternion.setFromUnitVectors(up, dd.normalize()) }
  }
  const W = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2])

  // Head: ink rim (back faces) + paper sphere + canvas face patch.
  const headG = new THREE.Group(); root.add(headG)
  const headC = new THREE.Group(); headC.position.y = d.headCenter; headG.add(headC)
  const R = d.headRadius
  const rim = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: st.ink ?? '#201d26', side: THREE.BackSide })); rim.scale.set(R * 1.078, R * 1.078, R * 1.078); headC.add(rim)
  ball(headC, paper, R, 1, 1.0, 0.96)
  const fc = document.createElement('canvas'); fc.width = fc.height = 512
  const g = fc.getContext('2d')!
  const faceTex = new THREE.CanvasTexture(fc); faceTex.colorSpace = THREE.SRGBColorSpace
  const patch = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32, P / 2 - 1.12, 2.24, P / 2 - 0.97, 1.94), new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, depthWrite: false }))
  patch.scale.set(R * 1.004, R * 1.004, R * 0.964); headC.add(patch)

  // Body strokes.
  const spineA = link(0.069 * U), spineB = link(0.069 * U), spineC = link(0.069 * U)
  const pelvisBall = ball(root, coal, 0.072 * U)
  const scarfG = new THREE.Group(); root.add(scarfG)
  ball(scarfG, orangeDark, 0.209 * U, 1, 0.38, 0.81).position.y = -0.036 * U
  ball(scarfG, orange, 0.224 * U, 1, 0.35, 0.78).position.y = 0.028 * U
  const ends = [link(0.056 * U, orange), link(0.056 * U, orangeDark)]
  type Arm = { side: 'L' | 'R'; s: number; u: ReturnType<typeof link>; l: ReturnType<typeof link>; el: THREE.Mesh; glove: THREE.Group; fingers: THREE.Group[]; thumb: THREE.Mesh }
  const arms: Arm[] = []
  for (const side of ['L', 'R'] as const) {
    if (!rig.joints.some(j => j.id === `shoulder.${side}`)) continue
    const s = side === 'L' ? 1 : -1
    const glove = new THREE.Group(); root.add(glove)
    ball(glove, coal, U, 0.065, 0.112, 0.092).position.y = -0.061 * U
    const fingers: THREE.Group[] = []
    for (let j = -1; j <= 1; j++) {
      const f = new THREE.Group(); f.position.set(0, -0.104 * U, j * 0.048 * U); glove.add(f)
      ball(f, coal, U, 0.033, 0.102 - 0.018 * Math.abs(j), 0.031).position.y = -0.06 * U
      fingers.push(f)
    }
    const thumb = ball(glove, coal, U, 0.046, 0.084, 0.04); thumb.position.set(-s * 0.016 * U, -0.09 * U, 0.09 * U); thumb.rotation.x = -0.86
    arms.push({ side, s, u: link(0.052 * U), l: link(0.052 * U), el: ball(root, coal, 0.052 * U), glove, fingers, thumb })
  }
  type Leg = { side: 'L' | 'R'; u: ReturnType<typeof link>; l: ReturnType<typeof link>; knee: THREE.Mesh; shoe: THREE.Group; shadow: THREE.Mesh }
  const shadowTex = radialShadow()
  const legs: Leg[] = []
  for (const side of ['L', 'R'] as const) {
    if (!rig.joints.some(j => j.id === `hip.${side}`)) continue
    const shoe = new THREE.Group(); root.add(shoe)
    const sb = ball(shoe, coal, U, 0.105, 0.087, 0.214); sb.position.set(0, -d.ankleHeight + 0.087 * U * 0.95, 0.06 * U)
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.24), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })); shadow.rotation.x = -P / 2; shadow.renderOrder = 1; root.add(shadow)
    legs.push({ side, u: link(0.062 * U), l: link(0.062 * U), knee: ball(root, coal, 0.062 * U), shoe, shadow })
  }
  const bodyShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.5), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })); bodyShadow.rotation.x = -P / 2; bodyShadow.renderOrder = 1; root.add(bodyShadow)

  function drawFace(f: Record<string, number>, t: number) {
    g.clearRect(0, 0, 512, 512)
    const dark = st.ink ?? '#201d26'
    const oval = (x: number, y: number, w: number, h: number, col = dark) => { g.beginPath(); g.ellipse(x, y, Math.max(0.5, w), Math.max(0.5, h), 0, 0, 2 * P); g.fillStyle = col; g.fill() }
    const curve = (x: number, y: number, cx: number, cy: number, u: number, z: number, w: number) => { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(cx, cy, u, z); g.lineCap = 'round'; g.strokeStyle = dark; g.lineWidth = w; g.stroke() }
    const smile = f.smile ?? 0, open = f['mouth.open'] ?? 0, ang = f.browAngle ?? 0, sq = f.squint ?? 0
    for (const s of [-1, 1]) { // canvas +x = actor's left (+X) seen from the front
      const x = 256 + s * 81
      const lid = s > 0 ? f['lid.L'] : f['lid.R'], raise = s > 0 ? f['brow.L'] : f['brow.R']
      if ((f.cheek ?? 0) > 0.05) oval(x + s * 36, 293, 24, 10, `rgba(255,170,140,${0.4 + 0.6 * (f.cheek ?? 0)})`)
      const h = 36 * (1 - lid) * (1 - 0.35 * Math.max(0, ang))
      if (sq > 0.45 || h < 6) curve(x - 26, 249, x, 200 + 30 * (1 - sq), x + 26, 249, 11)
      else {
        const k = (f.pupil ?? 1)
        const dx = 12 * (f['eye.x'] ?? 0), dy = -10 * (f['eye.y'] ?? 0)
        oval(x + dx, 239 + dy, (16 + 4 * Math.max(0, smile)) * (0.55 + 0.45 * k), h * (0.55 + 0.45 * k))
        if (h > 18) oval(x + dx - 4, 228 + dy, 5, 7, 'white')
      }
      const tilt = s * (ang * 22 - 4 * Math.max(0, smile)), y = 169 - 26 * raise + 22 * Math.max(0, ang)
      curve(x - 31, y + tilt, x, y - 13, x + 31, y - tilt, 12)
      if ((f.tear ?? 0) > 0.3) oval(x + 15 * s, 301 + 15 * Math.sin(4 * t), 9, 16, '#63bae3')
    }
    const a = 256, b = 324, w = 52 + 11 * Math.max(0, smile) - 26 * open * (1 - Math.max(0, smile))
    if (open > 0.12) { const h = 10 + 46 * open; oval(a, b, w, h); oval(a, b + h * 0.5, w * 0.52, h * 0.29, '#ff8069') }
    else curve(a - w, b, a, b + 65 * smile, a + w, b, 12)
    faceTex.needsUpdate = true
  }

  const landmarks: Record<string, THREE.Vector3> = {}
  function apply(pose: Pose, ctx: ApplyContext) {
    const w = ctx.world
    setAnchor(headG, w.head)
    const pel = W(w.pelvis.p), spi = W(w.spine.p), che = W(w.chest.p), nek = W(w.neck.p)
    spineA(pel, spi); spineB(spi, che); spineC(che, nek); pelvisBall.position.copy(pel)
    setAnchor(scarfG, w.neck); scarfG.position.lerp(che, 0.35)
    const chestQ = new THREE.Quaternion(...(w.chest.q as [number, number, number, number]))
    const loc = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(chestQ).add(scarfG.position)
    ends.forEach((f, i) => f(loc(-0.03, 0, -0.02), loc(-0.18 - 0.05 * i, -0.12 + 0.05 * i + 0.023 * Math.sin(ctx.t * 4 + i), -0.1 - 0.02 * i)))
    for (const a of arms) {
      const S = W(w[`shoulder.${a.side}`].p), E = W(w[`elbow.${a.side}`].p), Wr = W(w[`wrist.${a.side}`].p)
      a.u(S, E); a.l(E, Wr); a.el.position.copy(E)
      setAnchor(a.glove, w[`wrist.${a.side}`])
      const op = pose.face[`hand.${a.side}.open`] ?? 0.55, pt = pose.face[`hand.${a.side}.point`] ?? 0
      a.fingers.forEach((o, j) => { const curl = (1 - op) * (j === 2 ? 1 - pt : 1); o.rotation.set((j - 1) * 0.45 * op, 0, -a.s * 1.25 * curl) })
      landmarks[`grip.${a.side}`] = W(ctx.sockets[`grip.${a.side}`])
    }
    for (const l of legs) {
      const H = W(w[`hip.${l.side}`].p), K = W(w[`knee.${l.side}`].p), A = W(w[`ankle.${l.side}`].p)
      l.u(H, K); l.l(K, A); l.knee.position.copy(K); setAnchor(l.shoe, w[`ankle.${l.side}`])
      const sole = ctx.sockets[`sole.${l.side}`]; landmarks[`sole.${l.side}`] = W(sole)
      const lift = Math.max(0, sole[1]); l.shadow.position.set(sole[0], 0.002, sole[2]); (l.shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - lift * 6)
    }
    bodyShadow.position.set(pel.x, 0.001, pel.z)
    drawFace(pose.face, ctx.t)
    landmarks['head.top'] = W(ctx.sockets['head.top'])
  }
  return { id: 'mosio.stickman.three@1', object: root, apply, landmarks: () => ({ ...landmarks }), dispose: () => { disposeDeep(root); root.removeFromParent() } }
}

/** Pass to mount()/boot(): `{ adapters: [stickmanAdapter] }`. */
export const stickmanAdapter = defineAdapter('mosio.stickman@1', (r, rig) => createStickman(r, rig))
