// Character gallery in plain Three.js: twelve original characters on one rig family, side by side in one lit world.
// 3D figures (voxel, robot, clay, low-poly, toon) and drawn 2D cards (paper cut, rubber hose, noir, silhouette,
// caveman, meme) share the same scene, lights and camera; each greets the camera as it passes.
// The app owns the world, lights, camera and clock; Rigo owns the characters. Every frame is a function of time.
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { castFrom } from '@usemosio/rigo/three'
import { createFigure, definePart } from '@usemosio/rigo/figure'
import { scene, evaluateWorld } from '@usemosio/rigo/scene'
import { fromFoundation, sticktoonCharacter, type CharacterSpec } from '@usemosio/rigo'

export const DURATION = 15
const GAP = 1.25

// ---------------------------------------------------------------- custom parts for the block characters
const voxelEyes = definePart('voxel-eyes', ctx => {
  const m = new THREE.MeshStandardMaterial({ color: String(ctx.params.color ?? '#111111'), roughness: 0.6 })
  const s = ctx.head.rx * 0.3, out: THREE.Mesh[] = []
  for (const sd of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(s, s * 1.15, 0.006), m); e.position.copy(ctx.surf(sd * 0.36, 0.06, 0.004)); ctx.anchors.face.add(e); out.push(e) }
  return { hidesFace: true, update(pose) { out.forEach((e, i) => { e.scale.y = Math.max(0.12, 1 - (pose.face[i ? 'lid.L' : 'lid.R'] ?? 0)) }) } }
})
const sprouts = definePart('sprouts', ctx => {
  const m = new THREE.MeshStandardMaterial({ color: String(ctx.params.color ?? '#111111'), roughness: 0.6 }), w = ctx.head.rx * 0.08
  for (const sd of [-1, 1]) {
    const a = new THREE.Mesh(new THREE.BoxGeometry(w, ctx.head.ry * 0.28, w), m); a.position.set(sd * w * 1.4, ctx.head.ry * 0.14, 0); a.rotation.z = -sd * 0.18; ctx.anchors['head.top'].add(a)
    const b = new THREE.Mesh(new THREE.BoxGeometry(ctx.head.rx * 0.18, w, w), m); b.position.set(sd * ctx.head.rx * 0.11, ctx.head.ry * 0.27, 0); ctx.anchors['head.top'].add(b)
  }
})
const blockCap = definePart('block-cap', ctx => {
  const m = new THREE.MeshStandardMaterial({ color: String(ctx.params.color ?? '#c0392b'), roughness: 0.8 })
  const c = new THREE.Mesh(new THREE.BoxGeometry(ctx.head.rx * 2.1, ctx.head.ry * 0.35, ctx.head.rz * 2.1), m); c.position.y = ctx.head.ry * 0.1; ctx.anchors['head.top'].add(c)
  const v = new THREE.Mesh(new THREE.BoxGeometry(ctx.head.rx * 1.6, ctx.head.ry * 0.08, ctx.head.rz * 0.9), m); v.position.set(0, -ctx.head.ry * 0.03, ctx.head.rz * 1.25); ctx.anchors['head.top'].add(v)
})

const voxel = (id: string, head: string, limbs: string, extra: CharacterSpec['parts'] = []) => fromFoundation('blocky', {
  id, skin: head, shoes: limbs, outline: false, look: { shading: 'standard', headMaterial: 'skin' },
  proportions: { height: 1.42, headRatio: 0.31, headShape: 'box', headWidth: 1.0, torsoShape: 'box', build: 0, shoulders: 0, belly: 0, legRatio: 0.52 },
  limbs: { arms: 'segments', legs: 'segments', armRadius: 0.024, legRadius: 0.028 },
  top: { kind: 'shirt', color: limbs, sleeves: 'long' }, bottom: { kind: 'pants', color: limbs },
  face: { eyes: { style: 'none' }, brows: { style: 'none' }, nose: { style: 'none' }, mouth: { style: 'none' }, cheeks: { blush: false }, ears: false },
  parts: [{ kind: 'voxel-eyes', attach: 'face' }, ...extra],
  rig: { torsoDepth: 0.055, shoulderWidth: 0.075, hipWidth: 0.04, stanceWidth: 0.06 },
} as never)

