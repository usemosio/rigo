// Character gallery in plain Three.js: the twelve built-in character families (builtinCharacter), side by side in one lit world.
// 3D figures (voxel, robot, clay, low-poly, toon) and drawn 2D cards (paper cut, rubber hose, noir, silhouette,
// caveman, meme) share the same scene, lights and camera; each greets the camera as it passes.
// The app owns the world, lights, camera and clock; Rigo owns the characters. Every frame is a function of time.
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { createCast } from '@usemosio/rigo/three'
import { scene } from '@usemosio/rigo/scene'
import { builtinCharacter, type CharacterSpec } from '@usemosio/rigo'

export const DURATION = 15
const GAP = 1.25

// ---------------------------------------------------------------- the twelve characters (built in)
const CAST: { id: string; label: string; spec: CharacterSpec; mood: string; pose: string }[] = [
  ['kubo', 'Kubo · voxel', 'happy', 'wave'], ['bata', 'Bata · voxel miner', 'happy', 'proud'], ['robo', 'Robo · robot', 'happy', 'explain'],
  ['tanah', 'Bu Tanah · clay', 'joy', 'present'], ['rimba', 'Rimba · low-poly', 'happy', 'wave'], ['nila', 'Nila · toon', 'joy', 'idea'],
  ['kertas', 'Kertas · paper cut', 'happy', 'wave'], ['selang', 'Selang · rubber hose', 'laugh', 'surprise'], ['malam', 'Malam · noir hood', 'suspicious', 'shrug'],
  ['bayang', 'Bayang · silhouette', 'neutral', 'present'], ['ugh', 'Ugh · caveman', 'proud', 'proud'], ['gaya', 'Gaya · meme', 'suspicious', 'emphasis'],
].map(([id, label, mood, pose]) => ({ id, label, spec: builtinCharacter(id), mood, pose }))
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
  const cast = createCast(story, { castShadow: true, blobShadows: true })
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
