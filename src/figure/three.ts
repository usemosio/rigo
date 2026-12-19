// Generic procedural figure renderer (Three.js) for recipes built with character().
// Geometry is generated from the FigureSpec + rig measurements; every transform comes from the sampled pose.
// Extend with custom parts: figureAdapterWith([definePart('lamp-shade', ctx => ...)]).
import * as THREE from 'three'
import type { Pose, Recipe, Rig } from '../core/index.ts'
import type { FigureSpec, MaterialSpec, PartSpec, Shading } from '../author/figure.ts'
import { isFigure } from '../author/figure.ts'
import { FIGURE_RENDERER } from '../author/character.ts'
import { type ActorAdapter, type ApplyContext, type AdapterDef, defineAdapter } from '../render/adapter.ts'
import { limbPath, limbPoints } from '../model/limb.ts'
export { limbPath, limbPoints, type LimbPath } from '../model/limb.ts'
import { roundedBoxUnion, type SdfBox } from '../model/sdf.ts'
import { TaperedTube, addOutline, disposeDeep, ellipsoid, flatMaterial, lathe, materialFrom, styledMaterial, normalQuat, onEllipsoid, outlineMaterial, roundedBox, torsoProfile } from '../model/index.ts'
import { radialShadow } from '../render/util.ts'
import { clothedArm } from './sleeve.ts'
import { createCard } from './card.ts'
export { createCard } from './card.ts'

const P = Math.PI
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const W = (a: readonly number[]) => v3(a[0], a[1], a[2])
const setA = (o: THREE.Object3D, a: { p: readonly number[]; q: readonly number[] }) => { o.position.set(a.p[0], a.p[1], a.p[2]); o.quaternion.set(a.q[0], a.q[1], a.q[2], a.q[3]) }

// ---------------------------------------------------------------- part API
/** Joints that drive limbs; each has an anchor group following its world transform. */
export const LIMB_JOINTS = ['shoulder.L', 'shoulder.R', 'elbow.L', 'elbow.R', 'wrist.L', 'wrist.R', 'hip.L', 'hip.R', 'knee.L', 'knee.R', 'ankle.L', 'ankle.R'] as const
export const ANCHOR_NAMES = ['root', 'pelvis', 'spine', 'chest', 'neck', 'head', 'head.top', 'face', 'hand.L', 'hand.R', ...LIMB_JOINTS] as const
export type Anchors = Record<(typeof ANCHOR_NAMES)[number], THREE.Group>
/** Place a unit-height cylinder (or any Y-aligned unit mesh) between two points. */
export function placeSegment(m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3): void {
  const dir = new THREE.Vector3().subVectors(b, a), L = dir.length()
  m.position.copy(a).addScaledVector(dir, 0.5); m.scale.set(1, Math.max(1e-4, L), 1)
  if (L > 1e-6) m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.divideScalar(L))
}
export type PartContext = {
  readonly three: typeof THREE
  readonly figure: FigureSpec
  readonly rig: Rig
  readonly params: Readonly<Record<string, unknown>>
  /** Head ellipsoid radii (meters) in the head-centre frame. */
  readonly head: { rx: number; ry: number; rz: number; shape: FigureSpec['head']['shape']; material?: 'skin' | 'top' }
  /** Point on the face surface: u,v in [-1,1], d = offset along the normal (head-centre frame). */
  surf(u: number, v: number, d?: number): THREE.Vector3
  surfQuat(u: number, v: number): THREE.Quaternion
  material(spec: MaterialSpec | string, repeat?: [number, number]): THREE.Material
  outline(mesh: THREE.Mesh): void
  readonly anchors: Anchors
  /** Figure-wide rendering technique and geometry detail (use them so a part matches the character's style). */
  readonly shading: Shading
  readonly detail: number
}
export type PartInstance = { update?(pose: Pose, ctx: ApplyContext & { anchors: Anchors }): void; hidesFace?: boolean; hidesEars?: boolean; hidesHairTop?: boolean }
export type PartBuilder = (ctx: PartContext) => PartInstance | void
export type PartDef = { readonly kind: 'rigo.part'; readonly name: string; readonly build: PartBuilder }
export const definePart = (name: string, build: PartBuilder): PartDef => ({ kind: 'rigo.part', name, build })

// ---------------------------------------------------------------- built-in parts
const color = (x: unknown, d: string) => (typeof x === 'string' ? x : d)

// Mitten geometry (blocky, or rounded for round-headed figures), cached per (size, side, curl): built once, shared by every character with the same hand.
const MITTEN_CURLS = [0.15, 0.6, 1.25] as const
const mittenCache = new Map<string, THREE.BufferGeometry>()
function mittenGeometry(hs: number, s: number, curl: number, round: boolean): THREE.BufferGeometry {
  const key = `${hs.toFixed(5)}|${s}|${curl}|${round}`, hit = mittenCache.get(key); if (hit) return hit
  if (s < 0) {
    // The left and right mittens are mirror images: mirror the right one (x negated, winding reversed).
    const g = mittenGeometry(hs, 1, curl, round).clone(), p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute, ix = g.index!
    for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)) }
    for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a) }
    g.deleteAttribute('outlineNormal'); g.userData = { rigoCached: true }; mittenCache.set(key, g); return g
  }
  // The finger block hangs from the knuckle line (y = -0.88 hs) and rotates about it (z axis), like the finger group.
  const a = -s * curl, ky = -hs * 0.88, fy = -hs * 0.31
  const g = roundedBoxUnion([
    { size: [hs * 0.6, hs * 0.92, hs * 0.92], at: [0, -hs * 0.48, 0], radius: hs * (round ? 0.29 : 0.17) },
    { size: [hs * 0.54, hs * 0.7, hs * 0.88], at: [-Math.sin(a) * fy, ky + Math.cos(a) * fy, 0], rotZ: a, radius: hs * (round ? 0.26 : 0.16) },
  ])
  g.userData.rigoCached = true; mittenCache.set(key, g); return g
}

const hair = definePart('hair', c => {
  const { rx, ry, rz } = c.head, style = String(c.params.style ?? 'short'), m = c.material({ color: color(c.params.color, '#2b1d16'), roughness: 0.9 })
  const g = c.anchors.head
  if (c.head.shape === 'box') {
    // Modular hair for box heads: a crown slab and panels that follow the head's flat faces.
    // Pieces are meshed as one union surface, so the outline runs only along the hair's real silhouette and creases.
    const boxes: SdfBox[] = []
    const blk = (w: number, h: number, d: number, x: number, y: number, z: number, rot = 0) => { boxes.push({ size: [w, h, d], at: [x, y, z], rotZ: rot, radius: Math.min(w, h, d) * 0.25 }) }
    const W = rx * 2.08, D = rz * 2.08, side = rx * 0.17
    if (style !== 'none') blk(W, ry * 0.42, D, 0, ry * 0.86, -rz * 0.02)
    if (style === 'short' || style === 'spiky' || style === 'bun') { blk(W, ry * 0.95, rz * 0.24, 0, ry * 0.42, -rz * 0.94); blk(W * 0.98, ry * 0.14, rz * 0.16, 0, ry * 0.63, rz * 0.97) }
    if (style === 'bob' || style === 'long') {
      const low = style === 'long' ? -ry * 1.5 : -ry * 0.55, h = ry * 1.05 - low
      for (const s of [-1, 1]) blk(side, h, D * 0.98, s * (rx + side * 0.38), low + h / 2, -rz * 0.02)
      blk(W, h, rz * 0.26, 0, low + h / 2, -rz * 0.96)
      blk(W * 0.98, ry * 0.26, rz * 0.18, 0, ry * 0.58, rz * 0.97)
    }
    if (style === 'spiky') for (let i = 0; i < 7; i++) { const x = (i - 3) * rx * 0.28; blk(rx * 0.24, ry * 0.38, rz * 0.5, x, ry * 1.16, (i % 2 ? -0.25 : 0.2) * rz, (i - 3) * 0.12) }
    if (style === 'bun') blk(rx * 0.62, ry * 0.5, rz * 0.62, 0, ry * 1.28, -rz * 0.45)
    if (boxes.length) { const me = new THREE.Mesh(roundedBoxUnion(boxes), m); g.add(me); c.outline(me) }
    return { hidesHairTop: true }
  }
  const shell = (thetaLen: number, sx = 1.06, sy = 1.06, sz = 1.06) => { const me = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, P * 2, 0, thetaLen).scale(rx * sx, ry * sy, rz * sz), m); g.add(me); c.outline(me); return me }
  if (style === 'short') { const s = shell(1.05); s.rotation.x = -0.25 }
  if (style === 'bob') { const s = shell(1.75, 1.1, 1.08, 1.1); s.rotation.x = -0.55 }
  if (style === 'long') { const s = shell(1.9, 1.1, 1.1, 1.1); s.rotation.x = -0.7; const back = new THREE.Mesh(ellipsoid(rx * 0.9, ry * 1.1, rz * 0.35), m); back.position.set(0, -ry * 0.6, -rz * 0.75); g.add(back); c.outline(back) }
  if (style === 'bun') { const s = shell(1.1); s.rotation.x = -0.3; const bun = new THREE.Mesh(ellipsoid(rx * 0.38), m); bun.position.set(0, ry * 0.75, -rz * 0.55); g.add(bun); c.outline(bun) }
  if (style === 'spiky') { shell(0.9); for (let i = 0; i < 9; i++) { const a = (i / 9) * P * 2; const cone = new THREE.Mesh(new THREE.ConeGeometry(rx * 0.18, ry * 0.5, 10), m); cone.position.set(Math.sin(a) * rx * 0.5, ry * 0.95, Math.cos(a) * rz * 0.45 - rz * 0.1); cone.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5); g.add(cone); c.outline(cone) } }
  return { hidesHairTop: true }
})

