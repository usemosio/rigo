// Union of rounded boxes as one closed surface (signed distance field + surface nets).
// Several overlapping blocks drawn as separate meshes each get their own outline hull, which pokes out through the
// neighbouring block as internal strokes and doubled lines. Meshing the union gives one manifold surface: one hull,
// strokes only on the real silhouette and creases. Deterministic (fixed grid, no randomness).
import * as THREE from 'three'

export interface SdfBox {
  /** Full size [w, h, d]. */
  readonly size: readonly [number, number, number]
  /** Centre [x, y, z]. */
  readonly at: readonly [number, number, number]
  /** Rotation about Z (radians), applied about the centre. */
  readonly rotZ?: number
  /** Edge radius (clamped to half the smallest side). */
  readonly radius?: number
}

function boxSdf(b: SdfBox): (x: number, y: number, z: number) => number {
  const [w, h, d] = b.size, r = Math.min(b.radius ?? Math.min(w, h, d) * 0.25, w / 2, h / 2, d / 2) * 0.999
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r, c = Math.cos(-(b.rotZ ?? 0)), s = Math.sin(-(b.rotZ ?? 0))
  const [cx, cy, cz] = b.at
  return (x, y, z) => {
    const px = x - cx, py = y - cy, lz = z - cz
    const lx = c * px - s * py, ly = s * px + c * py
    const qx = Math.abs(lx) - hx, qy = Math.abs(ly) - hy, qz = Math.abs(lz) - hz
    const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0)
    return Math.hypot(ox, oy, oz) + Math.min(Math.max(qx, qy, qz), 0) - r
  }
}

/**
 * Mesh the union of rounded boxes. `cell` is the grid spacing (default: a third of the thinnest box, kept between
 * 1/72 and 1/36 of the largest extent). Vertices are projected onto the exact surface, so flat faces stay flat
 * and rounded edges keep their radius. Normals come from the field's gradient.
 */
export function roundedBoxUnion(boxes: readonly SdfBox[], cell?: number): THREE.BufferGeometry {
  const fs = boxes.map(boxSdf)
  const f = (x: number, y: number, z: number) => { let m = Infinity; for (const g of fs) { const v = g(x, y, z); if (v < m) m = v } return m }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (const b of boxes) {
    // Axis-aligned extent of the (possibly Z-rotated) box.
    const c = Math.abs(Math.cos(b.rotZ ?? 0)), sn = Math.abs(Math.sin(b.rotZ ?? 0)), [w, hh, d] = b.size
    const e = [(c * w + sn * hh) / 2, (sn * w + c * hh) / 2, d / 2]
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], b.at[k] - e[k]); hi[k] = Math.max(hi[k], b.at[k] + e[k]) }
  }
  const ext = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), thin = Math.min(...boxes.map(b => Math.min(...b.size)))
  const h = cell ?? Math.max(ext / 72, Math.min(thin / 3, ext / 36))
  for (let k = 0; k < 3; k++) { lo[k] -= h * 1.5; hi[k] += h * 1.5 }
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k)
  // Narrow band: the field is 1-Lipschitz, so a coarse sample (every C cells) bounds the fine ones around it. Fine
  // points whose coarse neighbour is far from the surface keep that value (only its sign is ever used: a sign change
  // needs both ends within one cell of the surface); points near the surface are evaluated exactly.
  const C = 4, cx = Math.ceil((nx - 1) / C) + 1, cy = Math.ceil((ny - 1) / C) + 1, cz = Math.ceil((nz - 1) / C) + 1
  const coarse = new Float32Array(cx * cy * cz)
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) coarse[i + cx * (j + cy * k)] = f(lo[0] + i * C * h, lo[1] + j * C * h, lo[2] + k * C * h)
  const band = h * (C * 0.5 * Math.sqrt(3) + 2)
  const val = new Float32Array(nx * ny * nz)
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const dc = coarse[Math.round(i / C) + cx * (Math.round(j / C) + cy * Math.round(k / C))]
    val[at(i, j, k)] = Math.abs(dc) > band ? dc : f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h)
  }

  const grad = (x: number, y: number, z: number, d: number, out: THREE.Vector3) => {
    const e = h * 0.02
    return out.set(f(x + e, y, z) - d, f(x, y + e, z) - d, f(x, y, z + e) - d).normalize()
  }
  // One vertex per cell that the surface crosses: the mean of the edge crossings, then projected onto the surface.
  const vid = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1)
  const cid = (i: number, j: number, k: number) => i + (nx - 1) * (j + (ny - 1) * k)
  const pos: number[] = [], nor: number[] = [], g = new THREE.Vector3()
  const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]]
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]
  const coff = corners.map(([a, b, d]) => a + nx * (b + ny * d))
  const cv = new Float32Array(8)
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let inside = 0
    const base = at(i, j, k)
    for (let c = 0; c < 8; c++) { cv[c] = val[base + coff[c]]; if (cv[c] < 0) inside++ }
    if (inside === 0 || inside === 8) continue
    let sx = 0, sy = 0, sz = 0, n = 0
    for (let e = 0; e < 12; e++) {
      const a = edges[e][0], b = edges[e][1]
      if ((cv[a] < 0) === (cv[b] < 0)) continue
      const t = cv[a] / (cv[a] - cv[b]), A = corners[a], B = corners[b]
      sx += A[0] + (B[0] - A[0]) * t; sy += A[1] + (B[1] - A[1]) * t; sz += A[2] + (B[2] - A[2]) * t; n++
    }
    let x = lo[0] + (i + sx / n) * h, y = lo[1] + (j + sy / n) * h, z = lo[2] + (k + sz / n) * h
    let d = f(x, y, z)
    for (let it = 0; it < 3 && Math.abs(d) > h * 1e-3; it++) { grad(x, y, z, d, g); x -= g.x * d; y -= g.y * d; z -= g.z * d; d = f(x, y, z) }
    grad(x, y, z, d, g)
    vid[cid(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(g.x, g.y, g.z)
  }
  // One quad per grid edge with a sign change, joining the four cells around it.
  const idx: number[] = []
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d) }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v0 = val[at(i, j, k)] < 0
    if (i < nx - 1 && v0 !== (val[at(i + 1, j, k)] < 0)) quad(vid[cid(i, j - 1, k - 1)], vid[cid(i, j, k - 1)], vid[cid(i, j, k)], vid[cid(i, j - 1, k)], !v0)
    if (j < ny - 1 && v0 !== (val[at(i, j + 1, k)] < 0)) quad(vid[cid(i - 1, j, k - 1)], vid[cid(i - 1, j, k)], vid[cid(i, j, k)], vid[cid(i, j, k - 1)], !v0)
    if (k < nz - 1 && v0 !== (val[at(i, j, k + 1)] < 0)) quad(vid[cid(i - 1, j - 1, k)], vid[cid(i, j - 1, k)], vid[cid(i, j, k)], vid[cid(i - 1, j, k)], !v0)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  geo.setIndex(idx)
  return geo
}