// ---------------------------------------------------------------- the twelve characters
const CAST: { id: string; label: string; spec: CharacterSpec; mood: string; pose: string }[] = [
  { id: 'kubo', label: 'Kubo · voxel', spec: voxel('kubo', '#f2f1ea', '#161616', [{ kind: 'sprouts', attach: 'head.top' }]), mood: 'happy', pose: 'wave' },
  { id: 'bata', label: 'Bata · voxel miner', spec: voxel('bata', '#d9773e', '#3a2a1c', [{ kind: 'block-cap', attach: 'head.top', params: { color: '#f0c419' } }]), mood: 'happy', pose: 'proud' },
  { id: 'robo', label: 'Robo · robot', spec: fromFoundation('blocky', { id: 'robo', skin: '#c9ced6', look: { shading: 'standard', headMaterial: 'top' }, top: { kind: 'shirt', color: '#8a96a8', sleeves: 'long' }, bottom: { kind: 'pants', color: '#5c6676' }, shoes: '#2b2f36', face: { eyes: { style: 'none' }, brows: { style: 'none' }, nose: { style: 'none' }, mouth: { style: 'none' }, cheeks: { blush: false }, ears: false }, parts: [{ kind: 'antenna', attach: 'head.top', params: { tip: '#ff5a5a' } }, { kind: 'screen', attach: 'face', params: { foreground: '#7dffd8' } }] } as never), mood: 'happy', pose: 'explain' },
  { id: 'tanah', label: 'Bu Tanah · clay potter', spec: fromFoundation('stylized', { id: 'tanah', skin: '#c98b62', look: { shading: 'clay' }, hair: { style: 'bun', color: '#3a2418' }, top: { kind: 'shirt', color: '#b5654a', sleeves: 'long', buttons: 0 }, bottom: { kind: 'pants', color: '#5a4a3a' }, accessories: [{ kind: 'apron', color: '#e8dcc8' }] } as never), mood: 'joy', pose: 'present' },
  { id: 'rimba', label: 'Rimba · low-poly ranger', spec: fromFoundation('cartoon', { id: 'rimba', skin: '#e0a370', look: { shading: 'lowpoly', detail: 0.32 }, outline: false, headwear: { kind: 'cap', color: '#2f6b3a' }, top: { kind: 'shirt', color: '#4f7f3a', sleeves: 'long', buttons: 0 }, bottom: { kind: 'pants', color: '#6b5a3a' }, shoes: '#3a2a1c' } as never), mood: 'happy', pose: 'wave' },
  { id: 'nila', label: 'Nila · toon', spec: fromFoundation('cartoon', { id: 'nila', skin: '#f2c29b', look: { shading: 'toon' }, hair: { style: 'bob', color: '#2b3f73' }, top: { kind: 'shirt', color: '#f2a541', sleeves: 'long', buttons: 0 }, bottom: { kind: 'pants', color: '#2b3f73' } } as never), mood: 'joy', pose: 'idea' },
  { id: 'kertas', label: 'Kertas · paper cut', spec: sticktoonCharacter('kertas', 'paperCut'), mood: 'happy', pose: 'wave' },
  { id: 'selang', label: 'Selang · rubber hose', spec: sticktoonCharacter('selang', 'rubberHose'), mood: 'laugh', pose: 'surprise' },
  { id: 'malam', label: 'Malam · noir hood', spec: sticktoonCharacter('malam', 'noirHood'), mood: 'suspicious', pose: 'shrug' },
  { id: 'bayang', label: 'Bayang · silhouette', spec: sticktoonCharacter('bayang', 'silhouette'), mood: 'neutral', pose: 'present' },
  { id: 'ugh', label: 'Ugh · caveman', spec: sticktoonCharacter('ugh', 'caveman'), mood: 'proud', pose: 'proud' },
  { id: 'gaya', label: 'Gaya · meme', spec: sticktoonCharacter('gaya', 'meme'), mood: 'suspicious', pose: 'emphasis' },
]
const X0 = -((CAST.length - 1) * GAP) / 2
// The camera passes each character at about this time; each greets just before.
const passAt = (i: number) => 0.9 + (i / (CAST.length - 1)) * (DURATION - 2.2)

