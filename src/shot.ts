// Author-facing API: one source file imports an actor recipe, a performance and a camera.
// A Shot is pure data + pure functions; it can be evaluated in Node without a renderer.
import fixturesJson from '../fixtures/fixtures.json' with { type: 'json' }
import { type Extension, type Plan, type PropDef, type Recipe, type Rig, type Score, type V3, type WorldTargets, type Placement, type Obstacle, compile, rigFromRecipe, rootAt, seconds, lerp, lerp3, smoother, ramp, clamp, scoreFromTuples, type TrackTuple } from './core/index.ts'
import { cupScene as cupFixture, type Fixtures } from './scenes/fixtureCup.ts'

export type PerformanceBuild = { score: Score; world: WorldTargets; props: PropDef[]; start?: Placement
  /** Floor obstacles walks curve around (added to the stage pieces' footprints). */
  obstacles?: Obstacle[] }
export type Performance = { readonly id: string; readonly roles: readonly string[]; build(role: string, rig: Rig, recipe: Recipe): PerformanceBuild }
export type CameraKey = { pos: V3; look: V3; fov: number }
export type CameraCtx = { t: number; frame: number; aspect: number; size: readonly [number, number]; root(role: string): Placement; plans: Readonly<Record<string, Plan>>; stage: StageSpec }
export type CameraFn = ((frame: number, ctx: CameraCtx) => CameraKey) & { readonly id?: string }
export type SetPiece = { kind: string; at?: V3; yaw?: number; scale?: number; params?: Record<string, unknown>
  /** Floor footprint walks avoid: radius (m), circles in piece space, or false. Built-in pieces have defaults. */
  footprint?: number | { at: V3; r: number }[] | false }

/** Default floor footprints of the built-in set pieces (circles in piece space, before yaw). */
export const FOOTPRINTS: Record<string, { at: V3; r: number }[]> = {
  armchair: [{ at: [0, 0, 0], r: 0.4 }], sideTable: [{ at: [0, 0, 0], r: 0.26 }], stool: [{ at: [0, 0, 0], r: 0.2 }],
  plant: [{ at: [0, 0, 0], r: 0.2 }], lamp: [{ at: [0, 0, 0], r: 0.17 }], cart: [{ at: [-0.45, 0, 0], r: 0.42 }, { at: [0.45, 0, 0], r: 0.42 }],
}
/** Obstacles of a stage: footprints of its pieces in world space. */
export function stageObstacles(stage: StageSpec): Obstacle[] {
  const out: Obstacle[] = []
  for (const [i, p] of (stage.pieces ?? []).entries()) {
    if (p.footprint === false) continue
    const circles = typeof p.footprint === 'number' ? [{ at: [0, 0, 0] as V3, r: p.footprint }] : p.footprint ?? FOOTPRINTS[p.kind] ?? []
    const at = p.at ?? [0, 0, 0], yaw = p.yaw ?? 0, k = p.scale ?? 1, c = Math.cos(yaw), sn = Math.sin(yaw)
    for (const ci of circles) out.push({ id: `${p.kind}#${i}`, r: ci.r * k, at: [at[0] + k * (ci.at[0] * c + ci.at[2] * sn), 0, at[2] + k * (-ci.at[0] * sn + ci.at[2] * c)] })
  }
  return out
}
export type StageSpec = { kind: 'shop' | 'studio' | 'set'; set?: string; params?: Record<string, unknown>; pieces?: SetPiece[]; post?: V3 | null; shelf?: boolean; counter?: boolean; tableUnder?: string[]; background?: string }

export type ShotSpec = {
  fps: number; fpsDen?: number; frames: number; size: readonly [number, number]; seed: number
  cast: Readonly<Record<string, Recipe>>
  performance: Performance
  camera: CameraFn
  stage?: StageSpec
  /** Pure extensions passed by value (custom verbs, fallbacks). */
  extensions?: readonly Extension[]
  /** Modules exporting adapter definitions (defineAdapter) for custom actors, relative to this shot file.
   *  Only the renderer loads them, so the shot stays evaluable in Node without Three.js. */
  adapters?: readonly string[]
  /** @deprecated use `adapters` (paths relative to the shot file). Paths relative to the working directory. */
  modules?: readonly string[]
  name?: string
}
export type Shot = Readonly<ShotSpec> & { readonly stage: StageSpec; readonly fpsDen: number }

