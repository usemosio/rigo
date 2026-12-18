// Level 2 · procedural modeling helpers (Three.js). Used by the figure renderer and available to custom parts/adapters.
import * as THREE from 'three'
import type { MaterialSpec, Pattern, Shading } from '../author/figure.ts'

export type V2 = readonly [number, number]
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

/** Ellipsoid mesh geometry (unit sphere scaled). */
export const ellipsoid = (rx: number, ry = rx, rz = rx, seg = 40) => new THREE.SphereGeometry(1, seg, Math.max(12, seg * 0.7)).scale(rx, ry, rz)

/** Box with rounded edges (superellipsoid push of a subdivided box). */
export function roundedBox(w: number, h: number, d: number, radius = 0.2, seg = 6): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg)
  const p = g.attributes.position as THREE.BufferAttribute, hw = w / 2, hh = h / 2, hd = d / 2, r = Math.min(radius, hw, hh, hd)
  const inner = v3(hw - r, hh - r, hd - r), q = v3()
  for (let i = 0; i < p.count; i++) {
    q.fromBufferAttribute(p, i)
    const c = v3(Math.max(-inner.x, Math.min(inner.x, q.x)), Math.max(-inner.y, Math.min(inner.y, q.y)), Math.max(-inner.z, Math.min(inner.z, q.z)))
    const n = q.clone().sub(c); if (n.lengthSq() > 1e-12) n.setLength(r)
    p.setXYZ(i, c.x + n.x, c.y + n.y, c.z + n.z)
  }
  g.computeVertexNormals(); return g
}

/** Lathe from [radius, y] points around Y. `depth` scales Z (oval cross-section). */
export function lathe(profile: readonly V2[], seg = 64, depth = 1): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)), seg)
  if (depth !== 1) g.scale(1, 1, depth)
  return g
}

/** Loft through elliptical sections {y, rx, rz, x?, z?} (bottom → top), with caps. */
export function loft(sections: readonly { y: number; rx: number; rz: number; x?: number; z?: number }[], seg = 48): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], uv: number[] = []
  sections.forEach((s, i) => { for (let j = 0; j <= seg; j++) { const a = (j / seg) * Math.PI * 2; pos.push((s.x ?? 0) + Math.sin(a) * s.rx, s.y, (s.z ?? 0) + Math.cos(a) * s.rz); uv.push(j / seg, i / (sections.length - 1)) } })
  for (let i = 0; i < sections.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, b, a + 1, b, b + 1, a + 1) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals()
  return g
}

