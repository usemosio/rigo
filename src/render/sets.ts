// Built-in environments, set pieces and prop models (render side). Authors add their own with defineSet /
// definePropModel and list the module in shot({ adapters }). Scenery never feeds back into poses.
import * as THREE from 'three'
import type { PropDef } from '../core/index.ts'
import { defineSet, definePropModel, type SetDef, type PropModelDef, type SetContext } from './adapter.ts'
import { ellipsoid, lathe, roundedBox, materialFrom, outlineMaterial, addOutline, patternTexture } from '../model/index.ts'

const P = Math.PI
const std = (color: THREE.ColorRepresentation, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.82, ...o })
const ol = outlineMaterial('#2a1a14', 0.006)
const mesh = (g: THREE.BufferGeometry, m: THREE.Material, parent?: THREE.Object3D, outline = true) => { const o = new THREE.Mesh(g, m); if (outline) addOutline(o, ol); parent?.add(o); return o }
const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d)
const vec = (x: unknown, d: [number, number, number]): [number, number, number] => (Array.isArray(x) && x.length === 3 ? (x as [number, number, number]) : d)
function textTexture(lines: string[], o: { w?: number; h?: number; bg?: string; fg?: string; font?: string; size?: number } = {}): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = o.w ?? 512; c.height = o.h ?? 256
  const g = c.getContext('2d')!; g.fillStyle = o.bg ?? '#fff'; g.fillRect(0, 0, c.width, c.height)
  g.fillStyle = o.fg ?? '#222'; g.textAlign = 'center'; g.textBaseline = 'middle'
  const size = o.size ?? Math.floor(c.height / (lines.length + 0.6))
  g.font = `bold ${size}px ${o.font ?? 'sans-serif'}`
  lines.forEach((l, i) => g.fillText(l, c.width / 2, ((i + 0.5) * c.height) / lines.length))
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}