export function shot(spec: ShotSpec): Shot {
  if (!(spec.frames > 0 && Number.isInteger(spec.frames))) throw new Error('shot: frames must be a positive integer')
  if (!(spec.size[0] > 0 && spec.size[1] > 0)) throw new Error('shot: size must be [width, height]')
  for (const role of spec.performance.roles) if (!spec.cast[role]) throw new Error(`shot: performance needs role "${role}" but the cast has ${Object.keys(spec.cast).join(', ') || 'nobody'}`)
  return { ...spec, fpsDen: spec.fpsDen ?? 1, stage: spec.stage ?? { kind: 'shop', post: [-0.62, 0, 0.75], shelf: true, tableUnder: ['cup'] } }
}

/** Compile every role's plan (pure; same result in Node, preview and export). */
export function evaluateShot(s: Shot): { rigs: Record<string, Rig>; plans: Record<string, Plan>; builds: Record<string, PerformanceBuild> } {
  const rigs: Record<string, Rig> = {}, plans: Record<string, Plan> = {}, builds: Record<string, PerformanceBuild> = {}
  for (const role of s.performance.roles) {
    const recipe = s.cast[role]
    const rig = rigFromRecipe(recipe)
    const b = s.performance.build(role, rig, recipe)
    if (b.score.fpsNum / b.score.fpsDen !== s.fps / s.fpsDen) throw new Error(`shot: performance clock ${b.score.fpsNum}/${b.score.fpsDen} differs from shot fps ${s.fps}/${s.fpsDen}`)
    rigs[role] = rig; builds[role] = b
    plans[role] = compile({ rig, score: b.score, world: b.world, props: b.props, seed: s.seed, recipe, start: b.start, obstacles: [...stageObstacles(s.stage), ...(b.obstacles ?? [])], verbs: (s.extensions ?? []).flatMap(e => e.verbs ?? []), fallbacks: Object.assign({}, ...(s.extensions ?? []).map(e => e.fallbacks ?? {})), expressions: Object.assign({}, ...(s.extensions ?? []).map(e => e.expressions ?? {})) })
  }
  return { rigs, plans, builds }
}

export const fixtures = fixturesJson as unknown as Fixtures

/** The fixture cup scene for one role. Options let authors re-time or extend it without touching core. */
/** Mutable track tuple handed to `edit`: [verb, startFrame, endFrame (exclusive), options]. */
export type EditableTrack = [verb: string, start: number, end: number, opts: Record<string, unknown>]
export function cupScene(role = 'lead', o: { fixedTarget?: boolean; handleOverride?: V3; edit?: (tracks: EditableTrack[]) => readonly TrackTuple[] } = {}): Performance {
  return {
    id: `cupScene(${role})`, roles: [role],
    build: (_r, rig) => {
      const base = cupFixture(fixtures, rig, o)
      if (!o.edit) return base
      const tracks = o.edit(fixtures.tracks.map(([v, a, b, op]) => [v, a, b, { ...(op ?? {}) }] as EditableTrack))
      const dur = Math.max(fixtures.durationFrames, ...tracks.map(t => t[2]))
      return { ...base, score: scoreFromTuples({ fpsNum: fixtures.fpsNum, fpsDen: fixtures.fpsDen, durationFrames: dur }, tracks) }
    },
  }
}

/** A performance from explicit tuples (same vocabulary for every actor). */
export function performance(role: string, tracks: readonly TrackTuple[], o: { fps?: number; frames: number; world?: WorldTargets; props?: PropDef[]; start?: Placement; obstacles?: Obstacle[] }): Performance {
  return {
    id: `performance(${role})`, roles: [role],
    build: () => ({ score: scoreFromTuples({ fpsNum: o.fps ?? 24, fpsDen: 1, durationFrames: o.frames }, tracks), world: { camera: [0, 1.25, 6], ...(o.world ?? {}) }, props: o.props ?? [], start: o.start, obstacles: o.obstacles }),
  }
}

/** A reusable motion clip: tracks authored from frame 0, placed at `at` (frames) and optionally time-scaled.
 *  clip([['wave', 0, 24, {}], ['nod', 12, 30, {}]]).at(100) → tuples shifted to start at frame 100. */
export function clip(tracks: readonly TrackTuple[]) {
  const place = (at: number, scale = 1): TrackTuple[] => tracks.map(([v, a, b, o]) => [v, Math.round(at + a * scale), Math.round(at + b * scale), o ?? {}] as TrackTuple)
  return { tracks, at: (frame: number, o: { scale?: number } = {}) => place(frame, o.scale ?? 1), length: Math.max(0, ...tracks.map(t => t[2])) }
}

