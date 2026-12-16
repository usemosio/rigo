// Scene direction for Pak Arif · three objects: set dressing, object models, camera per view, expressions,
// blinks and lip-sync to the bundled dialogue. Everything here is specific to this film; the engine does the
// walking, reaching, grasping, carrying and returning (see @usemosio/rigo and @usemosio/rigo/locomotion).
// Ported from the Pak Arif V5 reference (trio/demo.ts, trio/objects.ts, trio/acting.ts).
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { EXPRESSIONS, NEUTRAL, type Anchor, type HandledObject, type Support } from '@usemosio/rigo'
import phones from './assets/phones.json' with { type: 'json' }

const ramp = (x: number, a: number, b: number) => T.MathUtils.smoothstep(x, a, b)
const up = (t: number, a: number, b: number) => ramp(t, a, b)
const gate = (t: number, a: number, b: number, c: number, d: number) => up(t, a, b) - up(t, c, d)

// ------------------------------------------------------------------ lip-sync (jaw opening, lip rounding, corner pull)
const SHAPES: Record<string, [number, number, number]> = { ɛ: [0.42, 0.06, 0.57], ɡ: [0.23, 0.05, 0.25], a: [0.85, 0.03, 0.12], o: [0.61, 0.97, 0], u: [0.29, 1, 0], i: [0.25, 0, 0.86], ə: [0.43, 0.15, 0.2], e: [0.37, 0.02, 0.53], w: [0.22, 0.9, 0], s: [0.09, 0, 0.44], h: [0.44, 0.55, 0.04], l: [0.31, 0.2, 0.1], k: [0.28, 0.06, 0.12], n: [0.18, 0, 0.38], d: [0.18, 0, 0.25], t: [0.13, 0, 0.36], m: [0, 0, 0], b: [0, 0, 0], p: [0, 0, 0] }
export function speak(f: Record<string, number>, t: number, list: readonly (readonly [number, number, string])[] = phones as [number, number, string][]) {
  let sum = 0, jaw = 0, round = 0, wide = 0, seal = 0
  const P = list
  for (let i = 0; i < P.length; i++) {
    const [a, b, p] = P[i]
    const ph = p === 'ˈ' ? P[i + 1]?.[2] : p
    const v = SHAPES[ph]; if (!v) continue
    const x = gate(t, a - 0.069, a - 0.012, b - 0.018, b + 0.046)
    if ('bmp'.includes(String(ph))) seal = Math.max(seal, x)
    sum += x; jaw += x * v[0]; round += x * v[1]; wide += x * v[2]
  }
  if (sum > 0.001) {
    const k = Math.min(1, sum)
    f['mouth.open'] = T.MathUtils.lerp(f['mouth.open'], jaw / sum, k) * (1 - seal)
    f['mouth.round'] = T.MathUtils.lerp(f['mouth.round'], round / sum, k)
    f.smile = T.MathUtils.lerp(f.smile, wide / sum + 0.18 * f.smile, k) * (1 - seal)
    f.seal = seal
  }
}

// ------------------------------------------------------------------ face direction
const BLINKS = [0.66, 1.67, 3.77, 5.61, 7.51, 9.22, 10.31, 12.67, 14.68, 15.73]
export function directFace(t: number, engine: Readonly<Record<string, number>>, lift: number, lean: number): Record<string, number> {
  const f: Record<string, number> = { ...NEUTRAL }
  const smile = up(t, 14.66, 15.43), spark = gate(t, 1.28, 1.69, 1.84, 2.38)
  for (const [expr, amount] of Object.entries({ happy: 0.52 + 0.36 * lift, surprise: 0.43 * spark, joy: 0.71 * smile })) {
    const e = (EXPRESSIONS as Record<string, Record<string, number>>)[expr]
    for (const key in e) f[key] = (f[key] ?? 0) + e[key] * amount
  }
  for (const at of BLINKS) for (const s of ['L', 'R']) f['lid.' + s] += gate(t, at, at + 0.065, at + 0.088, at + 0.18)
  // Engine channels: articulated hands and gaze.
  for (const [k, v] of Object.entries(engine)) f[k] = v
  f['eye.x'] = (engine['eye.x'] ?? 0) - 0.32 * smile
  f['eye.y'] = (engine['eye.y'] ?? 0)
  f['brow.L'] += 0.36 * lean; f.browAngle -= 0.21 * lift
  speak(f, t)
  return f
}