/** A tube whose radius varies along a polyline. Rebuild positions every frame with `update(points)`. */
export class TaperedTube {
  readonly geometry = new THREE.BufferGeometry()
  private readonly pos: THREE.BufferAttribute
  readonly samples: number
  readonly radial: number
  readonly radius: (u: number) => number
  constructor(samples: number, radial: number, radius: (u: number) => number) {
    this.samples = samples; this.radial = radial; this.radius = radius
    this.pos = new THREE.BufferAttribute(new Float32Array((samples + 1) * (radial + 1) * 3), 3)
    const uv: number[] = [], idx: number[] = []
    for (let i = 0; i <= samples; i++) for (let j = 0; j <= radial; j++) { uv.push(j / radial, i / samples); const n = i * (radial + 1) + j; if (i < samples && j < radial) idx.push(n, n + 1, n + radial + 1, n + 1, n + radial + 2, n + radial + 1) }
    this.geometry.setAttribute('position', this.pos); this.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); this.geometry.setIndex(idx)
    // The UV seam (j = 0 and j = radial) shares positions; outline normals are grouped by topology, not by position,
    // because every vertex starts at the origin before the first update.
    const rep = new Uint32Array((samples + 1) * (radial + 1)); for (let i = 0; i < rep.length; i++) rep[i] = i % (radial + 1) === radial ? i - radial : i
    this.geometry.userData.rigoOutlineRep = rep
  }
  /** Fade the outline to nothing over the first `start` → `end` fraction of the tube (its buried root). */
  outlineFade(start: number, end: number): this {
    const n = (this.samples + 1) * (this.radial + 1), w = new Float32Array(n)
    for (let i = 0; i < n; i++) { const u = Math.floor(i / (this.radial + 1)) / this.samples; w[i] = THREE.MathUtils.smoothstep(u, start, end) }
    this.geometry.userData.rigoOutlineWeight = w; return this
  }
  /** Cross-section frame at the end of the last update (tangent and the transported x axis). */
  readonly endFrame = { t: v3(0, 1, 0), x: v3(1, 0, 0) }
  /**
   * points: centre line (Catmull-Rom through them); ref: a direction used to start the frame (avoids twisting).
   * twist (optional): extra rotation of the cross-section about the tangent along u (e.g. forearm roll).
   */
  update(points: readonly THREE.Vector3[], ref = v3(0, 0, 1), twist?: (u: number) => number) {
    const curve = new THREE.CatmullRomCurve3(points as THREE.Vector3[], false, 'centripetal')
    let prev = ref.clone()
    for (let i = 0; i <= this.samples; i++) {
      const u = i / this.samples, p = curve.getPointAt(u), t = curve.getTangentAt(u).normalize()
      let x = prev.clone().cross(t); if (x.lengthSq() < 1e-8) x = v3(1, 0, 0).cross(t); x.normalize()
      let z = t.clone().cross(x).normalize(); prev = z.clone()
      if (i === this.samples) { this.endFrame.t.copy(t); this.endFrame.x.copy(x) }
      if (twist) { const w = twist(u); if (w) { const c = Math.cos(w), s = Math.sin(w), x2 = x.clone().multiplyScalar(c).addScaledVector(z, s); z = z.clone().multiplyScalar(c).addScaledVector(x, -s); x = x2 } }
      const r = this.radius(u)
      for (let j = 0; j <= this.radial; j++) { const a = (j / this.radial) * Math.PI * 2; this.pos.setXYZ(i * (this.radial + 1) + j, p.x + (x.x * Math.cos(a) + z.x * Math.sin(a)) * r, p.y + (x.y * Math.cos(a) + z.y * Math.sin(a)) * r, p.z + (x.z * Math.cos(a) + z.z * Math.sin(a)) * r) }
    }
    this.pos.needsUpdate = true; this.geometry.computeVertexNormals(); this.geometry.computeBoundingSphere()
    if (this.geometry.attributes.outlineNormal) outlineNormals(this.geometry)
  }
}

/** Torso/garment profiles: radius multipliers along normalized height (0 bottom → 1 top). */
export const PROFILES: Record<string, (u: number) => number> = {
  bean: u => 0.86 + 0.14 * Math.sin(Math.PI * Math.min(1, u * 1.15)) - 0.28 * Math.max(0, u - 0.72) / 0.28,
  pear: u => 1 + 0.12 * Math.sin(Math.PI * Math.min(1, u * 1.6)) - 0.42 * Math.max(0, u - 0.55) / 0.45,
  barrel: u => 0.9 + 0.12 * Math.sin(Math.PI * u),
  column: () => 1,
  box: () => 1,
}
/** Closed lathe profile (with rounded bottom and shoulder) for a torso of height h and radius r. */
export function torsoProfile(shape: string, h: number, r: number, steps = 18): V2[] {
  const f = PROFILES[shape] ?? PROFILES.bean
  const pts: V2[] = [[0, 0]]
  for (let i = 0; i <= steps; i++) { const u = i / steps; const round = u < 0.12 ? Math.sqrt(1 - ((0.12 - u) / 0.12) ** 2) : u > 0.9 ? Math.sqrt(Math.max(0, 1 - ((u - 0.9) / 0.1) ** 2)) * 0.7 + 0.3 : 1; pts.push([r * f(u) * round, u * h]) }
  pts.push([0, h])
  return pts
}

