// Minimal viewer for the consumer project, built only from the installed @usemosio/rigo package.
import * as T from 'three'
import { character, evaluateShot, shot, performance, shopCamera, type CharacterSpec, type HandledObject, type HandleAction, type Support } from '@usemosio/rigo'
import { createFigure } from '@usemosio/rigo/figure'
import { handlingPerformance } from '@usemosio/rigo/locomotion'
declare const CHARACTER: CharacterSpec, SCENE: { table: Support; objects: HandledObject[]; actions: HandleAction[] }

const canvas = document.querySelector('canvas')!
const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
renderer.setSize(960, 720, false)
const scene = new T.Scene(); scene.background = new T.Color(0xfff1db)
scene.add(new T.HemisphereLight(0xfffaff, 0xffe1db, 1.85))
for (const [x, y, z, p] of [[4, 5, 4, 1.95], [-3, 4, -3, 2.15], [-5, 2, 2, 0.65]]) { const l = new T.DirectionalLight(0xfff4e4, p); l.position.set(x, y, z); scene.add(l) }
const floor = new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshBasicMaterial({ color: 0xf1dbb5 })); floor.rotation.x = -Math.PI / 2; scene.add(floor)
const mat = (c: number) => new T.MeshStandardMaterial({ color: c, roughness: 0.55 })
const tb = new T.Mesh(new T.BoxGeometry(...(SCENE.table.size as [number, number, number])), mat(0xc48047)); tb.position.set(...(SCENE.table.center as [number, number, number])); scene.add(tb)
for (const x of [-0.36, 0.36]) for (const z of [-0.1, 0.1]) { const leg = new T.Mesh(new T.CylinderGeometry(0.03, 0.022, 0.74, 16), mat(0x70422c)); leg.position.set(SCENE.table.center[0] + x, 0.37, SCENE.table.center[2] + z); scene.add(leg) }
const meshes = SCENE.objects.map(o => {
  const s = o.shape
  const geo = s.kind === 'sphere' ? new T.SphereGeometry(s.radius, 40, 28) : s.kind === 'cylinder' ? new T.CylinderGeometry(s.radius, s.radius, s.height, 40) : new T.BoxGeometry(...(s.size as [number, number, number]))
  const m = new T.Mesh(geo, mat(s.kind === 'sphere' ? 0xff8610 : s.kind === 'cylinder' ? 0x087d71 : 0x425baa)); scene.add(m); return { o, m }
})
const actor = character(CHARACTER)
const rig = evaluateShot(shot({ fps: 24, frames: 384, size: [320, 240], seed: 23, cast: { lead: actor }, camera: shopCamera(), performance: performance('lead', [], { frames: 384 }) })).plans.lead.rig
const perf = handlingPerformance(rig, { fps: 24, frames: 384, start: [0, 0], objects: SCENE.objects, actions: SCENE.actions, supports: [SCENE.table] })
const figure = createFigure(actor, rig); scene.add(figure.object)
const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 30)
const VIEWS: Record<string, { aim: 'body' | 'hand'; size: number; angle: number }> = { front: { aim: 'body', size: 1.9, angle: 0.12 }, side: { aim: 'body', size: 1.9, angle: -1.57 }, threequarter: { aim: 'body', size: 1.9, angle: -0.65 }, close: { aim: 'hand', size: 0.5, angle: 0.45 } }
;(window as any).renderFrame = (n: number, view: string) => {
  const s = perf.sample(n)
  for (const { o, m } of meshes) { const a = s.props[o.id] ?? o.rest; m.position.set(...(a.p as [number, number, number])); m.quaternion.set(...(a.q as [number, number, number, number])) }
  const v = VIEWS[view] ?? VIEWS.front
  const w = s.world, aim = v.aim === 'hand' ? new T.Vector3(...(w['wrist.L'].p as [number, number, number])) : new T.Vector3(w.pelvis.p[0], w.pelvis.p[1] + 0.3 * rig.dims.height / 1.5, w.pelvis.p[2] + 0.2)
  const k = v.size * rig.dims.height / 1.5 * (v.aim === 'hand' ? 1 : 1)
  camera.left = -k * 0.667; camera.right = k * 0.667; camera.top = k / 2; camera.bottom = -k / 2; camera.updateProjectionMatrix()
  camera.position.copy(aim).add(new T.Vector3(6 * Math.sin(v.angle), 0.7, 6 * Math.cos(v.angle))); camera.lookAt(aim)
  figure.apply(s.pose, { camera, t: n / 24, frame: n, world: s.world as never, sockets: s.sockets as never } as never)
  renderer.render(scene, camera)
  return canvas.toDataURL('image/png')
}
;(window as any).report = { diagnostics: perf.diagnostics, steps: perf.steps, stand: perf.stand }
