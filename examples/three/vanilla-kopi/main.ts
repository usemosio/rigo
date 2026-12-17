// "Kopi Terakhir" in a plain Three.js app: no Mosio, no player. The same character files and the same story as the
// Mosio project (examples/mosio/kopi-terakhir) — only the host differs. The app owns the canvas, renderer, scene,
// lights, camera and clock; Rigo adds one group and poses it for whatever time the app asks for.
import * as THREE from 'three'
import { createCast } from '@usemosio/rigo/three'
import story, { COUNTER, DURATION } from './story/story.ts'

export function mount(canvas: HTMLCanvasElement) {
  const W = canvas.width, H = canvas.height
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.shadowMap.enabled = true
  const world = new THREE.Scene(); world.background = new THREE.Color('#203040')
  world.add(new THREE.HemisphereLight('#dfefff', '#3a2a20', 1.3))
  const moon = new THREE.DirectionalLight('#ffe9c4', 2.2); moon.position.set(3, 6, 4); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); Object.assign(moon.shadow.camera, { left: -5, right: 5, top: 5, bottom: -3 }); world.add(moon)
  // A night-market stall instead of the Mosio shop: a different world, the same performance.
  const mat = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 })
  const box = (w: number, h: number, d: number, c: string, x: number, y: number, z: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; world.add(m); return m }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), mat('#5a5048')); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; world.add(ground)
  const [cx, cy, cz] = COUNTER.center, [w, th, d] = COUNTER.size
  box(w, th, d, '#d9a066', cx, cy, cz); box(w - 0.06, cy - th / 2, d - 0.08, '#8e3b2f', cx, (cy - th / 2) / 2, cz)
  for (const x of [-0.85, 0.85]) box(0.06, 2.3, 0.06, '#5b3a29', x, 1.15, cz - 0.3)
  box(2.0, 0.06, 1.2, '#c0392b', 0, 2.3, cz - 0.1)
  for (let i = 0; i < 7; i++) { const l = new THREE.PointLight('#ffcc66', 0.6, 3); l.position.set(-0.9 + i * 0.3, 2.15, 0.45); world.add(l); const b = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffdd88' })); b.position.copy(l.position); world.add(b) }
  const cast = createCast(story, { furniture: { table: false, objects: true }, castShadow: true, blobShadows: false })
  world.add(cast.object)
  const camera = new THREE.PerspectiveCamera(36, W / H, 0.1, 80)
  /** Pure: renders the moment `t` (seconds), in any order. */
  const renderAt = (t: number) => {
    cast.evaluate(t)
    const a = 0.6 * Math.sin((t / DURATION) * Math.PI * 2) // a slow orbit, a function of time only
    camera.position.set(4.6 * Math.sin(a), 1.8, 4.6 * Math.cos(a)); camera.lookAt(0.15, 1.0, 0.1)
    renderer.render(world, camera)
  }
  return { renderAt, duration: DURATION, dispose: () => { cast.dispose(); renderer.dispose() } }
}
;(window as unknown as { app: ReturnType<typeof mount> }).app = mount(document.querySelector('canvas')!)