// ---------- procedural textures and materials ----------
const textures = new Map<string, THREE.CanvasTexture>()
function canvasTex(key: string, size: number, draw: (g: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const hit = textures.get(key); if (hit) return hit
  const c = document.createElement('canvas'); c.width = c.height = size
  draw(c.getContext('2d')!, size)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4
  textures.set(key, t); return t
}
const shade = (hex: string, k: number) => { const c = new THREE.Color(hex); c.multiplyScalar(k); return `#${c.getHexString()}` }

/** Seamless pattern textures. Colors: [base, accent, detail]. Deterministic (no randomness). */
export function patternTexture(base: string, p: Pattern): THREE.CanvasTexture | null {
  if (!p || p.kind === 'plain') return null
  const [a, b, c] = [p.colors?.[0] ?? shade(base, 0.6), p.colors?.[1] ?? shade(base, 1.35), p.colors?.[2] ?? shade(base, 0.4)]
  const key = `${p.kind}|${base}|${a}|${b}|${c}`
  return canvasTex(key, 512, (g, s) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s)
    if (p.kind === 'plaid' || p.kind === 'check') {
      const n = p.kind === 'plaid' ? 8 : 6
      for (let k = 0; k < 2; k++) {
        for (let i = 0; i < n; i++) { g.fillStyle = a + '66'; g.fillRect(i * s / n, 0, s / n * 0.32, s); g.fillStyle = b + '55'; g.fillRect(i * s / n + s / n * 0.55, 0, s / n * 0.06, s); g.fillStyle = c + '44'; g.fillRect(i * s / n + s / n * 0.7, 0, s / n * 0.03, s) }
        g.translate(s, 0); g.rotate(Math.PI / 2)
      }
    } else if (p.kind === 'stripes') {
      for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(0, i * s / 10, s, s / 20) }
    } else if (p.kind === 'dots') {
      g.fillStyle = b; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.beginPath(); g.arc((i + (j % 2) * 0.5) * s / 8, (j + 0.5) * s / 8, s / 40, 0, Math.PI * 2); g.fill() }
    } else if (p.kind === 'knit') {
      g.strokeStyle = a + '88'; g.lineWidth = 3; for (let i = 0; i < 32; i++) { g.beginPath(); g.moveTo(i * s / 32, 0); g.lineTo(i * s / 32, s); g.stroke() }
    } else if (p.kind === 'batik') {
      // Kawung-like motif: four-petal ovals on a grid with dotted borders (original procedural design).
      const n = 4, cell = s / n
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const cx = (i + 0.5) * cell, cy = (j + 0.5) * cell
        for (const [dx, dy, rot] of [[0, -0.22, 0], [0, 0.22, 0], [-0.22, 0, Math.PI / 2], [0.22, 0, Math.PI / 2]] as const) {
          g.save(); g.translate(cx + dx * cell, cy + dy * cell); g.rotate(rot); g.beginPath(); g.ellipse(0, 0, cell * 0.11, cell * 0.2, 0, 0, Math.PI * 2); g.fillStyle = a; g.fill(); g.lineWidth = 3; g.strokeStyle = c; g.stroke()
          g.beginPath(); g.ellipse(0, 0, cell * 0.04, cell * 0.09, 0, 0, Math.PI * 2); g.fillStyle = b; g.fill(); g.restore()
        }
        g.fillStyle = c; g.beginPath(); g.arc(cx, cy, cell * 0.05, 0, Math.PI * 2); g.fill()
        g.fillStyle = b; for (let k = 0; k < 8; k++) { g.beginPath(); g.arc(i * cell + k * cell / 8, j * cell, 2.5, 0, Math.PI * 2); g.fill() }
      }
    } else if (p.kind === 'floral') {
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
        const cx = (i + (j % 2) * 0.5) * s / 5, cy = (j + 0.5) * s / 5
        for (let k = 0; k < 5; k++) { const ang = (k / 5) * Math.PI * 2; g.beginPath(); g.ellipse(cx + Math.cos(ang) * 14, cy + Math.sin(ang) * 14, 11, 7, ang, 0, Math.PI * 2); g.fillStyle = b; g.fill() }
        g.beginPath(); g.arc(cx, cy, 7, 0, Math.PI * 2); g.fillStyle = a; g.fill()
      }
    }
  })
}