// ---------------------------------------------------------------- prop models
export const PROP_MODELS: PropModelDef[] = [
  definePropModel('cup', () => {
    const g = new THREE.Group()
    mesh(new THREE.LatheGeometry([[0, 0], [0.04, 0], [0.043, 0.006], [0.047, 0.1], [0.044, 0.1], [0.04, 0.012], [0, 0.012]].map(([x, y]) => new THREE.Vector2(x, y)), 48), std('#f7f1e6', { roughness: 0.35 }), g)
    const band = mesh(new THREE.CylinderGeometry(0.0475, 0.0465, 0.018, 48, 1, true), std('#2f8f83', { roughness: 0.5 }), g, false); band.position.y = 0.07
    const coffee = mesh(new THREE.CircleGeometry(0.043, 32), std('#5a3418', { roughness: 0.2 }), g, false); coffee.rotation.x = -P / 2; coffee.position.y = 0.088
    const handle = mesh(new THREE.TorusGeometry(0.022, 0.0065, 12, 32, P * 1.25), std('#f7f1e6', { roughness: 0.35 }), g, false); handle.rotation.z = P * 0.375; handle.position.set(-0.064, 0.05, 0)
    return g
  }),
  // Folded newspaper: two pages with printed columns, a masthead and a photo block. Origin at the spine centre.
  definePropModel('newspaper', (prop) => {
    const g = new THREE.Group()
    const w = Math.abs((prop.sockets?.right?.[0] ?? 0.2) - (prop.sockets?.left?.[0] ?? -0.2)) + 0.06, h = w * 0.72
    const c = document.createElement('canvas'); c.width = 512; c.height = 400; const x = c.getContext('2d')!
    x.fillStyle = '#f1ece0'; x.fillRect(0, 0, 512, 400); x.fillStyle = '#2b2b2b'; x.font = 'bold 34px serif'; x.textAlign = 'center'; x.fillText('KABAR KOTA', 256, 42)
    x.fillRect(16, 54, 480, 3); x.font = 'bold 20px serif'; x.fillText('Harga Cabai Naik Lagi', 256, 84)
    x.fillStyle = '#9a9a9a'; x.fillRect(272, 100, 220, 120)
    x.fillStyle = '#555'; for (let col = 0; col < 4; col++) for (let r = 0; r < 18; r++) { if (col >= 2 && r < 7) continue; x.fillRect(20 + col * 122, 104 + r * 15, 100 - ((r * 7 + col * 3) % 23), 5) }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
    const paper = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, side: THREE.DoubleSide })
    for (const s of [-1, 1]) { const page = mesh(new THREE.PlaneGeometry(w / 2, h, 6, 1), paper, g); page.position.set(s * w / 4, 0, 0.004 * (1 - Math.abs(s))); page.rotation.y = -s * 0.12 }
    return g
  }),
  definePropModel('bowl', () => {
    const g = new THREE.Group()
    mesh(lathe([[0, 0], [0.045, 0], [0.05, 0.008], [0.085, 0.06], [0.08, 0.062], [0.045, 0.012], [0, 0.012]], 40), std('#fbfaf5', { roughness: 0.3 }), g)
    const rim = mesh(new THREE.TorusGeometry(0.083, 0.004, 8, 40), std('#c0392b'), g, false); rim.rotation.x = P / 2; rim.position.y = 0.061
    const soup = mesh(new THREE.CircleGeometry(0.078, 32), std('#d9a441', { roughness: 0.25 }), g, false); soup.rotation.x = -P / 2; soup.position.y = 0.05
    for (let i = 0; i < 9; i++) { const n = mesh(new THREE.TorusGeometry(0.02 + (i % 3) * 0.012, 0.0035, 6, 20, P * 1.4), std('#f3dc8a'), g, false); n.rotation.x = -P / 2; n.rotation.z = i; n.position.set(((i * 37) % 7 - 3) * 0.008, 0.053, ((i * 13) % 7 - 3) * 0.008) }
    const green = mesh(ellipsoid(0.018, 0.004, 0.012), std('#4caf50'), g, false); green.position.set(0.03, 0.056, -0.01)
    return g
  }),
  definePropModel('plate', () => { const g = new THREE.Group(); mesh(lathe([[0, 0], [0.09, 0], [0.11, 0.015], [0.105, 0.017], [0.085, 0.004], [0, 0.004]], 40), std('#ffffff', { roughness: 0.3 }), g); return g }),
  definePropModel('glass', () => { const g = new THREE.Group(); mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.12, 24), std('#c47f2c', { roughness: 0.15, transparent: true, opacity: 0.85 }), g).position.y = 0.06; return g }),
  definePropModel('money', () => {
    const g = new THREE.Group()
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d')!
    x.fillStyle = '#d8584a'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#f6d3c5'; x.fillRect(10, 10, 236, 108); x.fillStyle = '#b13a2e'; x.font = 'bold 44px sans-serif'; x.textAlign = 'center'; x.fillText('100', 180, 82); x.beginPath(); x.arc(70, 64, 34, 0, P * 2); x.fill()
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
    for (let i = 0; i < 3; i++) { const b = mesh(new THREE.PlaneGeometry(0.15, 0.075), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.9 }), g, false); b.position.set(i * 0.012, i * 0.01, -i * 0.002); b.rotation.z = i * 0.12 }
    return g
  }),
  definePropModel('box', () => { const g = new THREE.Group(); mesh(roundedBox(0.16, 0.1, 0.12, 0.01), std('#c8a06a'), g).position.y = 0.05; return g }),
  definePropModel('phone', () => { const g = new THREE.Group(); mesh(roundedBox(0.07, 0.14, 0.01, 0.006), std('#222'), g); const s = mesh(new THREE.PlaneGeometry(0.06, 0.12), std('#4fc3f7', { emissive: '#1b5e7a' }), g, false); s.position.z = 0.0055; return g }),
]