const hijab = definePart('hijab', c => {
  const { rx, ry, rz } = c.head
  const spec: MaterialSpec = { color: color(c.params.color, '#5b8f7b'), pattern: c.params.pattern as MaterialSpec['pattern'], roughness: 0.95 }
  const m = c.material(spec, [3, 3])
  // Head shell with a face opening (oval), slightly larger than the head.
  const sx = 1.13, sy = 1.12, sz = 1.12
  const geo = new THREE.SphereGeometry(1, 72, 54).toNonIndexed()
  const pos = geo.attributes.position as THREE.BufferAttribute
  const keep: number[] = []
  const inHole = (x: number, y: number, z: number) => z > 0.25 && (x / 0.66) ** 2 + ((y + 0.06) / 0.74) ** 2 < 1
  for (let i = 0; i < pos.count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3, cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3
    if (!inHole(cx, cy, cz)) keep.push(i)
  }
  const arr = new Float32Array(keep.length * 9), uvs = new Float32Array(keep.length * 6), uv = geo.attributes.uv as THREE.BufferAttribute
  keep.forEach((i, k) => { for (let j = 0; j < 3; j++) { arr[k * 9 + j * 3] = pos.getX(i + j) * rx * sx; arr[k * 9 + j * 3 + 1] = pos.getY(i + j) * ry * sy; arr[k * 9 + j * 3 + 2] = pos.getZ(i + j) * rz * sz; uvs[k * 6 + j * 2] = uv.getX(i + j); uvs[k * 6 + j * 2 + 1] = uv.getY(i + j) } })
  const shellGeo = new THREE.BufferGeometry(); shellGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3)); shellGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2)); shellGeo.computeVertexNormals()
  const shell = new THREE.Mesh(shellGeo, new THREE.MeshStandardMaterial({ map: (m as THREE.MeshStandardMaterial).map, color: (m as THREE.MeshStandardMaterial).color, roughness: 0.95, side: THREE.DoubleSide }))
  c.anchors.head.add(shell)
  // Clean rim around the face opening.
  const rim: THREE.Vector3[] = []
  for (let i = 0; i <= 96; i++) { const a = (i / 96) * P * 2; const x = 0.66 * Math.cos(a), y = 0.74 * Math.sin(a) - 0.06; const z = Math.sqrt(Math.max(0.0625, 1 - x * x - y * y)); rim.push(v3(x * rx * sx, y * ry * sy, z * rz * sz)) }
  const rimMesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), 160, rx * 0.035, 8, true), m)
  c.anchors.head.add(rimMesh)
  // Drape over neck and shoulders (follows the chest so turning the head does not cut through it).
  const d = c.rig.dims, neckY = d.neck, shoulderTop = d.shoulderHeight
  const tr = (c.figure.torso.radius) * 1.18
  // Profile listed bottom → top so lathe normals face outward. Widest at the bottom: the cloth falls over the
  // shoulders and chest like a cape instead of bulging around the neck.
  // drape: 'cape' (over shoulders and chest), 'short' (collar that stops at the shoulders, arms stay visible), 'none'.
  const kind = String(c.params.drape ?? 'short'), chin = neckY + d.headPivot
  if (kind === 'cape') {
    const bottom = shoulderTop - Math.max(0.16, d.chest * 0.9)
    const drape = new THREE.Mesh(lathe([[0, bottom], [tr * 1.16, bottom], [tr * 1.15, bottom + 0.03], [tr * 1.1, shoulderTop - 0.05], [tr * 0.96, shoulderTop + 0.015], [tr * 0.72, shoulderTop + 0.04], [rx * 0.7, chin * 0.75], [rx * 0.62, chin], [0, chin + 0.01]], 72, 0.92), m)
    c.anchors.chest.add(drape); c.outline(drape)
  } else if (kind === 'short') {
    const w = Math.min(tr * 0.95, d.shoulderWidth * 0.95), bottom = shoulderTop - Math.max(0.05, d.chest * 0.3)
    const geo = lathe([[0, bottom], [w * 0.92, bottom], [w, bottom + 0.02], [w * 0.95, shoulderTop], [w * 0.7, shoulderTop + 0.035], [rx * 0.68, chin * 0.75], [rx * 0.6, chin], [0, chin + 0.01]], 72, 0.9)
    // The collar's lower edge sits inside the shirt: no ink there, or its hull pokes through the torso as stray ticks.
    const py = geo.attributes.position as THREE.BufferAttribute, wt = new Float32Array(py.count)
    for (let i = 0; i < py.count; i++) wt[i] = THREE.MathUtils.smoothstep(py.getY(i), bottom + 0.02, shoulderTop + 0.01)
    geo.userData.rigoOutlineWeight = wt
    const drape = new THREE.Mesh(geo, m)
    c.anchors.chest.add(drape); c.outline(drape)
  }
  // Hair worn under the scarf: a bun shows as a covered bump at the back of the head.
  if (c.params.bun) { const b = new THREE.Mesh(ellipsoid(rx * 0.42, ry * 0.36, rz * 0.36), m); b.position.set(0, ry * 0.55, -rz * 0.98); c.anchors.head.add(b); c.outline(b) }
  c.outline(shell)
  return { hidesEars: true, hidesHairTop: true }
})

const glasses = definePart('glasses', c => {
  const f = c.figure.face.eyes, m = flatMaterial(color(c.params.color, '#151012'))
  const r = f.size * (typeof c.params.size === 'number' ? c.params.size : 1.5), square = c.params.shape === 'square'
  for (const s of [-1, 1]) {
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 48; i++) { const a = (i / 48) * P * 2; const k = square ? 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) ** 0.6 : 1; pts.push(c.surf(s * f.spacing + Math.cos(a) * r * k, f.height + Math.sin(a) * r * 1.12 * k, 0.03 * c.head.rz)) }
    c.anchors.face.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 96, c.head.rx * 0.022, 8, true), m))
    const temple = [c.surf(s * (f.spacing + r), f.height, 0.03 * c.head.rz), v3(s * c.head.rx * 0.98, c.head.ry * f.height, c.head.rz * 0.3), v3(s * c.head.rx * 1.0, c.head.ry * (f.height - 0.05), -c.head.rz * 0.1)]
    c.anchors.face.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(temple), 24, c.head.rx * 0.016, 6), m))
  }
  const bridge = [c.surf(-f.spacing + r, f.height + 0.05, 0.035 * c.head.rz), c.surf(0, f.height + 0.09, 0.05 * c.head.rz), c.surf(f.spacing - r, f.height + 0.05, 0.035 * c.head.rz)]
  c.anchors.face.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bridge), 16, c.head.rx * 0.018, 6), m))
})

const moustache = definePart('moustache', c => {
  const m = c.material({ color: color(c.params.color, '#f2eadf'), roughness: 0.9 })
  for (const s of [-1, 1]) { const g = new THREE.Mesh(ellipsoid(c.head.rx * 0.13, c.head.ry * 0.05, c.head.rz * 0.05), m); g.position.copy(c.surf(s * 0.1, c.figure.face.eyes.height - 0.36, 0.02 * c.head.rz)); g.quaternion.copy(c.surfQuat(s * 0.1, -0.3)); g.rotateZ(s * 0.25); c.anchors.face.add(g); c.outline(g) }
})
const beard = definePart('beard', c => {
  const m = c.material({ color: color(c.params.color, '#efe6da'), roughness: 0.95 })
  const g = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 20, 0, P * 2, 2.25, P - 2.25).scale(c.head.rx * 1.05, c.head.ry * 1.03, c.head.rz * 1.04), m); c.anchors.head.add(g); c.outline(g)
})

const apron = definePart('apron', c => {
  const d = c.rig.dims, tr = c.figure.torso.radius
  const m = c.material({ color: color(c.params.color, '#f3ead2'), roughness: 0.9 })
  const top = d.chest * 0.55, bottom = -d.spine - d.hipDrop - 0.3 * (d.thigh)
  const geo = new THREE.CylinderGeometry(tr * 1.03, tr * 1.12, top - bottom, 32, 1, true, -0.95, 1.9)
  geo.translate(0, (top + bottom) / 2, 0)
  const panel = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: (m as THREE.MeshStandardMaterial).color, roughness: 0.9, side: THREE.DoubleSide }))
  panel.scale.z = c.figure.torso.depth * 1.02
  c.anchors.spine.add(panel); c.outline(panel)
  const strap = new THREE.Mesh(new THREE.TorusGeometry(tr * 0.75, tr * 0.05, 8, 40, P), m); strap.position.set(0, top - 0.01, tr * 0.12); strap.rotation.x = -0.2; c.anchors.chest.add(strap)
})