/** Final head direction: a nod and a turn to camera with the closing smile, on top of the engine's gaze. */
export function directHead(t: number, head: Anchor): Anchor {
  const smile = up(t, 14.66, 15.43), nod = 0.082 * gate(t, 15.11, 15.31, 15.39, 15.69)
  const extra = new T.Quaternion().setFromEuler(new T.Euler(nod, -0.34 * smile, 0, 'YXZ'))
  const q = extra.multiply(new T.Quaternion(...(head.q as [number, number, number, number])))
  return { p: head.p, q: [q.x, q.y, q.z, q.w] }
}

// ------------------------------------------------------------------ set and objects
export function dressSet(scene: T.Scene) {
  scene.add(new T.HemisphereLight(0xfffaff, 0xffe1db, 1.85))
  for (const [x, y, z, power] of [[4, 5, 4, 1.95], [-3, 4, -3, 2.15], [-5, 2, 2, 0.65]]) { const l = new T.DirectionalLight(0xfff4e4, power); l.position.set(x, y, z); scene.add(l) }
  const floor = new T.Mesh(new T.PlaneGeometry(80, 80), new T.MeshBasicMaterial({ color: 0xf1dbb5 })); floor.rotation.x = -Math.PI / 2; scene.add(floor)
  scene.background = new T.Color(0xfff1db)
  scene.fog = new T.Fog(0xfff1db, 7.6, 15)
  const box = (x: number, y: number, z: number, a: number, b: number, h: number, color: number) => { const m = new T.Mesh(new T.BoxGeometry(a, b, h), new T.MeshBasicMaterial({ color })); m.position.set(x, y, z); scene.add(m) }
  for (let i = -17; i <= 17; i++) { box(i * 0.53, 0.0007, 0, 0.004, 0.0007, 20, 0xe3c9a7); box(0, 0.0007, i * 0.53, 20, 0.0007, 0.004, 0xe3c9a7) }
  for (let j = -7; j <= 7; j++) {
    box(-2.5, 0.62, j * 1.4, 0.26, 1.24, 0.24, 0xf7e7cd); box(-2.5, 1.44, j * 1.4, 0.34, 0.42, 0.38, 0xffeed7); box(-2.5, 1.8, j * 1.4, 0.5, 0.42, 1.41, 0xe4b187)
    box(-2.5, 0.23, j * 1.4, 0.33, 0.46, 1.42, 0xf3d6b4); box(-2.5, 0.45, j * 1.4, 0.39, 0.05, 1.42, 0xc37a52)
    for (let k = 0; k < 4; k++) { const leaf = new T.Mesh(new T.SphereGeometry(1, 16, 12), new T.MeshLambertMaterial({ color: [0x438771, 0x75985a, 0x9faa52, 0x498973][k] })); leaf.scale.set(0.57, 0.7 + 0.33 * Math.cos(j * 43 + k), 0.53); leaf.position.set(-3.6 - k * 0.25, 0.22, j * 1.4 + k * 0.38); scene.add(leaf) }
  }
}

const mat = (col: number) => new T.MeshStandardMaterial({ color: col, roughness: 0.53 })
function add(parent: T.Object3D, geo: T.BufferGeometry, col: number, x = 0, y = 0, z = 0) { const m = new T.Mesh(geo, mat(col)); m.position.set(x, y, z); parent.add(m); return m }

