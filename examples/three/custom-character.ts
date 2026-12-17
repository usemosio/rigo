// An original Three.js character that does not look like any Rigo character: "Lumo", a desk-lamp robot built from
// your own geometry and materials. Rigo supplies selected capabilities only:
//   - skeleton evaluation, walking and gaze: evaluateScene() poses a rig (proportions from a character spec), and
//     this file's adapter puts Lumo's parts on the joints it chooses (pelvis, chest, head, arms, legs);
//   - expressions as numbers: face channels (lid, smile, brow, mouth.open) drive Lumo's LED face and its shade;
//   - deterministic overrides: faceKeys (a custom 'glow' channel, squash with body.stretch) and poseKeys (a head bob);
//   - IK on its own: solveTwoBone() bends a cable from the base to the lamp head.
// Nothing here is Rigo's appearance; the host owns renderer, camera, lights and clock.
import * as THREE from 'three'
import { evaluateScene, scene } from '@usemosio/rigo/scene'
import { generateCharacter, solveTwoBone } from '@usemosio/rigo'

const rig = generateCharacter({ foundation: 'stylized', seed: 'lumo', id: 'lumo' }).spec   // used for proportions only
export const story = scene({
  duration: 6, fps: 30, size: [960, 540], seed: 2,
  character: rig,
  start: { at: [-1.6, 0], facing: Math.PI / 2 },
  walks: [{ to: [0, 0], at: 0.3, face: 0 }],
  looks: [{ at: [1.5, 1.4, 1], start: 3.2, end: 4.6 }],
  expressions: [{ name: 'curious', start: 2.6, end: 4.4 }, { name: 'wink', start: 4.7 }],
  head: [{ gesture: 'nod', at: 5.1 }],
  faceKeys: [{ channel: 'glow', keys: [[0, 0.2], [2.5, 0.2], [3.0, 1], [4.5, 1], [5.0, 0.4]] }, { channel: 'body.stretch', keys: [[2.45, 0], [2.6, -0.12], [2.8, 0.1], [3.0, 0]], blend: 0.05 }],
  poseKeys: [{ joint: 'chest', keys: [[3.4, [0, 0, 0]], [3.7, [0, 0, 0.15]], [4.0, [0, 0, -0.15]], [4.3, [0, 0, 0]]] }],
})

