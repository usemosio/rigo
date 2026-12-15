// Bean vendor · illustrated Canvas card anchored at the soles in a dimensional scene.
// The card faces the camera about Y (cylindrical facing) for readability, but the drawing is NOT a
// fixed sprite: every joint and face feature is projected from the 3D pose onto the card plane along
// the camera ray, so painted hands land where the 3D grip socket appears on screen, and the view
// (front / three-quarter / profile / rear) comes from the actor's yaw relative to the camera.
import * as THREE from 'three'
import type { Pose, Recipe, Rig } from '../../core/index.ts'
import { type ActorAdapter, type ApplyContext, defineAdapter } from '../../render/adapter.ts'
import { disposeDeep, radialShadow } from '../../render/util.ts'

const LINE = '#3b2316'
const P = Math.PI

export function createBeanVendor(recipe: Recipe, rig: Rig): ActorAdapter {
  const st = recipe.style as { apron?: string; shirt?: string; skin?: string; hat?: { kind?: string; color?: string; side?: string } | null; pants?: string }
  const d = rig.dims
  const CARD_W = 2.2, CARD_H = 2.1, PPM = 560 // meters, pixels per meter
  const CW = Math.round(CARD_W * PPM), CH = Math.round(CARD_H * PPM)
  const root = new THREE.Group(); root.name = 'beanVendor'
  const canvas = document.createElement('canvas'); canvas.width = CW; canvas.height = CH
  const g0 = canvas.getContext('2d')!
  let g = g0 // drawing target: the body card, or an arm layer card
  let wk = 1 // stroke width factor for layers nearer the camera
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4
  const geo = new THREE.PlaneGeometry(CARD_W, CARD_H); geo.translate(0, CARD_H / 2, 0)
  const card = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.04, side: THREE.DoubleSide, depthWrite: true }))
  card.renderOrder = 2; root.add(card)
  // Arm layers: when a hand reaches toward the camera, its forearm and hand are drawn on a second card placed
  // at the hand's depth, so scenery between the body and the hand (a table top) no longer hides it.
  const layers = (['L', 'R'] as const).map(() => {
    const c = document.createElement('canvas'); c.width = CW; c.height = CH
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.04, side: THREE.DoubleSide }))
    m.renderOrder = 3; m.visible = false; root.add(m)
    return { c, g: c.getContext('2d')!, t, m }
  })
  const shadowTex = radialShadow()
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.5), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })); blob.rotation.x = -P / 2; blob.renderOrder = 1; root.add(blob)
  const footShadows = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.22), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })); m.rotation.x = -P / 2; m.renderOrder = 1; root.add(m); return m })

  const skin = st.skin ?? '#e9b27c', shirt = st.shirt ?? '#2f8f83', apron = st.apron ?? '#f3ead2', pants = st.pants ?? '#3d3a52'
  const lw = 0.016 * PPM
  const landmarks: Record<string, THREE.Vector3> = {}
  let lastView = 'front'

  function apply(pose: Pose, ctx: ApplyContext) {
    const cam = ctx.camera.position
    const rootP = new THREE.Vector3(...(pose.root.p as [number, number, number]))
    const theta = Math.atan2(cam.x - rootP.x, cam.z - rootP.z)
    card.position.copy(rootP); card.rotation.set(0, theta, 0)
    const right = new THREE.Vector3(Math.cos(theta), 0, -Math.sin(theta)), n = new THREE.Vector3(Math.sin(theta), 0, Math.cos(theta))
    const W = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2])
    // Perspective projection of a world point onto the card plane along the camera ray.
    const originAt = (dz: number) => rootP.clone().addScaledVector(n, dz)
    const onPlaneAt = (p: THREE.Vector3, dz: number) => { const dir = p.clone().sub(cam); const den = dir.dot(n); const s = den !== 0 ? originAt(dz).sub(cam).dot(n) / den : 1; return cam.clone().addScaledVector(dir, s) }
    const pxAt = (p: THREE.Vector3, dz: number): [number, number] => { const q = onPlaneAt(p, dz).sub(originAt(dz)); return [CW / 2 + q.dot(right) * PPM, CH - q.y * PPM] }
    const onPlane = (p: THREE.Vector3) => onPlaneAt(p, 0)
    let px = (p: THREE.Vector3): [number, number] => pxAt(p, 0)
    const depth = (p: THREE.Vector3) => p.clone().sub(rootP).dot(n)
    const J = (id: string) => W(ctx.world[id].p)
    const S = (id: string) => W(ctx.sockets[id])
    const fwdOf = (q: readonly number[]) => new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion(q[0], q[1], q[2], q[3]))
    // View angle of the body relative to the camera: 0 front, ±π/2 profile, π rear.
    const bodyFwd = fwdOf(ctx.world.chest.q)
    const phi = Math.atan2(bodyFwd.dot(right), bodyFwd.dot(n))
    const c = Math.cos(phi)
    lastView = Math.abs(phi) < 0.6 ? 'front' : Math.abs(phi) < 1.2 ? 'three-quarter' : Math.abs(phi) < 1.95 ? 'profile' : Math.abs(phi) < 2.55 ? 'three-quarter-rear' : 'rear'

    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, CW, CH)
    g.lineJoin = 'round'; g.lineCap = 'round'
    const stroke = (pts: [number, number][], width: number, fill: string) => {
      g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      g.strokeStyle = LINE; g.lineWidth = (width + 2 * lw) * wk; g.stroke(); g.strokeStyle = fill; g.lineWidth = width * wk; g.stroke()
    }
    const ellipse = (x: number, y: number, rx: number, ry: number, rot: number, fill: string | null, w = lw) => { g.beginPath(); g.ellipse(x, y, Math.max(0.5, Math.abs(rx * wk)), Math.max(0.5, Math.abs(ry * wk)), rot, 0, 2 * P); w *= wk; if (fill) { g.fillStyle = fill; g.fill() } if (w) { g.strokeStyle = LINE; g.lineWidth = w; g.stroke() } }

    type Part = { z: number; draw: () => void }
    const parts: Part[] = []
    const layerJobs: (() => void)[] = []
    // Legs.
    for (const s of ['L', 'R'] as const) {
      if (!ctx.world[`hip.${s}`]) continue
      const H = J(`hip.${s}`), K = J(`knee.${s}`), A = J(`ankle.${s}`), toe = S(`toe.${s}`), heel = S(`heel.${s}`)
      parts.push({ z: (depth(H) + depth(K) + depth(A)) / 3 - 0.05, draw: () => {
        stroke([px(H), px(K), px(A)], 0.07 * PPM, pants)
        const [hx, hy] = px(heel), [tx, ty] = px(toe)
        const cx = (hx + tx) / 2, cy = (hy + ty) / 2 - 0.02 * PPM
        const len = Math.max(0.06 * PPM, Math.hypot(tx - hx, ty - hy) * 0.62)
        ellipse(cx, cy, len, 0.04 * PPM, Math.atan2(ty - hy, tx - hx), '#4a2c1c')
      } })
    }
    // Body (pear) with painted apron (front) or apron bow (back).
    const pel = J('pelvis'), nek = J('neck'), chest = J('chest')
    parts.push({ z: depth(chest) - 0.02, draw: () => {
      const [bx, by] = px(pel.clone().add(new THREE.Vector3(0, -0.1, 0))), [tx, ty] = px(nek)
      const Wf = 0.24, Df = 0.18
      const half = Math.sqrt((Wf * c) ** 2 + (Df * Math.sin(phi)) ** 2) * PPM
      const ax = tx - bx, ay = ty - by, L = Math.hypot(ax, ay), ux = ax / L, uy = ay / L, nx = -uy, ny = ux
      const prof = (s: number) => (s < 0.15 ? Math.sqrt(1 - ((0.15 - s) / 0.15) ** 2) * 0.95 : s < 0.45 ? 0.95 + 0.05 * Math.sin(((s - 0.15) / 0.3) * P / 2) : 1 - 0.4 * ((s - 0.45) / 0.55) ** 1.6)
      const left: [number, number][] = [], rightPts: [number, number][] = []
      for (let i = 0; i <= 24; i++) { const s = i / 24, r = prof(s) * half; const cx = bx + ax * s, cy = by + ay * s; left.push([cx + nx * r, cy + ny * r]); rightPts.push([cx - nx * r, cy - ny * r]) }
      const path = new Path2D(); [...left, ...rightPts.reverse()].forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y))); path.closePath()
      const grad = g.createLinearGradient(bx - half, by, bx + half, by); grad.addColorStop(0, shirt); grad.addColorStop(0.7, shirt); grad.addColorStop(1, '#1f6159')
      g.fillStyle = grad; g.fill(path)
      g.save(); g.clip(path)
      if (c > -0.05) { // apron panel on the front half
        const a = 0.15, u1 = (Df * Math.sin(phi) - a * c) * PPM, u2 = (Df * Math.sin(phi) + a * c) * PPM
        const ox = (bx + tx) / 2
        g.beginPath(); g.moveTo(ox + Math.min(u1, u2), ty + L * 0.35); g.lineTo(ox + Math.max(u1, u2), ty + L * 0.35); g.lineTo(ox + Math.max(u1, u2) * 1.15, by); g.lineTo(ox + Math.min(u1, u2) * 1.15, by); g.closePath()
        g.fillStyle = apron; g.fill(); g.strokeStyle = LINE; g.lineWidth = lw * 0.6; g.stroke()
        const pocketX = ox + Df * Math.sin(phi) * PPM, pocketY = by - L * 0.3
        g.strokeStyle = '#b9ab88'; g.lineWidth = lw * 0.5; g.strokeRect(pocketX - 0.06 * PPM * Math.abs(c), pocketY, 0.12 * PPM * Math.abs(c), 0.07 * PPM)
      } else { // apron strings tied at the back
        const ox = (bx + tx) / 2 - Df * Math.sin(phi) * PPM, oy = by - L * 0.38
        g.strokeStyle = apron; g.lineWidth = 0.02 * PPM
        g.beginPath(); g.moveTo(ox - half, oy); g.lineTo(ox + half, oy); g.stroke()
        ellipse(ox - 0.04 * PPM, oy + 0.01 * PPM, 0.04 * PPM, 0.022 * PPM, -0.5, apron, lw * 0.5); ellipse(ox + 0.04 * PPM, oy + 0.01 * PPM, 0.04 * PPM, 0.022 * PPM, 0.5, apron, lw * 0.5)
      }
      g.restore()
      g.lineWidth = lw * 1.2; g.strokeStyle = LINE; g.stroke(path)
    } })
    // Arms (upper sleeve + forearm skin + mitten hand). Depth-sorted against body and head.
    for (const s of ['L', 'R'] as const) {
      if (!ctx.world[`shoulder.${s}`]) continue
      const Sh = J(`shoulder.${s}`), E = J(`elbow.${s}`), Wr = J(`wrist.${s}`), G = S(`grip.${s}`)
      const z = (depth(Sh) + depth(E) + depth(Wr)) / 3 + 0.01
      const dz = depth(G)
      const layered = dz > 0.12
      const drawLower = () => {
        stroke([px(E), px(Wr)], 0.06 * PPM, skin)
        const [gx, gy] = px(G), [wx, wy] = px(Wr)
        const open = pose.face[`hand.${s}.open`] ?? 0.55, point = pose.face[`hand.${s}.point`] ?? 0
        const ang = Math.atan2(gy - wy, gx - wx)
        if (open > 0.6) for (let k = -1; k <= 1; k++) { const a = ang + k * 0.45; stroke([[gx, gy], [gx + Math.cos(a) * 0.055 * PPM * open, gy + Math.sin(a) * 0.055 * PPM * open]], 0.026 * PPM, skin) }
        if (point > 0.5) stroke([[gx, gy], [gx + Math.cos(ang) * 0.09 * PPM, gy + Math.sin(ang) * 0.09 * PPM]], 0.024 * PPM, skin)
        ellipse(gx, gy, 0.046 * PPM, 0.042 * PPM, ang, skin)
      }
      landmarks[`grip.${s}`] = layered ? onPlaneAt(G, dz) : onPlane(G)
      parts.push({ z, draw: () => { stroke([px(Sh), px(E)], 0.075 * PPM, shirt); if (!layered) drawLower() } })
      const L = layers[s === 'L' ? 0 : 1]
      L.m.visible = layered
      if (layered) layerJobs.push(() => {
        L.g.setTransform(1, 0, 0, 1, 0, 0); L.g.clearRect(0, 0, CW, CH); L.g.lineJoin = 'round'; L.g.lineCap = 'round'
        const keepG = g, keepPx = px, keepWk = wk
        g = L.g; px = p => pxAt(p, dz)
        wk = originAt(dz).sub(cam).dot(n) / rootP.clone().sub(cam).dot(n) // keep on-screen thickness equal to the body card
        drawLower()
        g = keepG; px = keepPx; wk = keepWk
        L.m.position.copy(originAt(dz)); L.m.position.y = rootP.y; L.m.rotation.set(0, theta, 0); L.t.needsUpdate = true
      })
    }
    // Head with features placed on a sphere, so profile and rear views come from the pose.
    const headQ = new THREE.Quaternion(...(ctx.world.head.q as [number, number, number, number]))
    const hc = S('head.center'), R = d.headRadius
    parts.push({ z: depth(hc), draw: () => {
      const [cx, cy] = px(hc)
      const r = R * PPM * (px(hc.clone().add(right.clone().multiplyScalar(R)))[0] - cx) / (R * PPM)
      const feat = (az: number, el: number, out = 1) => { const L = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).applyQuaternion(headQ); const vis = L.dot(cam.clone().sub(hc).normalize()); const p = px(hc.clone().addScaledVector(L, R * out)); return { x: p[0], y: p[1], vis, squash: Math.max(0.15, vis) } }
      // Ears behind the head when facing away from the camera.
      for (const s of [-1, 1]) { const e = feat(s * P / 2, -0.05, 0.98); if (e.vis < 0.2) ellipse(e.x, e.y, 0.04 * PPM, 0.055 * PPM, 0, skin) }
      const hg = g.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r * 1.2); hg.addColorStop(0, skin); hg.addColorStop(0.65, skin); hg.addColorStop(1, '#c98a55')
      g.beginPath(); g.arc(cx, cy, r, 0, 2 * P); g.fillStyle = hg; g.fill(); g.lineWidth = lw * 1.3; g.strokeStyle = LINE; g.stroke()
      for (const s of [-1, 1]) { const e = feat(s * P / 2, -0.05, 0.98); if (e.vis >= 0.2) ellipse(e.x, e.y, 0.03 * PPM * (1 - e.vis * 0.5), 0.05 * PPM, 0, skin) }
      const f = pose.face
      const smile = f.smile ?? 0, open = f['mouth.open'] ?? 0, ang = f.browAngle ?? 0, sq = f.squint ?? 0
      // Eyes, brows, cheeks.
      for (const s of [-1, 1]) { // s=+1 actor's left
        const eye = feat(s * 0.36 + 0.3 * (f['eye.x'] ?? 0) * 0, 0.08)
        if (eye.vis <= 0.05) continue
        const lid = s > 0 ? f['lid.L'] : f['lid.R'], raise = s > 0 ? f['brow.L'] : f['brow.R']
        const ew = 0.045 * PPM * eye.squash, eh = 0.06 * PPM * (1 - lid) * (1 - 0.3 * Math.max(0, ang))
        if ((f.cheek ?? 0) > 0.05) { const ch = feat(s * 0.62, -0.25); if (ch.vis > 0.1) ellipse(ch.x, ch.y, 0.05 * PPM * ch.squash, 0.024 * PPM, 0, `rgba(240,110,80,${0.35 + 0.5 * (f.cheek ?? 0)})`, 0) }
        if (sq > 0.45 || eh < 0.012 * PPM) {
          g.beginPath(); g.moveTo(eye.x - ew, eye.y + 0.01 * PPM); g.quadraticCurveTo(eye.x, eye.y - 0.045 * PPM * (sq > 0.45 ? 1 : 0.1), eye.x + ew, eye.y + 0.01 * PPM); g.lineWidth = lw * 1.1; g.strokeStyle = LINE; g.stroke()
        } else {
          const k = f.pupil ?? 1
          ellipse(eye.x, eye.y, ew, eh, 0, '#fffaf0', lw * 0.8)
          const pxo = 0.022 * PPM * (f['eye.x'] ?? 0) * s * s * eye.squash, pyo = -0.02 * PPM * (f['eye.y'] ?? 0)
          ellipse(eye.x + pxo * (s > 0 ? 1 : 1), eye.y + pyo, ew * 0.62 * k, Math.min(eh * 0.8, 0.045 * PPM * k), 0, '#24130c', 0)
          ellipse(eye.x + pxo - ew * 0.2, eye.y + pyo - eh * 0.25, ew * 0.18, ew * 0.2, 0, '#ffffff', 0)
        }
        const br = feat(s * 0.36, 0.42 + 0.12 * raise - 0.08 * Math.max(0, ang))
        const tilt = -s * (0.5 * ang + 0.12 * Math.max(0, raise))
        g.save(); g.translate(br.x, br.y); g.rotate(tilt); g.scale(br.squash, 1)
        g.beginPath(); g.moveTo(-0.055 * PPM, 0.008 * PPM); g.quadraticCurveTo(0, -0.025 * PPM, 0.055 * PPM, 0.008 * PPM); g.lineWidth = 0.022 * PPM; g.strokeStyle = LINE; g.stroke(); g.restore()
        if ((f.tear ?? 0) > 0.3) ellipse(eye.x + s * 0.02 * PPM, eye.y + 0.08 * PPM, 0.014 * PPM, 0.025 * PPM, 0, '#6ac3ea', lw * 0.4)
      }
      const nose = feat(0, -0.12, 1.02)
      if (nose.vis > 0.05) { g.beginPath(); g.arc(nose.x, nose.y, 0.022 * PPM, 0.2 * P, 0.8 * P); g.lineWidth = lw * 0.8; g.strokeStyle = LINE; g.stroke() }
      const m = feat(0, -0.38)
      if (m.vis > 0.08) {
        const mw = (0.075 + 0.03 * Math.max(0, smile) - 0.03 * open * (1 - Math.max(0, smile))) * PPM * m.squash
        if (open > 0.1) {
          const mh = (0.02 + 0.09 * open) * PPM
          g.beginPath(); g.moveTo(m.x - mw, m.y - mh * 0.15); g.quadraticCurveTo(m.x, m.y - mh * 0.15 - 0.02 * PPM * smile, m.x + mw, m.y - mh * 0.15)
          g.quadraticCurveTo(m.x + mw * 0.9, m.y + mh, m.x, m.y + mh); g.quadraticCurveTo(m.x - mw * 0.9, m.y + mh, m.x - mw, m.y - mh * 0.15); g.closePath()
          g.fillStyle = '#5a1e17'; g.fill(); g.lineWidth = lw; g.strokeStyle = LINE; g.stroke()
          if (smile > 0.3) { g.save(); g.clip(); g.fillStyle = '#fffdf3'; g.fillRect(m.x - mw, m.y - mh * 0.3, 2 * mw, mh * 0.35); g.restore() }
        } else {
          g.beginPath(); g.moveTo(m.x - mw, m.y); g.quadraticCurveTo(m.x, m.y + 0.07 * PPM * smile, m.x + mw, m.y); g.lineWidth = lw * 1.1; g.strokeStyle = LINE; g.stroke()
        }
      }
      // Kopiah (or an authored asymmetric hat), drawn on the crown so the brows stay visible.
      const hat = st.hat
      if (hat) {
        const top = feat(0, P / 2, 1)
        const side = hat.side === 'left' ? 1 : hat.side === 'right' ? -1 : 0
        const tilt = side ? -side * 0.3 * Math.cos(phi) : 0
        g.save(); g.translate(top.x, top.y + 0.04 * PPM); g.rotate(tilt)
        g.beginPath(); g.moveTo(-r * 0.78, 0.03 * PPM); g.lineTo(-r * 0.7, -0.11 * PPM); g.quadraticCurveTo(0, -0.15 * PPM, r * 0.7, -0.11 * PPM); g.lineTo(r * 0.78, 0.03 * PPM); g.quadraticCurveTo(0, 0.06 * PPM, -r * 0.78, 0.03 * PPM)
        g.fillStyle = hat.color ?? '#2b2730'; g.fill(); g.lineWidth = lw; g.strokeStyle = LINE; g.stroke(); g.restore()
      }
    } })
    parts.sort((a, b) => a.z - b.z)
    for (const p of parts) p.draw()
    tex.needsUpdate = true
    for (const job of layerJobs) job()
    for (const [i, s] of (['L', 'R'] as const).entries()) { const so = S(`sole.${s}`); landmarks[`sole.${s}`] = onPlane(so); footShadows[i].position.set(so.x, 0.002, so.z); (footShadows[i].material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - so.y * 6) }
    blob.position.set(rootP.x, 0.001, rootP.z)
    landmarks['head.top'] = onPlane(S('head.top'))
  }
  return {
    id: 'mosio.beanVendor.card@1', object: root, apply,
    landmarks: () => ({ ...landmarks, [`view:${lastView}`]: new THREE.Vector3() }),
    dispose: () => { disposeDeep(root); root.removeFromParent() },
  }
}

/** Pass to mount()/boot(): `{ adapters: [beanVendorAdapter] }`. */
export const beanVendorAdapter = defineAdapter('mosio.beanVendor@1', (r, rig) => createBeanVendor(r, rig))