/** Table and object models. Object models are drawn around the solid the engine grips (same centre). */
export function furnish(scene: T.Scene, table: Support, objects: readonly (HandledObject & { model?: string })[]) {
  const top = add(scene, new RoundedBoxGeometry(table.size[0], table.size[1], table.size[2], 5, 0.016), 0xc48047, ...table.center)
  for (const x of [-0.36, 0.36]) for (const dz of [-0.1, 0.1]) add(top, new T.CylinderGeometry(0.032, 0.022, 0.74, 20), 0x70422c, x, -0.393, dz)
  const models = objects.map(o => {
    const g = new T.Group(); g.name = 'prop:' + o.id; scene.add(g)
    const s = o.shape
    if (s.kind === 'cylinder' && o.model === 'cup') { // a cup: open cylinder with a rim, tea inside
      const r = s.radius, h = s.height / 2
      const pts = [[0, -h], [r * 0.9, -h], [r, -h + 0.004], [r, h], [r * 0.92, h], [r * 0.9, -h + 0.008], [0, -h + 0.008]]
      add(g, new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), 48), 0xf3efe6).material.side = T.DoubleSide
      add(g, new T.CylinderGeometry(r * 0.89, r * 0.89, 0.002, 40), 0x9a5a22, 0, h - 0.012)
      add(g, new T.TorusGeometry(r * 1.0, 0.0025, 8, 48), 0x2e7d6b, 0, h - 0.004).rotation.x = Math.PI / 2
    } else if (s.kind === 'cylinder') { // a bottle: body, label, stripe, cap
      const r = s.radius, h = s.height / 2
      const pts = [[0, -h], [r * 0.85, -h], [r, -h + 0.005], [r, 0.026], [r * 0.96, 0.033], [r * 0.58, 0.046], [r * 0.58, h - 0.003], [0, h - 0.003]]
      add(g, new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), 48), 0x087d71)
      add(g, new T.CylinderGeometry(r * 0.65, r * 0.65, 0.027, 40), 0xf3bb48, 0, h)
      add(g, new T.CylinderGeometry(r * 1.004, r * 1.004, 0.042, 48), 0xffe7ae, 0, -0.017)
      add(g, new T.CylinderGeometry(r * 1.012, r * 1.012, 0.004, 48), 0xbc4c27, 0, -0.031)
    } else if (s.kind === 'sphere') { // an orange with a leaf
      add(g, new T.SphereGeometry(s.radius, 48, 32), 0xff8610)
      const leaf = add(g, new T.SphereGeometry(1, 18, 14), 0x437738, -0.015, s.radius * 1.02); leaf.scale.set(0.023, 0.004, 0.011); leaf.rotation.z = -0.31
    } else { // a gift box with a ribbon
      const [x, y, z] = s.size
      add(g, new RoundedBoxGeometry(x, y, z, 5, 0.007), 0x425baa)
      add(g, new RoundedBoxGeometry(x + 0.0003, 0.024, z + 0.0003, 5, 0.005), 0xffbf38, 0, y * 0.233)
      add(g, new RoundedBoxGeometry(0.017, y + 0.0003, z + 0.0004, 4, 0.003), 0xffc957)
    }
    const shadow = add(scene, new T.CylinderGeometry(0.059, 0.059, 0.001, 44), 0x8b5233, o.rest.p[0], table.center[1] + table.size[1] / 2 + 0.0004, o.rest.p[2])
    const k = s.kind === 'cylinder' ? (o.model === 'cup' ? 0.75 : 0.58) : 1; shadow.scale.setScalar(k)
    return { o, g, shadow, k }
  })
  return (props: Readonly<Record<string, Anchor>>) => {
    for (const m of models) {
      const a = props[m.o.id] ?? m.o.rest
      m.g.position.set(a.p[0], a.p[1], a.p[2]); m.g.quaternion.set(a.q[0], a.q[1], a.q[2], a.q[3])
      const raised = T.MathUtils.clamp((a.p[1] - m.o.rest.p[1]) / 0.01, 0, 1)
      m.shadow.scale.setScalar(m.k * (1 - 0.999 * raised))
    }
  }
}