const headTopHat = (name: string, build: (c: PartContext, m: THREE.Material, g: THREE.Group) => void) => definePart(name, c => {
  const m = c.material({ color: color(c.params.color, '#2b2730'), pattern: c.params.pattern as MaterialSpec['pattern'], roughness: 0.85 })
  build(c, m, c.anchors['head.top']); return { hidesHairTop: true }
})
const kopiah = headTopHat('kopiah', (c, m, g) => { const { rx, rz } = c.head; const h = new THREE.Mesh(new THREE.CylinderGeometry(rx * 0.78, rx * 0.86, c.head.ry * 0.42, 40), m); h.position.y = -c.head.ry * 0.05; h.scale.z = rz / rx * 0.95; g.add(h); c.outline(h) })
const cap = headTopHat('cap', (c, m, g) => { const { rx, ry, rz } = c.head
  if (c.head.shape === 'box') { const cap = new THREE.Mesh(roundedBoxUnion([{ size: [rx * 2.14, ry * 0.5, rz * 2.14], at: [0, ry * 0.05, 0], radius: ry * 0.08 }, { size: [rx * 1.7, ry * 0.07, rz * 0.9], at: [0, -ry * 0.16, rz * 1.42], radius: ry * 0.03 }]), m); g.add(cap); c.outline(cap); return }
  const d = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 16, 0, P * 2, 0, 1.15).scale(rx * 1.08, ry * 0.7, rz * 1.08), m); d.position.y = -ry * 0.42; g.add(d); c.outline(d); const brim = new THREE.Mesh(new THREE.CylinderGeometry(rx * 0.55, rx * 0.55, 0.012, 32, 1, false, -0.9, 1.8), m); brim.position.set(0, -ry * 0.12, rz * 0.75); brim.scale.z = 1.6; g.add(brim) })
const beret = headTopHat('beret', (c, m, g) => { const { rx, ry, rz } = c.head; const side = c.params.side === 'right' ? -1 : 1; const b = new THREE.Mesh(ellipsoid(rx * 1.08, ry * 0.4, Math.max(rx, rz) * 1.08), m); b.position.set(side * rx * 0.16, -ry * 0.26, 0); b.rotation.z = -side * 0.35; g.add(b); c.outline(b) })
const helmet = headTopHat('helmet', (c, m, g) => { const { rx, ry, rz } = c.head; const d = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 16, 0, P * 2, 0, 1.4).scale(rx * 1.12, ry * 0.95, rz * 1.12), m); d.position.y = -ry * 0.62; g.add(d); c.outline(d); const r = new THREE.Mesh(new THREE.TorusGeometry(rx * 1.12, 0.012, 8, 48), m); r.rotation.x = P / 2; r.position.y = -ry * 0.45; g.add(r) })
const bandana = headTopHat('bandana', (c, m, g) => {
  // A band hugging the forehead: its radius follows the head ellipsoid at that height.
  const { rx, ry, rz } = c.head, h = 0.32, band = ry * 0.2, ring = (y: number) => Math.sqrt(Math.max(0.05, 1 - (y / ry) ** 2)) * 1.04
  const b = new THREE.Mesh(new THREE.CylinderGeometry(rx * ring(ry * h + band / 2), rx * ring(ry * h - band / 2), band, 48, 1, true), m); b.position.y = ry * h - ry; b.scale.z = rz / rx; g.add(b); c.outline(b)
  const knot = new THREE.Mesh(ellipsoid(rx * 0.14, ry * 0.1, rz * 0.08), m); knot.position.set(0, ry * h - ry, -rz * ring(ry * h)); g.add(knot)
  for (const s of [-1, 1]) { const tail = new THREE.Mesh(roundedBox(rx * 0.12, ry * 0.32, rz * 0.03, 0.01), m); tail.position.set(s * rx * 0.08, ry * h - ry - ry * 0.18, -rz * ring(ry * h) - 0.01); tail.rotation.z = s * 0.35; g.add(tail) }
})

const antenna = definePart('antenna', c => {
  const m = c.material({ color: color(c.params.color, '#c9c9cf'), metalness: 0.6, roughness: 0.3 })
  const segs: THREE.Mesh[] = []
  const g = c.anchors['head.top']
  for (let i = 0; i < 8; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 8), m); g.add(s); segs.push(s) }
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.02, 16, 12), c.material({ color: color(c.params.tip, '#ffcf33'), emissive: '#553300' })); g.add(tip)
  const L = Number(c.params.length ?? c.head.ry * 0.9) / 8
  return {
    update(pose, ctx) {
      const wave = pose.face['antenna.wave'] ?? 0
      let p = v3(c.head.rx * Number(c.params.offset ?? 0.3), -0.01, 0), dir = v3(0, 1, 0)
      for (let i = 0; i < segs.length; i++) {
        const k = (i + 1) / segs.length
        dir.applyAxisAngle(v3(0, 0, 1), (0.04 * Math.sin(ctx.t * 2.1 + i * 0.4) + wave * 0.32 * Math.sin(2 * P * 1.6 * ctx.t - i * 0.55) * k) * 0.35).normalize()
        const q = p.clone().addScaledVector(dir, L)
        segs[i].position.copy(p).lerp(q, 0.5); segs[i].scale.set(1, L, 1); segs[i].quaternion.setFromUnitVectors(v3(0, 1, 0), dir); p = q
      }
      tip.position.copy(p)
    },
  }
})

/** Screen face (eyes and mouth drawn on a display); hides the 3D face. */
const screen = definePart('screen', c => {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 360
  const g = cv.getContext('2d')!, tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace
  const w = Number(c.params.width ?? c.head.rx * 1.45), h = Number(c.params.height ?? c.head.ry * 1.0)
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }))
  const z = c.head.shape === 'box' ? c.head.rz : c.head.rz * 0.92
  const bezel = new THREE.Mesh(roundedBox(w * 1.08, h * 1.1, 0.02, 0.008), flatMaterial(color(c.params.bezel, '#1f1a18'))); bezel.position.set(0, Number(c.params.y ?? 0) * c.head.ry, z); c.anchors.face.add(bezel)
  // The display sits in front of the bezel (the bezel is 0.02 m deep, centred on the head surface).
  mesh.position.set(0, Number(c.params.y ?? 0) * c.head.ry, z + 0.013); c.anchors.face.add(mesh)
  const bg = color(c.params.background, '#183634'), fg = color(c.params.foreground, '#7dffd8')
  return {
    hidesFace: true,
    update(pose) {
      const f = pose.face
      g.fillStyle = bg; g.fillRect(0, 0, 512, 360); g.fillStyle = fg; g.strokeStyle = fg; g.lineWidth = 16; g.lineCap = 'round'
      for (const s of [-1, 1]) {
        const x = 256 + s * 110 + 34 * (f['eye.x'] ?? 0), y = 150 - 26 * (f['eye.y'] ?? 0)
        const lid = s > 0 ? f['lid.L'] : f['lid.R'], eh = 66 * (1 - lid) * (0.55 + 0.45 * (f.pupil ?? 1))
        if ((f.squint ?? 0) > 0.45 || eh < 8) { g.beginPath(); g.arc(x, y + 18, 36, P * 1.15, P * 1.85); g.stroke() }
        else { g.beginPath(); g.ellipse(x, y, 32 * (0.65 + 0.35 * (f.pupil ?? 1)), eh, 0, 0, P * 2); g.fill() }
        const ang = f.browAngle ?? 0, raise = s > 0 ? f['brow.L'] : f['brow.R']
        g.beginPath(); g.moveTo(x - 42, y - 88 - 22 * raise - s * 18 * ang); g.lineTo(x + 42, y - 88 - 22 * raise + s * 18 * ang); g.stroke()
      }
      const sm = f.smile ?? 0, op = f['mouth.open'] ?? 0
      if (op > 0.15) { g.beginPath(); g.ellipse(256, 288, 46 - 10 * op, 10 + 40 * op, 0, 0, P * 2); g.fill() }
      else { g.beginPath(); g.moveTo(190, 284); g.quadraticCurveTo(256, 284 + 64 * sm, 322, 284); g.stroke() }
      tex.needsUpdate = true
    },
  }
})