export function mountLumo(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
  renderer.outputColorSpace = THREE.SRGBColorSpace
  const world = new THREE.Scene(); world.background = new THREE.Color('#1d2733')
  world.add(new THREE.HemisphereLight('#cfe3ff', '#2a2018', 1.1))
  const key = new THREE.DirectionalLight('#ffffff', 1.6); key.position.set(2, 4, 3); world.add(key)
  const floor = new THREE.Mesh(new THREE.CircleGeometry(4, 48), new THREE.MeshStandardMaterial({ color: '#3a4656' })); floor.rotation.x = -Math.PI / 2; world.add(floor)
  // Lumo's own parts (any geometry, any material, a custom shader for the LED face).
  const metal = new THREE.MeshStandardMaterial({ color: '#f2b134', metalness: 0.6, roughness: 0.35 })
  const dark = new THREE.MeshStandardMaterial({ color: '#2b2b2b', roughness: 0.6 })
  const part = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); world.add(o); return o }
  const base = part(new THREE.CylinderGeometry(0.22, 0.26, 0.08, 32), dark)
  const body = part(new THREE.CapsuleGeometry(0.13, 0.32, 6, 16), metal)
  const legs = { L: part(new THREE.CylinderGeometry(0.03, 0.03, 1, 10), dark), R: part(new THREE.CylinderGeometry(0.03, 0.03, 1, 10), dark) }
  const arms = { L: part(new THREE.CylinderGeometry(0.025, 0.025, 1, 10), dark), R: part(new THREE.CylinderGeometry(0.025, 0.025, 1, 10), dark) }
  const cable = [part(new THREE.CylinderGeometry(0.015, 0.015, 1, 8), dark), part(new THREE.CylinderGeometry(0.015, 0.015, 1, 8), dark)]
  const shade = part(new THREE.ConeGeometry(0.22, 0.26, 32, 1, true), new THREE.MeshStandardMaterial({ color: '#f2b134', metalness: 0.5, roughness: 0.4, side: THREE.DoubleSide }))
  const faceMat = new THREE.ShaderMaterial({
    uniforms: { lidL: { value: 0 }, lidR: { value: 0 }, smile: { value: 0 }, open: { value: 0 }, glow: { value: 0.2 }, lookX: { value: 0 }, lookY: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float lidL, lidR, smile, open, glow, lookX, lookY;
      float eye(vec2 p, vec2 c, float lid){ vec2 d = p - c; d.y /= max(0.08, 1.0 - lid); return smoothstep(0.07, 0.06, length(d)); }
      void main(){ vec2 p = vUv - vec2(0.5) - vec2(lookX, lookY) * 0.05;
        float e = eye(p, vec2(-0.16, 0.08), lidL) + eye(p, vec2(0.16, 0.08), lidR);
        float x = p.x, curve = -0.12 - smile * 0.1 * (1.0 - 4.0 * x * x);
        float m = step(abs(x), 0.15) * smoothstep(0.03 + open * 0.08, 0.0, abs(p.y - curve));
        vec3 c = mix(vec3(0.05,0.08,0.1), vec3(0.6,1.0,0.95), clamp(e + m, 0.0, 1.0)) * (0.5 + glow);
        gl_FragColor = vec4(c, 1.0); }` })
  const face = part(new THREE.CircleGeometry(0.17, 40), faceMat)
  const bulb = new THREE.PointLight('#bff6ef', 0, 3); world.add(bulb)
  const ev = evaluateScene(story)
  const camera = new THREE.PerspectiveCamera(32, canvas.width / canvas.height, 0.1, 50)
  const V = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2])
  const Q = (q: readonly number[]) => new THREE.Quaternion(q[0], q[1], q[2], q[3])
  const stick = (o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) => { o.position.copy(a).add(b).multiplyScalar(0.5); o.scale.set(1, a.distanceTo(b), 1); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()) }
  /** Pure: poses Lumo for time t (seconds) and renders. Any t, any order. */
  const renderAt = (t: number) => {
    const fr = ev.sampleAt(t), w = fr.world, f = fr.pose.face
    // The adapter: Rigo joints → Lumo's parts (your choice of joints and offsets).
    const pel = V(w.pelvis.p), chest = V(w.chest.p), head = V(w.head.p), stretch = f['body.stretch'] ?? 0
    base.position.set(pel.x, 0.04, pel.z)
    body.position.copy(pel).lerp(chest, 0.5); body.quaternion.copy(Q(w.chest.q)); body.scale.set(1 / Math.sqrt(1 + stretch), 1 + stretch, 1 / Math.sqrt(1 + stretch))
    for (const s of ['L', 'R'] as const) { stick(legs[s], V(w[`hip.${s}`].p), V(w[`ankle.${s}`].p)); stick(arms[s], V(w[`shoulder.${s}`].p), V(w[`wrist.${s}`].p)) }
    // IK on its own: a two-segment cable from the top of the body to the lamp head, bending sideways.
    const top = chest.clone().add(new THREE.Vector3(0, 0.12, 0)), lamp = head.clone().add(new THREE.Vector3(0, 0.14, 0))
    const sol = solveTwoBone([top.x, top.y, top.z], [lamp.x, lamp.y, lamp.z], 0.16, 0.16, [0.3, 0, 1])
    stick(cable[0], top, V(sol.mid)); stick(cable[1], V(sol.mid), V(sol.end))
    shade.position.copy(V(sol.end)); shade.quaternion.copy(Q(w.head.q)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 + 0.25, 0, 0)))
    face.position.copy(V(sol.end)).add(new THREE.Vector3(0, -0.02, 0.1).applyQuaternion(Q(w.head.q))); face.quaternion.copy(Q(w.head.q))
    const u = faceMat.uniforms
    u.lidL.value = Math.min(1, Math.max(0, f['lid.L'] ?? 0)); u.lidR.value = Math.min(1, Math.max(0, f['lid.R'] ?? 0))
    u.smile.value = f.smile ?? 0; u.open.value = f['mouth.open'] ?? 0; u.glow.value = f.glow ?? 0.2; u.lookX.value = f['eye.x'] ?? 0; u.lookY.value = f['eye.y'] ?? 0
    bulb.position.copy(face.position); bulb.intensity = 2 * (f.glow ?? 0.2)
    camera.position.set(0.4, 1.3, 3.4); camera.lookAt(-0.2, 0.75, 0)
    renderer.render(world, camera)
  }
  return { renderAt, duration: story.duration, dispose: () => renderer.dispose() }
}