// ------------------------------------------------------------------ camera
export const VIEWS = ['Film', 'Badan', 'Wajah', 'Profil', 'Tangan'] as const
export function frameCamera(camera: T.OrthographicCamera, view: number, t: number, aspect: number, pelvisZ: number, wrist: readonly number[], prop: readonly number[] | undefined, contact: number, lift: number, yaw = 0, zoom = 1) {
  const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
  const z = pelvisZ
  let aim = V(0.114, 0.82, z + 0.15), size = 1.98, angle = -0.31
  const detail = gate(t, 1.41, 2.66, 14.51, 15.36), smile = up(t, 14.66, 15.43)
  if (view === 0) {
    angle = 0.94 - 1.32 * up(t, 0.05, 2.88) + 0.95 * up(t, 4, 7.95) - 0.98 * up(t, 9, 13.66)
    aim.lerp(V(0.14, 1.058 + 0.069 * lift, z + 0.22), detail).lerp(V(0, 1.17, z + 0.09), smile)
    size -= 0.765 * detail + 0.122 * lift + 1.01 * smile
  }
  if (view === 2) { aim = V(0, 1.16, z + 0.13); size = 0.91; angle = 0.21 }
  if (view === 3) angle = -1.57
  if (view === 4) { aim = V(wrist[0], wrist[1], wrist[2]).lerp(prop ? V(prop[0], prop[1], prop[2]) : V(wrist[0], wrist[1], wrist[2]), 0.72 * contact); size = 0.43; angle = 0.46 + 0.39 * up(t, 4.8, 8.6) - 0.86 * up(t, 10, 12.9) }
  size = Math.max(size, (view === 4 ? 0.45 : view === 2 ? 0.78 : 1.37 - 0.4 * (view === 0 ? detail + smile : 0)) / aspect) / zoom
  camera.left = -size * aspect / 2; camera.right = -camera.left; camera.top = size / 2; camera.bottom = -size / 2; camera.updateProjectionMatrix()
  camera.position.copy(aim).add(V(5 * Math.sin(angle + yaw), 0.8 - 0.37 * lift, 5 * Math.cos(angle + yaw))); camera.lookAt(aim)
}

// ------------------------------------------------------------------ keyframe camera (benchmark)
export type CamKey = { readonly t: number; readonly aim: 'pelvis' | 'chest' | 'head' | 'hand' | 'table'; readonly size: number; readonly angle: number; readonly lift?: number }
/** Smoothly interpolated camera keys (scene data); aims follow the actor's final pose. */
export function keyCamera(camera: T.OrthographicCamera, keys: readonly CamKey[], t: number, aspect: number, world: Readonly<Record<string, Anchor>>, focus: readonly number[] | undefined, table: Support, yaw = 0, zoom = 1, override?: Partial<CamKey>) {
  let i = 0; while (i < keys.length - 1 && keys[i + 1].t <= t) i++
  const a = keys[i], b = keys[Math.min(keys.length - 1, i + 1)]
  const u = b === a ? 0 : T.MathUtils.smootherstep(t, a.t, b.t)
  const pick = (k: CamKey): T.Vector3 => {
    const aim = override?.aim ?? k.aim
    const P = (id: string) => new T.Vector3(...(world[id].p as [number, number, number]))
    if (aim === 'pelvis') return P('pelvis').add(new T.Vector3(0, 0.25, 0))
    if (aim === 'chest') return P('chest').add(new T.Vector3(0, 0.05, 0))
    if (aim === 'head') return P('head').add(new T.Vector3(0, 0.12, 0))
    if (aim === 'hand') return focus ? new T.Vector3(...(focus as [number, number, number])) : P('wrist.L')
    return new T.Vector3(table.center[0], table.center[1] + 0.12, table.center[2])
  }
  const aim = pick(a).lerp(pick(b), u)
  const size = (override?.size ?? T.MathUtils.lerp(a.size, b.size, u)) / zoom, angle = (override?.angle ?? T.MathUtils.lerp(a.angle, b.angle, u)) + yaw
  const s = Math.max(size, size / aspect)
  camera.left = -s * aspect / 2; camera.right = -camera.left; camera.top = s / 2; camera.bottom = -s / 2; camera.updateProjectionMatrix()
  camera.position.copy(aim).add(new T.Vector3(5 * Math.sin(angle), 0.8 + T.MathUtils.lerp(a.lift ?? 0, b.lift ?? 0, u), 5 * Math.cos(angle))); camera.lookAt(aim)
}
