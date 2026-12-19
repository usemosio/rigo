// "Lentera": a voxel-world night in a plain Three.js app. Rigo poses a real 3D block character (the blocky
// foundation with a cube head, square eyes and two hair sprouts added as custom parts); the app owns everything else:
// a block world built from cubes, moonlight, a lantern with its own light, fog, fireflies, shadows and bloom.
// Everything is a function of time, so any frame renders on its own (seekable, deterministic).
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { castFrom } from '@usemosio/rigo/three'
import { createFigure, definePart } from '@usemosio/rigo/figure'
import { scene, evaluateWorld } from '@usemosio/rigo/scene'
import { fromFoundation } from '@usemosio/rigo'

export const DURATION = 9
const PEDESTAL: [number, number, number] = [1.55, 0, 0.05]

// ---------------------------------------------------------------- the character (3D, blocky foundation)
const blocky = fromFoundation('blocky', {
  id: 'kubo', skin: '#f2f1ea', shoes: '#151515', outline: false,
  look: { shading: 'standard', headMaterial: 'skin' },
  proportions: { height: 1.42, headRatio: 0.31, headShape: 'box', headWidth: 1.0, torsoShape: 'box', build: 0, shoulders: 0, belly: 0, legRatio: 0.52 },
  limbs: { arms: 'segments', legs: 'segments', armRadius: 0.024, legRadius: 0.028 },
  top: { kind: 'shirt', color: '#161616', sleeves: 'long' }, bottom: { kind: 'pants', color: '#161616' },
  face: { eyes: { style: 'none' }, brows: { style: 'none' }, nose: { style: 'none' }, mouth: { style: 'none' }, cheeks: { blush: false }, ears: false },
  parts: [{ kind: 'voxel-eyes', attach: 'face' }, { kind: 'sprouts', attach: 'head.top' }],
  // A slim square rod for a body (the blocky torso is otherwise as wide as a shirt).
  rig: { torsoDepth: 0.055, shoulderWidth: 0.075, hipWidth: 0.04, stanceWidth: 0.06 },
} as never)

// Two flat square eyes that blink (they read the lid channels), and two short bent hair sprouts.
const eyes = definePart('voxel-eyes', ctx => {
  const m = new THREE.MeshStandardMaterial({ color: '#111111', roughness: 0.6 })
  const s = ctx.head.rx * 0.3, out: THREE.Mesh[] = []
  for (const sd of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(s, s * 1.15, 0.006), m); e.position.copy(ctx.surf(sd * 0.36, 0.06, 0.004)); ctx.anchors.face.add(e); out.push(e) }
  return { hidesFace: true, update(pose) { out.forEach((e, i) => { const lid = pose.face[i ? 'lid.L' : 'lid.R'] ?? 0; e.scale.y = Math.max(0.12, 1 - lid) }) } }
})
const sprouts = definePart('sprouts', ctx => {
  const m = new THREE.MeshStandardMaterial({ color: '#111111', roughness: 0.6 }), w = ctx.head.rx * 0.08
  for (const sd of [-1, 1]) {
    const a = new THREE.Mesh(new THREE.BoxGeometry(w, ctx.head.ry * 0.28, w), m); a.position.set(sd * w * 1.4, ctx.head.ry * 0.14, 0); a.rotation.z = -sd * 0.18; ctx.anchors['head.top'].add(a)
    const b = new THREE.Mesh(new THREE.BoxGeometry(ctx.head.rx * 0.18, w, w), m); b.position.set(sd * ctx.head.rx * 0.11, ctx.head.ry * 0.27, 0); ctx.anchors['head.top'].add(b)
  }
})

// ---------------------------------------------------------------- the performance (Rigo)
// He walks through the forest holding the lantern up, stops at the stone pedestal, sets the lantern in it, looks.
const holdArm: [number, [number, number, number]][] = [[0, [-1.05, 0, 0.15]], [5.4, [-1.05, 0, 0.15]], [5.9, [-1.45, 0, 0.1]], [6.5, [-1.45, 0, 0.1]], [7.1, [0, 0, 0]]]
const holdElbow: [number, [number, number, number]][] = [[0, [-0.7, 0, 0]], [5.4, [-0.7, 0, 0]], [5.9, [-0.25, 0, 0]], [6.5, [-0.25, 0, 0]], [7.1, [0, 0, 0]]]
export const story = scene({
  duration: DURATION, fps: 30, seed: 9,
  actors: {
    kubo: {
      character: blocky, start: { at: [-3.6, 0.15], facing: Math.PI / 2 },
      walks: [{ to: [PEDESTAL[0] - 0.62, 0.15], at: 0.3, face: Math.PI / 2 }],
      poseKeys: [{ joint: 'shoulder.R', keys: holdArm }, { joint: 'elbow.R', keys: holdElbow }],
      looks: [{ at: [PEDESTAL[0], 0.85, PEDESTAL[2]], start: 5.0, end: 7.6 }, { at: 'camera', start: 7.8, end: DURATION }],
      walkStyle: 'natural',
    },
  },
} as never)

