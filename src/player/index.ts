// Browser player for scenes (entry: @usemosio/rigo/player). Draws an evaluated scene into a canvas the host
// provides. Time is always given by the host: seek(seconds) or renderFrame(frame); the player never starts a
// loop, never reads the clock and keeps no history, so any moment renders the same way in any order.
// Transparent backgrounds are premultiplied-alpha canvases that composite over HTML, CSS and SVG layers.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { createFigure } from '../figure/three.ts'
import type { ActorAdapter } from '../render/adapter.ts'
import { evaluateScene, isScene, type Scene, type SceneEvaluation, type SceneFrame, type SceneObject, type SceneSpec, type SceneTable, type ViewAdjust } from '../scene/index.ts'

export type PlayerOptions = {
  /** Drawing-buffer size in CSS pixels. Default: the scene's size. */
  readonly width?: number
  readonly height?: number
  /** Device pixel ratio of the drawing buffer. Default 1 (exports); use devicePixelRatio for crisp previews. */
  readonly pixelRatio?: number
  /** Overrides the scene's background: a CSS colour, or 'transparent'. */
  readonly background?: string | 'transparent'
  /** Overrides the scene's floor: a CSS colour, or false. Default: shown unless the background is transparent. */
  readonly floor?: string | false
  readonly antialias?: boolean
  /**
   * Experimental. The host's own camera, as a pure function of scene seconds: a perspective camera in the same world
   * units (metres, y up). Use the same function in the host's 3D layer and the character stands in that world,
   * with matching perspective and camera moves. Replaces the scene's camera keys while set.
   */
  readonly camera?: (seconds: number) => HostCamera
}

/** A perspective camera: position, the point it looks at, vertical field of view (degrees). */
export type HostCamera = { readonly position: readonly [number, number, number]; readonly target: readonly [number, number, number]; readonly fov: number; readonly up?: readonly [number, number, number]; readonly near?: number; readonly far?: number }

export type RenderInfo = { readonly frame: number; readonly t: number; readonly drawCalls: number; readonly triangles: number; readonly renderer: 'rigo.player/articulated' }

export type Player = {
  readonly evaluation: SceneEvaluation
  readonly fps: number
  readonly frames: number
  /** Seconds. */
  readonly duration: number
  readonly width: number
  readonly height: number
  readonly canvas: HTMLCanvasElement
  /** Render the moment `seconds` (clamped to the scene). Fractional frames are interpolated, not rounded. */
  seek(seconds: number): RenderInfo
  /** Render a frame of the scene clock (integer for frame-exact output; fractions allowed). */
  renderFrame(frame: number): RenderInfo
  /** Preview only: orbit, zoom or re-aim the camera (null restores the scene camera). */
  setView(adjust: ViewAdjust | null): void
  resize(width: number, height: number, pixelRatio?: number): void
  /** GPU resources currently held (for leak checks). */
  resources(): { geometries: number; textures: number; programs: number }
  /** Free every GPU resource. The player cannot be used afterwards. Idempotent. */
  dispose(): void
  readonly disposed: boolean
}

const color = (c: string) => new THREE.Color(c)
const mat = (c: THREE.ColorRepresentation, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.53, ...o })
function add(parent: THREE.Object3D, geo: THREE.BufferGeometry, c: THREE.ColorRepresentation, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat(c)); m.position.set(x, y, z); parent.add(m); return m }