export const story = scene({
  duration: DURATION, fps: 30, seed: 4,
  actors: Object.fromEntries(CAST.map((c, i) => [c.id, {
    character: c.spec, start: { at: [X0 + i * GAP, 0], facing: 0.28 },
    expressions: [{ name: 'smile', start: 0, end: Math.max(0.2, passAt(i) - 0.6) }, { name: c.mood, start: passAt(i) - 0.5, end: Math.min(DURATION, passAt(i) + 2.2) }],
    acting: { style: 'cartoon', auto: false, cues: [{ pose: c.pose, at: passAt(i) - 0.45, hold: 1.4 }] },
    looks: [{ at: 'camera', start: Math.max(0, passAt(i) - 1.2), end: Math.min(DURATION, passAt(i) + 1.6) }],
  }])),
} as never)

// ---------------------------------------------------------------- the world
export function mount(canvas: HTMLCanvasElement) {
  const W = canvas.width, H = canvas.height
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap
  const world = new THREE.Scene(); world.background = new THREE.Color('#1c2030'); world.fog = new THREE.Fog('#1c2030', 7, 18)
  world.add(new THREE.HemisphereLight('#cfd8ff', '#3a2e28', 0.9))
  const key = new THREE.DirectionalLight('#fff1dc', 1.6); key.position.set(-3, 6, 6); key.castShadow = true; key.shadow.mapSize.set(4096, 2048)
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 4, bottom: -2, near: 1, far: 30 }); world.add(key)
  const mat = (c: string, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r })
  // A wooden stage with a back wall, plinths, spotlights and name plates.
  const floor = new THREE.Mesh(new THREE.BoxGeometry(30, 0.2, 8), mat('#6b4a33')); floor.position.y = -0.1; floor.receiveShadow = true; world.add(floor)
  for (let i = -15; i < 15; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.005, 8), mat(i % 2 ? '#74513a' : '#634431')); p.position.set(i + 0.5, 0.003, 0); p.receiveShadow = true; world.add(p) }
  const wall = new THREE.Mesh(new THREE.BoxGeometry(30, 5, 0.2), mat('#2b3148')); wall.position.set(0, 2.5, -1.4); wall.receiveShadow = true; world.add(wall)
  const plate = (text: string) => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d')!
    g.fillStyle = '#f4ead8'; g.fillRect(0, 0, 512, 96); g.fillStyle = '#2b2622'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 50)
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
    return new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.19), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }))
  }
  CAST.forEach((c, i) => {
    const x = X0 + i * GAP
    const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.06, 40), mat(i % 2 ? '#d9c7a7' : '#cdb894')); pl.position.set(x, 0.03, 0); pl.receiveShadow = pl.castShadow = true; world.add(pl)
    const n = plate(c.label.split(' · ')[0] + ' · ' + c.label.split(' · ')[1]); n.position.set(x, 0.16, 0.62); n.rotation.x = -0.5; world.add(n)
    const s = new THREE.SpotLight('#ffe2b0', 9, 6, 0.42, 0.6, 1.6); s.position.set(x, 3.6, 1.4); s.target.position.set(x, 0.6, 0); world.add(s, s.target)
  })
  const ev = evaluateWorld(story)
  const cast = castFrom(ev, { castShadow: true, blobShadows: true }, e => createFigure(e.recipe, e.rig, [voxelEyes, sprouts, blockCap]))
  // Card figures (drawn 2D) are lifted onto their plinths like the 3D ones.
  cast.object.position.y = 0.06
  world.add(cast.object)

  const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 60)
  const composer = new EffectComposer(renderer)
  // No bloom here: the drawn cards are unlit pure white, and bloom would make every white head glow.
  composer.addPass(new RenderPass(world, camera)); composer.addPass(new OutputPass())
  const smooth = (u: number) => u * u * (3 - 2 * u)
  const renderAt = (t: number) => {
    cast.evaluate(t)
    // A slow dolly along the row, slowing at each character (eased per segment), slightly from the right.
    const u = Math.min(1, Math.max(0, (t - 0.4) / (DURATION - 1.4))), seg = u * (CAST.length - 1), k = Math.floor(seg), f = smooth(seg - k)
    const x = X0 + Math.min(CAST.length - 1, k + f) * GAP
    camera.position.set(x + 0.35, 1.25, 3.4); camera.lookAt(x, 0.85, 0)
    composer.render()
  }
  return { renderAt, duration: DURATION, dispose: () => { cast.dispose(); renderer.dispose() } }
}
;(window as unknown as { app: ReturnType<typeof mount> }).app = mount(document.querySelector('canvas')!)
