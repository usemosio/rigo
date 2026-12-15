import * as THREE from 'three'
import type { Anchor, Q, V3 } from '../core/index.ts'

export const vec = (p: V3 | readonly number[]) => new THREE.Vector3(p[0], p[1], p[2])
export const quat = (q: Q) => new THREE.Quaternion(q[0], q[1], q[2], q[3])
export const setAnchor = (o: THREE.Object3D, a: Anchor) => { o.position.set(a.p[0], a.p[1], a.p[2]); o.quaternion.set(a.q[0], a.q[1], a.q[2], a.q[3]) }
export const mat = (color: THREE.ColorRepresentation, opt: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.84, ...opt })
export const flat = (color: THREE.ColorRepresentation) => new THREE.MeshBasicMaterial({ color })
export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const el = document.createElement('canvas'); el.width = w; el.height = h
  draw(el.getContext('2d')!)
  const t = new THREE.CanvasTexture(el); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return t
}
/** Woven check texture (shirt / sarong). */
export function plaid(base: string, stripes: [number, number, string][], n = [10, 4]): THREE.CanvasTexture {
  return canvasTexture(1024, 1024, g => {
    g.fillStyle = base; g.fillRect(0, 0, 1024, 1024)
    for (let k = 0; k < 2; k++) {
      const count = n[k], w = 1024 / count
      for (let i = 0; i <= count; i++) for (const [x, b, col] of stripes) { g.fillStyle = col; g.fillRect((i + x + 0.5) * w - w, 0, b * w, 1024) }
      g.translate(1024, 0); g.rotate(Math.PI / 2)
    }
  })
}
export const PLAIDS: Record<string, { base: string; stripes: [number, number, string][]; n: [number, number] }> = {
  'red-plaid': { base: '#e83322', stripes: [[-0.13, 0.27, '#680f1945'], [-0.055, 0.064, '#250e1888'], [0.08, 0.04, '#ffb688ad'], [0.46, 0.02, '#fff1c552']], n: [10, 4] },
  'green-plaid': { base: '#2f8a4a', stripes: [[-0.13, 0.27, '#0f3a1d55'], [-0.055, 0.064, '#0e251888'], [0.08, 0.04, '#d6f5b0ad'], [0.46, 0.02, '#fff1c552']], n: [10, 4] },
  'blue-plaid': { base: '#2a5fae', stripes: [[-0.13, 0.27, '#0b204a55'], [-0.055, 0.064, '#0e182588'], [0.08, 0.04, '#b9d8ffad'], [0.46, 0.02, '#fff1c552']], n: [10, 4] },
  'blue-check': { base: '#1a4f71', stripes: [[-0.13, 0.27, '#04193990'], [-0.055, 0.064, '#250e1888'], [0.08, 0.04, '#98d4ebbb'], [0.46, 0.02, '#fff1c552']], n: [14, 6] },
  'maroon-check': { base: '#6e1f2b', stripes: [[-0.13, 0.27, '#2a050c90'], [-0.055, 0.064, '#250e1888'], [0.08, 0.04, '#f0b8a0bb'], [0.46, 0.02, '#fff1c552']], n: [14, 6] },
}
export function radialShadow(): THREE.CanvasTexture {
  return canvasTexture(256, 256, g => {
    const f = g.createRadialGradient(128, 128, 1, 128, 128, 127)
    f.addColorStop(0, '#3a1a0899'); f.addColorStop(0.45, '#4a200840'); f.addColorStop(1, '#4a200800')
    g.fillStyle = f; g.fillRect(0, 0, 256, 256)
  })
}
/** Dispose every geometry/material/texture under an object. */
export function disposeDeep(o: THREE.Object3D): void {
  o.traverse(x => {
    const m = x as THREE.Mesh
    if (m.geometry) m.geometry.dispose()
    const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []
    for (const mm of mats) { for (const v of Object.values(mm)) if (v instanceof THREE.Texture) v.dispose(); mm.dispose() }
  })
}
