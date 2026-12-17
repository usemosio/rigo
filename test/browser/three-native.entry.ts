// Browser-side checks for the native Three.js integration (bundled and run by tools/three-native.ts).
// The host owns everything here: renderer, canvas, camera, lights, floor, occluder, timeline. Rigo only adds groups.
import * as THREE from 'three'
import { createActor, createCast } from '../../src/three/index.ts'
import { scene, evaluateWorld, type ActorSpec } from '../../src/scene/index.ts'
import stylized from '../../examples/foundations/stylized.character.json' with { type: 'json' }
import cartoon from '../../examples/foundations/cartoon.character.json' with { type: 'json' }
import stickman from '../../examples/foundations/stickman.character.json' with { type: 'json' }
import blocky from '../../examples/foundations/blocky.character.json' with { type: 'json' }

const W = 480, H = 270
const table = { center: [0, 0.735, 0] as [number, number, number], size: [1.2, 0.046, 0.4] as [number, number, number] }
const objects = [{ id: 'cup', shape: { kind: 'cylinder' as const, radius: 0.036, height: 0.095 }, at: [0.15, 0.8055, -0.05] as [number, number, number], look: 'cup' as const }]
const ALL: Record<string, ActorSpec> = {
  arif: { character: stylized as never, start: { at: [-2.2, 1.0], facing: Math.PI / 2 }, walks: [{ to: 'table', at: 0.3 }], actions: [{ object: 'cup', hand: 'L', use: 'drink', start: 4.5, end: 8.5 }], looks: [{ at: { actor: 'joni' }, start: 3, end: 4.4 }], speech: [{ start: 3.1, text: 'Teh satu ya!' }] },
  joni: { character: cartoon as never, start: { at: [0, -0.7], facing: 0 }, looks: [{ at: { actor: 'arif' }, start: 1, end: 8.5 }], actions: [{ gesture: 'wave', hand: 'R', start: 2.2, end: 3.4, target: { actor: 'arif' } }], speech: [{ start: 4, text: 'Siap Pak!' }] },
  ujang: { character: stickman as never, start: { at: [2.2, 1.4], facing: -Math.PI / 2 }, walks: [{ to: { actor: 'arif', distance: 1.1 }, at: 3.5 }], looks: [{ at: { actor: 'arif' }, start: 6, end: 8.5 }] },
  blok: { character: blocky as never, start: { at: [-3, 2.4], facing: Math.PI / 2 }, walks: [{ to: [3, 2.4], at: 1 }] },
}
const worldOf = (ids: string[]) => scene({ duration: 9, fps: 30, size: [W, H], seed: 4, table, objects, actors: Object.fromEntries(ids.map(id => [id, ALL[id].looks || ALL[id].walks?.some(w => typeof w.to === 'object' && !Array.isArray(w.to)) ? { ...ALL[id], looks: (ALL[id].looks ?? []).filter(l => typeof l.at !== 'object' || Array.isArray(l.at) || ids.includes((l.at as { actor: string }).actor)), walks: (ALL[id].walks ?? []).filter(w => typeof w.to !== 'object' || Array.isArray(w.to) || ids.includes((w.to as { actor: string }).actor)), actions: (ALL[id].actions ?? []).map(a => 'target' in a && a.target && typeof a.target === 'object' && !Array.isArray(a.target) && !ids.includes((a.target as { actor: string }).actor) ? { ...a, target: undefined } : a) } : ALL[id]])) })

function host() {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; document.body.append(canvas)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true })
  renderer.setSize(W, H, false); renderer.outputColorSpace = THREE.SRGBColorSpace
  const sc = new THREE.Scene(); sc.background = new THREE.Color('#9fd4ee')
  sc.add(new THREE.HemisphereLight(0xffffff, 0x886644, 1.6)); const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(3, 6, 4); sc.add(sun)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: '#c9a77a' })); floor.rotation.x = -Math.PI / 2; sc.add(floor)
  const camera = new THREE.PerspectiveCamera(35, W / H, 0.1, 100); camera.position.set(0.5, 2.2, 9); camera.lookAt(0, 0.9, 0.5)
  return { canvas, renderer, scene: sc, camera, floor }
}
const hash = (c: HTMLCanvasElement) => { const d = c.toDataURL(); let h = 0; for (let i = 0; i < d.length; i++) h = (h * 31 + d.charCodeAt(i)) | 0; return h }