// ---------------------------------------------------------------- set pieces
const armchair = defineSet('armchair', c => {
  const g = new THREE.Group(), fabric = materialFrom({ color: String(c.params.color ?? '#8e5b3e'), pattern: { kind: 'knit' } }, [2, 2]), wood = std('#5a3420')
  const seatH = num(c.params.seatHeight, 0.42)
  mesh(roundedBox(0.7, 0.14, 0.62, 0.05), fabric, g).position.set(0, seatH - 0.07, 0)
  mesh(roundedBox(0.7, 0.62, 0.16, 0.06), fabric, g).position.set(0, seatH + 0.28, -0.26)
  for (const s of [-1, 1]) mesh(roundedBox(0.14, 0.32, 0.62, 0.05), fabric, g).position.set(s * 0.33, seatH + 0.06, 0)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(new THREE.CylinderGeometry(0.025, 0.02, seatH - 0.14, 10), wood, g).position.set(sx * 0.28, (seatH - 0.14) / 2, sz * 0.24)
  return { object: g }
})
const sideTable = defineSet('sideTable', c => {
  const g = new THREE.Group(), wood = std(String(c.params.color ?? '#7a4a2e'))
  const h = num(c.params.height, 0.5)
  mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 32), wood, g).position.y = h
  mesh(new THREE.CylinderGeometry(0.03, 0.04, h, 12), wood, g).position.y = h / 2
  mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.025, 24), wood, g).position.y = 0.012
  return { object: g }
})
const windowPiece = defineSet('window', c => {
  const g = new THREE.Group(), w = num(c.params.width, 1.2), h = num(c.params.height, 1.1), y = num(c.params.sill, 0.9)
  const sky = new THREE.MeshBasicMaterial({ color: String(c.params.sky ?? '#bfe3f2') })
  mesh(new THREE.PlaneGeometry(w, h), sky, g, false).position.set(0, y + h / 2, -0.02)
  // Outside: a tree crown and a passing bird silhouette (animated) to motivate the "noise".
  const tree = mesh(ellipsoid(0.35, 0.3, 0.05), std('#6aa84f'), g, false); tree.position.set(w * 0.22, y + h * 0.35, -0.03)
  const bird = mesh(new THREE.ConeGeometry(0.03, 0.09, 3), new THREE.MeshBasicMaterial({ color: '#333' }), g, false); bird.rotation.z = P / 2
  const frame = std('#f4efe6')
  for (const [sx, sy, fw, fh] of [[0, y, w + 0.1, 0.06], [0, y + h, w + 0.1, 0.06], [-w / 2, y + h / 2, 0.06, h], [w / 2, y + h / 2, 0.06, h], [0, y + h / 2, 0.04, h]] as const) mesh(roundedBox(fw, fh, 0.06, 0.01), frame, g).position.set(sx, sy, 0)
  const curtain = materialFrom({ color: String(c.params.curtain ?? '#d98e73'), pattern: { kind: 'stripes', colors: ['#c4735a', '#e8a68f'] } }, [1, 2])
  for (const s of [-1, 1]) { const cu = mesh(roundedBox(0.28, h + 0.25, 0.04, 0.02), curtain, g); cu.position.set(s * (w / 2 + 0.12), y + h / 2 + 0.05, 0.05) }
  const t0 = num(c.params.birdAt, 2), dur = 1.6
  return { object: g, update: t => { const u = (t - t0) / dur; bird.visible = u > 0 && u < 1; bird.position.set(-w / 2 + w * u, y + h * (0.65 + 0.1 * Math.sin(u * 9)), -0.01) } }
})
const lamp = defineSet('lamp', c => {
  const g = new THREE.Group(), h = num(c.params.height, 1.5)
  mesh(new THREE.CylinderGeometry(0.015, 0.015, h, 8), std('#333'), g).position.y = h / 2
  mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.02, 24), std('#333'), g).position.y = 0.01
  const shade = mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.24, 24, 1, true), std('#f5deb3', { emissive: '#5a4520', side: THREE.DoubleSide }), g); shade.position.y = h
  const light = new THREE.PointLight('#ffd9a0', 1.2, 4); light.position.y = h - 0.05; g.add(light)
  return { object: g }
})
const plant = defineSet('plant', () => {
  const g = new THREE.Group()
  mesh(lathe([[0, 0], [0.14, 0], [0.17, 0.3], [0, 0.3]], 24), std('#b5651d'), g)
  for (let i = 0; i < 7; i++) { const l = mesh(ellipsoid(0.05, 0.22, 0.012), std('#3e8e41'), g); l.position.set(Math.sin(i) * 0.06, 0.45, Math.cos(i) * 0.06); l.rotation.set(Math.cos(i * 2) * 0.6, i, Math.sin(i * 2) * 0.6) }
  return { object: g }
})
const rug = defineSet('rug', c => { const g = new THREE.Group(); const m = materialFrom({ color: String(c.params.color ?? '#a8463a'), pattern: { kind: 'batik', colors: ['#7d2e25', '#f0c987', '#3b1611'] } }, [3, 2]); const r = mesh(new THREE.PlaneGeometry(num(c.params.width, 2.4), num(c.params.depth, 1.6)), m, g, false); r.rotation.x = -P / 2; r.position.y = 0.004; return { object: g } })
const wallArt = defineSet('wallArt', c => { const g = new THREE.Group(); mesh(roundedBox(0.6, 0.45, 0.03, 0.01), std('#5a3420'), g); const pic = mesh(new THREE.PlaneGeometry(0.52, 0.37), new THREE.MeshBasicMaterial({ map: textTexture([String(c.params.text ?? '♥')], { bg: '#f2d7a7', fg: '#8a4b2a', size: 120 }) }), g, false); pic.position.z = 0.017; return { object: g } })