/** Table and object models, drawn around the solid the hand grips (same centre). */
function furnish(root: THREE.Object3D, table: SceneTable | undefined, objects: readonly SceneObject[]) {
  if (table) {
    const top = add(root, new RoundedBoxGeometry(table.size[0], table.size[1], table.size[2], 5, Math.min(0.016, table.size[1] / 2.5)), table.color ?? 0xc48047, ...table.center)
    top.rotation.y = table.yaw ?? 0
    const legH = table.center[1] - table.size[1] / 2
    if (legH > 0.05) for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(top, new THREE.CylinderGeometry(0.032, 0.022, legH, 20), 0x70422c, sx * (table.size[0] / 2 - 0.08), -table.size[1] / 2 - legH / 2, sz * (table.size[2] / 2 - 0.08))
  }
  const topY = table ? table.center[1] + table.size[1] / 2 : 0
  const models = objects.map(o => {
    const g = new THREE.Group(); g.name = 'prop:' + o.id; root.add(g)
    const s = o.shape
    const look = o.look ?? (s.kind === 'cylinder' ? 'bottle' : s.kind === 'sphere' ? 'fruit' : 'box')
    const main = o.color ? color(o.color) : undefined
    if (look === 'plain') {
      add(g, s.kind === 'sphere' ? new THREE.SphereGeometry(s.radius, 40, 28) : s.kind === 'cylinder' ? new THREE.CylinderGeometry(s.radius, s.radius, s.height, 40) : new RoundedBoxGeometry(s.size[0], s.size[1], s.size[2], 4, Math.min(0.006, Math.min(...s.size) / 4)), main ?? 0x9aa3ad)
    } else if (s.kind === 'cylinder' && look === 'cup') {
      const r = s.radius, h = s.height / 2
      const pts = [[0, -h], [r * 0.9, -h], [r, -h + 0.004], [r, h], [r * 0.92, h], [r * 0.9, -h + 0.008], [0, -h + 0.008]]
      add(g, new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 48), main ?? 0xf3efe6).material.side = THREE.DoubleSide
      add(g, new THREE.CylinderGeometry(r * 0.89, r * 0.89, 0.002, 40), 0x9a5a22, 0, h - 0.012)
      add(g, new THREE.TorusGeometry(r, 0.0025, 8, 48), 0x2e7d6b, 0, h - 0.004).rotation.x = Math.PI / 2
    } else if (s.kind === 'cylinder') {
      const r = s.radius, h = s.height / 2, sh = Math.min(h * 0.6, 0.033)
      const pts = [[0, -h], [r * 0.85, -h], [r, -h + 0.005], [r, h - 2 * sh + 0.01], [r * 0.96, h - 2 * sh + 0.017], [r * 0.58, h - sh], [r * 0.58, h - 0.003], [0, h - 0.003]]
      add(g, new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 48), main ?? 0x087d71)
      add(g, new THREE.CylinderGeometry(r * 0.65, r * 0.65, 0.027, 40), 0xf3bb48, 0, h)
      add(g, new THREE.CylinderGeometry(r * 1.004, r * 1.004, Math.min(0.042, s.height * 0.35), 48), 0xffe7ae, 0, -h * 0.25)
    } else if (s.kind === 'sphere') {
      add(g, new THREE.SphereGeometry(s.radius, 48, 32), main ?? 0xff8610)
      const leaf = add(g, new THREE.SphereGeometry(1, 18, 14), 0x437738, -0.015, s.radius * 1.02); leaf.scale.set(s.radius * 0.57, s.radius * 0.1, s.radius * 0.27); leaf.rotation.z = -0.31
    } else {
      const [x, y, z] = s.size
      add(g, new RoundedBoxGeometry(x, y, z, 5, Math.min(0.007, Math.min(x, y, z) / 4)), main ?? 0x425baa)
      add(g, new RoundedBoxGeometry(x + 0.0003, Math.min(0.024, y * 0.25), z + 0.0003, 5, 0.004), 0xffbf38, 0, y * 0.233)
      add(g, new RoundedBoxGeometry(Math.min(0.017, x * 0.25), y + 0.0003, z + 0.0004, 4, 0.003), 0xffc957)
    }
    const r = s.kind === 'box' ? Math.hypot(s.size[0], s.size[2]) / 2.2 : s.radius * 1.15
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color: 0x5b3420, transparent: true, opacity: 0.35, depthWrite: false }))
    shadow.rotation.x = -Math.PI / 2; shadow.position.set(o.at[0], topY + 0.0006, o.at[2]); root.add(shadow)
    return { o, g, shadow }
  })
  return (props: Readonly<Record<string, { p: readonly number[]; q: readonly number[] }>>) => {
    for (const m of models) {
      const a = props[m.o.id] ?? { p: m.o.at, q: [0, 0, 0, 1] }
      m.g.position.set(a.p[0], a.p[1], a.p[2]); m.g.quaternion.set(a.q[0], a.q[1], a.q[2], a.q[3])
      const raised = Math.min(1, Math.max(0, (a.p[1] - m.o.at[1]) / 0.01))
      m.shadow.visible = raised < 0.999; (m.shadow.material as THREE.MeshBasicMaterial).opacity = 0.35 * (1 - raised)
    }
  }
}

