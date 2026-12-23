// Sticktoon Classic: clean vector stick-cartoon drawing for the card renderer (look.card.style 'classic').
//
// One rig, one performance; this module only paints a posed skeleton onto the card's canvas. Shapes are procedural
// vectors (no sprites): a round head with an even ink line, dot eyes and a line mouth that turn with the head, a
// bean-shaped garment with costume details, curved line arms with dot hands, straight line legs and black oval feet.
// Every costume piece is plain data (SticktoonCostume), so a profession is configuration, not code.
import {smoother} from '../core/math.ts'
import * as THREE from 'three'
import type { FigureSpec, PartSpec } from '../author/figure.ts'

type V = THREE.Vector3
type Pt = { x: number; y: number }
type Ctx2 = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

/** Costume of a Sticktoon Classic character (all colours are CSS colours). */
export type SticktoonCostume = {
  readonly coat?: {
    readonly kind?: 'suit' | 'labcoat' | 'chef' | 'overalls' | 'vest' | 'hoodie' | 'jacket' | 'tunic' | 'tee' | 'raincoat'
    /** Hem height as a fraction of the full height with a hat (default 0.31; a raincoat 0.2, a tee 0.4). */
    readonly length?: number
    /** Spots on the fabric (fur tunic). */
    readonly spots?: string
    /** Belt colour (tunic). */
    readonly belt?: string
    readonly color?: string
    /** Shirt colour seen at the collar (suit, labcoat, jacket) or the sleeves (overalls, vest). */
    readonly shirt?: string
    readonly tie?: string | null
    readonly buttons?: { readonly count?: number; readonly color?: string; readonly double?: boolean } | null
    readonly pockets?: boolean
    /** Small inverted notch at the centre of the hem (front only). */
    readonly notch?: boolean
    /** Reflective bands (vest). */
    readonly stripes?: string
    /** Cuff stripes near the hands (pilot). */
    readonly cuffs?: string
    /** Neckerchief colour (chef). */
    readonly neckerchief?: string
    /** Backpack colour (straps over the shoulders, the pack behind). */
    readonly backpack?: string
  }
  /** Garment below the hem. */
  readonly bottom?: { readonly kind: 'skirt' | 'shorts'; readonly color?: string } | null
  readonly hat?: { readonly kind: 'fedora' | 'straw' | 'hardhat' | 'pilot' | 'chef' | 'beanie' | 'beret' | 'hood'; readonly color?: string; readonly band?: string } | null
  readonly hair?: { readonly style: 'bun' | 'short' | 'curly' | 'tufts' | 'fringe' | 'messy' | 'sprout' | 'none'; readonly color?: string } | null
  readonly glasses?: string | null
  readonly moustache?: string | null
  readonly hijab?: string | null
  readonly blush?: string | null
  /** Stubble dots on the jaw (colour). */
  readonly stubble?: string | null
  /** 'auto' (default): brows only when an expression moves them; 'thick': always drawn, heavy. */
  readonly brows?: 'auto' | 'thick'
  /**
   * How the figure itself is drawn: the construction of a stick-figure style as data.
   * body: 'garment' (bean costume, default) · 'stick' (a spine line) · 'solid' (a filled silhouette with thick limbs) ·
   * 'block' (a rectangular torso); head: 'circle' · 'dot' (filled ink, no face) · 'cube'; face: 'dot' · 'pie'
   * (rubber-hose pie eyes) · 'big-eyes' (large white eyes, for dark heads) · 'blank' (a mask) · 'none'; limbs: 'line' ·
   * 'hose' (no elbows or knees); hands: 'dot' · 'glove' · 'mitt' · 'none'; feet: 'oval' · 'shoe' · 'none'.
   * Line quality: `boil` redraws a hand-drawn wobble every N frames (line boil), `shadow` gives a paper cut-out drop
   * shadow, `pixel` (metres per pixel) draws pixel art.
   */
  readonly figure?: {
    readonly body?: 'garment' | 'stick' | 'solid' | 'block'
    readonly head?: 'circle' | 'dot' | 'cube'
    readonly headFill?: string
    readonly face?: 'dot' | 'pie' | 'big-eyes' | 'blank' | 'none'
    readonly faceInk?: string
    readonly ink?: string
    readonly inkWidth?: number
    readonly limbWidth?: number
    readonly limbs?: 'line' | 'hose'
    readonly limbColor?: string
    readonly legColor?: string
    readonly bodyColor?: string
    readonly hands?: 'dot' | 'glove' | 'mitt' | 'none'
    readonly handColor?: string
    readonly feet?: 'oval' | 'shoe' | 'none'
    readonly footColor?: string
    readonly boil?: number
    readonly wobble?: number
    readonly shadow?: string
    readonly pixel?: number
  }
}

export type SticktoonFrame = {
  /** Optional scene layers in the same depth convention as the body. */
  readonly layers?: readonly {z:number,draw:()=>void}[]
  readonly holding?: boolean
  readonly g: Ctx2
  readonly fig: FigureSpec
  readonly costume: SticktoonCostume
  readonly world: Readonly<Record<string, { p: readonly number[]; q: readonly number[] }>>
  readonly face: Readonly<Record<string, number>>
  readonly dims: { readonly ankleHeight: number; readonly pelvisHeight: number; readonly gripDistance: number; readonly footLength: number; readonly headCenter: number; readonly height: number }
  /** World point (figure coordinates) to canvas pixels, along the camera ray onto the card plane. */
  readonly P: (p: V) => Pt
  /** Pixels per metre for a point at this world position (perspective scale on the card). */
  readonly scale: (p: V) => number
  /** Distance in front of the hips along the view direction (positive = farther from the camera). */
  readonly depth: (p: V) => number
  readonly right: V
  readonly view: V
  /** Seconds (drives the line boil). */
  readonly t?: number
}

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const W = (a: readonly number[]) => v3(a[0], a[1], a[2])
const Q = (a: readonly number[]) => new THREE.Quaternion(a[0], a[1], a[2], a[3])
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export function sticktoonCostume(parts: readonly PartSpec[], fig: FigureSpec): SticktoonCostume {
  const c = (fig.card?.costume ?? {}) as SticktoonCostume
  // Rigo's own fields fill what the costume leaves out (glasses, moustache, hijab, hair colour).
  const glasses = parts.find(p => p.kind === 'glasses'), moust = parts.find(p => p.kind === 'moustache'), hijab = parts.find(p => p.kind === 'hijab'), hair = parts.find(p => p.kind === 'hair')
  return {
    ...c,
    glasses: c.glasses !== undefined ? c.glasses : glasses ? String(glasses.params?.color ?? '#111') : null,
    moustache: c.moustache !== undefined ? c.moustache : moust ? String(moust.params?.color ?? '#6b6b6b') : null,
    hijab: c.hijab !== undefined ? c.hijab : hijab ? String(hijab.params?.color ?? '#3a9b97') : null,
    hair: c.hair !== undefined ? c.hair : hair ? { style: (hair.params?.style === 'bun' ? 'bun' : hair.params?.style === 'spiky' ? 'curly' : 'short'), color: String(hair.params?.color ?? '#1d1d1d') } : null,
  }
}