// Bar chart that grows over time (for explainers). values: final heights; at: [startSec, endSec].
const chart = defineSet('chart', c => {
  const g = new THREE.Group()
  const values = (c.params.values as number[]) ?? [0.3, 0.45, 0.6, 0.85, 1.1]
  const labels = (c.params.labels as string[]) ?? values.map((_, i) => String(2020 + i))
  const [t0, t1] = (c.params.at as [number, number]) ?? [1, 4]
  const W = num(c.params.width, 1.6), H = num(c.params.height, 1.2)
  const board = mesh(roundedBox(W + 0.3, H + 0.45, 0.04, 0.03), std('#fdfbf5'), g); board.position.set(0, H / 2 + 0.1, -0.03)
  const axis = std('#333')
  mesh(new THREE.BoxGeometry(W, 0.012, 0.01), axis, g, false).position.set(0, -0.08, 0)
  mesh(new THREE.BoxGeometry(0.012, H, 0.01), axis, g, false).position.set(-W / 2, H / 2 - 0.08, 0)
  const colors = (c.params.colors as string[]) ?? ['#5dade2', '#58d68d', '#f5b041', '#eb984e', '#e74c3c']
  const bw = (W / values.length) * 0.55
  const bars = values.map((v, i) => { const b = mesh(new THREE.BoxGeometry(bw, 1, 0.05), std(colors[i % colors.length], { roughness: 0.5 }), g); b.position.x = -W / 2 + (i + 0.6) * (W / values.length); return { b, v } })
  labels.forEach((l, i) => { const p = mesh(new THREE.PlaneGeometry(0.28, 0.09), new THREE.MeshBasicMaterial({ map: textTexture([l], { w: 256, h: 80, bg: '#fdfbf5', fg: '#333' }) }), g, false); p.position.set(-W / 2 + (i + 0.6) * (W / values.length), -0.15, 0.01) })
  if (c.params.title) { const ti = mesh(new THREE.PlaneGeometry(W, 0.16), new THREE.MeshBasicMaterial({ map: textTexture([String(c.params.title)], { w: 1024, h: 120, bg: '#fdfbf5', fg: '#222' }) }), g, false); ti.position.set(0, H + 0.12, 0.01) }
  const arrow = new THREE.Group(); g.add(arrow)
  const am = std('#e74c3c'); mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 10), am, arrow, false); const head = mesh(new THREE.ConeGeometry(0.06, 0.14, 12), am, arrow, false); head.position.y = 0.55
  return {
    object: g,
    update: t => {
      bars.forEach(({ b, v }, i) => { const u = Math.min(1, Math.max(0, (t - t0 - i * 0.18 * (t1 - t0) / values.length) / ((t1 - t0) * 0.6))); const e = u * u * (3 - 2 * u); const h = Math.max(0.001, v * H * 0.85 * e); b.scale.y = h; b.position.y = h / 2 - 0.08 })
      const u = Math.min(1, Math.max(0, (t - t1) / 0.6)); arrow.visible = u > 0
      arrow.position.set(-W * 0.15 + W * 0.25 * u, H * 0.55 + H * 0.15 * u, 0.05); arrow.rotation.z = -0.9; arrow.scale.setScalar(0.5 + 0.5 * u)
    },
  }
})
// Price tag whose number rises over time: { prices: [..], at: [t0, t1], label }.
const priceTag = defineSet('priceTag', c => {
  const g = new THREE.Group()
  const prices = (c.params.prices as string[]) ?? ['Rp 5.000', 'Rp 8.000', 'Rp 12.000']
  const [t0, t1] = (c.params.at as [number, number]) ?? [1, 4]
  const tex = prices.map(p => textTexture([String(c.params.label ?? 'Cabai /kg'), p], { w: 512, h: 256, bg: '#fff59d', fg: '#b71c1c' }))
  const m = new THREE.MeshBasicMaterial({ map: tex[0] })
  // Animate an inner group: the outer group's transform belongs to the stage (piece `at`).
  const inner = new THREE.Group(); g.add(inner)
  mesh(roundedBox(0.62, 0.32, 0.02, 0.02), std('#f9a825'), inner); const face = mesh(new THREE.PlaneGeometry(0.58, 0.29), m, inner, false); face.position.z = 0.012
  const post = mesh(new THREE.CylinderGeometry(0.015, 0.015, 1, 8), std('#555'), g, false); post.position.y = -0.66
  return { object: g, update: t => { const k = Math.min(prices.length - 1, Math.max(0, Math.floor(((t - t0) / Math.max(1e-6, t1 - t0)) * prices.length))); if (m.map !== tex[k]) { m.map = tex[k]; m.needsUpdate = true } inner.position.y = 0.03 * Math.max(0, Math.sin((t - t0) * 6)) * (t > t0 && t < t1 + 0.5 ? 1 : 0) } }
})