// Lifecycle bookkeeping (one player per canvas; host subscriptions end with the player).
const cleanupsOf = new WeakMap<Player, (() => void)[]>()
const playerOf = new WeakMap<HTMLCanvasElement, Player>()
const released = new WeakSet<HTMLCanvasElement>()
const retire = new WeakMap<Player, () => void>()
function onDispose(p: Player, fn: () => void) { const list = cleanupsOf.get(p); if (!list || p.disposed) { fn(); return } list.push(fn) }

/**
 * Create a player for a scene in a canvas. Resolves once everything is computed and the first frame is drawn.
 * One player per canvas: creating another on the same canvas disposes the previous one first. A failure during
 * setup releases everything it had allocated before rethrowing.
 */
export async function createPlayer(canvas: HTMLCanvasElement, input: SceneSpec | Scene | SceneEvaluation, o: PlayerOptions = {}): Promise<Player> {
  // Yield once so the host can paint before the (synchronous) simulation runs.
  await Promise.resolve()
  // Re-mounting on the same canvas retires the previous player but keeps the canvas's WebGL context for reuse.
  const prev = playerOf.get(canvas)
  if (prev && !prev.disposed) retire.get(prev)?.()
  const ev: SceneEvaluation = 'sample' in input ? input : evaluateScene(isScene(input) ? input : input)
  const sc = ev.scene
  let W = Math.round(o.width ?? sc.size[0]), H = Math.round(o.height ?? sc.size[1]), PR = o.pixelRatio ?? 1
  const background = o.background ?? sc.stage?.background ?? '#fff1db'
  const transparent = background === 'transparent'
  const floorColor = o.floor !== undefined ? o.floor : sc.stage?.floor !== undefined ? sc.stage.floor : transparent ? false : '#f1dbb5'
  if (released.has(canvas)) { throw new Error('rigo player: this canvas belonged to a disposed player and its WebGL context was released. Use a new <canvas>, or call createPlayer()/mountMosio() again on the old canvas without disposing first (the new player replaces the old one).') }
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, premultipliedAlpha: true, antialias: o.antialias ?? true, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
  } catch (e) {
    throw new Error(`rigo player: WebGL is unavailable (${(e as Error).message}). In headless Chromium use --use-angle=swiftshader --enable-unsafe-swiftshader. Refusing to fall back to another renderer.`)
  }
  const world = new THREE.Scene()
  const releaseGpu = (keepContext = false) => {
    world.traverse(x => { const m = x as THREE.Mesh; m.geometry?.dispose(); const mm = m.material as THREE.Material | THREE.Material[] | undefined; for (const q of Array.isArray(mm) ? mm : mm ? [mm] : []) { for (const val of Object.values(q)) if (val instanceof THREE.Texture) val.dispose(); q.dispose() } })
    renderer.renderLists.dispose(); renderer.dispose()
    // Release the WebGL context now (browsers cap live contexts at ~16), not at garbage collection. A canvas whose
    // context was released cannot draw again (browsers refuse to restore a context lost this way): give a new
    // player a new canvas, or let createPlayer() replace the old player on the same canvas (it keeps the context).
    if (!keepContext) { renderer.forceContextLoss(); released.add(canvas); return }
    // Kept for the next player on this canvas: hand the context over in its default state (three's state cache
    // in the next renderer assumes defaults; a leftover UNPACK_FLIP_Y breaks 3D texture uploads).
    const gl = renderer.getContext()
    renderer.resetState()
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
  }
  let figure: ActorAdapter | undefined
  let setProps: ReturnType<typeof furnish>
  try {
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.setPixelRatio(PR); renderer.setSize(W, H, false)
  renderer.setClearColor(transparent ? 0x000000 : color(background), transparent ? 0 : 1)
  if (!transparent) { world.background = color(background); world.fog = new THREE.Fog(color(background), 7.6, 15) }
  world.add(new THREE.HemisphereLight(0xfffaff, 0xffe1db, 1.85))
  for (const [x, y, z, power] of [[4, 5, 4, 1.95], [-3, 4, -3, 2.15], [-5, 2, 2, 0.65]]) { const l = new THREE.DirectionalLight(0xfff4e4, power); l.position.set(x, y, z); world.add(l) }
  if (floorColor) {
    const R = sc.stage?.floorRadius
    const c = sc.stage?.floorCenter ?? (sc.table ? [sc.table.center[0], sc.table.center[2]] : sc.start?.at ?? [0, 0])
    const floor = new THREE.Mesh(R ? new THREE.CircleGeometry(R, 96) : new THREE.PlaneGeometry(80, 80), new THREE.MeshBasicMaterial({ color: color(floorColor) }))
    floor.rotation.x = -Math.PI / 2; if (R) floor.position.set(c[0], 0, c[1]); world.add(floor)
  }
  setProps = furnish(world, sc.table, sc.objects ?? [])
  figure = createFigure(ev.recipe, ev.rig)
  world.add(figure.object)
  } catch (e) {
    try { figure?.dispose() } finally { releaseGpu(true) }
    throw e
  }
  const fig = figure
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80)
  const persp = new THREE.PerspectiveCamera(35, W / H, 0.05, 200)
  let adjust: ViewAdjust | null = null
  let disposed = false

  const draw = (s: SceneFrame): RenderInfo => {
    setProps(s.props)
    if (o.camera) {
      // Host camera: the same perspective camera as the host's 3D layer.
      const c = o.camera(s.t)
      persp.fov = c.fov; persp.aspect = W / H; persp.near = c.near ?? 0.05; persp.far = c.far ?? 200
      persp.position.set(...c.position); persp.up.set(...(c.up ?? [0, 1, 0])); persp.lookAt(...c.target); persp.updateProjectionMatrix(); persp.updateMatrixWorld()
      if (world.fog) { const d = Math.hypot(c.position[0] - c.target[0], c.position[1] - c.target[1], c.position[2] - c.target[2]); (world.fog as THREE.Fog).near = d + 2.6; (world.fog as THREE.Fog).far = d + 10 }
      fig.apply(s.pose, { camera: persp, t: s.t, frame: s.frame, world: s.world, sockets: s.sockets })
      renderer.render(world, persp)
      return { frame: s.frame, t: s.t, drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles, renderer: 'rigo.player/articulated' }
    }
    const v = ev.view(s.frame, W / H, adjust ?? undefined)
    camera.left = (-v.height * (W / H)) / 2; camera.right = -camera.left; camera.top = v.height / 2; camera.bottom = -v.height / 2
    camera.position.set(...v.position); camera.up.set(0, 1, 0); camera.lookAt(...v.target); camera.updateProjectionMatrix(); camera.updateMatrixWorld()
    if (world.fog) { const d = Math.hypot(v.position[0] - v.target[0], v.position[1] - v.target[1], v.position[2] - v.target[2]); (world.fog as THREE.Fog).near = d + 2.6; (world.fog as THREE.Fog).far = d + 10 }
    fig.apply(s.pose, { camera: camera as unknown as THREE.PerspectiveCamera, t: s.t, frame: s.frame, world: s.world, sockets: s.sockets })
    renderer.render(world, camera)
    return { frame: s.frame, t: s.t, drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles, renderer: 'rigo.player/articulated' }
  }
  const live = () => { if (disposed) throw new Error('rigo player: used after dispose()') }
  const player: Player = {
    evaluation: ev, fps: ev.fps, frames: ev.frames, duration: ev.duration, canvas,
    get width() { return W }, get height() { return H }, get disposed() { return disposed },
    seek: sec => { live(); if (!Number.isFinite(sec)) throw new Error(`rigo player: seek(${sec}) needs seconds`); return draw(ev.sample(sec * ev.fps)) },
    renderFrame: n => { live(); return draw(ev.sample(n)) },
    setView: a => { adjust = a },
    resize: (w, h, pr) => { live(); W = Math.round(w); H = Math.round(h); if (pr) { PR = pr; renderer.setPixelRatio(pr) } renderer.setSize(W, H, false) },
    resources: () => ({ geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs?.length ?? 0 }),
    dispose: () => end(false),
  }
  function end(keepContext: boolean) {
    if (disposed) return
    disposed = true
    for (const fn of cleanupsOf.get(player)?.splice(0) ?? []) { try { fn() } catch { /* a host that fails to unsubscribe must not block disposal */ } }
    if (playerOf.get(canvas) === player) playerOf.delete(canvas)
    try { fig.dispose() } finally { releaseGpu(keepContext) }
  }
  retire.set(player, () => end(true))
  cleanupsOf.set(player, [])
  playerOf.set(canvas, player)
  try { player.renderFrame(0) } catch (e) { end(true); throw e }
  return player
}

