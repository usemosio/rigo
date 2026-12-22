// Drawn 2D card renderer (Three.js) for figures with `look.render: 'card'`.
//
// The character is the same rig and the same performance as the 3D figure; only the drawing changes. Every frame,
// just before the card is drawn, the skeleton is projected onto an upright plane that faces the camera and painted
// on a canvas as flat ink-line cartoon art: a soft superellipse head with tapered ink, a bean torso, thin ink-stroke
// (or coloured) limbs, dot hands, a face whose features turn with the head, hair, headwear and simple accessories.
// The card stands at the character's hips, so the host's 3D world, props and lights stay in charge of depth.
//
// Without a canvas (plain Node) the card stays blank; evaluation never depends on it.
import * as THREE from 'three'
import type { Pose, Recipe, Rig } from '../core/index.ts'
import type { FigureSpec, PartSpec } from '../author/figure.ts'
import { FIGURE_RENDERER } from '../author/character.ts'
import type { ActorAdapter, ApplyContext } from '../render/adapter.ts'
import { disposeDeep } from '../model/index.ts'
import { radialShadow } from '../render/util.ts'
import { drawSticktoon, sticktoonCostume } from './sticktoon.ts'

type V = THREE.Vector3
type Pt = { x: number; y: number }
type Ctx2 = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const W = (a: readonly number[]) => v3(a[0], a[1], a[2])
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

function makeCanvas(w: number, h: number): { el: HTMLCanvasElement | OffscreenCanvas; g: Ctx2 } | null {
  if (typeof document !== 'undefined') { const el = document.createElement('canvas'); el.width = w; el.height = h; return { el, g: el.getContext('2d')! } }
  if (typeof OffscreenCanvas !== 'undefined') { const el = new OffscreenCanvas(w, h); return { el, g: el.getContext('2d')! } }
  return null
}

/** Darken (k < 0) or lighten (k > 0) a #rgb / #rrggbb colour. */
function shade(c: string, k: number): string {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})/i.exec(c); if (!m) return c
  let h = m[1]; if (h.length === 3) h = [...h].map(x => x + x).join('')
  const n = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)).map(x => Math.round(k < 0 ? x * (1 + k) : x + (255 - x) * k))
  return `#${n.map(x => clamp(x, 0, 255).toString(16).padStart(2, '0')).join('')}`
}

const param = (parts: readonly PartSpec[], kind: string) => parts.find(p => p.kind === kind)
const str = (x: unknown, d: string) => (typeof x === 'string' ? x : d)

/** Card resolution buckets (long side, pixels). */
const BUCKETS = [384, 640, 1024, 1536, 2048] as const