/** Shop camera: tracks the lead's root, recomposes for portrait and landscape, optional timed close-ups. */
export function shopCamera(o: { role?: string; closeUps?: { from: number; to: number }[]; height?: number } = {}): CameraFn {
  const role = o.role ?? 'lead'
  const f: CameraFn = (frame, c) => {
    const r = c.root(role)
    const portrait = c.aspect < 1
    const lead = c.plans[role]
    const h = lead?.rig.height ?? 1.6
    const fov = portrait ? 34 : 30
    // Distance that fits a full body (plus margin) vertically and the walk horizontally.
    const vfov = (fov * Math.PI) / 180
    const needH = h * (portrait ? 1.55 : 1.45)
    let dist = needH / 2 / Math.tan(vfov / 2)
    let lookY = h * 0.52, lookX = r.p[0] * (portrait ? 0.92 : 0.55) - (portrait ? 0 : 0.15)
    let k = 0
    for (const cu of o.closeUps ?? []) {
      const t = c.t, a = seconds(cu.from, { fpsNum: lead.fpsNum, fpsDen: lead.fpsDen }), b = seconds(cu.to, { fpsNum: lead.fpsNum, fpsDen: lead.fpsDen })
      k = Math.max(k, ramp(t, a, a + 0.35) * (1 - ramp(t, b - 0.35, b)))
    }
    if (k > 0) { const head = lead.rig.height - lead.rig.dims.headRadius; dist = lerp(dist, (lead.rig.dims.headRadius * 2.6) / Math.tan(vfov / 2), k); lookY = lerp(lookY, head, k); lookX = lerp(lookX, r.p[0], k) }
    const yaw = -0.12 + 0.05 * Math.sin(c.t * 0.3)
    const elev = (o.height ?? 0.12) * (1 - 0.5 * k)
    return { pos: [lookX + dist * Math.sin(yaw), lookY + dist * Math.sin(elev), r.p[2] * 0.3 + dist * Math.cos(yaw)], look: [lookX, lookY, r.p[2] * 0.3], fov }
  }
  return Object.assign(f, { id: 'shopCamera' })
}

/** Locked-off camera that shows the feet for the whole walk (no tracking). */
export function fixedCamera(o: { pos?: V3; look?: V3; fov?: number } = {}): CameraFn {
  return Object.assign(((_f, c) => {
    const portrait = c.aspect < 1
    return { pos: o.pos ?? (portrait ? [-0.6, 1.0, 6.4] : [-0.6, 0.95, 5.2]), look: o.look ?? [-0.6, 0.78, 0], fov: o.fov ?? (portrait ? 34 : 30) }
  }) as CameraFn, { id: 'fixedCamera' })
}

/** Orbit around a role at fixed azimuth/elevation (degrees). Azimuth 0 = in front (+Z). */
export function orbitCamera(o: { role?: string; azimuth: number; elevation?: number; distance?: number; fov?: number; follow?: boolean; lookAt?: number }): CameraFn {
  return Object.assign(((frame, c) => {
    const r = c.root(o.role ?? 'lead'), plan = c.plans[o.role ?? 'lead']
    const h = plan?.rig.height ?? 1.6
    const az = (o.azimuth * Math.PI) / 180, el = ((o.elevation ?? 8) * Math.PI) / 180
    const fov = o.fov ?? 30
    const dist = o.distance ?? (h * 1.35) / 2 / Math.tan((fov * Math.PI) / 360) / Math.min(1, c.aspect < 1 ? 0.75 : 1)
    const look: V3 = [r.p[0], h * (o.lookAt ?? 0.5), r.p[2]]
    void frame
    return { pos: [look[0] + dist * Math.sin(az) * Math.cos(el), look[1] + dist * Math.sin(el), look[2] + dist * Math.cos(az) * Math.cos(el)], look, fov }
  }) as CameraFn, { id: `orbit(${o.azimuth},${o.elevation ?? 8})` })
}

/** Camera that blends keys over time (authored shot grammar belongs to the recipe/scene, not the engine). */
export function keyedCamera(keys: { frame: number; pos: V3; look: V3; fov: number }[]): CameraFn {
  return Object.assign(((frame: number) => {
    if (frame <= keys[0].frame) return keys[0]
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i], b = keys[i + 1]
      if (frame <= b.frame) { const u = smoother((frame - a.frame) / (b.frame - a.frame)); return { pos: lerp3(a.pos, b.pos, u), look: lerp3(a.look, b.look, u), fov: lerp(a.fov, b.fov, u) } }
    }
    return keys[keys.length - 1]
  }) as CameraFn, { id: 'keyedCamera' })
}

export const rootOf = (plan: Plan, t: number) => rootAt(plan.root, t)