/**
 * The scene-file contract of Mosio compositions (get_composition_guide): a library pauses its own loop and
 * draws from `window.__mosio.onSeek((t) => …)`, t in seconds on the scene's own timeline. `offset` shifts the
 * character's clock (it starts `offset` seconds into the host scene). Returns a function that stops listening
 * when the host's onSeek returns one.
 */
export type MosioHost = {
  onSeek(cb: (t: number, frame?: number) => void): unknown
  /** Mosio's frame-ready barrier: frames wait until done() (runtime.js). Optional in other hosts. */
  delayFrame?(label: string): { done(): void }
  /** Mosio's typed failure for the current frame. */
  fail?(code: string, detail?: string): void
}
export function connectMosio(player: Player, o: { host?: MosioHost; offset?: number } = {}): () => void {
  const host = o.host ?? (globalThis as unknown as { __mosio?: MosioHost }).__mosio
  if (!host || typeof host.onSeek !== 'function') throw new Error('connectMosio: window.__mosio.onSeek is not available. Run inside a Mosio scene, or pass { host } (e.g. a test host).')
  // Mosio's onSeek has no unsubscribe: the listener stays registered but goes inert when disconnected
  // (explicitly or by player.dispose()). Hosts whose onSeek returns a function are unsubscribed for real.
  let active = true
  const off = host.onSeek(t => { if (active && !player.disposed) player.seek(t - (o.offset ?? 0)) })
  const stop = () => { if (!active) return; active = false; if (typeof off === 'function') (off as () => void)() }
  onDispose(player, stop)
  return stop
}

export type { Scene, SceneSpec, SceneEvaluation, ViewAdjust } from '../scene/index.ts'

/**
 * Create a player and connect it to the Mosio scene host in one step, under Mosio's frame-ready barrier
 * (`__mosio.delayFrame`), so the first captured frame waits for the character; a failure becomes a typed
 * frame failure (`E_RIGO_SETUP`) instead of an empty canvas.
 */
export async function mountMosio(canvas: HTMLCanvasElement, input: SceneSpec | Scene | SceneEvaluation, o: PlayerOptions & { host?: MosioHost; offset?: number } = {}): Promise<Player> {
  const host = o.host ?? (globalThis as unknown as { __mosio?: MosioHost }).__mosio
  const hold = host?.delayFrame?.('rigo:setup')
  let player: Player | undefined
  try {
    player = await createPlayer(canvas, input, o)
    connectMosio(player, { host, offset: o.offset })
    return player
  } catch (e) {
    player?.dispose()
    host?.fail?.('E_RIGO_SETUP', String((e as Error)?.message ?? e))
    throw e
  } finally {
    hold?.done()
  }
}