export function drawSticktoon(fr: SticktoonFrame): void {
  const { g, fig, costume: C, world: w, face: f, dims: d, P, scale, depth, right, view } = fr
  const FS = C.figure ?? {}
  const ink = FS.ink ?? fig.outline?.color ?? '#151515'
  const J = (k: string) => W(w[k].p)
  const r = fig.head.radius
  const lineM = FS.inkWidth ?? fig.outline?.width ?? 0.018 // ink line, metres
  const limbM = FS.limbWidth ?? fig.stroke?.width ?? 0.022 // limb line, metres
  const bodyK = FS.body ?? 'garment'
  const minPx = FS.pixel ? 1 : 0
  const skin = fig.skin.color
  const coatK = C.coat?.kind ?? 'suit'
  const coatC = C.coat?.color ?? fig.materials.top?.color ?? '#a8703a'

  // Body orientation relative to the viewer: 0 front, +π/2 facing screen right, ±π back.
  const chestFwd = v3(0, 0, 1).applyQuaternion(Q(w.chest.q)); chestFwd.y = 0; chestFwd.normalize()
  const phi = Math.atan2(chestFwd.dot(right), -chestFwd.dot(view))
  const sinP = Math.sin(phi), cosP = Math.cos(phi)
  const back = Math.abs(phi) > 1.95
  g.lineCap = 'round'; g.lineJoin = 'round'

  const pelvis = J('pelvis'), chest = J('chest'), neckJ = J('neck')
  const headQ = Q(w.head.q)
  const hc = J('head').add(v3(0, d.headCenter, 0).applyQuaternion(headQ))
  const ks = scale(chest)
  const LW = Math.max(minPx, lineM * ks), LIMB = Math.max(minPx, limbM * ks)
  // Paper cut-out: every shape casts a soft shadow on the backdrop.
  if (FS.shadow) { g.shadowColor = FS.shadow; g.shadowOffsetX = 0.04 * r * ks; g.shadowOffsetY = 0.05 * r * ks; g.shadowBlur = 0.06 * r * ks }

  // ---------------------------------------------------------------- garment geometry
  // Top of the garment just under the chin; hem below the hips along the spine (it leans with the body).
  const top3 = neckJ.clone().lerp(chest, 0.25)
  const spineDir = neckJ.clone().sub(pelvis).normalize()
  const T = d.height / 0.85 // full height with a hat: the head is 30 units of 100
  const hemAbovePelvis = (C.coat?.length ?? (coatK === 'raincoat' ? 0.2 : coatK === 'tee' ? 0.4 : coatK === 'tunic' ? 0.24 : 0.31)) * T - d.pelvisHeight
  const hem3 = pelvis.clone().addScaledVector(spineDir, hemAbovePelvis)
  const A = P(hem3), B = P(top3)
  const ax = { x: B.x - A.x, y: B.y - A.y }, alen = Math.hypot(ax.x, ax.y) || 1
  const ux = ax.x / alen, uy = ax.y / alen, nx = -uy, ny = ux
  const widthK = Math.sqrt(cosP * cosP + (0.75 * sinP) ** 2)
  // Fraction of the garment axis below the chin (the visible part): costume details are placed on it.
  const chin = P(hc.clone().addScaledVector(v3(0, 1, 0).applyQuaternion(headQ), -r * 0.96))
  const uH = clamp(((chin.x - A.x) * ux + (chin.y - A.y) * uy) / alen, 0.45, 1)
  const R = r * ks // head radius in pixels at the chest's depth
  const prof: [number, number][] = coatK === 'chef' ? [[0, 0.98], [0.25, 1.0], [0.6, 0.9], [0.85, 0.72], [1, 0.55]] : [[0, 0.86], [0.22, 0.95], [0.55, 0.88], [0.85, 0.68], [1, 0.52]]
  const kAt = (u: number) => { for (let i = 1; i < prof.length; i++) if (u <= prof[i][0]) { const a = prof[i - 1], b = prof[i]; return lerp(a[1], b[1], (u - a[0]) / (b[0] - a[0])) } return prof[prof.length - 1][1] }
  const hw = (u: number) => kAt(u) * R * widthK
  const at = (u: number, side: number): Pt => ({ x: A.x + ax.x * u + nx * side * hw(u), y: A.y + ax.y * u + ny * side * hw(u) })
  const center = (u: number, off = 0): Pt => ({ x: A.x + ax.x * u + nx * off, y: A.y + ax.y * u + ny * off })
  // Where the garment's front centre line lies (shifts toward the side the body faces).
  // The hem-to-neck axis points up in canvas coordinates, so its normal
  // (-uy, ux) points right. Positive screen yaw shifts the placket right.
  const frontOff = (u: number) => sinP * hw(u) * 0.78
  const coatPath = (): Path2D => {
    const p = new Path2D(), N = 16, cr = 0.22 * R
    const L: Pt[] = [], Rr: Pt[] = []
    for (let i = 0; i <= N; i++) { const u = i / N; L.push(at(u, -1)); Rr.push(at(u, 1)) }
    const notch = (C.coat?.notch ?? coatK === 'suit') && !back && Math.abs(phi) < 1.3
    // Hem: rounded corners and a slightly convex edge, with an optional small centre notch.
    p.moveTo(L[N].x, L[N].y)
    const topC = center(1.06, frontOff(1) * 0.3)
    p.quadraticCurveTo(lerp(L[N].x, topC.x, 0.5) - ux * 0.02 * R, lerp(L[N].y, topC.y, 0.5) - uy * 0.02 * R, topC.x, topC.y)
    p.quadraticCurveTo(lerp(Rr[N].x, topC.x, 0.5) - ux * 0.02 * R, lerp(Rr[N].y, topC.y, 0.5) - uy * 0.02 * R, Rr[N].x, Rr[N].y)
    for (let i = N - 1; i >= 1; i--) p.lineTo(Rr[i].x, Rr[i].y)
    p.quadraticCurveTo(Rr[0].x, Rr[0].y, Rr[0].x - nx * cr * 0.6 - ux * cr * 0.2, Rr[0].y - ny * cr * 0.6 - uy * cr * 0.2)
    const bc = center(-0.04, frontOff(0))
    if (notch) {
      const nb = center(0, frontOff(0))
      p.lineTo(nb.x + nx * 0.06 * R - ux * 0.03 * R, nb.y + ny * 0.06 * R - uy * 0.03 * R)
      p.lineTo(nb.x + ux * 0.1 * R, nb.y + uy * 0.1 * R)
      p.lineTo(nb.x - nx * 0.06 * R - ux * 0.03 * R, nb.y - ny * 0.06 * R - uy * 0.03 * R)
    } else p.lineTo(bc.x, bc.y)
    p.lineTo(L[0].x + nx * cr * 0.6 - ux * cr * 0.2, L[0].y + ny * cr * 0.6 - uy * cr * 0.2)
    p.quadraticCurveTo(L[0].x, L[0].y, L[1].x, L[1].y)
    for (let i = 2; i <= N; i++) p.lineTo(L[i].x, L[i].y)
    p.closePath(); return p
  }

  const fillStroke = (p: Path2D, fill: string | null, width = LW) => { if (fill) { g.fillStyle = fill; g.fill(p) } if (width > 0) { g.lineWidth = width; g.strokeStyle = ink; g.stroke(p) } }
  const line = (pts: Pt[], width: number, color = ink) => { g.beginPath(); g.moveTo(pts[0].x, pts[0].y); for (const q of pts.slice(1)) g.lineTo(q.x, q.y); g.lineWidth = width; g.strokeStyle = color; g.stroke() }
  // A limb stroke: ink only, or a coloured tube inside an ink outline (solid and block bodies, sleeves).
  const limbStroke = (path: () => void, color: string | undefined) => {
    if (color) { if (LW > 0) { g.beginPath(); path(); g.lineWidth = LIMB + 2 * LW; g.strokeStyle = ink; g.stroke() } g.beginPath(); path(); g.lineWidth = LIMB; g.strokeStyle = color; g.stroke() }
    else { g.beginPath(); path(); g.lineWidth = LIMB; g.strokeStyle = ink; g.stroke() }
  }
  const dot = (p: Pt, rad: number, color = ink) => { g.beginPath(); g.arc(p.x, p.y, Math.max(0.5, rad), 0, Math.PI * 2); g.fillStyle = color; g.fill() }

  type Item = { z: number; draw: () => void }
  const items: Item[] = [...(fr.layers ?? [])]

  // ---------------------------------------------------------------- legs and feet
  const bottom = C.bottom
  for (const sd of ['L', 'R'] as const) {
    // A stick body has one hip point where the spine ends; other bodies hide the hips under the torso or garment.
    const H = bodyK === 'stick' ? pelvis : J(`hip.${sd}`), K = J(`knee.${sd}`), An = J(`ankle.${sd}`)
    items.push({ z: 1000 + (depth(H) + depth(An)) / 2, draw: () => {
      const h2 = P(H), k2 = P(K), a2 = P(An)
      if (FS.limbs === 'hose') { const c = { x: 2 * k2.x - (h2.x + a2.x) / 2, y: 2 * k2.y - (h2.y + a2.y) / 2 }; limbStroke(() => { g.moveTo(h2.x, h2.y); g.quadraticCurveTo(c.x, c.y, a2.x, a2.y) }, FS.legColor) }
      else limbStroke(() => { g.moveTo(h2.x, h2.y); g.lineTo(k2.x, k2.y); g.lineTo(a2.x, a2.y) }, FS.legColor)
      if (FS.feet === 'none') return
      // Foot: a flat black oval, longer in profile, pointing where the foot points.
      const toe = v3(0, 0, 1).applyQuaternion(Q(w[`ankle.${sd}`].q)); toe.y = 0; if (toe.lengthSq() < 1e-6) toe.copy(chestFwd); toe.normalize()
      const ground = An.clone(); ground.y = Math.max(0, An.y - d.ankleHeight)
      const fwdS = toe.dot(right), fl = d.footLength * 1.15
      const len = fl * (0.42 + 0.22 * Math.abs(fwdS)) * scale(ground), hgt = 0.032 * d.height * scale(ground)
      const c0 = P(ground), tipP = P(ground.clone().addScaledVector(toe, fl * 0.3))
      const off = { x: tipP.x - c0.x, y: tipP.y - c0.y }
      g.beginPath()
      // Project the sole, then offset the oval by its vertical radius. Reading
      // ankle pitch from the rig keeps heel and toe rotation visible in profile.
      const shoe = FS.feet === 'shoe'
      const forward = v3(0, 0, 1).applyQuaternion(Q(w[`ankle.${sd}`].q))
      const angle = clamp(-forward.y * fwdS, -.47, .47)
      const rx = len * (shoe ? 1.15 : 1), ry = hgt * (shoe ? 1.45 : .83)
      const radius = Math.hypot(rx * Math.sin(angle), ry * Math.cos(angle))
      const dx = off.x * (shoe ? 1 : .8)
      const floor = An.clone()
      floor.y = 0
      // For a lifted foot the rotation centre is the ankle. Clamp only when
      // the bottom of the silhouette would pass through the floor.
      const cy = Math.min(a2.y + dx * Math.tan(angle), P(floor).y - radius)
      g.ellipse(c0.x + dx, cy, rx, ry, angle, 0, Math.PI * 2)
      g.fillStyle = FS.feet === 'shoe' ? FS.footColor ?? ink : ink; g.fill()
      if (FS.feet === 'shoe' && LW > 0) { g.lineWidth = LW; g.strokeStyle = ink; g.stroke() }
    } })
  }
  if (bottom) items.push({ z: 999, draw: () => {
    const bc = bottom.color ?? '#5d4632', len = bottom.kind === 'skirt' ? 0.55 : 0.32
    const p = new Path2D(), a0 = at(0.12, -0.98), a1 = at(0.12, 0.98)
    const b0 = { x: a0.x - ux * len * R - nx * 0.12 * R, y: a0.y - uy * len * R - ny * 0.12 * R }, b1 = { x: a1.x - ux * len * R + nx * 0.12 * R, y: a1.y - uy * len * R + ny * 0.12 * R }
    p.moveTo(a0.x, a0.y); p.lineTo(b0.x, b0.y)
    if (bottom.kind === 'shorts') { const m = center(-len * 0.55, frontOff(0)); p.lineTo(m.x - nx * 0.04 * R, m.y - ny * 0.04 * R); p.lineTo(m.x + ux * 0.28 * R, m.y + uy * 0.28 * R); p.lineTo(m.x + nx * 0.04 * R, m.y + ny * 0.04 * R) }
    p.lineTo(b1.x, b1.y); p.lineTo(a1.x, a1.y); p.closePath()
    fillStroke(p, bc)
  } })

  // ---------------------------------------------------------------- arms and hands
  const chestDepth = depth(chest)
  for (const sd of ['L', 'R'] as const) {
    const S = J(`shoulder.${sd}`), E = J(`elbow.${sd}`), Wr = J(`wrist.${sd}`)
    const dir = Wr.clone().sub(E).normalize(), hand = Wr.clone().addScaledVector(dir, d.gripDistance * 0.55)
    const armDepth = (depth(E) + depth(Wr) + depth(hand)) / 3
    // Arms beside the body count as in front of it; only an arm clearly behind the torso is drawn behind it.
    const behind = armDepth > chestDepth + 0.05
    items.push({ z: behind ? chestDepth + 0.1 : Math.min(armDepth, chestDepth) - 0.06, draw: () => {
      // The arm leaves the garment just inside its edge, below the shoulder line.
      const s2 = P(S), lat = (s2.x - A.x) * nx + (s2.y - A.y) * ny
      const edge = bodyK === 'stick' ? 0 : bodyK === 'solid' ? hw(0.84) * 0.5 : bodyK === 'block' ? hw(0.84) * 0.85 : hw(0.84) * 1.0, along = alen * (bodyK === 'stick' ? 0.92 : 0.84)
      const p0 = bodyK === 'stick' ? P(neckJ.clone().lerp(chest, 0.45)) : { x: A.x + ux * along + nx * clamp(lat, -edge, edge), y: A.y + uy * along + ny * clamp(lat, -edge, edge) }
      let e2 = P(E), w2 = P(Wr), h2 = P(hand)
      // Hanging arms splay out from the body with clear space between (the classic stick-cartoon rest); an arm
      // that holds, reaches or gestures keeps its true hand position, so props stay in the hand.
      const armLen = S.distanceTo(E) + E.distanceTo(hand)
      const rest = fr.holding ? 0 : clamp(((S.y - hand.y) / armLen - 0.78) / 0.15, 0, 1) * Math.abs(cosP) ** 0.5
      if (rest > 0) {
        const out = Math.sign(lat || (sd === 'L' ? -1 : 1))
        const push = (p: Pt, k: number) => ({ x: p.x + nx * out * k * R * rest, y: p.y + ny * out * k * R * rest })
        e2 = push(e2, 0.3); w2 = push(w2, 0.5); h2 = push(h2, 0.52)
      }
      // A soft curve through the elbow (quadratic whose midpoint is the elbow).
      const c0 = { x: 2 * e2.x - (p0.x + w2.x) / 2, y: 2 * e2.y - (p0.y + w2.y) / 2 }
      const outS = Math.sign(lat || (sd === 'L' ? -1 : 1))
      const bow = FS.limbs === 'hose' ? 0.3 : bodyK === 'stick' ? 0.04 : 0.12
      const c = { x: c0.x + nx * outS * bow * R, y: c0.y + ny * outS * bow * R }
      limbStroke(() => { g.moveTo(p0.x, p0.y); g.quadraticCurveTo(c.x, c.y, w2.x, w2.y); g.lineTo(h2.x, h2.y) }, FS.limbColor)
      if (C.coat?.cuffs) { const k = 0.82, q = { x: lerp(lerp(p0.x, c.x, k), lerp(c.x, w2.x, k), k), y: lerp(lerp(p0.y, c.y, k), lerp(c.y, w2.y, k), k) }; const tx = w2.x - q.x, ty = w2.y - q.y, tl = Math.hypot(tx, ty) || 1; for (const o of [0, 0.35]) { const m = { x: lerp(q.x, w2.x, o), y: lerp(q.y, w2.y, o) }; line([{ x: m.x - ty / tl * 0.07 * R, y: m.y + tx / tl * 0.07 * R }, { x: m.x + ty / tl * 0.07 * R, y: m.y - tx / tl * 0.07 * R }], LIMB * 1.4, C.coat.cuffs) } }
      // Short sleeve cap at the shoulder (t-shirt under overalls or a vest).
      if ((coatK === 'overalls' || coatK === 'vest' || coatK === 'tee') && !back) {
        const sc = coatK === 'tee' ? coatC : C.coat?.shirt ?? '#c0392b', q = { x: lerp(p0.x, c.x, 0.32), y: lerp(p0.y, c.y, 0.32) }
        const sp = new Path2D(); sp.ellipse(lerp(p0.x, q.x, 0.5), lerp(p0.y, q.y, 0.5), 0.17 * R, 0.13 * R, Math.atan2(q.y - p0.y, q.x - p0.x), 0, Math.PI * 2); fillStroke(sp, sc)
      }
      const hr = 0.0225 * d.height / 0.85 * scale(hand)
      if (FS.hands === 'none') return
      if (FS.hands === 'glove' || FS.hands === 'mitt') {
        // A white cartoon glove: palm, thumb and cuff (a mitt is the palm alone), turned along the forearm.
        const a = Math.atan2(h2.y - w2.y, h2.x - w2.x), hc2 = FS.handColor ?? '#ffffff', k = FS.hands === 'glove' ? 1.9 : 1.5
        g.save(); g.translate(h2.x, h2.y); g.rotate(a)
        const palm = new Path2D(); palm.ellipse(hr * 0.4, 0, hr * k * 0.95, hr * k * 0.8, 0, 0, Math.PI * 2)
        if (FS.hands === 'glove') { palm.ellipse(hr * 0.3, -hr * k * 0.75 * outS, hr * 0.6, hr * 0.42, -0.6 * outS, 0, Math.PI * 2); const cuff = new Path2D(); cuff.ellipse(-hr * 1.15, 0, hr * 0.55, hr * 1.05, 0, 0, Math.PI * 2); for (const pth of [cuff, palm]) fillStroke(pth, null, LW * 1.6); for (const pth of [cuff, palm]) fillStroke(pth, hc2, 0) }
        else fillStroke(palm, hc2)
        g.restore()
      } else dot(h2, hr, FS.handColor ?? ink)
    } })
  }

  // ---------------------------------------------------------------- body without a garment
  if (bodyK === 'stick') items.push({ z: chestDepth, draw: () => {
    // A single spine line from under the chin to the hips (the legs start at the hips).
    const top = P(neckJ.clone().lerp(chest, 0.1)), mid = P(chest), bot = P(pelvis)
    limbStroke(() => { g.moveTo(top.x, top.y); g.quadraticCurveTo(mid.x, mid.y, bot.x, bot.y) }, FS.limbColor)
  } })
  else if (bodyK === 'solid' || bodyK === 'block') items.push({ z: chestDepth, draw: () => {
    // A filled torso: tapered (solid silhouette) or rectangular (block figures).
    const top = P(neckJ.clone().lerp(chest, 0.15)), bot = P(pelvis.clone().addScaledVector(spineDir, bodyK === 'solid' ? -0.07 : -0.03))
    const vx = top.x - bot.x, vy = top.y - bot.y, vl = Math.hypot(vx, vy) || 1, px = -vy / vl, py = vx / vl
    // The bottom covers the hip joints, so the legs grow out of the torso without a gap.
    const hipHalf = Math.abs((P(J('hip.L')).x - P(J('hip.R')).x)) / 2 + LIMB * 0.5
    const wTop = (bodyK === 'block' ? 0.42 : 0.36) * R * widthK, wBot = Math.max((bodyK === 'block' ? 0.42 : 0.3) * R * widthK, hipHalf)
    const p = new Path2D()
    if (bodyK === 'block') { p.moveTo(top.x - px * wTop, top.y - py * wTop); p.lineTo(top.x + px * wTop, top.y + py * wTop); p.lineTo(bot.x + px * wBot, bot.y + py * wBot); p.lineTo(bot.x - px * wBot, bot.y - py * wBot); p.closePath() }
    else { p.moveTo(top.x - px * wTop, top.y - py * wTop); p.quadraticCurveTo(top.x - px * wTop * 1.15 - vx * 0.1, top.y - py * wTop * 1.15 - vy * 0.1, top.x, top.y + vy / vl * wTop * 0.2); p.quadraticCurveTo(top.x + px * wTop * 1.15 - vx * 0.1, top.y + py * wTop * 1.15 - vy * 0.1, top.x + px * wTop, top.y + py * wTop); p.lineTo(bot.x + px * wBot, bot.y + py * wBot); p.quadraticCurveTo(bot.x - vx / vl * wBot, bot.y - vy / vl * wBot, bot.x - px * wBot, bot.y - py * wBot); p.closePath() }
    fillStroke(p, FS.bodyColor ?? '#ffffff', LW)
  } })

  // ---------------------------------------------------------------- garment
  if (bodyK === 'garment') items.push({ z: chestDepth, draw: () => {
    const path = coatPath()
    // Backpack behind the body (seen at the side away from the face), straps on the front.
    if (C.coat?.backpack && Math.abs(sinP) > 0.15) {
      const bs = -Math.sign(sinP), c0 = center(0.55, bs * hw(0.55) * 0.75), bp = new Path2D()
      bp.ellipse(c0.x + nx * bs * 0.25 * R, c0.y + ny * bs * 0.25 * R, 0.42 * R * (0.4 + 0.6 * Math.abs(sinP)), 0.55 * R, 0, 0, Math.PI * 2); fillStroke(bp, C.coat.backpack)
    }
    const baseC = coatK === 'vest' ? (C.coat?.shirt ?? '#9aa0a6') : coatK === 'overalls' ? coatC : coatC
    fillStroke(path, baseC, 0)
    g.save(); g.clip(path)
    const cl = (u: number) => center(u, frontOff(u))
    if (C.coat?.spots) for (let i = 0; i < 14; i++) { const n1 = Math.sin(i * 12.9898) * 43758.5453, n2 = Math.sin(i * 78.233) * 43758.5453; const pt = center((n1 - Math.floor(n1)) * 0.95, ((n2 - Math.floor(n2)) * 2 - 1) * hw(0.5)); const sp = new Path2D(); sp.ellipse(pt.x, pt.y, 0.07 * R, 0.05 * R, i, 0, Math.PI * 2); g.fillStyle = C.coat.spots; g.fill(sp) }
    if (C.coat?.belt || coatK === 'tunic' || coatK === 'raincoat') { const b0 = at(0.45, -1.3), b1 = at(0.45, 1.3); line([b0, b1], 0.1 * R, C.coat?.belt ?? shadeC(coatC)); line([at(0.41, -1.3), at(0.41, 1.3)], LW * 0.5); line([at(0.49, -1.3), at(0.49, 1.3)], LW * 0.5) }
    g.save()
    if(!back) g.globalAlpha *= smoother((1.95-Math.abs(phi))/.53)
    if (coatK === 'raincoat' && !back) { line([cl(uH), cl(-0.1)], LW * 0.8); for (let i = 0; i < 4; i++) dot(center(uH * 0.85 - i * 0.22, frontOff(0.5) + 0.12 * R), 0.045 * R, shadeC(coatC)) }
    if (!back) {
      const comp = clamp(cosP, 0.2, 1) // panels narrow as the body turns
      if (coatK === 'suit' || coatK === 'labcoat' || coatK === 'jacket') {
        // Shirt V and lapels.
        const tp = cl(1.04), v0 = cl(uH * 0.46), wv = 0.42 * R * comp
        const shirt = new Path2D(); shirt.moveTo(tp.x - nx * wv, tp.y - ny * wv); shirt.lineTo(v0.x, v0.y); shirt.lineTo(tp.x + nx * wv, tp.y + ny * wv); shirt.closePath()
        fillStroke(shirt, C.coat?.shirt ?? '#ffffff', LW * 0.8)
        if (C.coat?.tie !== null && (C.coat?.tie || coatK === 'suit')) {
          const tc = C.coat?.tie ?? '#3b2412', k0 = cl(uH + 0.02), k1 = cl(uH - 0.08), t1 = cl(uH * 0.5)
          const tie = new Path2D(); tie.moveTo(k0.x - nx * 0.06 * R * comp, k0.y - ny * 0.06 * R * comp); tie.lineTo(k0.x + nx * 0.06 * R * comp, k0.y + ny * 0.06 * R * comp); tie.lineTo(k1.x + nx * 0.04 * R * comp, k1.y + ny * 0.04 * R * comp)
          tie.lineTo(t1.x + nx * 0.08 * R * comp, t1.y + ny * 0.08 * R * comp + uy * 0); tie.lineTo(t1.x - ux * 0.08 * R, t1.y - uy * 0.08 * R); tie.lineTo(t1.x - nx * 0.08 * R * comp, t1.y - ny * 0.08 * R * comp); tie.lineTo(k1.x - nx * 0.04 * R * comp, k1.y - ny * 0.04 * R * comp); tie.closePath()
          fillStroke(tie, tc, LW * 0.7)
        }
        for (const s of [-1, 1]) {
          const lp = new Path2D(), o = s * wv
          const p1 = { x: tp.x + nx * o, y: tp.y + ny * o }, p2 = { x: p1.x + nx * s * 0.2 * R * comp - ux * 0.22 * R, y: p1.y + ny * s * 0.2 * R * comp - uy * 0.22 * R }
          const p3 = { x: p2.x - nx * s * 0.08 * R * comp - ux * 0.06 * R, y: p2.y - ny * s * 0.08 * R * comp - uy * 0.06 * R }
          lp.moveTo(p1.x, p1.y); lp.lineTo(p2.x, p2.y); lp.lineTo(p3.x, p3.y); lp.lineTo(v0.x, v0.y)
          g.lineWidth = LW * 0.85; g.strokeStyle = ink; g.stroke(lp)
        }
        if (coatK !== 'suit') line([cl(0.58), cl(-0.1)], LW * 0.8) // open front
        if (C.coat?.pockets || coatK === 'labcoat') for (const s of [-1, 1]) { const pc = center(0.3, frontOff(0.3) + s * hw(0.3) * 0.5 * comp), pp = new Path2D(); pp.rect(pc.x - 0.13 * R * comp, pc.y - 0.11 * R, 0.26 * R * comp, 0.22 * R); fillStroke(pp, null, LW * 0.75) }
      } else if (coatK === 'overalls') {
        // Shirt above the bib, straps, bib pocket.
        const sh = new Path2D(); const y0 = 0.68
        sh.moveTo(at(1.2, -1.2).x, at(1.2, -1.2).y); sh.lineTo(at(1.2, 1.2).x, at(1.2, 1.2).y); sh.lineTo(at(y0, 1.2).x, at(y0, 1.2).y); sh.lineTo(at(y0, -1.2).x, at(y0, -1.2).y); sh.closePath()
        g.fillStyle = C.coat?.shirt ?? '#c0392b'; g.fill(sh)
        const bib = new Path2D(), b0 = cl(y0 + 0.02), wb = 0.42 * R * comp
        bib.rect(b0.x - wb, b0.y, wb * 2, 0.3 * R); g.fillStyle = coatC; g.fill(bib)
        line([{ x: b0.x - wb, y: b0.y }, { x: b0.x + wb, y: b0.y }], LW * 0.8)
        for (const s of [-1, 1]) { const st = { x: b0.x + s * wb * 0.8, y: b0.y }, en = at(1.0, s * 0.85); line([st, en], 0.07 * R, coatC); line([st, en], LW * 0.5); dot({ x: st.x, y: st.y + 0.05 * R }, 0.035 * R, '#f1c40f') }
        const pk = cl(0.5), pp = new Path2D(); pp.moveTo(pk.x - 0.22 * R * comp, pk.y - 0.1 * R); pp.lineTo(pk.x + 0.22 * R * comp, pk.y - 0.1 * R); pp.lineTo(pk.x + 0.2 * R * comp, pk.y + 0.12 * R); pp.quadraticCurveTo(pk.x, pk.y + 0.2 * R, pk.x - 0.2 * R * comp, pk.y + 0.12 * R); pp.closePath(); fillStroke(pp, null, LW * 0.75)
      } else if (coatK === 'vest') {
        const vc = coatC
        for (const s of [-1, 1]) {
          const vp = new Path2D(), inner = cl(1.02), mid = cl(0.62)
          vp.moveTo(inner.x + nx * s * 0.2 * R * comp, inner.y + ny * s * 0.2 * R * comp); vp.lineTo(at(1.1, s * 1.3).x, at(1.1, s * 1.3).y); vp.lineTo(at(-0.2, s * 1.3).x, at(-0.2, s * 1.3).y)
          const lo = cl(-0.2); vp.lineTo(lo.x + nx * s * 0.03 * R, lo.y + ny * s * 0.03 * R); vp.lineTo(mid.x + nx * s * 0.03 * R, mid.y + ny * s * 0.03 * R); vp.closePath()
          g.fillStyle = vc; g.fill(vp); g.lineWidth = LW * 0.8; g.strokeStyle = ink; g.stroke(vp)
        }
        for (const u of [0.42, 0.22]) { const a0 = at(u, -1.3), a1 = at(u, 1.3), m = cl(u); for (const [p0, p1] of [[a0, { x: m.x - nx * 0.05 * R, y: m.y - ny * 0.05 * R }], [{ x: m.x + nx * 0.05 * R, y: m.y + ny * 0.05 * R }, a1]] as [Pt, Pt][]) line([p0, p1], 0.07 * R, C.coat?.stripes ?? '#c8ccd0') }
      } else if (coatK === 'chef') {
        const n = C.coat?.buttons?.count ?? 6, cols = 2
        for (let i = 0; i < n; i++) { const row = Math.floor(i / cols), col = i % cols; dot(center(0.62 - row * 0.2, frontOff(0.5) + (col ? 1 : -1) * 0.18 * R * comp), 0.045 * R) }
      } else if (coatK === 'hoodie') {
        for (const s of [-1, 1]) { const a0 = cl(0.98), st = { x: a0.x + nx * s * 0.12 * R * comp, y: a0.y + ny * s * 0.12 * R * comp }; line([st, { x: st.x - ux * 0.35 * R, y: st.y - uy * 0.35 * R }], LW * 0.7); dot({ x: st.x - ux * 0.37 * R, y: st.y - uy * 0.37 * R }, 0.03 * R) }
        line([cl(0.22), { x: cl(0.22).x, y: cl(0.22).y }], 0)
      }
      if (C.coat?.backpack) for (const s of [-1, 1]) { if (s * sinP > 0.5) continue; const st = at(1.02, s * 0.62), en = at(0.35, s * 0.8); line([st, en], 0.09 * R, C.coat.backpack); line([st, en], LW * 0.4) }
      // Buttons down the front.
      const bn = C.coat?.buttons === null ? 0 : C.coat?.buttons?.count ?? (coatK === 'suit' ? 1 : coatK === 'labcoat' ? 3 : coatK === 'jacket' ? 1 : 0)
      if (coatK !== 'chef') for (let i = 0; i < bn; i++) { const u = bn === 1 ? uH * 0.31 : uH * (0.42 - (i * 0.3) / Math.max(1, bn - 1)); const b = cl(u); dot(b, 0.055 * R, ink); dot(b, 0.03 * R, C.coat?.buttons?.color ?? shadeC(coatC)) }
    } else if (C.coat?.backpack) {
      const c0 = center(0.5, 0), bp = new Path2D(); bp.ellipse(c0.x, c0.y, 0.55 * R, 0.6 * R, 0, 0, Math.PI * 2); fillStroke(bp, C.coat.backpack)
    }
    if (coatK === 'chef' && C.coat?.neckerchief && !back) {
      const k = cl(1.02), kp = new Path2D(), comp = clamp(cosP, 0.25, 1)
      kp.moveTo(k.x - nx * 0.34 * R * comp, k.y - ny * 0.34 * R * comp); kp.lineTo(k.x + nx * 0.34 * R * comp, k.y + ny * 0.34 * R * comp); kp.lineTo(k.x - ux * 0.4 * R, k.y - uy * 0.4 * R); kp.closePath(); fillStroke(kp, C.coat.neckerchief, LW * 0.7)
    }
    g.restore()
    g.restore()
    fillStroke(path, null, LW)
  } })

  // ---------------------------------------------------------------- head, face, hair, hat
  items.push({ z: depth(hc) - 0.3, draw: () => drawHead(fr, hc, headQ, LW, ink) })

  items.sort((a, b) => b.z - a.z)
  // Line boil: a hand-drawn figure is redrawn a little differently every few frames (each part shifts and turns by
  // a seeded amount that changes only when the boil frame changes, so a held pose keeps its wobble steady).
  const boil = FS.boil ? Math.floor((fr.t ?? 0) * 24 / FS.boil) : -1
  const amp = (FS.wobble ?? 0.5) * 0.035 * r * ks
  items.forEach((it, i) => {
    if (boil < 0) { it.draw(); return }
    const n = (k: number) => { const x = Math.sin(boil * 127.1 + i * 311.7 + k * 74.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1 }
    g.save(); g.translate(n(1) * amp, n(2) * amp); it.draw(); g.restore()
  })
}

function shadeC(c: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(c); if (!m) return '#222'
  const n = [0, 2, 4].map(i => Math.round(parseInt(m[1].slice(i, i + 2), 16) * 0.45))
  return `#${n.map(x => x.toString(16).padStart(2, '0')).join('')}`
}

function drawHead(fr: SticktoonFrame, hc: V, q: THREE.Quaternion, LW: number, ink: string) {
  const { g, fig, costume: C, face: f, P, scale, right, view } = fr
  const r = fig.head.radius, R = r * scale(hc)
  const fwd = v3(0, 0, 1).applyQuaternion(q), up = v3(0, 1, 0).applyQuaternion(q)
  const yaw = Math.atan2(fwd.dot(right), -fwd.dot(view))
  const pitch = Math.asin(clamp(fwd.y, -0.9, 0.9))
  const roll = Math.atan2(up.dot(right), Math.max(0.2, up.y))
  const back = Math.abs(yaw) > 1.95
  const c = P(hc)
  g.save(); g.translate(c.x, c.y); g.rotate(roll)
  const circle = (x: number, y: number, rad: number) => { const p = new Path2D(); p.arc(x, y, rad, 0, Math.PI * 2); return p }
  const fill = (p: Path2D, col: string | null, w = LW) => { if (col) { g.fillStyle = col; g.fill(p) } if (w > 0) { g.lineWidth = w; g.strokeStyle = ink; g.stroke(p) } }
  const line = (pts: Pt[], w: number, col = ink) => { g.beginPath(); g.moveTo(pts[0].x, pts[0].y); for (const p of pts.slice(1)) g.lineTo(p.x, p.y); g.lineWidth = w; g.strokeStyle = col; g.stroke() }
  const dot = (x: number, y: number, rad: number, col = ink) => { g.beginPath(); g.arc(x, y, Math.max(0.5, rad), 0, Math.PI * 2); g.fillStyle = col; g.fill() }
  // Feature on the head: angle θ on the face moves to θ + 0.75·yaw; hidden past the silhouette; narrows as it turns.
  const feat = (u: number, v: number) => {
    const th = Math.asin(clamp(u, -0.95, 0.95)), a = th + 0.75 * yaw
    return { x: R * 0.92 * Math.sin(clamp(a, -1.3, 1.3)), y: -v * R * Math.cos(pitch) - Math.sin(pitch) * R * 0.5, vis: Math.cos(th + yaw), fore: clamp(Math.cos(a) + 0.35, 0.35, 1) }
  }
  const FS = C.figure ?? {}
  const hijabC = C.hijab ?? (C.hat?.kind === 'hood' ? C.hat.color ?? '#e8b23a' : null)
  const headFill = FS.headFill ?? fig.skin.color
  const hair = C.hair, hat = C.hat?.kind === 'hood' ? null : C.hat
  const hairC = hair?.color ?? '#1b1b1b'
  const turnS = Math.sin(yaw) // + faces screen right

  // Behind the head: hijab drape, bun (when the hair sits behind), curly volume.
  if (hijabC) {
    // One silhouette (head cover + drape over the shoulders): ink all pieces first, then fill them, so no inner lines.
    const cap = circle(0, -0.05 * R, R * 1.14), drape = new Path2D()
    drape.moveTo(-R * 1.08, R * 0.1); drape.quadraticCurveTo(-R * 1.3, R * 1.2, -R * 0.55, R * 1.5); drape.lineTo(R * 0.55, R * 1.5); drape.quadraticCurveTo(R * 1.3, R * 1.2, R * 1.08, R * 0.1); drape.closePath()
    for (const p of [cap, drape]) fill(p, null, LW * 2)
    for (const p of [cap, drape]) fill(p, hijabC, 0)
  }
  if (hair?.style === 'curly' && !hijabC) { const cs = Array.from({ length: 11 }, (_, i) => { const a = Math.PI * (1.02 + (i / 10) * 0.96); return circle(Math.cos(a) * R * 0.98, Math.sin(a) * R * 0.98, R * 0.24) }); for (const p of cs) fill(p, null, LW * 2); for (const p of cs) fill(p, hairC, 0) }
  if (hair?.style === 'tufts' && !hijabC) { const ts = [-1, 1].flatMap(s => [[0, 0], [0.1, 0.18], [-0.05, 0.3]].map(([dx, dy]) => circle(s * R * (0.98 + dx), -R * 0.18 + dy * R, R * 0.15))); for (const p of ts) fill(p, null, LW * 2); for (const p of ts) fill(p, hairC, 0) }

  // Head: a circle, a filled ink dot (no face), or a cube.
  if (FS.head === 'dot') { dot(0, 0, R * 0.9, FS.headFill ?? ink); g.restore(); return }
  let head = circle(0, 0, R)
  if (FS.head === 'cube') { head = new Path2D(); head.roundRect(-R * 0.92, -R * 0.92, R * 1.84, R * 1.84, R * 0.1) }
  fill(head, hijabC ? null : headFill, 0)
  if (hijabC) { const fo = new Path2D(); fo.ellipse(turnS * R * 0.22, R * 0.08, R * (0.8 - 0.15 * Math.abs(turnS)), R * 0.86, 0, 0, Math.PI * 2); if (!back) fill(fo, headFill, LW * 0.9); else { g.fillStyle = hijabC; g.fill(head) } }
  // Hair inside the head outline (cap of hair, fringe), clipped to the head.
  if (hair && hair.style !== 'none' && hair.style !== 'sprout' && !hijabC) {
    g.save(); g.clip(head)
    const fringe = hair.style === 'fringe' ? -0.28 : -0.42
    const hp = new Path2D(), line0 = fringe + (0.72-fringe)*smoother((Math.abs(yaw)-1.18)/1.13)
    hp.moveTo(-R * 1.2, line0 * R + turnS * 0.54 * R); hp.quadraticCurveTo(turnS * R * 0.6, (line0 - 0.28) * R, R * 1.2, line0 * R - turnS * 0.54 * R)
    hp.lineTo(R * 1.2, -R * 1.3); hp.lineTo(-R * 1.2, -R * 1.3); hp.closePath()
    g.fillStyle = hairC; g.fill(hp); g.restore()
  }
  fill(head, null, hijabC && !back ? 0 : LW)
  if (hair?.style === 'messy' && !hijabC) {
    // Scribbled hair: seeded strokes fanning out of the crown.
    for (let i = 0; i < 18; i++) { const n = Math.sin(i * 91.7) * 4375.5, u = n - Math.floor(n), a = Math.PI * (1.08 + 0.84 * (i / 17)) + (u - 0.5) * 0.12, l = R * (0.22 + 0.28 * u); line([{ x: Math.cos(a) * R * 0.86, y: Math.sin(a) * R * 0.86 }, { x: Math.cos(a + 0.18 * (u - 0.5)) * (R + l), y: Math.sin(a + 0.18 * (u - 0.5)) * (R + l) }], LW * 0.75, hairC) }
  }
  if (hair?.style === 'sprout' && !hijabC) for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(sd * R * 0.08 + turnS * R * 0.2, -R * 0.98); g.quadraticCurveTo(sd * R * 0.05 + turnS * R * 0.2, -R * 1.38, sd * R * 0.32 + turnS * R * 0.2, -R * 1.42); g.lineWidth = LW * 0.9; g.strokeStyle = hairC; g.stroke() }
  if (hair?.style === 'bun' && !hijabC) { const bx = -turnS * R * 0.4; const bp = circle(bx - R * 0.15, -R * 1.02, R * 0.36); fill(bp, hairC) }

  // Face (its own ink colour on dark heads).
  const outlineInk = ink
  ink = FS.faceInk ?? ink
  const faceStyle = FS.face ?? 'dot'
  if (!back && FS.pixel && faceStyle !== 'none' && faceStyle !== 'blank') {
    // Pixel art: features are whole pixels on the grid (round dots would blur into grey at this size).
    // Absolute canvas pixels (the head's own transform sits between pixels).
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0)
    const px = (x: number, y: number, w: number, h: number) => { g.fillStyle = ink; g.fillRect(Math.round(c.x + x), Math.round(c.y + y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))) }
    const lidL = f['lid.L'] ?? 0, lidR = f['lid.R'] ?? 0, sm = f.smile ?? 0, mo = clamp(f['mouth.open'] ?? 0, 0, 1)
    const es = Math.max(1, Math.round(R * 0.22))
    for (const sd of [1, -1] as const) {
      const e = feat(sd * 0.36, 0.16); if (e.vis < 0.05) continue
      const lid = sd > 0 ? lidL : lidR, ex = e.x * Math.cos(roll) - e.y * Math.sin(roll), ey = e.x * Math.sin(roll) + e.y * Math.cos(roll)
      if (lid > 0.6 || (f.squint ?? 0) > 0.5) px(ex - es / 2, ey, es, 1); else px(ex - es / 2, ey - es / 2, es, es)
    }
    const m = feat(0, -0.3)
    if (m.vis > -0.3) {
      const mx = m.x * Math.cos(roll) - m.y * Math.sin(roll), my = m.x * Math.sin(roll) + m.y * Math.cos(roll), mw = Math.max(2, Math.round(R * 0.5 * m.fore))
      if (mo > 0.2) px(mx - mw / 2, my - 1, mw, 2)
      else { px(mx - mw / 2, my, mw, 1); if (Math.abs(sm) > 0.2) { const d = sm > 0 ? -1 : 1; px(mx - mw / 2 - 1, my + d, 1, 1); px(mx + mw / 2, my + d, 1, 1) } }
    }
    g.restore()
  } else if (!back && faceStyle !== 'none' && faceStyle !== 'blank') {
    g.save(); g.clip(head)
    g.globalAlpha *= smoother((1.95-Math.abs(yaw))/.36)
    const ey = 0.16, sp = 0.304, er = 0.078 * R
    const lidL = f['lid.L'] ?? 0, lidR = f['lid.R'] ?? 0, sq = f.squint ?? 0, sm = f.smile ?? 0
    const gx = clamp(f['eye.x'] ?? 0, -1, 1) * R * 0.05, gy = -clamp(f['eye.y'] ?? 0, -1, 1) * R * 0.04
    const browOn = C.brows === 'thick' || Math.abs(f['brow.L'] ?? 0) > 0.2 || Math.abs(f['brow.R'] ?? 0) > 0.2 || Math.abs(f.browAngle ?? 0) > 0.2
    const eyes: { e: ReturnType<typeof feat>; sd: number }[] = []
    for (const sd of [1, -1] as const) { const e = feat(sd * sp, ey); if (e.vis > 0.05) eyes.push({ e, sd }) }
    for (const { e, sd } of eyes) {
      g.save(); g.globalAlpha *= smoother((e.vis-.05)/.28)
      const lid = sd > 0 ? lidL : lidR, other = sd > 0 ? lidR : lidL
      const x = e.x + gx, y = e.y + gy, wR = er * 1.9 * e.fore
      if (sq > 0.5) { // happy closed: ∩
        g.beginPath(); g.moveTo(x - wR, y + er * 0.5); g.quadraticCurveTo(x, y - er * 1.6, x + wR, y + er * 0.5); g.lineWidth = LW * 0.9; g.strokeStyle = ink; g.stroke()
      } else if (lid > 0.75 && other < 0.4 && sm > 0.25) { // wink: a chevron pointing to the nose
        const dir = -sd * Math.sign(Math.cos(yaw) || 1)
        line([{ x: x - dir * wR, y: y - er * 1.1 }, { x: x + dir * wR * 0.6, y }, { x: x - dir * wR, y: y + er * 1.1 }], LW * 0.9)
      } else if (lid > 0.75) { // closed, relaxed: ◡
        g.beginPath(); g.moveTo(x - wR, y - er * 0.2); g.quadraticCurveTo(x, y + er * 1.3, x + wR, y - er * 0.2); g.lineWidth = LW * 0.9; g.strokeStyle = ink; g.stroke()
      } else if (faceStyle === 'pie' || faceStyle === 'big-eyes') {
        // Pie eyes (tall white ovals, black pupils with a wedge cut) or big round white eyes on a dark face.
        const pie = faceStyle === 'pie', open = clamp(1 - lid, 0.15, 1.2)
        const ex2 = pie ? er * 2.1 * e.fore : er * 2.6 * e.fore, ey2 = (pie ? er * 3.1 : er * 2.6) * open
        g.beginPath(); g.ellipse(x, y, ex2, ey2, 0, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill(); if (pie) { g.lineWidth = LW * 0.8; g.strokeStyle = outlineInk; g.stroke() }
        const px2 = x + gx * 2 + turnS * ex2 * 0.25, py2 = y + gy * 2 + ey2 * (pie ? 0.2 : 0)
        g.beginPath()
        if (pie) { g.moveTo(px2, py2); g.ellipse(px2, py2, ex2 * 0.62, ey2 * 0.6, 0, -Math.PI * 0.32, Math.PI * 1.32); g.closePath() }
        else g.ellipse(px2, py2, ex2 * 0.45, Math.min(ey2, ex2) * 0.45, 0, 0, Math.PI * 2)
        g.fillStyle = '#111111'; g.fill()
      } else {
        const open = clamp(1 - lid, 0.25, 1.3)
        g.beginPath(); g.ellipse(x, y, er * e.fore, er * (0.55 + 0.45 * open) * (1 + 0.25 * clamp(-(f.pupil ?? 1) + 1, 0, 1)), 0, 0, Math.PI * 2); g.fillStyle = ink; g.fill()
      }
      if (browOn) {
        const raise = sd > 0 ? f['brow.L'] ?? 0 : f['brow.R'] ?? 0, ang = f.browAngle ?? 0
        const b = feat(sd * sp * 1.05, ey + 0.2 + 0.07 * Math.max(0, raise) + 0.03 * Math.min(0, raise))
        if (b.vis > 0.05) {
          const bw = er * 2.1 * b.fore, inner = -sd * Math.sign(Math.cos(yaw) || 1)
          // ang > 0 angry (inner end down), ang < 0 worried (inner end up); a raised brow arches.
          const yIn = b.y + ang * er * 1.2, yOut = b.y - ang * er * 0.4
          g.beginPath(); g.moveTo(b.x + inner * bw * 0.5 * -1, yOut); g.quadraticCurveTo(b.x, b.y - (raise > 0.5 ? er * 1.2 : er * 0.3), b.x + inner * bw * 0.5, yIn)
          g.lineWidth = LW * (C.brows === 'thick' ? 2.2 : 0.85); g.strokeStyle = ink; g.stroke()
        }
      }
      if (C.glasses) { const gp = new Path2D(), gw = er * 3.4 * e.fore, gh = er * 2.6; gp.roundRect(x - gw, y - gh, gw * 2, gh * 2, er * 1.1); fill(gp, null, LW * 0.8) }
      g.restore()
    }
    if (C.glasses && eyes.length === 2) { const [a, b] = eyes.map(o => o.e).sort((p, q) => p.x - q.x); line([{ x: a.x + er * 3.4 * a.fore, y: a.y }, { x: b.x - er * 3.4 * b.fore, y: b.y }], LW * 0.8) }
    if (C.blush) for (const sd of [1, -1]) { const b = feat(sd * 0.5, -0.12); if (b.vis > 0.1) { g.save(); g.globalAlpha *= 0.55; g.beginPath(); g.ellipse(b.x, b.y, R * 0.14 * b.fore, R * 0.08, 0, 0, Math.PI * 2); g.fillStyle = C.blush; g.fill(); g.restore() } }
    if (C.stubble) for (let i = 0; i < 26; i++) { const n1 = Math.sin(i * 12.9898) * 43758.5453, n2 = Math.sin(i * 78.233) * 43758.5453, u = (n1 - Math.floor(n1)) * 1.2 - 0.6, v = -0.42 - (n2 - Math.floor(n2)) * 0.38; if (u * u + v * v > 0.8) continue; const sp2 = feat(u, v); if (sp2.vis > 0.05) dot(sp2.x, sp2.y, R * 0.018, C.stubble) }
    // Mouth.
    const m = feat(0, -0.21)
    if (m.vis > -0.4) {
      const mo = clamp(f['mouth.open'] ?? 0, 0, 1) * (1 - 0.85 * (f.seal ?? 0)), ro = f['mouth.round'] ?? 0, wave = f['mouth.wave'] ?? 0
      const mw = R * 0.23 * m.fore * (1 + 0.15 * Math.max(0, sm)) * (1 - 0.55 * ro), cv = R * 0.2 * clamp(sm * 1.6, -1, 1)
      const mx = m.x + Math.sin(yaw) * mw * 0.2
      if (mo < 0.13) {
        if (wave > 0.3) { g.beginPath(); g.moveTo(mx - mw, m.y); for (let i = 1; i <= 4; i++) g.lineTo(mx - mw + (2 * mw * i) / 4, m.y + (i % 2 ? -1 : 1) * R * 0.05 * wave); g.lineWidth = LW * 0.85; g.strokeStyle = ink; g.stroke() }
        else if (Math.abs(sm) < 0.08) line([{ x: mx - mw * 0.7, y: m.y }, { x: mx + mw * 0.7, y: m.y }], LW * 0.9)
        else { g.beginPath(); g.moveTo(mx - mw, m.y - cv * 0.5); g.quadraticCurveTo(mx, m.y + cv * 1.5, mx + mw, m.y - cv * 0.5); g.lineWidth = LW * 0.9; g.strokeStyle = ink; g.stroke() }
      } else if (ro > 0.5) { // o / O
        g.beginPath(); g.ellipse(mx, m.y + R * 0.03, R * (0.045 + 0.07 * mo) * m.fore, R * (0.06 + 0.11 * mo), 0, 0, Math.PI * 2); g.lineWidth = LW * 0.85; g.strokeStyle = ink; g.stroke()
      } else {
        const mh = R * (0.05 + 0.24 * mo), mp = new Path2D()
        const topY = m.y - Math.max(0, cv) * 0.3 - (sm < 0 ? mh * 0.3 : 0)
        // A big laugh is a D with teeth; talking is a dark oval (a wide grin on every vowel reads as giggling);
        // an unhappy open mouth is an arch.
        const grin = sm > 0.45, arch = sm < -0.35
        if (grin) { mp.moveTo(mx - mw, topY); mp.lineTo(mx + mw, topY); mp.quadraticCurveTo(mx + mw * 0.9, topY + mh * 1.5, mx, topY + mh * 1.5); mp.quadraticCurveTo(mx - mw * 0.9, topY + mh * 1.5, mx - mw, topY) }
        else if (arch) { mp.moveTo(mx - mw * 0.8, topY + mh); mp.quadraticCurveTo(mx, topY - mh * 0.4, mx + mw * 0.8, topY + mh); mp.closePath() }
        else mp.ellipse(mx, m.y + mh * 0.35, mw * 0.62, mh * 0.72, 0, 0, Math.PI * 2)
        mp.closePath(); fill(mp, grin || arch ? '#ffffff' : ink, LW * 0.85)
        if (grin) { g.save(); g.clip(mp); g.fillStyle = ink; g.fillRect(mx - mw * 1.2, topY + mh * 0.55, mw * 2.4, mh * 2); g.restore(); fill(mp, null, LW * 0.85) }
      }
      if (C.moustache) {
        const mm = feat(0, -0.1); if (mm.vis > -0.3) {
          const mw2 = R * 0.3 * mm.fore, p = new Path2D(), x = mm.x, y = mm.y
          p.moveTo(x, y - R * 0.02)
          p.bezierCurveTo(x - mw2 * 0.4, y - R * 0.1, x - mw2 * 0.9, y - R * 0.06, x - mw2, y + R * 0.06); p.bezierCurveTo(x - mw2 * 0.7, y + R * 0.02, x - mw2 * 0.3, y + R * 0.08, x, y + R * 0.03)
          p.bezierCurveTo(x + mw2 * 0.3, y + R * 0.08, x + mw2 * 0.7, y + R * 0.02, x + mw2, y + R * 0.06); p.bezierCurveTo(x + mw2 * 0.9, y - R * 0.06, x + mw2 * 0.4, y - R * 0.1, x, y - R * 0.02)
          fill(p, C.moustache, LW * 0.7)
        }
      }
    }
    g.restore()
  }

  ink = outlineInk
  // Hat on top (the brim covers the top of the head).
  if (hat) {
    const hc2 = hat.color ?? '#a8703a', band = hat.band ?? shadeC(hc2)
    const tilt = -0.06 * turnS
    g.save(); g.rotate(tilt)
    if (hat.kind === 'fedora' || hat.kind === 'straw') {
      const straw = hat.kind === 'straw'
      const by = -0.7 * R, bw = (straw ? 1.5 : 1.37) * R, bh = (straw ? 0.26 : 0.23) * R
      const brim = new Path2D(); brim.ellipse(turnS * R * 0.05, by, bw, bh, 0, 0, Math.PI * 2); fill(brim, hc2)
      const cw0 = 0.76 * R, cw1 = 0.5 * R, ch = (straw ? 0.75 : 1.15) * R, cx = turnS * R * 0.04
      const crown = new Path2D()
      crown.moveTo(cx - cw0, by + bh * 0.2)
      crown.bezierCurveTo(cx - cw0 * 0.95, by - ch * 0.6, cx - cw1 * 1.1, by - ch, cx - cw1 * 0.55, by - ch)
      if (straw) crown.lineTo(cx + cw1 * 0.55, by - ch)
      else { crown.quadraticCurveTo(cx - cw1 * 0.25, by - ch * 1.02, cx, by - ch * 0.9); crown.quadraticCurveTo(cx + cw1 * 0.25, by - ch * 1.02, cx + cw1 * 0.55, by - ch) }
      crown.bezierCurveTo(cx + cw1 * 1.1, by - ch, cx + cw0 * 0.95, by - ch * 0.6, cx + cw0, by + bh * 0.2)
      crown.quadraticCurveTo(cx, by + bh * 0.75, cx - cw0, by + bh * 0.2); crown.closePath()
      fill(crown, hc2)
      g.save(); g.clip(crown); g.fillStyle = straw ? shadeC(hc2) : band; g.fillRect(cx - cw0 * 1.2, by - ch * (straw ? 0.32 : 0.28), cw0 * 2.4, ch * (straw ? 0.12 : 0.18)); g.restore(); fill(crown, null)
      if (straw) { line([{ x: cx - cw1 * 0.6, y: by - ch * 0.75 }, { x: cx + cw1 * 0.6, y: by - ch * 0.75 }], LW * 0.5, shadeC(hc2)) }
    } else if (hat.kind === 'hardhat') {
      const dome = new Path2D(), by = -0.55 * R
      dome.moveTo(-R * 1.02, by); dome.bezierCurveTo(-R * 1.0, -R * 1.55, R * 1.0, -R * 1.55, R * 1.02, by); dome.closePath(); fill(dome, hc2)
      const br = new Path2D(); br.ellipse(turnS * R * 0.08, by, R * 1.12, R * 0.11, 0, 0, Math.PI * 2); fill(br, hc2)
      line([{ x: turnS * R * 0.3, y: -R * 1.32 }, { x: turnS * R * 0.3 + 0, y: by - R * 0.05 }], LW * 1.6)
      line([{ x: turnS * R * 0.3, y: -R * 1.32 }, { x: turnS * R * 0.3, y: by - R * 0.05 }], LW * 0.6, hc2)
    } else if (hat.kind === 'pilot') {
      const by = -0.62 * R
      const crown = new Path2D(); crown.moveTo(-R * 0.95, by); crown.bezierCurveTo(-R * 1.25, -R * 1.25, R * 1.25, -R * 1.25, R * 0.95, by); crown.closePath(); fill(crown, hc2)
      const bnd = new Path2D(); bnd.rect(-R * 0.95, by - R * 0.02, R * 1.9, R * 0.2); fill(bnd, band)
      if (!back) { const vis = new Path2D(); vis.ellipse(turnS * R * 0.35, by + R * 0.2, R * 0.75, R * 0.14, 0, 0, Math.PI); fill(vis, '#151515'); line([{ x: -R * 0.9, y: by - R * 0.06 }, { x: R * 0.9, y: by - R * 0.06 }], LW * 1.2, '#f1c40f')
        const em = new Path2D(), ex = turnS * R * 0.45, eyy = -R * 0.98; em.ellipse(ex, eyy, R * 0.09, R * 0.07, 0, 0, Math.PI * 2); for (const s of [-1, 1]) { em.moveTo(ex, eyy); em.quadraticCurveTo(ex + s * R * 0.2, eyy - R * 0.08, ex + s * R * 0.32, eyy - R * 0.02); em.quadraticCurveTo(ex + s * R * 0.2, eyy + R * 0.02, ex, eyy) } fill(em, '#f1c40f', LW * 0.4) }
    } else if (hat.kind === 'chef') {
      const by = -0.62 * R
      const puffs = ([[-0.55, -1.25, 0.5], [0.55, -1.25, 0.5], [0, -1.5, 0.6]] as const).map(([x, y, rr]) => circle(x * R, y * R, rr * R))
      for (const p of puffs) fill(p, null, LW * 2)
      for (const p of puffs) fill(p, hc2, 0)
      const bnd = new Path2D(); bnd.rect(-R * 0.78, by - R * 0.5, R * 1.56, R * 0.55); fill(bnd, hc2)
      for (const x of [-0.35, 0, 0.35]) line([{ x: x * R, y: by - R * 0.85 }, { x: x * R, y: by - R * 0.6 }], LW * 0.7)
    } else if (hat.kind === 'beret') {
      const bp = new Path2D(); bp.ellipse(turnS * R * 0.15 - R * 0.1, -R * 0.82, R * 1.02, R * 0.36, -0.15, 0, Math.PI * 2); fill(bp, hc2)
      const nub = circle(turnS * R * 0.1 - R * 0.05, -R * 1.18, R * 0.07); fill(nub, hc2)
    } else if (hat.kind === 'beanie') {
      const bp = new Path2D(); bp.moveTo(-R * 1.0, -R * 0.45); bp.bezierCurveTo(-R * 1.0, -R * 1.45, R * 1.0, -R * 1.45, R * 1.0, -R * 0.45); bp.closePath(); fill(bp, hc2)
      const cuff = new Path2D(); cuff.rect(-R * 1.02, -R * 0.62, R * 2.04, R * 0.22); fill(cuff, band)
    }
    g.restore()
  }
  g.restore()
}