export async function run() {
  const out: Record<string, unknown> = {}
  // 1. Four actors in a host scene, inside a transformed group; deterministic in any seek order.
  {
    const h = host()
    const base = h.renderer.info.memory.geometries
    const group = new THREE.Group(); group.position.set(0.4, 0, -0.5); group.rotation.y = 0.3; group.scale.setScalar(1.1); h.scene.add(group)
    const cast = createCast(worldOf(['arif', 'joni', 'ujang', 'blok']))
    group.add(cast.object)
    const shot = (t: number) => { cast.evaluate(t); h.renderer.render(h.scene, h.camera); return hash(h.canvas) }
    const ts = [0.5, 3.2, 6.0, 8.4, 1.7]
    const seq = Object.fromEntries([...ts].sort((a, b) => a - b).map(t => [t, shot(t)]))
    const scr = Object.fromEntries(ts.map(t => [t, shot(t)]))
    const rev = Object.fromEntries([...ts].reverse().map(t => [t, shot(t)]))
    out.deterministic = ts.every(t => seq[t] === scr[t] && seq[t] === rev[t])
    out.canvases = document.querySelectorAll('canvas').length
    // Sockets in host world space follow the parent transform.
    const a = cast.actors.arif, f = a.evaluate(6)
    const local = new THREE.Vector3(...f.sockets['head.top']), expect = local.clone().applyMatrix4(cast.object.matrixWorld)
    out.socketWorldError = a.socket('head.top').distanceTo(expect)
    out.socketMoved = a.socket('head.top').distanceTo(local) > 0.3
    // Host object follows a scene object (bindProp); Rigo's model hidden.
    const myCup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.1), new THREE.MeshStandardMaterial({ color: 'red' })); cast.object.add(myCup)
    let hostDisposed = false; myCup.geometry.addEventListener('dispose', () => { hostDisposed = true })
    cast.bindProp('cup', myCup)
    const w = cast.evaluate(6.5)
    out.bindProp = myCup.position.distanceTo(new THREE.Vector3(...w.props.cup.p)) < 1e-9 && cast.props.cup.visible === false
    out.owner = cast.evaluation.owner('cup', 6.5 * 30)
    // Occlusion: a host wall in front of the actors hides them (shared depth buffer).
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(30, 10), new THREE.MeshBasicMaterial({ color: '#ff00ff' })); wall.position.set(0, 1, 5); h.scene.add(wall)
    cast.evaluate(6); h.renderer.render(h.scene, h.camera)
    const gl = h.renderer.getContext(), px = new Uint8Array(4); gl.readPixels(W / 2, H / 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
    out.occludedByHost = px[0] > 240 && px[1] < 20 && px[2] > 240
    h.scene.remove(wall)
    // Dispose frees Rigo's resources only; the host's floor and cup survive and still render.
    const before = h.renderer.info.memory.geometries
    cast.dispose(); cast.dispose()
    h.renderer.render(h.scene, h.camera)
    out.dispose = { idempotent: cast.disposed, detached: cast.object.parent === null, hostCupDisposed: hostDisposed, floorAlive: !!h.floor.geometry.attributes.position, geometriesBefore: before, geometriesAfter: h.renderer.info.memory.geometries, hostBaseline: base }
    let threw = false; try { cast.evaluate(1) } catch { threw = true }
    out.useAfterDispose = threw
    h.renderer.dispose(); h.canvas.remove()
  }
  // 2. A bare character as an actor (idles), no camera, no player.
  {
    const a = createActor(cartoon as never, { duration: 4 })
    a.evaluate(1.3); out.bareActor = a.object.children.length > 0 && a.sockets.includes('grip.R'); a.dispose()
  }
  // 2b. Orthographic host camera, nested groups, host-owned transform and visibility, repeated mount/unmount, handover.
  {
    const h = host()
    const ortho = new THREE.OrthographicCamera(-2.4, 2.4, 1.35, -1.35, 0.1, 100); ortho.position.set(0, 1.2, 8); ortho.lookAt(0, 0.9, 0)
    const outer = new THREE.Group(), inner = new THREE.Group(); outer.position.x = -0.3; inner.rotation.y = -0.2; outer.add(inner); h.scene.add(outer)
    const hoWorld = scene({ duration: 13, fps: 30, size: [W, H], table, objects: [{ ...objects[0], at: [0.12, 0.8055, -0.08] }], actors: {
      joni: { character: cartoon as never, start: { at: [0.05, -0.5], facing: 0 }, actions: [{ object: 'cup', hand: 'R', start: 1, end: 6.5, give: { actor: 'arif' } }] },
      arif: { character: stylized as never, start: { at: [0.05, 0.52], facing: Math.PI }, actions: [{ object: 'cup', hand: 'R', from: 'joni', end: 12.5, use: 'drink' }] },
    } })
    const cast = createCast(hoWorld); inner.add(cast.object)
    cast.object.position.set(0.1, 0, 0.2); cast.object.rotation.y = 0.15 // deliberate host transform
    cast.evaluate(4); h.renderer.render(h.scene, ortho)
    const px = new Uint8Array(W * H * 4), gl = h.renderer.getContext(); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px)
    let drawn = 0; for (let i = 0; i < px.length; i += 4) if (Math.abs(px[i] - 0x9f) + Math.abs(px[i + 1] - 0xd4) + Math.abs(px[i + 2] - 0xee) > 30 && !(px[i] > 150 && px[i + 1] > 120 && px[i + 2] < 140 && px[i] - px[i + 2] > 40)) drawn++
    out.orthoDrawn = drawn
    out.hostTransformKept = cast.object.position.distanceTo(new THREE.Vector3(0.1, 0, 0.2)) < 1e-12 && Math.abs(cast.object.rotation.y - 0.15) < 1e-12
    out.handoverOwners = [0.5, 4, 9, 13].map(t => cast.evaluation.owner('cup', Math.min(389, t * 30)) ?? null)
    cast.actors.joni.object.visible = false; cast.evaluate(5); out.hostVisibilityKept = cast.actors.joni.object.visible === false
    const g0 = h.renderer.info.memory.geometries; cast.dispose(); h.renderer.render(h.scene, ortho)
    // Mount and unmount the same scene repeatedly: resources come back to where they were.
    const counts: number[] = []
    for (let k = 0; k < 6; k++) { const c = createCast(hoWorld); h.scene.add(c.object); c.evaluate(k); h.renderer.render(h.scene, ortho); c.dispose(); h.renderer.render(h.scene, ortho); counts.push(h.renderer.info.memory.geometries) }
    out.remount = { counts, stable: counts.every(c => c === counts[0]), before: g0 }
    h.renderer.dispose(); h.canvas.remove()
  }
  // 3. Performance: 1, 2 and 4 actors (evaluation once, then per frame: evaluate (CPU) and render (GPU submit + readback)).
  const perf: Record<string, unknown> = {}
  for (const ids of [['arif'], ['arif', 'joni'], ['arif', 'joni', 'ujang', 'blok']]) {
    const h = host()
    const t0 = performance.now(); const ev = evaluateWorld(worldOf(ids)); const t1 = performance.now()
    const cast = createCast(ev); h.scene.add(cast.object); const t2 = performance.now()
    cast.evaluate(0); h.renderer.render(h.scene, h.camera); h.renderer.getContext().finish(); const t3 = performance.now()
    let evalMs = 0, renderMs = 0; const N = 60
    for (let i = 0; i < N; i++) { const t = (i * 7 % 270) / 30; const a = performance.now(); cast.evaluate(t); const b = performance.now(); h.renderer.render(h.scene, h.camera); h.renderer.getContext().readPixels(0, 0, 1, 1, h.renderer.getContext().RGBA, h.renderer.getContext().UNSIGNED_BYTE, new Uint8Array(4)); const c = performance.now(); evalMs += b - a; renderMs += c - b }
    const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory
    perf[`${ids.length}`] = { prepareMs: +(t1 - t0).toFixed(0), buildMs: +(t2 - t1).toFixed(0), firstFrameMs: +(t3 - t2).toFixed(0), evaluateMsPerFrame: +(evalMs / N).toFixed(2), renderMsPerFrame: +(renderMs / N).toFixed(2), geometries: h.renderer.info.memory.geometries, textures: h.renderer.info.memory.textures, drawCalls: h.renderer.info.render.calls, triangles: h.renderer.info.render.triangles, heapMB: mem ? +(mem.usedJSHeapSize / 1e6).toFixed(0) : null }
    cast.dispose(); h.renderer.dispose(); h.canvas.remove()
  }
  out.perf = perf
  return out
}
;(window as unknown as { __run: typeof run }).__run = run