// ---------------------------------------------------------------- the world (the app)
function rand(i: number) { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }

export function mount(canvas: HTMLCanvasElement) {
  const W = canvas.width, H = canvas.height
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap
  const world = new THREE.Scene()
  world.background = new THREE.Color('#0d0b1f'); world.fog = new THREE.FogExp2('#1a1233', 0.085)
  world.add(new THREE.HemisphereLight('#5a62b8', '#1a1410', 0.55))
  const fill = new THREE.DirectionalLight('#8f9cff', 0.55); fill.position.set(2, 2.5, 6); world.add(fill)
  const rim = new THREE.DirectionalLight('#c9a0ff', 0.8); rim.position.set(1, 3, -6); world.add(rim)
  const moon = new THREE.DirectionalLight('#9fb4ff', 0.9); moon.position.set(-4, 8, 5); moon.castShadow = true
  moon.shadow.mapSize.set(2048, 2048); Object.assign(moon.shadow.camera, { left: -7, right: 7, top: 6, bottom: -3, near: 1, far: 30 }); world.add(moon)

  const B = 0.25 // block size, metres
  const boxGeo = new THREE.BoxGeometry(1, 1, 1)
  const mats = new Map<string, THREE.Material>()
  const mat = (c: string, emissive?: string, ei = 0) => { const k = c + (emissive ?? '') + ei; if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, ...(emissive ? { emissive, emissiveIntensity: ei } : {}) })); return mats.get(k)! }
  const block = (x: number, y: number, z: number, c: string, sx = 1, sy = 1, sz = 1, emissive?: string, ei = 0) => {
    const m = new THREE.Mesh(boxGeo, mat(c, emissive, ei)); m.scale.set(B * sx, B * sy, B * sz); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; world.add(m); return m
  }
  // Ground: a field of grass-topped blocks with a lighter stone path.
  const grass = ['#2f5a2a', '#356a2e', '#2a4f26', '#3b6f33'], stone = ['#6d6a64', '#7b776f', '#5f5c57']
  for (let ix = -40; ix <= 40; ix++) for (let iz = -28; iz <= 10; iz++) {
    const x = ix * B, z = iz * B, path = Math.abs(z - 0.15) < 0.4 && x > -6 && x < 3
    const h = path ? 0 : Math.floor(rand(ix * 91 + iz * 7) * 1.6) * 0.5
    const c = path ? stone[Math.floor(rand(ix * 3 + iz) * 3)] : grass[Math.floor(rand(ix * 13 + iz * 5) * 4)]
    block(x, -B / 2 + h * B, z, c, 1, 1 + h * 0, 1)
  }
  // Giant glowing mushrooms in the back, trees, grass tufts.
  const mush = [[-3.4, -4.2, 2.4], [-0.6, -5.6, 3.2], [2.4, -4.6, 2.0], [-5.6, -6.2, 2.8], [4.6, -6.0, 2.6], [-2.2, -3.0, 1.3]]
  mush.forEach(([x, z, hgt], i) => {
    for (let y = 0; y < hgt; y += B) block(x, y + B / 2, z, '#d8cfe0', 1.4, 1, 1.4)
    const r = 0.8 + rand(i) * 0.45
    for (let ax = -r; ax <= r; ax += B) for (let az = -r; az <= r; az += B) { const d = Math.hypot(ax, az); if (d > r) continue; block(x + ax, hgt + 0.15 + (1 - d / r) * 0.35, z + az, '#6a36a3', 1, 1.6, 1, '#a35cf0', 0.45) }
    const l = new THREE.PointLight('#a35cf0', 1.2, 4, 2); l.position.set(x, hgt - 0.2, z); world.add(l)
  })
  for (const [x, z] of [[-4.6, -1.6], [3.4, -1.9], [-1.6, -6.5], [5.6, -3.2]]) { for (let y = 0; y < 3.2; y += B) block(x, y + B / 2, z, '#4a3322', 2, 1, 2); for (let k = 0; k < 40; k++) block(x + (rand(k + x) - 0.5) * 1.6, 3.2 + rand(k * 3 + z) * 0.9, z + (rand(k * 7) - 0.5) * 1.6, '#1f3d22', 1, 1, 1) }
  for (let k = 0; k < 70; k++) { const x = -6 + rand(k * 5) * 10, z = -2.8 + rand(k * 11) * 2.0; if (z > -0.55) continue; block(x, B * 0.45, z, '#4e8a3a', 0.22, 0.9, 0.22) }

  // The stone pedestal with an opening; it lights up once the lantern sits in it.
  const [px, , pz] = PEDESTAL
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (let y = 0; y < 2; y++) block(px + dx * B * 0.5, B * (y + 0.5), pz + dz * B * 0.5, stone[(y + dx + 3) % 3])
  block(px, B * 2.4, pz, '#7b776f', 2.2, 0.8, 2.2)
  const pedGlow = new THREE.PointLight('#ffb454', 0, 4, 2); pedGlow.position.set(px, B * 3.4, pz); pedGlow.castShadow = true; world.add(pedGlow)

  // The lantern: a block frame with a glowing core and its own warm light.
  const lantern = new THREE.Group(); world.add(lantern)
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.11), new THREE.MeshStandardMaterial({ color: '#ffcf7a', emissive: '#ffae3d', emissiveIntensity: 2.2 })); lantern.add(core)
  for (const y of [-0.08, 0.08]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.03, 0.15), mat('#3a2a1c')); f.position.y = y; f.castShadow = true; lantern.add(f) }
  const lampLight = new THREE.PointLight('#ffb454', 3.2, 6, 1.6); lampLight.castShadow = true; lampLight.shadow.mapSize.set(1024, 1024); lantern.add(lampLight)

  // Fireflies: tiny emissive points drifting on fixed paths (functions of time).
  const flies = Array.from({ length: 36 }, (_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), new THREE.MeshBasicMaterial({ color: '#fff3a0' })); world.add(m); return { m, x: -5 + rand(i) * 9, y: 0.4 + rand(i * 3) * 2.2, z: -3 + rand(i * 7) * 3, s: 0.4 + rand(i * 9) } })

  const ev = evaluateWorld(story)
  const cast = castFrom(ev, { castShadow: true, blobShadows: false }, e => createFigure(e.recipe, e.rig, [eyes, sprouts]))
  world.add(cast.object)

  const camera = new THREE.PerspectiveCamera(34, W / H, 0.1, 60)
  const composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(world, camera))
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.7, 0.5, 0.7))
  composer.addPass(new OutputPass())

  const smooth = (a: number, b: number, t: number) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u) }
  const grip = new THREE.Vector3(), seat = new THREE.Vector3(px, B * 2.8 + 0.08, pz)
  const renderAt = (t: number) => {
    cast.evaluate(t)
    // The lantern hangs from the hand, then is set into the pedestal (5.9–6.4 s) and stays.
    cast.actors.kubo.socket('grip.R', grip)
    const place = smooth(5.95, 6.4, t)
    lantern.position.copy(grip).add(new THREE.Vector3(0, -0.11, 0)).lerp(seat, place)
    const flick = 1 + 0.06 * Math.sin(t * 23) + 0.04 * Math.sin(t * 37)
    lampLight.intensity = 3.2 * flick * (1 - 0.4 * place)
    pedGlow.intensity = 2.6 * smooth(6.2, 7.2, t) * flick
    ;(core.material as THREE.MeshStandardMaterial).emissiveIntensity = 2.2 * flick + 0.6 * smooth(6.2, 7.2, t)
    for (const f of flies) f.m.position.set(f.x + Math.sin(t * f.s + f.x) * 0.3, f.y + Math.sin(t * f.s * 1.7 + f.z) * 0.15, f.z + Math.cos(t * f.s + f.y) * 0.3)
    // A low tracking shot beside the path, easing into a closer three-quarter view at the pedestal.
    const pel = cast.actors.kubo.socket('chest.front', new THREE.Vector3())
    const end = smooth(4.8, 8.2, t)
    camera.position.set(pel.x + 1.9 - 0.9 * end, 1.25 - 0.15 * end, 4.6 - 1.4 * end)
    camera.lookAt(pel.x + 0.35 + 0.15 * end, 0.8, pel.z - 0.1)
    composer.render()
  }
  return { renderAt, duration: DURATION, dispose: () => { cast.dispose(); renderer.dispose() } }
}
;(window as unknown as { app: ReturnType<typeof mount> }).app = mount(document.querySelector('canvas')!)