const materials = new Map<string, THREE.MeshStandardMaterial>()
/** Material from a serializable spec, cached by value. `repeat` controls pattern density per UV unit. */
let toonRamp: THREE.DataTexture | null = null, clayBump: THREE.CanvasTexture | null = null
/** Three-band ramp for cel shading. */
export function toonGradient(): THREE.DataTexture {
  if (toonRamp) return toonRamp
  const t = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 180, 180, 180, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat)
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true
  return (toonRamp = t)
}
/** Soft procedural bumps (thumbprints, lumps) for clay. Deterministic. */
export function clayBumpTexture(): THREE.CanvasTexture {
  if (clayBump) return clayBump
  const c = document.createElement('canvas'); c.width = c.height = 256
  const g = c.getContext('2d')!; g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256)
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 220; i++) { const x = rnd() * 256, y = rnd() * 256, r = 4 + rnd() * 16, v = 110 + Math.floor(rnd() * 40); const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${v},${v},${v},0.55)`); gr.addColorStop(1, 'rgba(128,128,128,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill() }
  for (let i = 0; i < 40; i++) { const x = rnd() * 256, y = rnd() * 256; g.strokeStyle = 'rgba(100,100,100,0.35)'; g.lineWidth = 1; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(x, y, 3 + k * 2.2, 0.3, 2.6); g.stroke() } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3)
  return (clayBump = t)
}
/** A material in one of the rendering techniques (cached like materialFrom). */
export function styledMaterial(spec: MaterialSpec, repeat: [number, number] = [2, 2], shading: Shading = 'standard'): THREE.Material {
  const tech = spec.shading ?? shading
  if (tech === 'standard') return materialFrom(spec, repeat)
  const key = JSON.stringify([spec, repeat, tech])
  const hit = styled.get(key); if (hit) return hit
  const base = materialFrom({ ...spec, shading: undefined }, repeat)
  const color = base.map ? '#ffffff' : spec.color, map = base.map
  let m: THREE.Material
  if (tech === 'toon') m = new THREE.MeshToonMaterial({ color, map, gradientMap: toonGradient(), ...(spec.emissive ? { emissive: new THREE.Color(spec.emissive) } : {}) })
  else if (tech === 'flat') m = new THREE.MeshBasicMaterial({ color, map })
  else if (tech === 'clay') m = new THREE.MeshStandardMaterial({ color, map, roughness: 0.92, metalness: 0, bumpMap: clayBumpTexture(), bumpScale: 6 })
  else m = new THREE.MeshStandardMaterial({ color, map, roughness: spec.roughness ?? 0.7, metalness: spec.metalness ?? 0.05, flatShading: true })
  m.userData.rigoCached = true
  styled.set(key, m); return m
}
const styled = new Map<string, THREE.Material>()

export function materialFrom(spec: MaterialSpec, repeat: [number, number] = [2, 2]): THREE.MeshStandardMaterial {
  const key = JSON.stringify([spec, repeat])
  const hit = materials.get(key); if (hit) return hit
  const tex = spec.pattern ? patternTexture(spec.color, spec.pattern) : null
  let map: THREE.Texture | null = null
  if (tex) { map = tex.clone(); map.repeat.set(repeat[0] * (spec.pattern?.scale ?? 1), repeat[1] * (spec.pattern?.scale ?? 1)); map.needsUpdate = true }
  const m = new THREE.MeshStandardMaterial({ color: map ? '#ffffff' : spec.color, map, roughness: spec.roughness ?? 0.82, metalness: spec.metalness ?? 0, ...(spec.emissive ? { emissive: new THREE.Color(spec.emissive) } : {}) })
  m.userData.rigoCached = true
  materials.set(key, m); return m
}
export const flatMaterial = (color: string) => new THREE.MeshBasicMaterial({ color })

/**
 * Outline extrusion normals. Many meshes duplicate vertices along seams (box faces, cylinder rims and caps, a tube's UV
 * seam) with different shading normals; pushing each copy along its own normal tears the inverted hull open into
 * cracks, offset strokes and spikes. `outlineNormal` is the average normal of all vertices that share a position, so
 * every copy moves together and the hull stays closed. Its length (≥ 1, at most 2) is a miter factor: the hull keeps
 * the full width across each face that meets at a hard edge. Shading normals are untouched (creases stay sharp).
 * Groups of coincident vertices are cached on the geometry, so deforming geometry (TaperedTube) refreshes cheaply.
 * `geometry.userData.rigoOutlineWeight` (one value per vertex, 0..1) thins the line locally, e.g. to 0 on the part of a
 * limb buried in the torso, whose hull would otherwise poke through the torso as stray strokes.
 */
export function outlineNormals(g: THREE.BufferGeometry): THREE.BufferAttribute {
  const pos = g.attributes.position as THREE.BufferAttribute
  if (!g.attributes.normal) g.computeVertexNormals()
  const nor = g.attributes.normal as THREE.BufferAttribute, n = pos.count
  let rep = g.userData.rigoOutlineRep as Uint32Array | undefined
  if (!rep || rep.length !== n) {
    rep = new Uint32Array(n)
    if (!g.boundingBox) g.computeBoundingBox()
    const size = g.boundingBox!.getSize(v3()), q = Math.max(size.x, size.y, size.z, 1e-6) * 1e-5, seen = new Map<string, number>()
    for (let i = 0; i < n; i++) {
      const k = `${Math.round(pos.getX(i) / q)},${Math.round(pos.getY(i) / q)},${Math.round(pos.getZ(i) / q)}`
      const r = seen.get(k); if (r === undefined) { seen.set(k, i); rep[i] = i } else rep[i] = r
    }
    g.userData.rigoOutlineRep = rep
  }
  let attr = g.attributes.outlineNormal as THREE.BufferAttribute | undefined
  if (!attr || attr.count !== n) { attr = new THREE.BufferAttribute(new Float32Array(n * 3), 3); g.setAttribute('outlineNormal', attr) }
  const acc = new Float32Array(n * 3), lo = new Float32Array(n).fill(1)
  const nx = (i: number) => nor.getX(i), ny = (i: number) => nor.getY(i), nz = (i: number) => nor.getZ(i)
  for (let i = 0; i < n; i++) { const r = rep[i] * 3, l = Math.hypot(nx(i), ny(i), nz(i)) || 1; acc[r] += nx(i) / l; acc[r + 1] += ny(i) / l; acc[r + 2] += nz(i) / l }
  for (let i = 0; i < n; i++) if (rep[i] === i) { const r = i * 3, l = Math.hypot(acc[r], acc[r + 1], acc[r + 2]); if (l > 1e-9) { acc[r] /= l; acc[r + 1] /= l; acc[r + 2] /= l } }
  for (let i = 0; i < n; i++) { const r = rep[i] * 3, l = Math.hypot(nx(i), ny(i), nz(i)) || 1; const d = (acc[r] * nx(i) + acc[r + 1] * ny(i) + acc[r + 2] * nz(i)) / l; if (d < lo[rep[i]]) lo[rep[i]] = d }
  const wt = g.userData.rigoOutlineWeight as Float32Array | undefined
  for (let i = 0; i < n; i++) { const r = rep[i], k = (wt && wt.length === n ? wt[i] : 1) / Math.max(0.5, lo[r]); attr.setXYZ(i, acc[r * 3] * k, acc[r * 3 + 1] * k, acc[r * 3 + 2] * k) }
  attr.needsUpdate = true
  return attr
}
/** Median of the scale of a matrix's three axes (a robust "uniform" scale under squash/stretch). */
function medianScale(m: THREE.Matrix4): number {
  const e = m.elements, a = Math.hypot(e[0], e[1], e[2]), b = Math.hypot(e[4], e[5], e[6]), c = Math.hypot(e[8], e[9], e[10])
  return Math.max(Math.min(a, b), Math.min(Math.max(a, b), c))
}

/**
 * Outline material: draws back faces pushed out (consistent cartoon line on any mesh). The push happens in view space
 * along the mesh's `outlineNormal` (see `outlineNormals`), so a mesh's own non-uniform scale (a stretched limb segment,
 * an ellipsoid made by scaling a sphere) does not thin or thicken the line; `width` is in world units, scaled by the
 * uniform scale of the mesh's parents (scale an actor, its line scales with it). Use with `addOutline`.
 * `depthBias` (in widths) pushes the hull back along the view ray: the line stays in the same place on screen, but a
 * hull that only grazes out of a neighbouring surface (a sleeve seated inside the shirt) stays hidden behind it.
 */
export function outlineMaterial(color: string, width: number, depthBias = 0.25): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide })
  const scale = { value: 1 }, w = width.toFixed(5), b = depthBias.toFixed(3)
  m.userData.rigoOutline = { color, width, depthBias, scale }
  m.onBeforeCompile = sh => {
    sh.uniforms.rigoOutlineScale = scale
    sh.vertexShader = 'attribute vec3 outlineNormal;\nuniform float rigoOutlineScale;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  { float k = length(outlineNormal); if (k > 0.0) {
    mvPosition.xyz += normalize(normalMatrix * outlineNormal) * (${w} * rigoOutlineScale * k);
    vec3 away = projectionMatrix[3][3] == 1.0 ? vec3(0.0, 0.0, -1.0) : normalize(mvPosition.xyz);
    mvPosition.xyz += away * (${w} * rigoOutlineScale * ${b});
    gl_Position = projectionMatrix * mvPosition; } }`)
  }
  m.customProgramCacheKey = () => `rigo-outline3-${w}-${b}`
  return m
}
/**
 * Add an outline mesh sharing `mesh`'s geometry, or `hull` when given (e.g. a limb segment without the end caps that
 * sit inside a joint). Computes `outlineNormal` if missing. An outline material made by
 * `outlineMaterial` is instanced per mesh (same shader program) so each outline gets its own parent-scale uniform.
 */
