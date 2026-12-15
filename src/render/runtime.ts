// Browser runtime: one authoritative clock drives preview, stills and export through the same evaluator.
// seek(frame) is the only way time advances; there is no render loop and no dt integration here.
import * as THREE from 'three'
import { type Plan, sample, seconds, rootAt, type Diagnostic } from '../core/index.ts'
import { type Shot, evaluateShot, type CameraCtx } from '../shot.ts'
import { createAdapter, type ActorAdapter, type AdapterDef, type SetDef, type PropModelDef } from './adapter.ts'
import { buildStage, type Stage } from './stage.ts'

export type FrameInfo = {
  frame: number
  t: number
  diagnostics: Diagnostic[]
  /** Screen-space landmarks (pixels, y down) per role, as drawn by the adapter. */
  landmarks: Record<string, Record<string, [number, number]>>
  /** Screen-space evaluator sockets for comparison with drawn landmarks. */
  sockets: Record<string, Record<string, [number, number]>>
  timing: { sampleMs: number; applyMs: number; renderMs: number }
  drawCalls: number
  triangles: number
  view?: string
}

export type Mounted = {
  readonly shot: Shot
  readonly plans: Readonly<Record<string, Plan>>
  readonly renderer: THREE.WebGLRenderer
  seek(frame: number): FrameInfo
  setCameraOverride(fn: Shot['camera'] | null): void
  dispose(): void
  resources(): { geometries: number; textures: number; programs: number }
}

export type MountOptions = { pixelRatio?: number; size?: readonly [number, number]; adapters?: readonly AdapterDef[]; sets?: readonly SetDef[]; propModels?: readonly PropModelDef[] }
export function mount(canvas: HTMLCanvasElement, s: Shot, o: MountOptions = {}): Mounted {
  const [W, H] = o.size ?? s.size
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
  } catch (e) {
    throw new Error(`WebGL context unavailable (${(e as Error).message}). Enable GPU or SwiftShader (--use-angle=swiftshader --enable-unsafe-swiftshader); refusing to export black frames.`)
  }
  renderer.setPixelRatio(o.pixelRatio ?? 1)
  renderer.setSize(W, H, false)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.setClearColor(new THREE.Color(s.stage.background ?? '#f3d9b6'))
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(s.stage.background ?? '#f3d9b6')
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.05, 80)
  const { plans } = evaluateShot(s)
  const roles = Object.keys(plans)
  const adapters: Record<string, ActorAdapter> = {}
  // One mesh per prop id even when several actors know the prop (handovers): the holder drives it.
  const propDefs: Record<string, Plan['props'][string]> = {}
  const propRoles: Record<string, string[]> = {}
  for (const role of roles) {
    const plan = plans[role]
    adapters[role] = createAdapter(s.cast[role], plan.rig, THREE, o.adapters ?? [])
    scene.add(adapters[role].object)
    for (const [id, p] of Object.entries(plan.props)) { propDefs[id] ??= p; (propRoles[id] ??= []).push(role) }
  }
  const stage: Stage = buildStage(s.stage, propDefs, { sets: o.sets ?? [], propModels: o.propModels ?? [] })
  scene.add(stage.group)
  let override: Shot['camera'] | null = null

  const syncPx = new Uint8Array(4)
  const toScreen = (v: THREE.Vector3): [number, number] => { const p = v.clone().project(camera); return [(p.x * 0.5 + 0.5) * W, (1 - (p.y * 0.5 + 0.5)) * H] }

  function seek(frame: number): FrameInfo {
    if (!Number.isInteger(frame) || frame < 0 || frame >= s.frames) throw new Error(`seek: frame ${frame} outside [0, ${s.frames})`)
    const t = seconds(frame, { fpsNum: s.fps, fpsDen: s.fpsDen })
    const ctx: CameraCtx = { t, frame, aspect: W / H, size: [W, H], root: role => rootAt(plans[role].root, t), plans, stage: s.stage }
    const key = (override ?? s.camera)(frame, ctx)
    camera.position.set(...key.pos); camera.up.set(0, 1, 0); camera.lookAt(...key.look); camera.fov = key.fov; camera.aspect = W / H; camera.updateProjectionMatrix(); camera.updateMatrixWorld()
    const t0 = performance.now()
    const samples = Object.fromEntries(roles.map(r => [r, sample(plans[r], frame)]))
    const t1 = performance.now()
    const info: FrameInfo = { frame, t, diagnostics: [], landmarks: {}, sockets: {}, timing: { sampleMs: t1 - t0, applyMs: 0, renderMs: 0 }, drawCalls: 0, triangles: 0 }
    for (const role of roles) {
      const sm = samples[role]
      adapters[role].apply(sm.pose, { camera, t, frame, world: sm.world, sockets: sm.sockets })
      info.diagnostics.push(...sm.diagnostics)
    }
    for (const [id, roles] of Object.entries(propRoles)) {
      const obj = stage.props[id]; if (!obj) continue
      // Holder now → most recent releaser → first role that knows the prop.
      const holder = roles.find(r => samples[r].pose.holding?.includes(id))
        ?? roles.map(r => ({ r, t: Math.max(-Infinity, ...plans[r].holds.filter(h => h.prop === id && h.t1 <= t).map(h => h.t1)) })).sort((a, b) => b.t - a.t).find(x => x.t > -Infinity)?.r
        ?? roles[0]
      const a = samples[holder].pose.props[id]; obj.position.set(...a.p); obj.quaternion.set(...a.q)
    }
    stage.update?.(t, frame)
    const t2 = performance.now()
    renderer.render(scene, camera)
    // Force completion: a 1-pixel readback waits for the GPU (gl.finish alone did not, measured on SwiftShader).
    const gl = renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, syncPx)
    const t3 = performance.now()
    for (const role of roles) {
      const lm = adapters[role].landmarks()
      info.landmarks[role] = Object.fromEntries(Object.entries(lm).filter(([k]) => !k.startsWith('view:')).map(([k, v]) => [k, toScreen(v)]))
      const view = Object.keys(lm).find(k => k.startsWith('view:')); if (view) info.view = view.slice(5)
      const sm = samples[role]
      info.sockets[role] = Object.fromEntries(Object.entries(sm.sockets).map(([k, v]) => [k, toScreen(new THREE.Vector3(...v))]))
      for (const [id, a] of Object.entries(sm.pose.props)) {
        info.sockets[role][`prop:${id}`] = toScreen(new THREE.Vector3(...a.p))
        const h = plans[role].props[id]?.handle
        if (h) info.sockets[role][`prop:${id}.handle`] = toScreen(new THREE.Vector3(...h).applyQuaternion(new THREE.Quaternion(...a.q)).add(new THREE.Vector3(...a.p)))
      }
    }
    info.timing.applyMs = t2 - t1; info.timing.renderMs = t3 - t2
    info.drawCalls = renderer.info.render.calls; info.triangles = renderer.info.render.triangles
    return info
  }
  return {
    shot: s, plans, renderer, seek,
    setCameraOverride: fn => { override = fn },
    resources: () => ({ geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs?.length ?? 0 }),
    dispose: () => { for (const a of Object.values(adapters)) a.dispose(); stage.dispose(); renderer.renderLists.dispose(); renderer.dispose() },
  }
}