// Street-food cart (gerobak) with glass display, sign, wheels and a stove.
const cart = defineSet('cart', c => {
  const g = new THREE.Group(), name = String(c.params.name ?? 'MIE AYAM PAK BUDI')
  const body = materialFrom({ color: String(c.params.color ?? '#2e86c1') }, [1, 1]), wood = std('#8d5a3b'), white = std('#f8f4ea'), steel = std('#b8c0c8', { metalness: 0.5, roughness: 0.35 })
  const H = num(c.params.counterHeight, 0.95)
  mesh(roundedBox(1.5, H - 0.25, 0.6, 0.03), body, g).position.set(0, (H - 0.25) / 2 + 0.25, 0)
  mesh(roundedBox(1.6, 0.05, 0.7, 0.01), wood, g).position.set(0, H + 0.02, 0)
  const glass = new THREE.MeshStandardMaterial({ color: '#d6f0ff', transparent: true, opacity: 0.35, roughness: 0.05 })
  const disp = mesh(new THREE.BoxGeometry(0.7, 0.42, 0.45), glass, g); disp.position.set(-0.35, H + 0.25, -0.05)
  for (let i = 0; i < 4; i++) { const jar = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 16), std(['#f4d03f', '#e67e22', '#a04000', '#27ae60'][i]), g, false); jar.position.set(-0.6 + i * 0.17, H + 0.12, -0.05) }
  const pot = mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.24, 24), steel, g); pot.position.set(0.42, H + 0.14, -0.05)
  const sign = mesh(new THREE.PlaneGeometry(1.4, 0.26), new THREE.MeshBasicMaterial({ map: textTexture([name], { w: 1024, h: 180, bg: '#fdf2e9', fg: '#c0392b' }) }), g, false); sign.position.set(0, (H - 0.25) / 2 + 0.3, 0.305)
  for (const s of [-1, 1]) { const w = mesh(new THREE.TorusGeometry(0.2, 0.04, 10, 28), std('#333'), g); w.position.set(s * 0.55, 0.22, 0.32); const hub = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 12), steel, g, false); hub.rotation.x = P / 2; hub.position.copy(w.position) }
  for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.0, 10), wood, g).position.set(s * 0.74, H + 0.5, 0.28)
  const roof = mesh(roundedBox(1.7, 0.06, 0.85, 0.02), white, g); roof.position.set(0, H + 1.0, 0.05)
  const steam = [0, 1, 2].map(i => { const s = mesh(ellipsoid(0.05, 0.08, 0.05), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5 }), g, false); s.position.set(0.42 + i * 0.03, H + 0.32, -0.05); return s })
  return { object: g, update: t => steam.forEach((s, i) => { const u = (t * 0.6 + i / 3) % 1; s.position.y = H + 0.3 + u * 0.35; (s.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - u); s.scale.setScalar(0.7 + u) }) }
})
const stool = defineSet('stool', c => { const g = new THREE.Group(); const m = std(String(c.params.color ?? '#e74c3c'), { roughness: 0.4 }); mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.04, 20), m, g).position.y = 0.42; for (let i = 0; i < 4; i++) { const a = (i / 4) * P * 2 + P / 4; const l = mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.42, 8), m, g, false); l.position.set(Math.sin(a) * 0.12, 0.21, Math.cos(a) * 0.12); l.rotation.set(Math.cos(a) * 0.12, 0, -Math.sin(a) * 0.12) } return { object: g } })
// Street backdrop: shophouses with shutters and signs, a tarp canopy with string lights, asphalt and curb.
const streetBackdrop = defineSet('streetBackdrop', c => {
  const g = new THREE.Group()
  const colors = ['#e8c07d', '#86c5b6', '#e59a7d', '#c9b8e0', '#f2d58a', '#9cc3e6']
  const signs = (c.params.signs as string[]) ?? ['TOKO SUMBER REJEKI', 'APOTEK SEHAT', 'BENGKEL', 'WARUNG KOPI', 'FOTOKOPI', 'SALON']
  for (let i = 0; i < 6; i++) {
    const x = -5 + i * 2, h = 3 + (i % 3) * 0.5
    mesh(roundedBox(1.95, h, 0.4, 0.02), std(colors[i]), g).position.set(x, h / 2, -3.2)
    const shutter = mesh(new THREE.PlaneGeometry(1.5, 1.6), materialFrom({ color: '#9aa1a8', pattern: { kind: 'stripes', colors: ['#7f868c', '#b4bbc1'] } }, [1, 4]), g, false); shutter.position.set(x, 0.85, -2.99)
    const sign = mesh(new THREE.PlaneGeometry(1.7, 0.32), new THREE.MeshBasicMaterial({ map: textTexture([signs[i % signs.length]], { w: 1024, h: 190, bg: ['#c0392b', '#1e8449', '#2e4053', '#784212', '#1f618d', '#a93226'][i], fg: '#fdfefe' }) }), g, false); sign.position.set(x, 2.1, -2.99)
    for (let w = 0; w < 2; w++) { const win = mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ color: '#ffe8a3' }), g, false); win.position.set(x - 0.45 + w * 0.9, 2.7 + (i % 3) * 0.3, -2.99) }
  }
  const road = mesh(new THREE.PlaneGeometry(16, 6), std('#4a4a4f', { roughness: 0.95 }), g, false); road.rotation.x = -P / 2; road.position.set(0, 0.001, 1.2)
  const walk = mesh(new THREE.BoxGeometry(16, 0.1, 2.4), materialFrom({ color: '#c9c1b5', pattern: { kind: 'check', colors: ['#b5ad9f', '#ddd6cb'] } }, [8, 2]), g, false); walk.position.set(0, 0.0, -1.95)
  const tarp = mesh(new THREE.PlaneGeometry(4.4, 2.6, 8, 4), materialFrom({ color: '#e67e22', pattern: { kind: 'stripes', colors: ['#d35400', '#f5b041'] } }, [1, 3]), g, false)
  tarp.position.set(num(c.params.tarpX, 0), 2.45, -0.4); tarp.rotation.x = -P / 2 + 0.18
  const bulbs: THREE.Mesh[] = []
  for (let i = 0; i < 14; i++) { const b = mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffe066' }), g, false); const u = i / 13; b.position.set(num(c.params.tarpX, 0) - 2 + 4 * u, 2.25 - 0.25 * Math.sin(P * u), 0.85); bulbs.push(b) }
  const cable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bulbs.map(b => b.position.clone().add(new THREE.Vector3(0, 0.04, 0)))), 60, 0.006, 6), std('#222')); g.add(cable)
  const warm = new THREE.PointLight('#ffcf7a', 2.2, 7); warm.position.set(num(c.params.tarpX, 0), 2.1, 0.6); g.add(warm)
  return { object: g, update: t => bulbs.forEach((b, i) => ((b.material as THREE.MeshBasicMaterial).color.setHSL(0.13, 1, 0.62 + 0.08 * Math.sin(t * 3 + i)))) }
})