export function addOutline(mesh: THREE.Mesh, mat: THREE.Material, hull: THREE.BufferGeometry = mesh.geometry): THREE.Mesh {
  const spec = mat.userData?.rigoOutline as { color: string; width: number; depthBias: number } | undefined
  const own = spec ? outlineMaterial(spec.color, spec.width, spec.depthBias) : mat
  if (!hull.attributes.outlineNormal) outlineNormals(hull)
  const o = new THREE.Mesh(hull, own); o.renderOrder = -1; o.frustumCulled = mesh.frustumCulled; mesh.add(o)
  const sc = own.userData?.rigoOutline?.scale as { value: number } | undefined
  if (sc) o.onBeforeRender = () => { sc.value = mesh.parent ? medianScale(mesh.parent.matrixWorld) : 1 }
  return o
}

/** Place a point on the front of an ellipsoid head: u,v in [-1,1] (x right, y up), d = offset along normal. */
export function onEllipsoid(rx: number, ry: number, rz: number, u: number, v: number, d = 0): THREE.Vector3 {
  const zz = Math.sqrt(Math.max(0.0005, 1 - u * u - v * v))
  const p = v3(u * rx, v * ry, zz * rz)
  const n = v3(p.x / (rx * rx), p.y / (ry * ry), p.z / (rz * rz)).normalize()
  return p.addScaledVector(n, d)
}
/** Orientation that makes +Z follow the ellipsoid normal at (u, v). */
export function normalQuat(rx: number, ry: number, rz: number, u: number, v: number): THREE.Quaternion {
  const p = onEllipsoid(rx, ry, rz, u, v)
  const n = v3(p.x / (rx * rx), p.y / (ry * ry), p.z / (rz * rz)).normalize()
  return new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), n)
}

/** Mirror a builder across X (symmetry): build(sign) for sign = −1 (right) and +1 (left). */
export function mirrored<T>(build: (sign: 1 | -1) => T): [T, T] { return [build(-1), build(1)] }

/** Dispose geometries and non-shared materials under an object (cached materials are kept for reuse). */
export function disposeDeep(o: THREE.Object3D): void {
  o.traverse(x => {
    const m = x as THREE.Mesh
    if (!m.geometry?.userData?.rigoCached) m.geometry?.dispose()
    const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []
    for (const mm of mats) if (!mm.userData?.rigoCached) mm.dispose()
  })
}
export { limbPath, limbPoints, type LimbPath } from './limb.ts'
