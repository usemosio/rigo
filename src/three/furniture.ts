// Models for the scene's table and objects, built around the solid the hand grips (same centre). Shared by the
// standalone player and the native Three.js integration.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { SceneObject, SceneTable } from '../scene/index.ts'

const color = (c: string) => new THREE.Color(c)
const mat = (c: THREE.ColorRepresentation, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.53, ...o })
function add(parent: THREE.Object3D, geo: THREE.BufferGeometry, c: THREE.ColorRepresentation, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat(c)); m.position.set(x, y, z); parent.add(m); return m }

/** Table and object models, drawn around the solid the hand grips (same centre). */
export function furnish(root: THREE.Object3D, table: SceneTable | undefined, objects: readonly SceneObject[]) {
  if (table) {
    const top = add(root, new RoundedBoxGeometry(table.size[0], table.size[1], table.size[2], 5, Math.min(0.016, table.size[1] / 2.5)), table.color ?? 0xc48047, ...table.center)
    top.rotation.y = table.yaw ?? 0
    const legH = table.center[1] - table.size[1] / 2
    if (legH > 0.05) for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(top, new THREE.CylinderGeometry(0.032, 0.022, legH, 20), 0x70422c, sx * (table.size[0] / 2 - 0.08), -table.size[1] / 2 - legH / 2, sz * (table.size[2] / 2 - 0.08))
  }
  const topY = table ? table.center[1] + table.size[1] / 2 : 0
  const models = objects.map(o => {
    const g = new THREE.Group(); g.name = 'prop:' + o.id; root.add(g)
    const s = o.shape
    const look = o.look ?? (s.kind === 'cylinder' ? 'bottle' : s.kind === 'sphere' ? 'fruit' : 'box')
    const main = o.color ? color(o.color) : undefined
    if (look === 'plain') {
      add(g, s.kind === 'sphere' ? new THREE.SphereGeometry(s.radius, 40, 28) : s.kind === 'cylinder' ? new THREE.CylinderGeometry(s.radius, s.radius, s.height, 40) : new RoundedBoxGeometry(s.size[0], s.size[1], s.size[2], 4, Math.min(0.006, Math.min(...s.size) / 4)), main ?? 0x9aa3ad)
    } else if (s.kind === 'cylinder' && look === 'magnifier') {
      // Magnifying glass: the gripped cylinder is the handle; the lens ring sits above it.
      const h = s.height / 2, R = Math.max(0.035, s.height * 0.42)
      add(g, new THREE.CylinderGeometry(s.radius, s.radius * 1.1, s.height, 24), main ?? 0x2b2b2b)
      add(g, new THREE.TorusGeometry(R, Math.max(0.006, R * 0.16), 12, 48), 0x1b1b1b, 0, h + R * 1.05)
      const lens = add(g, new THREE.CircleGeometry(R * 0.98, 48), 0xbfe3f2, 0, h + R * 1.05); lens.material.side = THREE.DoubleSide
    } else if (s.kind === 'cylinder' && look === 'cup') {
      const r = s.radius, h = s.height / 2
      const pts = [[0, -h], [r * 0.9, -h], [r, -h + 0.004], [r, h], [r * 0.92, h], [r * 0.9, -h + 0.008], [0, -h + 0.008]]
      add(g, new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 48), main ?? 0xf3efe6).material.side = THREE.DoubleSide
      add(g, new THREE.CylinderGeometry(r * 0.89, r * 0.89, 0.002, 40), 0x9a5a22, 0, h - 0.012)
      add(g, new THREE.TorusGeometry(r, 0.0025, 8, 48), 0x2e7d6b, 0, h - 0.004).rotation.x = Math.PI / 2
    } else if (s.kind === 'cylinder') {
      const r = s.radius, h = s.height / 2, sh = Math.min(h * 0.6, 0.033)
      const pts = [[0, -h], [r * 0.85, -h], [r, -h + 0.005], [r, h - 2 * sh + 0.01], [r * 0.96, h - 2 * sh + 0.017], [r * 0.58, h - sh], [r * 0.58, h - 0.003], [0, h - 0.003]]
      add(g, new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 48), main ?? 0x087d71)
      add(g, new THREE.CylinderGeometry(r * 0.65, r * 0.65, 0.027, 40), 0xf3bb48, 0, h)
      add(g, new THREE.CylinderGeometry(r * 1.004, r * 1.004, Math.min(0.042, s.height * 0.35), 48), 0xffe7ae, 0, -h * 0.25)
    } else if (s.kind === 'sphere') {
      add(g, new THREE.SphereGeometry(s.radius, 48, 32), main ?? 0xff8610)
      const leaf = add(g, new THREE.SphereGeometry(1, 18, 14), 0x437738, -0.015, s.radius * 1.02); leaf.scale.set(s.radius * 0.57, s.radius * 0.1, s.radius * 0.27); leaf.rotation.z = -0.31
    } else {
      const [x, y, z] = s.size
      add(g, new RoundedBoxGeometry(x, y, z, 5, Math.min(0.007, Math.min(x, y, z) / 4)), main ?? 0x425baa)
      add(g, new RoundedBoxGeometry(x + 0.0003, Math.min(0.024, y * 0.25), z + 0.0003, 5, 0.004), 0xffbf38, 0, y * 0.233)
      add(g, new RoundedBoxGeometry(Math.min(0.017, x * 0.25), y + 0.0003, z + 0.0004, 4, 0.003), 0xffc957)
    }
    const r = s.kind === 'box' ? Math.hypot(s.size[0], s.size[2]) / 2.2 : s.radius * 1.15
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color: 0x5b3420, transparent: true, opacity: 0.35, depthWrite: false }))
    shadow.rotation.x = -Math.PI / 2; shadow.position.set(o.at[0], topY + 0.0006, o.at[2]); shadow.name = 'rigo:blob-shadow'; root.add(shadow)
    return { o, g, shadow }
  })
  return (props: Readonly<Record<string, { p: readonly number[]; q: readonly number[] }>>) => {
    for (const m of models) {
      const a = props[m.o.id] ?? { p: m.o.at, q: [0, 0, 0, 1] }
      m.g.position.set(a.p[0], a.p[1], a.p[2]); m.g.quaternion.set(a.q[0], a.q[1], a.q[2], a.q[3])
      // The contact shadow follows the object across the floor (it may be put down elsewhere) and fades as it is lifted.
      const raised = Math.min(1, Math.max(0, (a.p[1] - m.o.at[1]) / 0.01))
      m.shadow.position.x = a.p[0]; m.shadow.position.z = a.p[2]
      m.shadow.visible = raised < 0.999; (m.shadow.material as THREE.MeshBasicMaterial).opacity = 0.35 * (1 - raised)
    }
  }
}