export function createCard(recipe: Recipe, rig: Rig): ActorAdapter {
  const fig = recipe.style.figure as FigureSpec
  const d = rig.dims
  const H = d.height ?? 1.6
  const F = fig.face
  const parts = fig.parts
  const ink = fig.stroke?.color ?? fig.outline?.color ?? '#1d1a22'
  // Line weight in metres: thin enough for a 3.5-head figure, never hair-thin.
  const lw = Math.max(0.006, (fig.outline?.width ?? 0.012) * 0.9)
  const strokeW = Math.max(lw, fig.stroke?.width ?? lw * 1.2)
  const skin = fig.skin.color
  const topC = fig.materials.top?.color ?? '#3d7ea6', botC = fig.materials.bottom?.color ?? '#33384a'
  const r = fig.head.radius, [hsx, hsy] = fig.head.scale
  const headRx = r * hsx, headRy = r * hsy
  const tr = fig.torso.radius
  const stickArms = fig.arms.style === 'stroke', stickLegs = fig.legs.limb === 'stroke'
  const strokeTorso = fig.torso.shape === 'stroke'
  const armR = fig.arms.radius, legR = fig.legs.radius

  const root = new THREE.Group(); root.name = `card:${recipe.actor}`
  // Card area in metres, around the hips: wide enough for raised and reaching arms, tall enough for hats and hops.
  const classic = fig.card?.style === 'classic'
  const costume = classic ? sticktoonCostume(parts, fig) : {}
  const cardW = H * 1.5, cardH = H * (classic ? 1.75 : 1.62), below = H * 0.06
  const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0)
  const mat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.02, side: THREE.DoubleSide, toneMapped: false })
  const card = new THREE.Mesh(geo, mat); card.name = 'rigo:card'; card.frustumCulled = false
  card.scale.set(cardW, cardH, 1)
  root.add(card)

  const shadowTex = typeof document !== 'undefined' ? radialShadow() : null
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(tr * 5, tr * 3.6), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, visible: !!shadowTex }))
  shadow.rotation.x = -Math.PI / 2; shadow.renderOrder = 1; shadow.name = 'rigo:blob-shadow'; root.add(shadow)

  let canvas: ReturnType<typeof makeCanvas> = null, tex: THREE.CanvasTexture | null = null, bucket = 0
  let pose: Pose | null = null, world: ApplyContext['world'] | null = null, sockets: ApplyContext['sockets'] | null = null, t = 0
  let drawnKey = ''
  const landmarks: Record<string, THREE.Vector3> = {}

  // Pixel art: a fixed low-resolution canvas (one canvas pixel per `pixel` metres), magnified without smoothing.
  const pixel = classic ? Number((costume as { figure?: { pixel?: number } }).figure?.pixel ?? 0) : 0
  function ensureCanvas(px: number) {
    const want = pixel > 0 ? Math.round(cardH / pixel) : BUCKETS.find(b => b >= px) ?? BUCKETS[BUCKETS.length - 1]
    if (canvas && want === bucket) return
    const h = want, w = Math.round(want * cardW / cardH)
    const c = makeCanvas(w, h); if (!c) return
    canvas = c; bucket = want
    tex?.dispose()
    tex = new THREE.CanvasTexture(c.el as HTMLCanvasElement); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4
    if (pixel > 0) { tex.generateMipmaps = false; tex.minFilter = THREE.NearestFilter; tex.magFilter = THREE.NearestFilter }
    else { tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter }
    mat.map = tex; mat.needsUpdate = true; drawnKey = ''
  }

  const camPos = v3(), camDir = v3(), tmp = v3()
  card.onBeforeRender = (renderer, _scene, camera) => {
    if (!pose || !world) return
    root.updateWorldMatrix(true, false)
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert()
    camera.getWorldPosition(camPos).applyMatrix4(inv)
    const pel = W(world.pelvis.p)
    // View direction (camera → hips), horizontal; an orthographic camera looks along its own axis.
    if ((camera as THREE.OrthographicCamera).isOrthographicCamera) { camera.getWorldDirection(camDir); camDir.transformDirection(inv) }
    else camDir.copy(pel).sub(camPos)
    camDir.y = 0; if (camDir.lengthSq() < 1e-8) camDir.set(0, 0, -1); camDir.normalize()
    const right = v3(-camDir.z, 0, camDir.x) // screen right on the card
    const base = pel.y - d.pelvisHeight - below
    // The card stands where the body is nearest the camera (hips, knees or feet), so a seat or a box behind the
    // legs never covers them (sitting moves the hips back over the seat while the knees stay in front).
    let near = 0
    for (const k of ['knee.L', 'knee.R', 'ankle.L', 'ankle.R', 'chest']) { const j = world[k]; if (j) near = Math.min(near, (j.p[0] - pel.x) * camDir.x + (j.p[2] - pel.z) * camDir.z) }
    const origin = pel.clone().addScaledVector(camDir, near - 0.02)
    card.position.set(origin.x, base, origin.z)
    card.quaternion.setFromAxisAngle(v3(0, 1, 0), Math.atan2(-camDir.x, -camDir.z))
    card.updateMatrix(); card.matrixWorld.multiplyMatrices(root.matrixWorld, card.matrix)
    card.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, card.matrixWorld)
    card.normalMatrix.getNormalMatrix(card.modelViewMatrix)
    // Pixels per metre on screen at the card, to pick a sharp but cheap canvas size.
    const buf = renderer.getDrawingBufferSize(tmp as unknown as THREE.Vector2) as unknown as { x: number; y: number }
    let ppm: number
    const persp = camera as THREE.PerspectiveCamera, ortho = camera as THREE.OrthographicCamera
    if (persp.isPerspectiveCamera) { const dist = Math.max(0.2, camPos.distanceTo(pel)); ppm = buf.y / (2 * Math.tan((persp.fov * Math.PI) / 360) * dist / persp.zoom) }
    else ppm = root.matrixWorld.getMaxScaleOnAxis() * buf.y * ortho.zoom / Math.max(1e-3, ortho.top - ortho.bottom)
    ensureCanvas(ppm * cardH * 1.1)
    if (!canvas || !tex) return
    const key = `${t}|${camDir.x.toFixed(4)},${camDir.z.toFixed(4)}|${bucket}`
    if (key === drawnKey) return
    drawnKey = key
    if (classic) drawClassic(canvas.g, canvas.el.width, canvas.el.height, origin, base, right, camDir, (camera as THREE.OrthographicCamera).isOrthographicCamera ? null : camPos.clone())
    else draw(canvas.g, canvas.el.width, canvas.el.height, origin, base, right, camDir)
    if (pixel > 0) {
      // Hard pixel edges: every pixel is either fully drawn or empty.
      const id = canvas.g.getImageData(0, 0, canvas.el.width, canvas.el.height), a = id.data
      for (let i = 3; i < a.length; i += 4) a[i] = a[i] > 110 ? 255 : 0
      canvas.g.putImageData(id, 0, 0)
    }
    tex.needsUpdate = true
  }

  // ------------------------------------------------------------ drawing
  // Sticktoon Classic: points are carried along the camera ray onto the card plane, so a painted hand lands exactly
  // where the 3D grip (and the prop in it) appears on screen; nearer parts are drawn a little larger.
  function drawClassic(g: Ctx2, cw: number, ch: number, pel: V, base: number, right: V, view: V, cam: V | null) {
    const s = ch / cardH
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cw, ch)
    const k = (p: V) => { if (!cam) return 1; const den = p.clone().sub(cam).dot(view); return den > 1e-3 ? pel.clone().sub(cam).dot(view) / den : 1 }
    const onPlane = (p: V) => (cam ? cam.clone().addScaledVector(p.clone().sub(cam), k(p)) : p.clone().addScaledVector(view, -p.clone().sub(pel).dot(view)))
    const P = (p: V): Pt => { const q = onPlane(p); return { x: (q.clone().sub(pel).dot(right) + cardW / 2) * s, y: (cardH - (q.y - base)) * s } }
    if (pixel > 0) (g as CanvasRenderingContext2D).imageSmoothingEnabled = false
    drawSticktoon({ g, fig, costume, t, world: world!, face: pose!.face, dims: { pelvisHeight: d.pelvisHeight, ankleHeight: d.ankleHeight, gripDistance: d.gripDistance, footLength: d.footLength, headCenter: d.headCenter, height: H }, P, scale: p => s * k(p), depth: p => p.clone().sub(pel).dot(view), right, view })
  }
  function draw(g: Ctx2, cw: number, ch: number, pel: V, base: number, right: V, view: V) {
    const w = world!, f = pose!.face
    const s = ch / cardH // px per metre
    const P = (p: V): Pt => ({ x: (p.clone().sub(pel).dot(right) + cardW / 2) * s, y: (cardH - (p.y - base)) * s })
    const depth = (p: V) => p.clone().sub(pel).dot(view)
    const J = (k: string) => W(w[k].p)
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cw, ch)
    g.lineCap = 'round'; g.lineJoin = 'round'
    const LW = lw * s, SW = strokeW * s

    const chestQ = new THREE.Quaternion(...(w.chest.q as [number, number, number, number]))
    const bodyFwd = v3(0, 0, 1).applyQuaternion(chestQ); bodyFwd.y = 0; bodyFwd.normalize()
    const side = bodyFwd.dot(right) // +1 faces screen right
    const front = -bodyFwd.dot(view) // +1 faces the camera

    // ---- torso geometry (2D)
    const neckBase = J('chest').lerp(J('neck'), 0.8)
    const hip = J('pelvis')
    const tw = (k: number) => tr * k * Math.sqrt(front * front + side * side * (fig.torso.depth ?? 0.88) ** 2 + 1e-4) / Math.max(1e-3, Math.sqrt(front * front + side * side))
    const prof: readonly (readonly [number, number])[] = fig.torso.profile ?? ({
      pear: [[0, 1.12], [0.3, 1.16], [0.65, 0.95], [1, 0.66]], barrel: [[0, 0.95], [0.35, 1.08], [0.7, 1.04], [1, 0.72]],
      column: [[0, 0.92], [0.5, 0.94], [1, 0.8]], box: [[0, 1], [0.5, 1], [1, 1]],
    } as Record<string, [number, number][]>)[fig.torso.shape] ?? [[0, 0.98], [0.32, 1.04], [0.7, 0.92], [1, 0.62]]
    const kAt = (u: number) => { for (let i = 1; i < prof.length; i++) if (u <= prof[i][0]) { const a = prof[i - 1], b = prof[i]; return lerp(a[1], b[1], (u - a[0]) / Math.max(1e-6, b[0] - a[0])) } return prof[prof.length - 1][1] }
    const A2 = P(hip), B2 = P(neckBase)
    const ax = { x: B2.x - A2.x, y: B2.y - A2.y }, alen = Math.hypot(ax.x, ax.y) || 1
    const ux = ax.x / alen, uy = ax.y / alen, nx = -uy, ny = ux
    const torsoPath = (): Path2D => {
      const p = new Path2D(), N = 18, L: Pt[] = [], R: Pt[] = []
      const bottomCap = tr * 0.55 * s
      for (let i = 0; i <= N; i++) {
        const u = i / N, k = kAt(u) * tw(1) * s
        const c = { x: A2.x + ax.x * u, y: A2.y + ax.y * u }
        L.push({ x: c.x - nx * k, y: c.y - ny * k }); R.push({ x: c.x + nx * k, y: c.y + ny * k })
      }
      // Rounded bottom below the hips and a rounded shoulder line.
      const bot = { x: A2.x - ux * bottomCap, y: A2.y - uy * bottomCap }
      p.moveTo(L[0].x, L[0].y)
      for (let i = 1; i <= N; i++) p.lineTo(L[i].x, L[i].y)
      // Rounded shoulders up to a dome under the head.
      const kt = kAt(1) * tw(1) * s, lift = tr * 0.42 * s
      const top = { x: B2.x + ux * lift, y: B2.y + uy * lift }
      p.bezierCurveTo(L[N].x + ux * lift * 0.75, L[N].y + uy * lift * 0.75, top.x - nx * kt * 0.6, top.y - ny * kt * 0.6, top.x, top.y)
      p.bezierCurveTo(top.x + nx * kt * 0.6, top.y + ny * kt * 0.6, R[N].x + ux * lift * 0.75, R[N].y + uy * lift * 0.75, R[N].x, R[N].y)
      for (let i = N - 1; i >= 0; i--) p.lineTo(R[i].x, R[i].y)
      p.bezierCurveTo(R[0].x - ux * bottomCap, R[0].y - uy * bottomCap, bot.x + nx * tr * 0.6 * s, bot.y + ny * tr * 0.6 * s, bot.x, bot.y)
      p.bezierCurveTo(bot.x - nx * tr * 0.6 * s, bot.y - ny * tr * 0.6 * s, L[0].x - ux * bottomCap, L[0].y - uy * bottomCap, L[0].x, L[0].y)
      p.closePath()
      return p
    }

    // Ink fill with a heavier lower-right edge (the drawn-by-hand weight), then the colour, then a thin top line.
    const inked = (path: Path2D, fill: string, weight = 1) => {
      g.save(); g.translate(LW * 0.45 * weight, LW * 0.6 * weight); g.fillStyle = ink; g.fill(path); g.lineWidth = LW * 1.4 * weight; g.strokeStyle = ink; g.stroke(path); g.restore()
      g.lineWidth = LW * weight; g.strokeStyle = ink; g.stroke(path)
      g.fillStyle = fill; g.fill(path)
    }
    const polyline = (pts: Pt[], width: number, color: string) => {
      g.beginPath(); g.moveTo(pts[0].x, pts[0].y); for (const q of pts.slice(1)) g.lineTo(q.x, q.y)
      g.lineWidth = width; g.strokeStyle = color; g.stroke()
    }
    const dot = (p: Pt, rad: number, color: string, outline = 0) => { g.beginPath(); g.arc(p.x, p.y, rad, 0, Math.PI * 2); if (outline) { g.lineWidth = outline; g.strokeStyle = ink; g.stroke() } g.fillStyle = color; g.fill() }

    // ---- limbs
    type Item = { z: number; draw: () => void }
    const items: Item[] = []
    const shoe = fig.legs.shoe
    for (const sd of ['L', 'R'] as const) {
      const hj = stickLegs && strokeTorso ? hip : J(`hip.${sd}`), K = J(`knee.${sd}`), A = J(`ankle.${sd}`)
      const z = (depth(hj) + depth(K) + depth(A)) / 3
      items.push({ z: z + 10, draw: () => {
        const pts = [P(hj), P(K), P(A)]
        if (stickLegs) polyline(pts, SW, ink)
        else { polyline(pts, (legR * 2 + lw * 2) * s, ink); polyline(pts, legR * 2 * s, fig.legs.style === 'none' ? skin : botC) }
        // Foot: a small bean pointing where the body faces (seen from the front it points down and out).
        const ankQ = new THREE.Quaternion(...(w[`ankle.${sd}`].q as [number, number, number, number]))
        const toe = v3(0, 0, 1).applyQuaternion(ankQ); toe.y = 0; if (toe.lengthSq() < 1e-6) toe.copy(bodyFwd); toe.normalize()
        const sole = A.clone(); sole.y = Math.max(base + below, A.y - d.ankleHeight * 0.6)
        const tip = sole.clone().addScaledVector(toe, d.footLength * 0.7)
        const p0 = P(sole), p1 = P(tip), fl = Math.hypot(p1.x - p0.x, p1.y - p0.y)
        const len = Math.max(fl, d.footLength * 0.32 * s), ang = fl > 1e-3 ? Math.atan2(p1.y - p0.y, p1.x - p0.x) : Math.PI / 2 + (sd === 'L' ? 0.5 : -0.5) * Math.sign(right.x || 1)
        const fh = Math.max(d.footLength * 0.22, legR * 1.2) * s
        g.save(); g.translate(p0.x, p0.y); g.rotate(ang)
        const fp = new Path2D(); fp.ellipse(len * 0.45, -fh * 0.2, len * 0.62, fh * 0.55, 0, 0, Math.PI * 2)
        inked(fp, shoe ? shoe.color : skin, 0.8)
        g.restore()
      } })
    }
    const handR = (stickArms ? Math.max(SW * 1.25, 0.022 * H * s) : Math.max(armR * 1.25, fig.arms.handSize * 0.42) * s)
    for (const sd of ['L', 'R'] as const) {
      const Sh = stickArms && strokeTorso ? neckBase.clone() : J(`shoulder.${sd}`), E = J(`elbow.${sd}`), Wr = J(`wrist.${sd}`)
      const dir = Wr.clone().sub(E); const hand = Wr.clone().addScaledVector(dir.normalize(), d.gripDistance * 0.7)
      const z = (depth(Sh) + depth(E) + depth(Wr) + depth(hand)) / 4 - tr * 0.35
      items.push({ z, draw: () => {
        const pts = [P(Sh), P(E), P(Wr)]
        if (!strokeTorso) {
          // The arm leaves the torso just inside its edge, a little below the shoulder dome.
          const p0 = pts[0], lat = (p0.x - A2.x) * nx + (p0.y - A2.y) * ny, al = (p0.x - A2.x) * ux + (p0.y - A2.y) * uy
          const edge = kAt(0.85) * tw(1) * s * (stickArms ? 0.82 : 0.6), lim = clamp(lat, -edge, edge), along = Math.min(al, alen * 0.9)
          pts[0] = { x: A2.x + nx * lim + ux * along, y: A2.y + ny * lim + uy * along }
        }
        if (stickArms) polyline(pts, SW, ink)
        else {
          polyline(pts, (armR * 2 + lw * 2) * s, ink)
          const sl = fig.arms.sleeve
          polyline(pts, armR * 2 * s, skin)
          if (sl === 'long') polyline(pts, armR * 2 * s, topC)
          else if (sl === 'short') polyline([pts[0], { x: lerp(pts[0].x, pts[1].x, 0.6), y: lerp(pts[0].y, pts[1].y, 0.6) }], armR * 2 * s, topC)
        }
        if (fig.arms.hand !== 'none') { if (stickArms) dot(P(hand), handR, ink); else dot(P(hand), handR, skin, LW) }
      } })
    }

    // ---- torso item
    const apron = param(parts, 'apron')
    items.push({ z: depth(J('chest')), draw: () => {
      if (strokeTorso) { polyline([P(hip), P(J('chest')), P(neckBase)], SW, ink); return }
      const path = torsoPath()
      inked(path, topC)
      // Trousers: the lower part of the bean in the bottom colour.
      if (fig.legs.style !== 'none' && fig.legs.style !== 'robot') {
        g.save(); g.clip(path)
        const wy = 0.16, c = { x: A2.x + ax.x * wy, y: A2.y + ax.y * wy }
        g.beginPath(); g.moveTo(c.x - nx * 999, c.y - ny * 999); g.lineTo(c.x + nx * 999, c.y + ny * 999)
        g.lineTo(c.x + nx * 999 - ux * 999, c.y + ny * 999 - uy * 999); g.lineTo(c.x - nx * 999 - ux * 999, c.y - ny * 999 - uy * 999); g.closePath()
        g.fillStyle = fig.legs.style === 'skirt' || fig.legs.style === 'long-skirt' || fig.legs.style === 'sarong' ? botC : botC; g.fill()
        g.beginPath(); g.moveTo(c.x - nx * 999, c.y - ny * 999); g.lineTo(c.x + nx * 999, c.y + ny * 999); g.lineWidth = LW * 0.7; g.strokeStyle = ink; g.stroke()
        g.restore()
      }
      if (apron && front > 0.25) {
        g.save(); g.clip(path)
        const ap = new Path2D(), k = tw(0.62) * s * (0.45 + 0.55 * front)
        const a0 = { x: A2.x - ux * tr * 0.6 * s, y: A2.y - uy * tr * 0.6 * s }, a1 = { x: A2.x + ax.x * 0.72, y: A2.y + ax.y * 0.72 }
        const off = side * tw(0.4) * s * (1 - front)
        ap.moveTo(a1.x - nx * k * 0.7 + nx * off, a1.y - ny * k * 0.7 + ny * off); ap.lineTo(a1.x + nx * k * 0.7 + nx * off, a1.y + ny * k * 0.7 + ny * off)
        ap.lineTo(a0.x + nx * k + nx * off, a0.y + ny * k + ny * off); ap.lineTo(a0.x - nx * k + nx * off, a0.y - ny * k + ny * off); ap.closePath()
        g.fillStyle = str(apron.params?.color, '#f2efe6'); g.fill(ap); g.lineWidth = LW * 0.8; g.strokeStyle = ink; g.stroke(ap)
        g.restore()
      }
      if (fig.torso.buttons && front > 0.3) {
        for (let i = 0; i < Math.min(6, fig.torso.buttons.count); i++) { const u = 0.3 + 0.6 * (i + 0.5) / fig.torso.buttons.count; dot({ x: A2.x + ax.x * u + nx * side * tw(0.6) * s, y: A2.y + ax.y * u + ny * side * tw(0.6) * s }, LW * 0.9, fig.torso.buttons.color) }
      }
    } })

    // ---- head item
    const headQ = new THREE.Quaternion(...(w.head.q as [number, number, number, number]))
    const hc = J('head').add(v3(0, d.headCenter, 0).applyQuaternion(headQ))
    items.push({ z: depth(hc) - 5, draw: () => drawHead(g, P, hc, headQ, right, view, f, s, LW, depth) })

    items.sort((a, b) => b.z - a.z)
    for (const it of items) it.draw()
    void cw
  }

  // ------------------------------------------------------------ head and face
  const hairP = param(parts, 'hair'), hat = parts.find(p => ['hijab', 'cap', 'beret', 'kopiah', 'helmet', 'bandana'].includes(p.kind))
  const moust = param(parts, 'moustache'), beard = param(parts, 'beard'), glasses = param(parts, 'glasses')
  const hairC = str(hairP?.params?.color, '#2b1d16'), hairStyle = str(hairP?.params?.style, 'none')

  function drawHead(g: Ctx2, P: (p: V) => Pt, hc: V, q: THREE.Quaternion, right: V, view: V, f: Readonly<Record<string, number>>, s: number, LW: number, depth: (p: V) => number) {
    const fwd = v3(0, 0, 1).applyQuaternion(q), up = v3(0, 1, 0).applyQuaternion(q)
    const turn = fwd.dot(right) // + turned to screen right
    const facing = -fwd.dot(view) // + towards camera
    const C = P(hc)
    const upU = up.dot(right), upV = up.y
    const roll = Math.atan2(upU, Math.max(0.2, upV))
    const ax = headRx * s, ay = headRy * s
    // Superellipse head: slightly pointed crown, fuller jaw narrowing to the chin, bulge on the side it faces.
    const asym = 0.1 * clamp(turn * 1.6, -1, 1)
    const headPath = (k = 1, dy = 0): Path2D => {
      const p = new Path2D(), N = 64
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a)
        const n = sn < 0 ? 1.75 : 2.25
        let X = Math.sign(c) * Math.abs(c) ** (2 / n), Y = Math.sign(sn) * Math.abs(sn) ** (2 / n)
        X *= (1 - 0.12 * Math.max(0, Y)) * (1 + asym * Math.sign(X) * (0.4 + 0.6 * Math.max(0, Y)))
        const x = X * ax * k, y = Y * ay * k + dy
        i ? p.lineTo(x, y) : p.moveTo(x, y)
      }
      p.closePath(); return p
    }
    g.save(); g.translate(C.x, C.y); g.rotate(roll)
    const inkFill = (path: Path2D, fill: string, weight = 1) => {
      g.save(); g.translate(LW * 0.5 * weight, LW * 0.7 * weight); g.fillStyle = ink; g.fill(path); g.lineWidth = LW * 1.5 * weight; g.strokeStyle = ink; g.stroke(path); g.restore()
      g.lineWidth = LW * weight; g.strokeStyle = ink; g.stroke(path); g.fillStyle = fill; g.fill(path)
    }
    // Feature position on the head: u,v on the face (−1…1) through the head's real rotation, projected; null when hidden.
    // Cartoon turn: a feature at angle θ on the face moves to θ + 0.75·yaw (so a profile keeps the eye inside the head),
    // is hidden once θ + yaw passes the silhouette, and narrows as it turns away.
    const yaw = Math.atan2(turn, facing), pitch = Math.asin(clamp(fwd.y, -0.9, 0.9))
    const feat = (u: number, v: number): { x: number; y: number; vis: number } => {
      const th = Math.asin(clamp(u, -0.95, 0.95)), a = th + 0.75 * yaw
      return { x: ax * 0.92 * Math.sin(clamp(a, -1.3, 1.3)), y: -v * ay * Math.cos(pitch) - Math.sin(pitch) * ay * 0.55, vis: Math.cos(th + yaw) * Math.cos(pitch * 0.5) }
    }
    void depth
    const dot = (p: Pt, rad: number, color: string) => { g.beginPath(); g.arc(p.x, p.y, rad, 0, Math.PI * 2); g.fillStyle = color; g.fill() }
    const backTurned = Math.abs(Math.atan2(turn, facing)) > 1.95 // past ~112°: the back of the head
    // Hair and headwear behind the head.
    const hijab = hat?.kind === 'hijab'
    if (hijab) {
      const hp = new Path2D(); hp.ellipse(0, ay * 0.12, ax * 1.18, ay * 1.22, 0, 0, Math.PI * 2)
      hp.moveTo(-ax * 1.15, ay * 0.4); hp.quadraticCurveTo(-ax * 1.5, ay * 1.6, 0, ay * 1.75); hp.quadraticCurveTo(ax * 1.5, ay * 1.6, ax * 1.15, ay * 0.4)
      inkFill(hp, str(hat!.params?.color, '#5a7d8c'))
    } else if (hairStyle === 'long' || hairStyle === 'bob') {
      const hp = new Path2D(), len = hairStyle === 'long' ? 1.55 : 0.9
      hp.moveTo(-ax * 1.12, -ay * 0.1); hp.quadraticCurveTo(-ax * 1.25, ay * len * 0.8, -ax * 0.9, ay * len)
      hp.lineTo(ax * 0.9, ay * len); hp.quadraticCurveTo(ax * 1.25, ay * len * 0.8, ax * 1.12, -ay * 0.1)
      hp.ellipse(0, -ay * 0.1, ax * 1.12, ay * 1.08, 0, 0, Math.PI, true)
      inkFill(hp, hairC)
    }
    if (hairStyle === 'bun' && !hijab) {
      const bx = -turn * ax * 0.55, bp = new Path2D(); bp.arc(bx, -ay * 1.02, ax * 0.38, 0, Math.PI * 2); inkFill(bp, hairC)
    }
    // Head.
    const head = headPath()
    inkFill(head, hijab && backTurned ? str(hat!.params?.color, '#5a7d8c') : skin)
    // Hair cap (clipped to the head), a fringe line, then the head outline again on top.
    if (!hijab && hairStyle !== 'none') {
      g.save(); g.clip(head)
      const fr = new Path2D()
      const line = backTurned ? 0.7 : hairStyle === 'spiky' ? -0.3 : -0.38
      fr.moveTo(-ax * 1.3, ay * line + ay * 0.25 * turn); fr.quadraticCurveTo(turn * ax * 0.8, ay * (line - 0.3), ax * 1.3, ay * line - ay * 0.25 * turn)
      fr.lineTo(ax * 1.3, -ay * 1.5); fr.lineTo(-ax * 1.3, -ay * 1.5); fr.closePath()
      // Side hair down to the ear on the side away from the face.
      if (!backTurned) { const sx = -Math.sign(turn || 1) * ax; fr.moveTo(sx * 1.2, -ay * 0.3); fr.lineTo(sx * (0.62 + 0.25 * (1 - Math.abs(turn))), -ay * 0.3); fr.lineTo(sx * 0.8, ay * 0.12); fr.lineTo(sx * 1.2, ay * 0.12) }
      g.fillStyle = hairC; g.fill(fr); g.lineWidth = LW * 0.8; g.strokeStyle = ink; g.stroke(fr)
      g.restore()
      g.lineWidth = LW; g.strokeStyle = ink; g.stroke(head)
      if (hairStyle === 'spiky') {
        const sp = new Path2D(); const n = 5
        sp.moveTo(-ax * 0.8, -ay * 0.75)
        for (let i = 0; i < n; i++) { const x0 = -0.8 + (1.6 * (i + 0.5)) / n; sp.lineTo(ax * x0, -ay * (1.25 + 0.08 * Math.sin(i * 2.1))); sp.lineTo(ax * (-0.8 + (1.6 * (i + 1)) / n), -ay * 0.8) }
        sp.closePath(); inkFill(sp, hairC, 0.8)
      }
    }
    if (hijab && !backTurned) {
      // Face opening.
      const fo = new Path2D(); fo.ellipse(turn * ax * 0.25, ay * 0.08, ax * (0.78 - 0.2 * Math.abs(turn)), ay * 0.86, 0, 0, Math.PI * 2)
      const hh = new Path2D(); hh.ellipse(0, ay * 0.05, ax * 1.14, ay * 1.16, 0, 0, Math.PI * 2)
      g.save(); g.fillStyle = str(hat!.params?.color, '#5a7d8c'); g.fill(hh); g.lineWidth = LW; g.strokeStyle = ink; g.stroke(hh)
      g.fillStyle = skin; g.fill(fo); g.lineWidth = LW * 0.8; g.stroke(fo); g.restore()
    }

    // Face features.
    if (!backTurned) {
      const ey = F.eyes.height, sp = F.eyes.spacing, es = F.eyes.size * r * s
      const lidL = f['lid.L'] ?? 0, lidR = f['lid.R'] ?? 0, sq = f.squint ?? 0
      const ex = (f['eye.x'] ?? 0) * es * 0.35, eyy = -(f['eye.y'] ?? 0) * es * 0.3
      for (const sd of [1, -1] as const) {
        const e = feat(sd * sp, ey); if (e.vis < -0.02) continue
        const open = clamp(1 - (sd > 0 ? lidL : lidR), 0, 1.2) * (1 - 0.6 * sq)
        const fore = clamp(0.45 + e.vis, 0.45, 1)
        const rx = es * 0.42 * fore * (0.92 + 0.08 * (f.pupil ?? 1)), ry = es * 0.62
        if (sq > 0.6 || open < 0.22) {
          // Closed: an arc (happy squint curves up).
          g.beginPath(); const k = sq > 0.6 ? -1 : 1
          g.moveTo(e.x - rx * 1.3, e.y); g.quadraticCurveTo(e.x, e.y + k * ry * 0.7, e.x + rx * 1.3, e.y)
          g.lineWidth = LW * 0.9; g.strokeStyle = ink; g.stroke()
        } else if (F.eyes.style === 'cartoon' || F.eyes.style === 'almond') {
          g.beginPath(); g.ellipse(e.x, e.y, rx * 1.35, ry * 1.15 * open, 0, 0, Math.PI * 2); g.fillStyle = '#fffdf8'; g.fill(); g.lineWidth = LW * 0.7; g.strokeStyle = ink; g.stroke()
          g.beginPath(); g.ellipse(e.x + ex + turn * rx * 0.3, e.y + eyy, rx * 0.7, ry * 0.75 * Math.min(1, open), 0, 0, Math.PI * 2); g.fillStyle = ink; g.fill()
        } else {
          g.beginPath(); g.ellipse(e.x + ex * 0.6, e.y + eyy * 0.6, rx, ry * open, 0, 0, Math.PI * 2); g.fillStyle = ink; g.fill()
        }
        // Brows.
        if (F.brows.style !== 'none') {
          const raise = sd > 0 ? f['brow.L'] ?? 0 : f['brow.R'] ?? 0, ang = f.browAngle ?? 0
          const b = feat(sd * sp, ey + F.eyes.size * 1.7 + 0.1 * raise - 0.06 * Math.max(0, ang))
          if (b.vis > -0.02) {
            const bw = es * 0.75 * clamp(b.vis * 1.3, 0.45, 1), tilt = sd * (0.5 * ang - 0.25 * Math.max(0, raise) * (1 - Math.max(0, ang)))
            // Inner end towards the nose: screen side depends on which eye.
            const inner = -sd * bw * Math.sign(right.x * 0 + 1)
            g.beginPath(); g.moveTo(b.x - inner, b.y - Math.sin(tilt) * bw * 0.2); g.lineTo(b.x + inner, b.y + Math.sin(tilt) * bw * 1.1)
            g.lineWidth = (F.brows.style === 'thick' ? 1.5 : 0.9) * LW; g.strokeStyle = F.brows.color ?? ink; g.stroke()
          }
        }
        if (glasses) { g.beginPath(); g.arc(e.x, e.y, es * 0.95 * clamp(e.vis * 1.3, 0.45, 1), 0, Math.PI * 2); g.lineWidth = LW * 0.8; g.strokeStyle = str(glasses.params?.color, ink); g.stroke() }
      }
      if (glasses) { const a = feat(sp * 0.45, ey), b = feat(-sp * 0.45, ey); if (a.vis > 0.1 && b.vis > 0.1) { g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineWidth = LW * 0.7; g.strokeStyle = str(glasses.params?.color, ink); g.stroke() } }
      // Nose.
      if (F.nose.style !== 'none') {
        const n = feat(0, ey - 0.2); if (n.vis > 0.1) { g.beginPath(); const dir = Math.sign(turn || 0.001); g.moveTo(n.x, n.y - es * 0.3); g.quadraticCurveTo(n.x + dir * es * (0.35 + 0.5 * Math.abs(turn)), n.y + es * 0.1, n.x, n.y + es * 0.25); g.lineWidth = LW * 0.7; g.strokeStyle = ink; g.stroke() }
      }
      // Mouth.
      const my = ey - (F.mouth.drop ?? 0.42)
      const m = feat(0, my)
      if (m.vis > -0.3 && F.mouth.style !== 'none') {
        const mo = clamp(f['mouth.open'] ?? 0, 0, 1) * (1 - 0.82 * (f.seal ?? 0)), sm = f.smile ?? 0, ro = f['mouth.round'] ?? 0
        const fore = clamp(0.5 + m.vis, 0.45, 1)
        const mw = r * s * 0.34 * (1 + 0.25 * Math.max(0, sm) - 0.15 * Math.max(0, -sm)) * (1 - 0.45 * ro) * fore
        const curve = r * s * 0.09 * sm
        const mx = m.x + turn * mw * 0.15
        if (mo < 0.06) {
          g.beginPath(); g.moveTo(mx - mw, m.y - curve); g.quadraticCurveTo(mx, m.y + curve * 1.4, mx + mw, m.y - curve)
          g.lineWidth = LW * 0.9; g.strokeStyle = ink; g.stroke()
        } else {
          const mh = r * s * (0.05 + 0.42 * mo) * (1 + 0.3 * ro)
          const mp = new Path2D()
          mp.moveTo(mx - mw, m.y - curve); mp.quadraticCurveTo(mx, m.y - curve * 0.2 + (sm > 0 ? 0 : mh * 0.1), mx + mw, m.y - curve)
          mp.quadraticCurveTo(mx + mw * 0.7, m.y + mh, mx, m.y + mh + curve * 0.5); mp.quadraticCurveTo(mx - mw * 0.7, m.y + mh, mx - mw, m.y - curve); mp.closePath()
          g.fillStyle = '#4a1418'; g.fill(mp)
          if (mo > 0.3) { g.save(); g.clip(mp); g.beginPath(); g.ellipse(mx, m.y + mh * 1.0, mw * 0.6, mh * 0.45, 0, 0, Math.PI * 2); g.fillStyle = '#d9606a'; g.fill(); g.restore() }
          if (sm > 0.2) { g.save(); g.clip(mp); g.fillStyle = '#fffaf0'; g.fillRect(mx - mw, m.y - curve - mh, mw * 2, mh * 0.75 + curve * 0.6); g.restore() }
          g.lineWidth = LW * 0.85; g.strokeStyle = ink; g.stroke(mp)
        }
        if (moust) {
          const mm = feat(0, my + 0.15); if (mm.vis > -0.3) {
            const mw2 = r * s * 0.3 * fore, mp = new Path2D()
            mp.moveTo(mm.x - mw2, mm.y + mw2 * 0.25); mp.quadraticCurveTo(mm.x - mw2 * 0.5, mm.y - mw2 * 0.45, mm.x, mm.y - mw2 * 0.1)
            mp.quadraticCurveTo(mm.x + mw2 * 0.5, mm.y - mw2 * 0.45, mm.x + mw2, mm.y + mw2 * 0.25); mp.quadraticCurveTo(mm.x, mm.y + mw2 * 0.05, mm.x - mw2, mm.y + mw2 * 0.25)
            g.fillStyle = str(moust.params?.color, hairC); g.fill(mp); g.lineWidth = LW * 0.6; g.strokeStyle = ink; g.stroke(mp)
          }
        }
      }
      if (f.tear && f.tear > 0.05) { for (const sd of [1, -1]) { const e = feat(sd * (sp + 0.05), ey - 0.25 - 0.12 * f.tear); if (e.vis > 0.15) dot({ x: e.x, y: e.y }, es * 0.22 * f.tear, '#7cc4ec') } }
      if (F.cheeks.blush && (f.cheek ?? 0) > 0.1) { for (const sd of [1, -1]) { const e = feat(sd * (sp + 0.1), ey - 0.3); if (e.vis > 0.2) { g.globalAlpha = 0.35 * (f.cheek ?? 0); dot({ x: e.x, y: e.y }, es * 0.55, F.cheeks.color); g.globalAlpha = 1 } } }
    }
    if (beard) {
      g.save(); g.clip(head)
      const bp = new Path2D(); const by = ay * 0.3
      bp.moveTo(-ax * 1.2, by); bp.quadraticCurveTo(0, by + ay * 0.25, ax * 1.2, by); bp.lineTo(ax * 1.2, ay * 1.3); bp.lineTo(-ax * 1.2, ay * 1.3); bp.closePath()
      g.fillStyle = str(beard.params?.color, hairC); g.fill(bp); g.restore(); g.lineWidth = LW; g.strokeStyle = ink; g.stroke(head)
    }

    // Headwear on top.
    if (hat && !hijab) {
      const hcC = str(hat.params?.color, '#2a2a2a')
      if (hat.kind === 'kopiah') {
        const kp = new Path2D(), kw = ax * 0.86, kh = ay * 0.42, y0 = -ay * 0.72
        kp.moveTo(-kw, y0); kp.lineTo(-kw * 0.94, y0 - kh); kp.quadraticCurveTo(0, y0 - kh * 1.12, kw * 0.94, y0 - kh); kp.lineTo(kw, y0); kp.quadraticCurveTo(0, y0 + kh * 0.18, -kw, y0); kp.closePath()
        inkFill(kp, hcC)
      } else if (hat.kind === 'cap' || hat.kind === 'helmet') {
        const cp = new Path2D(); cp.ellipse(0, -ay * 0.38, ax * 1.04, ay * 0.72, 0, Math.PI, Math.PI * 2); cp.closePath()
        inkFill(cp, hcC)
        if (hat.kind === 'cap' && !backTurned) {
          const dir = clamp(turn * 1.8, -1, 1), bw = ax * (0.55 + 0.5 * Math.abs(dir))
          const bp = new Path2D(); bp.ellipse(dir * ax * 0.75, -ay * 0.38, bw, ay * 0.12 * (1 - 0.4 * Math.abs(dir)) + ay * 0.06, 0, 0, Math.PI * 2)
          inkFill(bp, shade(hcC, -0.15), 0.8)
        }
      } else if (hat.kind === 'beret') {
        const bp = new Path2D(); bp.ellipse(ax * 0.18 * (str(hat.params?.side, 'right') === 'left' ? -1 : 1), -ay * 0.78, ax * 1.05, ay * 0.3, -0.12, 0, Math.PI * 2)
        inkFill(bp, hcC)
      } else if (hat.kind === 'bandana') {
        g.save(); g.clip(head); g.fillStyle = hcC; g.fillRect(-ax * 1.3, -ay * 0.62, ax * 2.6, ay * 0.26); g.restore(); g.lineWidth = LW; g.strokeStyle = ink; g.stroke(head)
      }
    }
    g.restore()
  }

  // ------------------------------------------------------------ adapter
  function apply(p: Pose, ctx: ApplyContext) {
    pose = p; world = ctx.world; sockets = ctx.sockets; t = ctx.t
    const pel = world.pelvis.p
    shadow.position.set(pel[0], 0.001, pel[2])
    for (const k of ['grip.L', 'grip.R', 'sole.L', 'sole.R', 'head.top'] as const) { const s = sockets[k]; if (s) landmarks[k] = W(s) }
    drawnKey = '' // redrawn for the next camera that renders the card
  }

  return {
    id: `${FIGURE_RENDERER}:card`, object: root, apply,
    landmarks: () => ({ ...landmarks }),
    dispose: () => { tex?.dispose(); shadowTex?.dispose(); disposeDeep(root); root.removeFromParent() },
  }
}