// ---------------------------------------------------------------- whole sets
const livingRoom = defineSet('livingRoom', c => {
  const g = new THREE.Group()
  const wall = materialFrom({ color: String(c.params.wall ?? '#efe0c8'), pattern: { kind: 'stripes', colors: ['#e7d5ba', '#f3e7d3'] } }, [10, 1])
  const back = mesh(new THREE.PlaneGeometry(10, 4), wall, g, false); back.position.set(0, 2, -2.2)
  const side = mesh(new THREE.PlaneGeometry(6, 4), wall, g, false); side.position.set(-3.2, 2, 0.6); side.rotation.y = P / 2
  const floor = mesh(new THREE.PlaneGeometry(10, 8), materialFrom({ color: '#b07a4f', pattern: { kind: 'stripes', colors: ['#9c6a42', '#c08a5c'] } }, [6, 6]), g, false); floor.rotation.x = -P / 2
  const skirting = mesh(new THREE.BoxGeometry(10, 0.1, 0.03), std('#7a4a2e'), g, false); skirting.position.set(0, 0.05, -2.18)
  return { object: g }
})

export const BUILTIN_SETS: SetDef[] = [armchair, sideTable, windowPiece, lamp, plant, rug, wallArt, chart, priceTag, cart, stool, streetBackdrop, livingRoom]
export { textTexture, vec, patternTexture }
export type { SetContext }
export const propModelFor = (prop: PropDef, extra: readonly PropModelDef[]): PropModelDef | undefined => [...extra, ...PROP_MODELS].find(m => m.name === (prop.model ?? 'cup'))
