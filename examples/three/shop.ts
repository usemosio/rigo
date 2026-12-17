// Rigo characters in a plain Three.js app (no Mosio, no player): the host owns the renderer, camera, lights and clock.
// Bundle with esbuild (three stays a normal import, so your app and Rigo share one three.js).
//
//   const app = mountShop(document.querySelector('canvas')!)
//   app.renderAt(2.5)                // any time, any order: frame-accurate and deterministic
//   app.dispose()
import * as THREE from 'three'
import { createCast } from '@usemosio/rigo/three'
import { scene } from '@usemosio/rigo/scene'
import { generateCharacter } from '@usemosio/rigo'

const ana = generateCharacter({ foundation: 'cartoon', seed: 'ana', id: 'ana' }).spec
const budi = generateCharacter({ foundation: 'stylized', seed: 'budi', id: 'budi', overrides: { personality: 'confident' } }).spec

export const story = scene({
  duration: 6, fps: 30,
  table: { center: [0, 0.735, 0], size: [1.6, 0.046, 0.5] },
  objects: [{ id: 'cup', shape: { kind: 'cylinder', radius: 0.036, height: 0.095 }, at: [0.18, 0.8055, 0.06], look: 'cup' }],
  actors: {
    ana: { character: ana, start: { at: [0, -0.7] }, looks: [{ at: { actor: 'budi' }, start: 0.5, end: 6 }], actions: [{ gesture: 'wave', hand: 'R', start: 1.2, end: 2.4, target: { actor: 'budi' } }], speech: [{ start: 1.3, text: 'Halo, Budi!' }] },
    budi: { character: budi, start: { at: [-2, 1], facing: Math.PI / 2 }, walks: [{ to: 'table', at: 0.2 }], actions: [{ object: 'cup', hand: 'L', use: 'drink', start: 2.8, end: 5.9 }], looks: [{ at: { actor: 'ana' }, start: 2.2, end: 3 }] },
  },
})

export function mountShop(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.shadowMap.enabled = true
  const world = new THREE.Scene(); world.background = new THREE.Color('#f3e7d3')
  world.add(new THREE.HemisphereLight(0xffffff, 0x8a6a4a, 1.5))
  const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(-3, 6, 5); sun.castShadow = true; world.add(sun)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshStandardMaterial({ color: '#c9a77a' })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; world.add(floor)
  const camera = new THREE.PerspectiveCamera(35, canvas.width / canvas.height, 0.1, 100)
  // The characters: one group in your scene. Move, rotate or scale cast.object as you like.
  const cast = createCast(story, { castShadow: true, blobShadows: false })
  world.add(cast.object)
  return {
    cast,
    renderAt(t: number) {
      cast.evaluate(t)                                           // pose everyone for this moment
      const head = cast.actors.budi.socket('head.center')        // aim your camera at the performance if you like
      camera.position.set(head.x - 1.2, 1.9, 5.5); camera.lookAt(head.x * 0.5, 1.0, 0)
      renderer.render(world, camera)
    },
    dispose() { cast.dispose(); renderer.dispose() },             // Rigo frees only what it made
  }
}