/** Wheel base for rolling anatomies: spins from pose.travel (deterministic, no simulation). */
const wheel = definePart('wheel', c => {
  const d = c.rig.dims, r = Number(c.params.radius ?? Math.max(0.05, d.pelvisHeight * 0.45))
  const m = c.material({ color: color(c.params.color, '#2a2a30'), roughness: 0.6 })
  const hub = c.material({ color: color(c.params.hub, '#d8d8de'), metalness: 0.5, roughness: 0.35 })
  const g = new THREE.Group(); c.anchors.root.add(g)
  const tire = new THREE.Mesh(new THREE.TorusGeometry(r * 0.78, r * 0.22, 16, 40), m); tire.rotation.y = P / 2; g.add(tire); c.outline(tire)
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r * 0.6, r * 0.25, 24), hub); disc.rotation.z = P / 2; g.add(disc)
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(r * 0.3, r * 1.1, r * 0.12), m); spoke.rotation.y = P / 2; g.add(spoke)
  const strut = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.12, r * 0.16, Math.max(0.01, d.pelvisHeight - r), 12), hub); strut.position.y = r + (d.pelvisHeight - r) / 2; c.anchors.root.add(strut)
  g.position.y = r
  return { update(pose) { g.rotation.x = (pose.travel ?? 0) / r } }
})

const scarf = definePart('scarf', c => {
  const m = c.material({ color: color(c.params.color, '#f45827'), roughness: 0.9 })
  const tr = c.figure.torso.radius, d = c.rig.dims
  const ring = new THREE.Mesh(new THREE.TorusGeometry(tr * 0.55, tr * 0.16, 12, 36), m); ring.rotation.x = P / 2; ring.position.y = d.neck * 0.6; c.anchors.chest.add(ring); c.outline(ring)
  const tail = new THREE.Mesh(roundedBox(tr * 0.3, tr * 1.1, tr * 0.08, 0.02), m); tail.position.set(-tr * 0.25, d.neck * 0.6 - tr * 0.55, tr * 0.6); tail.rotation.z = 0.15; c.anchors.chest.add(tail)
  return { update(_p, ctx) { tail.rotation.x = 0.08 * Math.sin(ctx.t * 2.3) } }
})

// Block (voxel) heads: flat square eyes that blink, two bent hair sprouts, a flat block cap with a visor.
const voxelEyes = definePart('voxel-eyes', c => {
  const m = c.material({ color: color(c.params.color, '#111111'), roughness: 0.6 })
  const s = c.head.rx * Number(c.params.size ?? 0.3), out: THREE.Mesh[] = []
  for (const sd of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(s, s * 1.15, 0.006), m); e.position.copy(c.surf(sd * 0.36, Number(c.params.y ?? 0.06), 0.004)); c.anchors.face.add(e); out.push(e) }
  return { hidesFace: true, update(pose) { out.forEach((e, i) => { e.scale.y = Math.max(0.12, 1 - (pose.face[i ? 'lid.L' : 'lid.R'] ?? 0)) }) } }
})
const sprouts = definePart('sprouts', c => {
  const m = c.material({ color: color(c.params.color, '#111111'), roughness: 0.6 }), w = c.head.rx * 0.08
  for (const sd of [-1, 1]) {
    const a = new THREE.Mesh(new THREE.BoxGeometry(w, c.head.ry * 0.28, w), m); a.position.set(sd * w * 1.4, c.head.ry * 0.14, 0); a.rotation.z = -sd * 0.18; c.anchors['head.top'].add(a)
    const b = new THREE.Mesh(new THREE.BoxGeometry(c.head.rx * 0.18, w, w), m); b.position.set(sd * c.head.rx * 0.11, c.head.ry * 0.27, 0); c.anchors['head.top'].add(b)
  }
  return { hidesHairTop: true }
})
const blockCap = definePart('block-cap', c => {
  const m = c.material({ color: color(c.params.color, '#c0392b'), roughness: 0.8 })
  const top = new THREE.Mesh(new THREE.BoxGeometry(c.head.rx * 2.1, c.head.ry * 0.35, c.head.rz * 2.1), m); top.position.y = c.head.ry * 0.1; c.anchors['head.top'].add(top)
  const v = new THREE.Mesh(new THREE.BoxGeometry(c.head.rx * 1.6, c.head.ry * 0.08, c.head.rz * 0.9), m); v.position.set(0, -c.head.ry * 0.03, c.head.rz * 1.25); c.anchors['head.top'].add(v)
  return { hidesHairTop: true }
})
export const BUILTIN_PARTS: PartDef[] = [hair, hijab, glasses, moustache, beard, apron, kopiah, cap, beret, helmet, bandana, antenna, screen, wheel, scarf, voxelEyes, sprouts, blockCap]

