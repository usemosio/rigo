// Sticktoon Classic in your own Three.js scene. The host owns the renderer, canvas, camera, lights and the clock;
// Rigo owns the characters: createCast() returns one THREE.Group, and cast.evaluate(seconds) poses every actor for that
// moment (pure: any time, any order). The drawn cards face whatever camera renders them.
import * as THREE from 'three'
import { createCast } from '@usemosio/rigo/three'
import story from './short.scene.ts'

export function mountSticktoon(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  renderer.outputColorSpace = THREE.SRGBColorSpace
  const world = new THREE.Scene(); world.background = new THREE.Color('#fdf8ee')
  world.add(new THREE.HemisphereLight('#ffffff', '#d8c8a8', 1.2))
  const camera = new THREE.PerspectiveCamera(28, canvas.width / canvas.height, 0.1, 100)
  camera.position.set(0.3, 1.3, 6.5); camera.lookAt(0.3, 0.9, -0.6)
  const cast = createCast(story)
  world.add(cast.object)
  // Your clock: seconds into the story. Seeking backwards or rendering frames out of order gives the same pictures.
  return {
    renderAt(seconds: number) { cast.evaluate(seconds); renderer.render(world, camera) },
    dispose() { cast.dispose(); renderer.dispose() },
  }
}