// ---------------------------------------------------------------- figure builder
export function createFigure(recipe: Recipe, rig: Rig, extraParts: readonly PartDef[] = []): ActorAdapter {
  const fig = recipe.style.figure
  if (!isFigure(fig)) throw new Error(`Recipe "${recipe.id}" for actor "${recipe.actor}" has no figure spec. Build it with character({...}).`)
  if (fig.render === 'card') return createCard(recipe, rig)
  const d = rig.dims
  const shading = fig.shading ?? 'standard', detail = fig.detail ?? 1
  const stickArms = fig.arms.style === 'stroke' && fig.torso.shape === 'stroke', stickLegs = fig.legs.limb === 'stroke' && fig.torso.shape === 'stroke'
  const seg = (n: number, min = 6) => Math.max(min, Math.round(n * detail))
  const ell = (rx: number, ry = rx, rz = rx, sg = 40) => ellipsoid(rx, ry, rz, seg(sg))
  const partDefs = new Map<string, PartDef>([...BUILTIN_PARTS, ...extraParts].map(p => [p.name, p]))
  const root = new THREE.Group(); root.name = `figure:${recipe.actor}`
  const anchors = Object.fromEntries([...ANCHOR_NAMES].map(k => { const g = new THREE.Group(); g.name = k; return [k, g] })) as Anchors
  for (const k of ['root', 'pelvis', 'spine', 'chest', 'neck', ...LIMB_JOINTS] as const) root.add(anchors[k])
  const headJoint = new THREE.Group(); root.add(headJoint)
  headJoint.add(anchors.head); anchors.head.position.y = d.headCenter
  anchors.head.add(anchors.face); anchors.head.add(anchors['head.top'])
  anchors['wrist.L'].add(anchors['hand.L']); anchors['wrist.R'].add(anchors['hand.R'])
  anchors['hand.L'].position.y = -d.gripDistance; anchors['hand.R'].position.y = -d.gripDistance
  const ow = fig.outline?.width ?? 0
  const outlineMat = ow > 0 ? outlineMaterial(fig.outline!.color, ow) : null
  const outline = (m: THREE.Mesh) => { if (outlineMat) addOutline(m, outlineMat) }
  const handInk = ow > 0 ? outlineMaterial(fig.outline!.color, ow * 0.6) : null
  const matOf = (s: MaterialSpec | string, repeat: [number, number] = [2, 2]): THREE.Material => styledMaterial(typeof s === 'string' ? fig.materials[s] ?? { color: s } : s, repeat, shading)
  const ink = fig.stroke ? flatMaterial(fig.stroke.color) : flatMaterial('#1b1b1f'), strokeW = fig.stroke?.width ?? 0.012
  const skin = matOf(fig.skin)

  // Head + face surface helpers.
  const r = fig.head.radius, [hsx, hsy, hsz] = fig.head.scale
  const head = { rx: r * hsx, ry: r * hsy, rz: r * hsz, shape: fig.head.shape, material: fig.head.material }
  anchors['head.top'].position.y = head.ry
  const surf = (u: number, v: number, dd = 0) => head.shape === 'box' ? v3(u * head.rx * 0.92, v * head.ry * 0.92, head.rz + dd) : onEllipsoid(head.rx, head.ry, head.rz, u, v, dd)
  const surfQuat = (u: number, v: number) => head.shape === 'box' ? new THREE.Quaternion() : normalQuat(head.rx, head.ry, head.rz, u, v)
  if (head.shape !== 'none') {
    const headMesh = new THREE.Mesh(head.shape === 'box' ? roundedBox(head.rx * 2, head.ry * 2, head.rz * 2, r * 0.3) : ell(head.rx, head.ry, head.rz, 56), (head.material ?? (head.shape === 'box' ? 'top' : 'skin')) === 'top' ? matOf('top') : skin)
    anchors.head.add(headMesh); outline(headMesh)
  }

  // Parts first (they may hide the default face or ears).
  const ctxBase = { three: THREE, figure: fig, rig, head, surf, surfQuat, material: matOf, outline, anchors, shading, detail }
  const parts: PartInstance[] = []
  for (const p of fig.parts) {
    const def = partDefs.get(p.kind)
    if (!def) { console.warn(`[rigo] figure "${recipe.actor}": unknown part kind "${p.kind}" (pass a definePart() to figureAdapterWith)`); continue }
    parts.push(def.build({ ...ctxBase, params: p.params ?? {} }) ?? {})
  }
  const hidesFace = parts.some(p => p.hidesFace), hidesEars = parts.some(p => p.hidesEars)

  // Face features.
  type Eye = { s: number; eye: THREE.Group; pupil: THREE.Group; lid: THREE.Mesh; brow?: THREE.Group; tear: THREE.Mesh; cheek?: THREE.Mesh }
  const eyes: Eye[] = []
  let mouth: THREE.Group | undefined, mouthParts: [THREE.Mesh, THREE.BufferAttribute, Float32Array][] = [], teeth: THREE.Mesh | undefined, tongue: THREE.Mesh | undefined
  const F = fig.face, faceInk = flatMaterial('#160f12'), white = flatMaterial('#fff8ec')
  if (!hidesFace) {
    for (const s of [-1, 1]) {
      const es = F.eyes.size * r
      const eye = new THREE.Group(); eye.position.copy(surf(s * F.eyes.spacing, F.eyes.height, -0.01 * r)); eye.quaternion.copy(surfQuat(s * F.eyes.spacing, F.eyes.height)); anchors.face.add(eye)
      const pupil = new THREE.Group(); eye.add(pupil)
      if (F.eyes.style === 'cartoon' || F.eyes.style === 'sleepy') {
        eye.add(new THREE.Mesh(ell(es * 1.08, es * 1.3, es * 0.2), faceInk))
        const wh = new THREE.Mesh(ell(es, es * 1.22, es * 0.2), white); wh.position.z = es * 0.04; eye.add(wh)
        pupil.position.z = es * 0.14
        pupil.add(new THREE.Mesh(ell(es * 0.66, es * 0.84, es * 0.12), flatMaterial(F.eyes.iris)))
        const pp = new THREE.Mesh(ell(es * 0.38, es * 0.48, es * 0.12), faceInk); pp.position.z = es * 0.02; pupil.add(pp)
        const hl = new THREE.Mesh(ell(es * 0.18, es * 0.2, es * 0.05), white); hl.position.set(-es * 0.22, es * 0.3, es * 0.09); pupil.add(hl)
        if (F.eyes.style === 'sleepy') { const lidShell = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, P * 2, 0, P * 0.42).scale(es * 1.12, es * 1.34, es * 0.3), skin); lidShell.rotation.x = 0.2; eye.add(lidShell) }
        if (F.eyes.lashes) for (const k of [-1, 0, 1]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(es * 0.03, es * 0.015, es * 0.35, 6), faceInk); l.position.set(s * es * (0.75 + 0.15 * k), es * (1.15 - 0.1 * Math.abs(k)), 0); l.rotation.z = -s * (0.5 + 0.25 * k); eye.add(l) }
      } else if (F.eyes.style === 'almond') {
        // Realistic proportions: a small almond white, iris and pupil, a lid crease line.
        const wh = new THREE.Mesh(ell(es * 1.15, es * 0.62, es * 0.16), white); eye.add(wh)
        pupil.position.z = es * 0.1
        pupil.add(new THREE.Mesh(ell(es * 0.5, es * 0.5, es * 0.08), flatMaterial(F.eyes.iris)))
        const pp = new THREE.Mesh(ell(es * 0.24, es * 0.24, es * 0.06), faceInk); pp.position.z = es * 0.03; pupil.add(pp)
        const crease = new THREE.Mesh(new THREE.TorusGeometry(es * 1.05, es * 0.05, 4, 16, Math.PI * 0.8), flatMaterial(F.brows.color)); crease.rotation.z = Math.PI * 0.1; crease.position.y = -es * 0.25; eye.add(crease)
      } else if (F.eyes.style === 'dot') {
        pupil.add(new THREE.Mesh(ell(es * 0.5, es * 0.68, es * 0.14), faceInk))
        const hl = new THREE.Mesh(ell(es * 0.14, es * 0.16, es * 0.05), white); hl.position.set(-es * 0.14, es * 0.22, es * 0.08); pupil.add(hl)
      }
      // Eyes follow the curve of a round head: each part of the eye is bent back by the surface's sag at its offset from
      // the eye centre, so a far eye in three-quarter view stays inside the head's outline instead of standing off it.
      if (head.shape !== 'box') {
        const Rx = Math.max(1e-6, (head.rx + head.rz) / 2), Ry = Math.max(1e-6, (head.ry + head.rz) / 2)
        eye.updateMatrixWorld(true)
        eye.traverse(o => {
          const m = o as THREE.Mesh; if (!m.isMesh || o === eye) return
          const g = m.geometry.clone(), pos = g.attributes.position as THREE.BufferAttribute
          const off = new THREE.Vector3(); let q: THREE.Object3D | null = m; while (q && q !== eye) { off.add(q.position); q = q.parent }
          for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) + off.x, y = pos.getY(i) + off.y; pos.setZ(i, pos.getZ(i) - (x * x) / (2 * Rx) - (y * y) / (2 * Ry)) }
          pos.needsUpdate = true; g.computeVertexNormals(); m.geometry = g
        })
        ;(eye.userData as { sag?: (x: number, y: number) => number }).sag = (x: number, y: number) => (x * x) / (2 * Rx) + (y * y) / (2 * Ry)
      }
      const lidPts: THREE.Vector3[] = []; for (let i = 0; i <= 16; i++) { const t = i / 16; lidPts.push(v3((t - 0.5) * es * 2.1, Math.sin(P * t) * es * 0.35 - es * 0.1, es * 0.25)) }
      const lid = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lidPts), 24, es * 0.09, 6), faceInk); lid.visible = false; eye.add(lid)
      let brow: THREE.Group | undefined
      if (F.brows.style !== 'none') {
        brow = new THREE.Group(); anchors.face.add(brow)
        const bw = es * 1.1, bt = F.brows.style === 'thick' ? es * 0.17 : es * 0.08
        const pts = [v3(-bw, 0, 0), v3(0, bw * 0.28, 0.003), v3(bw, 0, 0)]
        const bm = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, bt, 8), flatMaterial(F.brows.color)); brow.add(bm)
      }
      const tear = new THREE.Mesh(ell(es * 0.18, es * 0.3, es * 0.12), flatMaterial('#6ac3ea')); tear.visible = false; anchors.face.add(tear)
      let cheek: THREE.Mesh | undefined
      if (F.cheeks.blush) { cheek = new THREE.Mesh(ell(es * 0.7, es * 0.36, es * 0.08), new THREE.MeshBasicMaterial({ color: F.cheeks.color, transparent: true, opacity: 0.55 })); cheek.position.copy(surf(s * (F.eyes.spacing + 0.22), F.eyes.height - 0.32, 0.005 * r)); cheek.quaternion.copy(surfQuat(s * (F.eyes.spacing + 0.22), F.eyes.height - 0.32)); anchors.face.add(cheek) }
      eyes.push({ s, eye, pupil, lid, brow, tear, cheek })
    }
    if (F.nose.style !== 'none') {
      const ns = r * (F.nose.style === 'long' ? 0.12 : 0.085)
      const nose = new THREE.Mesh(ell(ns, ns * 0.85, F.nose.style === 'long' ? ns * 1.8 : ns), matOf({ color: F.nose.color ?? fig.skin.color, roughness: 0.7 })); nose.position.copy(surf(0, F.eyes.height - 0.2, 0)); anchors.face.add(nose)
    }
    if (F.mouth.style !== 'none') {
      const mouthY = F.eyes.height - (F.mouth.drop ?? 0.42)
      mouth = new THREE.Group(); mouth.position.copy(surf(0, mouthY, 0.005 * r)); mouth.quaternion.copy(surfQuat(0, mouthY)); anchors.face.add(mouth)
      const mw = r * 0.2
      const lips = new THREE.Mesh(ell(mw, mw * 0.42, mw * 0.14, 28), flatMaterial(F.mouth.lip))
      teeth = new THREE.Mesh(ell(mw * 0.76, mw * 0.12, mw * 0.05, 20), white); teeth.position.set(0, mw * 0.2, mw * 0.12)
      tongue = new THREE.Mesh(ell(mw * 0.5, mw * 0.1, mw * 0.05, 20), flatMaterial('#ec6a5a')); tongue.position.set(0, -mw * 0.2, mw * 0.12)
      for (const o of [lips, teeth, tongue]) { mouth.add(o); mouthParts.push([o, o.geometry.attributes.position as THREE.BufferAttribute, (o.geometry.attributes.position.array as Float32Array).slice()]) }
    }
  }
  if (F.ears && !hidesEars && head.shape !== 'box' && head.shape !== 'none') for (const s of [-1, 1]) { const e = new THREE.Mesh(ell(r * 0.11, r * 0.17, r * 0.09), skin); e.position.set(s * head.rx * 0.97, -head.ry * 0.05, 0); anchors.head.add(e); outline(e) }

  // Neck (skipped for headless/bodiless custom builds).
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(fig.torso.radius * 0.32, fig.torso.radius * 0.38, d.neck + d.headPivot + d.headCenter * 0.4, 20), skin)
  neck.position.y = (d.neck + d.headPivot + d.headCenter * 0.4) / 2; if (fig.head.shape !== 'none' && fig.torso.shape !== 'none' && fig.torso.shape !== 'stroke') anchors.chest.add(neck)

  // Torso (lathe or rounded box), attached to the spine.
  const tr = fig.torso.radius
  const bottomY = d.pelvisHeight - 0.45 * tr, topY = d.pelvisHeight + d.spine + d.chest + d.neck * 0.55
  const th = topY - bottomY
  // Custom silhouette profile ([u, k] from hips to shoulders) or a named shape.
  const torsoShape: (readonly [number, number])[] = fig.torso.profile?.length
    ? [[0, 0], ...fig.torso.profile.map(([u, k]) => [k * tr, u * th] as [number, number]), [0, th]]
    : torsoProfile(fig.torso.shape, th, tr)
  const solidTorso = fig.torso.shape !== 'none' && fig.torso.shape !== 'stroke'
  const torso = new THREE.Mesh(fig.torso.shape === 'box' && !fig.torso.profile ? roundedBox(tr * 2, th, tr * 2 * fig.torso.depth, tr * 0.35) : lathe(torsoShape, seg(64, 6), fig.torso.depth), matOf(fig.torso.material, [3, 2]))
  if (fig.torso.shape === 'box' && !fig.torso.profile) torso.position.y = th / 2
  torso.position.y += bottomY - (d.pelvisHeight + d.spine)
  torso.name = 'torso'; torso.userData = { depth: fig.torso.depth, lathe: !(fig.torso.shape === 'box' && !fig.torso.profile) }
  if (solidTorso) { anchors.spine.add(torso); outline(torso) }
  const boxTorso = solidTorso && fig.torso.shape === 'box' && !fig.torso.profile, torsoDepth = fig.torso.depth
  // Garment details (opt-in): a rolled collar at the neckline, buttons down the front.
  if (solidTorso && fig.torso.collar) { const collar = new THREE.Mesh(new THREE.TorusGeometry(tr * 0.49, tr * 0.098, seg(14, 4), seg(48, 8)), flatMaterial(fig.torso.collar)); collar.rotation.x = P / 2; collar.position.y = d.neck * 0.51; anchors.chest.add(collar) }
  if (solidTorso && fig.torso.buttons && fig.torso.buttons.count > 0) {
    const n = fig.torso.buttons.count, mat = flatMaterial(fig.torso.buttons.color)
    for (let i = 0; i < n; i++) {
      const at = Math.round(3 + (12 * i) / Math.max(1, n - 1)) + 1, [rad, y] = torsoShape[Math.min(torsoShape.length - 2, at)]
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.009, seg(24, 8)), mat); b.position.set(0, y, rad * fig.torso.depth + 0.003); b.rotation.x = P / 2; torso.add(b)
    }
  }
  // Stroke torso: one ink line from the hips to the neck (line-art styles).
  let spineStroke: TaperedTube | undefined
  const inkDot = () => { const m = new THREE.Mesh(ell(strokeW, strokeW, strokeW, 16), ink); root.add(m); return m }
  let spineTip: THREE.Mesh | undefined
  if (fig.torso.shape === 'stroke') { spineStroke = new TaperedTube(seg(12, 4), seg(8, 4), () => strokeW); const m = new THREE.Mesh(spineStroke.geometry, ink); m.frustumCulled = false; root.add(m); spineTip = inkDot() }

  // Rigid limb segments (blocky): two frusta meeting a joint ball of the same radius, so the limb reads as one capsule
  // chain. Their outline hulls leave out the ends that sit inside the joint (and the shoulder or hip ball), so no stroke
  // cuts across the limb at the elbow or knee; the far end keeps its cap.
  const limbSegments = (parent: THREE.Object3D, m: THREE.Material, r0: number, rj: number, r1: number): THREE.Mesh[] => {
    const radial = seg(10, 4)
    return [[r0, rj], [rj, r1]].map(([a, b], k) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(b, a, 1, radial), m); parent.add(mesh)
      const prof = k === 0 ? [new THREE.Vector2(a, -0.5), new THREE.Vector2(b, 0.5)] : [new THREE.Vector2(a, -0.5), new THREE.Vector2(b, 0.5), new THREE.Vector2(b * 0.6, 0.5), new THREE.Vector2(0, 0.5)]
      if (outlineMat) addOutline(mesh, outlineMat, new THREE.LatheGeometry(prof, radial))
      return mesh
    })
  }
  // Arms: sleeves/skin tubes through the elbow, shoulder caps, hands.
  type Arm = { side: 'L' | 'R'; s: number; tubes: { tube: TaperedTube; mesh: THREE.Mesh; from: number; to: number }[]; cap: THREE.Mesh; fingers: { g: THREE.Group; tip: THREE.Group; j: number }[]; thumb?: THREE.Group; segs: THREE.Mesh[]; joint?: THREE.Mesh; mitten?: THREE.Mesh[]; tip?: THREE.Mesh }
  const arms: Arm[] = []
  const ar = fig.arms.radius
  const articulated = fig.arms.hand === 'articulated' && solidTorso
  const clothed: ReturnType<typeof clothedArm>[] = []
  for (const side of ['L', 'R'] as const) {
    if (!rig.joints.some(j => j.id === `shoulder.${side}`)) continue
    if (articulated) { clothed.push(clothedArm({ root, wrist: anchors[`wrist.${side}`], side, rig, torsoRadius: tr, profile: torsoShape, torsoBottom: bottomY - (d.pelvisHeight + d.spine), torsoHeight: th, cloth: matOf(fig.arms.material, [1, 2]), skin, handLength: fig.arms.handSize, detail, outline: fig.outline ? { color: fig.outline.color, width: fig.outline.width } : undefined })); continue }
    const s = side === 'L' ? 1 : -1
    const cloth = matOf(fig.arms.material, [1, 2])
    const tubes: Arm['tubes'] = []
    const addTube = (m: THREE.Material, rad: (u: number) => number, from: number, to: number, line = true) => { const t = new TaperedTube(seg(20), seg(14, 4), rad); const mesh = new THREE.Mesh(t.geometry, m); mesh.frustumCulled = false; root.add(mesh); if (line) outline(mesh); tubes.push({ tube: t, mesh, from, to }) }
    const armStyle = fig.arms.style ?? 'tube'
    const segs: THREE.Mesh[] = []
    // A stroke ends in a round cap (a pen line), not a flat cut.
    const tip = armStyle === 'stroke' && fig.arms.hand === 'none' ? inkDot() : undefined
    if (armStyle === 'stroke') addTube(ink, () => strokeW, 0, 1, false)
    else if (armStyle === 'segments') { const m = fig.arms.sleeve === 'none' ? skin : cloth; segs.push(...limbSegments(root, m, ar, ar * 0.9, ar * 0.8)) }
    else if (armStyle === 'tube') {
      if (fig.arms.sleeve === 'long') addTube(cloth, u => ar * (1.12 - 0.22 * u), 0, 1)
      else { addTube(skin, u => ar * (0.86 - 0.16 * u), 0, 1); if (fig.arms.sleeve === 'short') addTube(cloth, u => ar * (1.18 - 0.05 * u), 0, 0.3) }
    }
    const cap = new THREE.Mesh(ell(armStyle === 'stroke' ? strokeW * 1.05 : ar * (armStyle === 'segments' ? 0.98 : 1.18)), armStyle === 'stroke' ? ink : fig.arms.sleeve === 'none' ? skin : cloth); if (armStyle !== 'none') root.add(cap)
    if (armStyle === 'tube' && fig.arms.sleeve !== 'long') outline(cap)
    // Segmented joints: metal on a robot (robot legs), otherwise the sleeve itself, so a blocky arm reads as one limb.
    const robotJoint = fig.legs.style === 'robot'
    const joint = armStyle === 'segments' ? new THREE.Mesh(ell(ar * (robotJoint ? 0.95 : 0.9)), robotJoint ? matOf({ color: '#3b3f46', metalness: 0.4, roughness: 0.4 }) : fig.arms.sleeve === 'none' ? skin : cloth) : undefined; if (joint) { root.add(joint); outline(joint) }
    if (armStyle === 'segments') { cap.geometry.dispose(); cap.geometry = ell(ar); outline(cap) }
    const hg = anchors[`wrist.${side}`]
    const hs = fig.arms.handSize
    const fingers: Arm['fingers'] = []
    let thumb: THREE.Group | undefined, mitten: THREE.Mesh[] | undefined
    if (fig.arms.hand === 'mitten') {
      // Mitten: palm and finger block meshed as one surface (no stroke across the knuckles), in three curl states
      // swapped by the hand's openness; the thumb is its own piece. Square edges on a box head, round otherwise.
      // Thinner ink than the body, like real hands.
      const round = head.shape !== 'box'
      // A blocky mitten is at least as wide as the forearm it ends, so the hand does not read as a nub.
      const hm = round ? hs : Math.max(hs, (ar * 1.75) / 0.92)
      mitten = MITTEN_CURLS.map(curl => { const me = new THREE.Mesh(mittenGeometry(hm, s, curl, round), skin); me.visible = curl === MITTEN_CURLS[1]; hg.add(me); if (handInk) addOutline(me, handInk); return me })
      thumb = new THREE.Group(); thumb.position.set(-s * hm * 0.06, -hm * 0.42, hm * 0.4); hg.add(thumb)
      const tm = new THREE.Mesh(round ? ell(hm * 0.15, hm * 0.26, hm * 0.15, 16) : roundedBox(hm * 0.28, hm * 0.48, hm * 0.28, hm * 0.09, 3), skin); tm.position.y = -hm * 0.2; thumb.add(tm); if (handInk) addOutline(tm, handInk)
    } else if (fig.arms.hand === 'cartoon') {
      const palm = new THREE.Mesh(ell(hs * 0.42, hs * 0.55, hs * 0.5), skin); palm.position.y = -hs * 0.5; hg.add(palm); outline(palm)
      for (const j of [-1, 0, 1]) {
        const g = new THREE.Group(); g.position.set(0, -hs * 0.95, j * hs * 0.32); hg.add(g)
        const f1 = new THREE.Mesh(ell(hs * 0.15, hs * 0.26, hs * 0.15), skin); f1.position.y = -hs * 0.18; g.add(f1)
        const tip = new THREE.Group(); tip.position.y = -hs * 0.36; g.add(tip)
        const f2 = new THREE.Mesh(ell(hs * 0.14, hs * 0.22, hs * 0.14), skin); f2.position.y = -hs * 0.14; tip.add(f2)
        fingers.push({ g, tip, j })
      }
      thumb = new THREE.Group(); thumb.position.set(-s * hs * 0.1, -hs * 0.45, hs * 0.42); hg.add(thumb)
      const tm = new THREE.Mesh(ell(hs * 0.16, hs * 0.3, hs * 0.16), skin); tm.position.y = -hs * 0.2; thumb.add(tm)
    } else if (fig.arms.hand === 'claw') {
      const mm = matOf({ color: '#9aa0aa', metalness: 0.5, roughness: 0.35 })
      const base = new THREE.Mesh(roundedBox(hs * 0.7, hs * 0.4, hs * 0.7, hs * 0.1), mm); base.position.y = -hs * 0.2; hg.add(base)
      for (const j of [-1, 1]) { const g = new THREE.Group(); g.position.set(0, -hs * 0.4, j * hs * 0.25); hg.add(g); const p = new THREE.Mesh(roundedBox(hs * 0.18, hs * 0.7, hs * 0.14, hs * 0.05), mm); p.position.y = -hs * 0.35; g.add(p); fingers.push({ g, tip: new THREE.Group(), j }) }
    }
    arms.push({ side, s, tubes, cap, fingers, thumb, segs, joint, mitten, tip })
  }

  // Legs.
  type Leg = { side: 'L' | 'R'; tubes: { tube: TaperedTube; to: number }[]; shoe?: THREE.Mesh; shadow: THREE.Mesh; segs: THREE.Mesh[]; joint?: THREE.Mesh; tip?: THREE.Mesh }
  const legs: Leg[] = []
  const lr = fig.legs.radius, legStyle = fig.legs.style
  const shadowTex = radialShadow()
  let skirt: { mesh: THREE.Mesh; pos: THREE.BufferAttribute; rest: Float32Array; length: number } | undefined
  const hasLegs = rig.joints.some(j => j.id === 'hip.L')
  if (hasLegs) {
    for (const side of ['L', 'R'] as const) {
      const tubes: Leg['tubes'] = []
      const add = (m: THREE.Material, rad: (u: number) => number, to: number, line = true) => { const t = new TaperedTube(seg(16), seg(12, 4), rad); const mesh = new THREE.Mesh(t.geometry, m); mesh.frustumCulled = false; root.add(mesh); if (line) outline(mesh); tubes.push({ tube: t, to }) }
      const cloth = matOf(fig.legs.material, [1, 2])
      const limb = fig.legs.limb ?? 'tube', segs: THREE.Mesh[] = []
      let joint: THREE.Mesh | undefined
      if (limb === 'stroke') add(ink, () => strokeW, 1, false)
      else if (limb === 'segments') { const robot = legStyle === 'robot'; segs.push(...limbSegments(root, robot ? matOf({ color: '#8f97a3', metalness: 0.55, roughness: 0.35 }) : cloth, lr * 1.05, lr * 0.9, lr * 0.8)); joint = new THREE.Mesh(ell(lr * (robot ? 0.95 : 0.9)), robot ? matOf({ color: '#3b3f46', metalness: 0.4, roughness: 0.4 }) : cloth); root.add(joint); outline(joint) }
      else if (limb === 'none') { /* drawn by a part */ }
      else if (legStyle === 'pants') add(cloth, u => lr * (1.12 - 0.3 * u), 1)
      else if (legStyle === 'shorts') { add(skin, u => lr * (0.85 - 0.25 * u), 1); add(cloth, u => lr * 1.15, 0.45) }
      else if (legStyle === 'robot') add(matOf({ color: '#8f97a3', metalness: 0.55, roughness: 0.35 }), u => lr * (0.75 - 0.15 * u), 1)
      else if (legStyle === 'skirt') add(skin, u => lr * (0.78 - 0.22 * u), 1)
      else if (legStyle === 'sarong' || legStyle === 'long-skirt') add(skin, u => lr * 0.6, 1)
      const shoe = fig.legs.shoe ? new THREE.Mesh(ell(lr * 0.95, lr * 0.62, d.footLength * 0.6), matOf(fig.legs.shoe)) : undefined; if (shoe) { root.add(shoe); outline(shoe) }
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.26), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })); shadow.rotation.x = -P / 2; shadow.renderOrder = 1; shadow.name = 'rigo:blob-shadow'; root.add(shadow)
      legs.push({ side, tubes, shoe, shadow, segs, joint, tip: limb === 'stroke' && !shoe ? inkDot() : undefined })
    }
    if (legStyle === 'sarong' || legStyle === 'long-skirt' || legStyle === 'skirt') {
      const length = legStyle === 'skirt' ? d.pelvisHeight * 0.55 : d.pelvisHeight - d.ankleHeight * 1.4
      const top = 0.4 * tr, hem = Math.max(tr * 1.02, d.stanceWidth * 1.8 + lr * 1.6)
      const prof: [number, number][] = [[0, -length], [hem, -length], [hem * 1.02, -length + 0.02], [tr * 1.05, -length * 0.35], [tr * 1.0, -0.02], [tr * 0.96, top], [0, top]]
      const geo = lathe(prof, seg(72, 6), fig.torso.depth)
      const mesh = new THREE.Mesh(geo, matOf(fig.legs.material, [4, 2])); anchors.pelvis.add(mesh); outline(mesh)
      skirt = { mesh, pos: geo.attributes.position as THREE.BufferAttribute, rest: (geo.attributes.position.array as Float32Array).slice(), length }
    }
  }
  const bodyShadow = new THREE.Mesh(new THREE.PlaneGeometry(tr * 5, tr * 3.6), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })); bodyShadow.rotation.x = -P / 2; bodyShadow.renderOrder = 1; bodyShadow.name = 'rigo:blob-shadow'; root.add(bodyShadow)

  const landmarks: Record<string, THREE.Vector3> = {}
  const restAnkle = (s: number) => v3(s * d.hipWidth, -(d.pelvisHeight - d.ankleHeight), 0)

  function apply(pose: Pose, ctx: ApplyContext) {
    const w = ctx.world
    setA(anchors.root, pose.root)
    for (const k of ['pelvis', 'spine', 'chest', 'neck'] as const) setA(anchors[k], w[k])
    setA(headJoint, w.head)
    for (const k of LIMB_JOINTS) if (w[k]) setA(anchors[k], w[k])
    // Stick figures: the spine stops below the head and the arms meet a little lower (the rig's neck joint sits inside the head).
    const neckBase = (k: number) => W(w.chest.p).lerp(W(w.neck.p), k)
    if (spineStroke && w.pelvis && w.neck) { spineStroke.update([W(w.pelvis.p), W(w.chest.p), neckBase(0.45)], v3(0, 0, 1)); spineTip?.position.copy(neckBase(0.45)) }
    const f = pose.face
    // Face.
    for (const e of eyes) {
      const lid = e.s > 0 ? f['lid.L'] : f['lid.R'], sq = f.squint ?? 0, open = 1 - lid
      const closed = sq > 0.6 || open < 0.3
      e.lid.visible = closed; for (const ch of e.eye.children) if (ch !== e.lid) ch.visible = !closed
      e.eye.scale.y = Math.max(0.08, open * (1 - 0.55 * sq))
      e.pupil.scale.set(f.pupil ?? 1, f.pupil ?? 1, 1)
      e.pupil.position.x = F.eyes.size * r * 0.32 * (f['eye.x'] ?? 0); e.pupil.position.y = F.eyes.size * r * 0.3 * (f['eye.y'] ?? 0)
      // A pupil looking aside follows the curved eye (its geometry is bent for the centre; the rest of the sag moves it back).
      const sag = (e.eye.userData as { sag?: (x: number, y: number) => number }).sag
      if (sag) e.pupil.position.z = (e.pupil.userData.z0 ??= e.pupil.position.z) - sag(e.pupil.position.x, e.pupil.position.y)
      if (e.brow) {
        const raise = e.s > 0 ? f['brow.L'] : f['brow.R'], ang = f.browAngle ?? 0
        const by = F.eyes.height + F.eyes.size * 1.75 + 0.1 * raise - 0.08 * Math.max(0, ang)
        e.brow.position.copy(surf(e.s * F.eyes.spacing, by, 0.02 * r)); e.brow.quaternion.copy(surfQuat(e.s * F.eyes.spacing, by))
        e.brow.rotateZ(e.s * (0.55 * Math.max(0, ang) - 0.6 * Math.max(0, -ang) - 0.35 * Math.max(0, raise) * (1 - Math.max(0, ang))))
      }
      const tear = f.tear ?? 0; e.tear.visible = tear > 0.05
      if (e.tear.visible) { e.tear.scale.setScalar(tear); e.tear.position.copy(surf(e.s * (F.eyes.spacing + 0.05), F.eyes.height - 0.25 - 0.12 * tear * (0.5 + 0.5 * Math.sin(ctx.t * 3)), 0.03 * r)) }
      if (e.cheek) e.cheek.scale.setScalar(0.65 + 0.55 * (f.cheek ?? 0))
    }
    if (mouth) {
      const mo = f['mouth.open'] ?? 0, sm = f.smile ?? 0, ro = f['mouth.round'] ?? 0
      mouth.scale.set((1 + 0.2 * Math.max(0, sm) - 0.32 * mo * (1 - Math.max(0, sm)) - 0.22 * Math.max(0, -sm)) * (1 - 0.45 * ro), 0.35 + 0.35 * Math.max(0, sm) + 1.8 * mo - 0.2 * Math.max(0, -sm) + 0.4 * ro * mo, 1)
      // Lips pressed together (bilabial consonants) when a lip-sync sets the seal channel.
      if (f.seal) mouth.scale.y *= 1 - 0.82 * f.seal
      if (teeth) teeth.visible = sm > 0.15 && mo > 0.05
      if (tongue) tongue.visible = mo > 0.3
      for (const [o, pos, orig] of mouthParts) { for (let i = 0; i < pos.count; i++) { const x = orig[3 * i] / (r * 0.2); pos.setY(i, orig[i * 3 + 1] + (x * x * r * 0.2 * (0.55 * Math.max(0, sm) + 0.6 * Math.min(0, sm))) / Math.max(0.2, mouth.scale.y)) } pos.needsUpdate = true; void o }
    }
    // Arms.
    const chestQ = new THREE.Quaternion(w.chest.q[0], w.chest.q[1], w.chest.q[2], w.chest.q[3])
    const fwd = v3(0, 0, 1).applyQuaternion(chestQ)
    for (const c of clothed) c.update(w, f, ctx.t)
    for (const a of arms) {
      // Stroke arms start at the base of the neck (classic stick figure); other styles at the shoulder joint.
      const S = stickArms ? neckBase(0.2) : W(w[`shoulder.${a.side}`].p), E = W(w[`elbow.${a.side}`].p), Wr = W(w[`wrist.${a.side}`].p)
      const along = limbPath(S, E, Wr, ar * 1.25)
      for (const t of a.tubes) t.tube.update(limbPoints(along, t.from, t.to), fwd)
      a.tip?.position.copy(Wr)
      a.cap.position.copy(S)
      if (a.segs.length) {
        // A box torso's side face is flat: keep the rigid upper arm (shoulder and elbow balls) outside it, or the arm
        // sinks into the torso and its outline breaks off where it enters.
        // The shoulder ball also stays at the torso's top edge (not perched above it on tall, small-headed builds).
        if (boxTorso) for (const P of [S, E]) {
          const sq = new THREE.Quaternion(...(w.spine.q as [number, number, number, number])), inv = sq.clone().invert()
          const l = P.clone().sub(W(w.spine.p)).applyQuaternion(inv), side = a.s, clear = tr + ar * 0.92
          let moved = false
          if (P === S && l.y > th - ar * 0.8) { l.y = th - ar * 0.8; moved = true }
          if (l.y > 0 && l.y < th && Math.abs(l.z) < tr * torsoDepth + ar * 0.6 && side * l.x < clear) { l.x = side * clear; moved = true }
          if (moved) P.copy(l.applyQuaternion(sq).add(W(w.spine.p)))
        }
        a.cap.position.copy(S); placeSegment(a.segs[0], S, E); placeSegment(a.segs[1], E, Wr); a.joint?.position.copy(E)
      }
      const op = f[`hand.${a.side}.open`] ?? 0.55, pt = f[`hand.${a.side}.point`] ?? 0
      for (const fg of a.fingers) { const curl = (1 - op) * (fg.j === 1 ? 1 - pt : 1); fg.g.rotation.set(0.12 * fg.j * op, 0, -a.s * (curl * 1.0 + 0.06)); fg.tip.rotation.set(0, 0, -a.s * curl * 1.1) }
      if (a.thumb) a.thumb.rotation.set(-0.35 - 0.5 * (1 - op), 0, -a.s * 0.25)
      if (a.mitten) { const curl = (1 - op) + 0.06; let best = 0; MITTEN_CURLS.forEach((c, i) => { if (Math.abs(c - curl) < Math.abs(MITTEN_CURLS[best] - curl)) best = i }); a.mitten.forEach((m, i) => { m.visible = i === best }) }
      landmarks[`grip.${a.side}`] = anchors[`hand.${a.side}`].getWorldPosition(v3())
    }
    if (clothed.length) for (const side of ['L', 'R'] as const) landmarks[`grip.${side}`] = anchors[`hand.${side}`].getWorldPosition(v3())
    // Legs.
    for (const l of legs) {
      const H = W((stickLegs ? w.pelvis : w[`hip.${l.side}`]).p), K = W(w[`knee.${l.side}`].p), A = W(w[`ankle.${l.side}`].p)
      const along = limbPath(H, K, A, lr * 1.25)
      for (const t of l.tubes) t.tube.update(limbPoints(along, 0, t.to), fwd)
      l.tip?.position.copy(A)
      if (l.segs.length) { placeSegment(l.segs[0], H, K); placeSegment(l.segs[1], K, A); l.joint?.position.copy(K) }
      if (l.shoe) { setA(l.shoe, w[`ankle.${l.side}`]); l.shoe.translateY(-d.ankleHeight + lr * 0.55); l.shoe.translateZ(d.footLength * 0.22) }
      const sole = ctx.sockets[`sole.${l.side}`]; landmarks[`sole.${l.side}`] = W(sole)
      const lift = Math.max(0, sole[1]); l.shadow.position.set(sole[0], 0.002, sole[2]); (l.shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - lift * 6)
    }
    if (skirt) {
      const pel = anchors.pelvis, inv = new THREE.Matrix4().compose(pel.position, pel.quaternion, v3(1, 1, 1)).invert()
      const disp = { L: v3(), R: v3() }
      for (const s of ['L', 'R'] as const) { const a = w[`ankle.${s}`]; if (a) disp[s].copy(W(a.p).applyMatrix4(inv)).sub(restAnkle(s === 'L' ? 1 : -1)) }
      const arr = skirt.pos.array as Float32Array, spread = Math.abs(disp.L.z - disp.R.z)
      for (let i = 0; i < skirt.pos.count; i++) {
        const x = skirt.rest[i * 3], y = skirt.rest[i * 3 + 1], z = skirt.rest[i * 3 + 2]
        const h = Math.min(1, Math.max(0, -y / skirt.length)) ** 1.4
        const wl = Math.min(1, Math.max(0, (x + tr * 0.6) / (tr * 1.2))), wr = 1 - wl
        arr[i * 3] = x + h * 0.85 * (wl * disp.L.x + wr * disp.R.x)
        arr[i * 3 + 1] = y + h * 0.35 * Math.max(wl * disp.L.y, wr * disp.R.y, 0)
        arr[i * 3 + 2] = z * (1 + 0.6 * h * spread / Math.max(0.05, tr)) + h * 0.85 * (wl * disp.L.z + wr * disp.R.z)
      }
      skirt.pos.needsUpdate = true; skirt.mesh.geometry.computeVertexNormals()
    }
    bodyShadow.position.set(w.pelvis.p[0], 0.001, w.pelvis.p[2])
    for (const p of parts) p.update?.(pose, { ...ctx, anchors })
    landmarks['head.top'] = W(ctx.sockets['head.top'])
  }

  return { id: `${FIGURE_RENDERER}:three`, object: root, apply, landmarks: () => ({ ...landmarks }), dispose: () => { disposeDeep(root); root.removeFromParent() } }
}

/** The generic figure adapter (built-in parts only). */
export const figureAdapter: AdapterDef = defineAdapter(FIGURE_RENDERER, (r, rig) => createFigure(r, rig))
/** A figure adapter that also knows custom parts. Export it from an adapter module listed in shot({ adapters }). */
export const figureAdapterWith = (parts: readonly PartDef[], recipeId = FIGURE_RENDERER): AdapterDef => defineAdapter(recipeId, (r, rig) => createFigure(r, rig, parts), `${recipeId}#figure+${parts.map(p => p.name).join('+')}`)
export type { PartSpec }
