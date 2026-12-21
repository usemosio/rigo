// Multi-actor scenes: several characters in one shared world. Each actor is evaluated by evaluateScene() (the same
// motion system as a single-actor scene); this module resolves what connects them: targets on other actors (look,
// point, walk towards), the shared objects (one owner at a time) and the world camera.
import type { Anchor, Diagnostic } from '../core/index.ts'
import { type V3, dist, qY } from '../core/math.ts'
import { halfHeight } from '../core/grasp.ts'
import { headGestureDuration } from '../acting/facs.ts'
import { type HandModel, type HandPose, handSdf } from '../core/handmodel.ts'
import { HANDOVER, SCENE_VERSION, evaluateScene, isScene, receiveTiming, scene, type ActorRef, type HandoverDetail, type ReceiveObject, type SceneAction, type ActorSpec, type CameraAim, type CameraKey, type FloorPoint, type HandleObject, type Scene, type SceneEvaluation, type SceneFrame, type SceneSpec, type View, type ViewAdjust, type Walk, type WalkToActor } from './index.ts'

export type WorldFrame = {
  readonly frame: number
  readonly t: number
  /** Every actor's frame, by actor id. */
  readonly actors: Readonly<Record<string, SceneFrame>>
  /** Object transforms (centre of each solid), from the actor that holds it, else at rest. */
  readonly props: Readonly<Record<string, Anchor>>
}

export type WorldEvaluation = {
  readonly scene: Scene
  readonly fps: number
  readonly frames: number
  readonly duration: number
  /** Actor ids, in the scene's order. */
  readonly ids: readonly string[]
  /** Each actor's own evaluation (pure, seekable), by id. */
  readonly actors: Readonly<Record<string, SceneEvaluation>>
  /** Diagnostics of every actor; `actor` is the actor id. */
  readonly diagnostics: readonly Diagnostic[]
  /** Which actor holds an object at a frame (undefined: it rests where the scene put it). */
  owner(objectId: string, frame: number): string | undefined
  sample(frame: number): WorldFrame
  sampleAt(seconds: number): WorldFrame
  /** The scene camera (orthographic) for a frame; keys may name the actor their aim refers to. */
  view(frame: number, aspect: number, adjust?: ViewAdjust): View
}

const isRef = (x: unknown): x is ActorRef => !!x && typeof x === 'object' && !Array.isArray(x) && typeof (x as ActorRef).actor === 'string'
const smoother = (x: number, a: number, b: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * u * (u * (u * 6 - 15) + 10) }

/** The same scene object scene() returns, for an actor spec that the multi-actor scene has already validated. */
const freeze = (spec: SceneSpec, sc: Scene): Scene => Object.freeze({ ...spec, kind: 'rigo.scene' as const, version: SCENE_VERSION, fps: sc.fps, size: sc.size, frames: sc.frames })

/**
 * Evaluate a scene with one or several actors. A single-actor scene gives one actor whose evaluation is exactly
 * evaluateScene(scene). Expensive work (planning, locomotion) runs here, once; sample() and view() are pure.
 */
export function evaluateWorld(input: SceneSpec | Scene): WorldEvaluation {
  const sc = isScene(input) ? input : scene(input)
  const fps = sc.fps, frames = sc.frames
  if (!sc.actors) return worldOf(evaluateScene(sc))
  const ids = Object.keys(sc.actors), specs = withListening(sc.actors, sc.duration)
  const actorScene = (id: string, a: ActorSpec, over: Partial<ActorSpec>): Scene => freeze({
    duration: sc.duration, fps, size: sc.size, seed: a.seed ?? (sc.seed ?? 1) + ids.indexOf(id), name: `${sc.name ?? 'scene'}-${id}`,
    character: a.character, start: a.start, walks: a.walks, actions: a.actions, looks: a.looks, expressions: a.expressions, head: a.head, faceKeys: a.faceKeys, poseKeys: a.poseKeys, postures: a.postures, carries: a.carries, pulls: a.pulls, blinks: a.blinks, speech: a.speech, acting: a.acting ?? sc.acting, walkStyle: a.walkStyle ?? sc.walkStyle,
    table: sc.table, objects: sc.objects, stage: sc.stage, camera: 'follow', ...over,
  }, sc)

  // Pass 1, "motion": walks resolved (towards other actors too), targets on actors dropped. Positions come from here.
  const motion = new Map<string, SceneEvaluation>(), walksOf = new Map<string, Walk[]>()
  const resolvedWalks = (id: string): Walk[] => {
    const known = walksOf.get(id); if (known) return known
    const a = specs[id]
    let here: FloorPoint = a.start?.at ?? [0, 0]
    const out = (a.walks ?? []).map(w => {
      if (!isRef(w.to)) { if (w.to !== 'table') here = w.to as FloorPoint; return w }
      const ref = w.to as WalkToActor, other = motionOf(ref.actor).sampleAt(w.at).world.pelvis.p
      const dx = here[0] - other[0], dz = here[1] - other[2], d = Math.hypot(dx, dz) || 1, dist = ref.distance ?? 0.9
      const to: FloorPoint = [other[0] + (dx / d) * dist, other[2] + (dz / d) * dist]
      here = to
      return { ...w, to, at: w.at, face: w.face ?? Math.atan2(other[0] - to[0], other[2] - to[1]) }
    })
    walksOf.set(id, out); return out
  }
  // Handovers: a give on one actor, the matching receive (from) on another.
  const isHand = (x: SceneAction): x is HandleObject => 'object' in x
  const pairs: { giver: string; gi: number; receiver: string; ri: number; object: string }[] = []
  for (const id of ids) (specs[id].actions ?? []).forEach((x, gi) => {
    if (!isHand(x) || !x.give) return
    const receiver = x.give.actor, ri = (specs[receiver].actions ?? []).findIndex(y => isHand(y) && (y as unknown as ReceiveObject).from === id && y.object === x.object)
    pairs.push({ giver: id, gi, receiver, ri, object: x.object })
  })
  const involved = new Set(pairs.flatMap(p => [p.giver, p.receiver]))
  const isHandover = (x: SceneAction) => isHand(x) && (!!x.give || typeof (x as unknown as ReceiveObject).from === 'string')
  const hasTargets = (a: ActorSpec) => (a.looks ?? []).some(l => isRef(l.at)) || (a.actions ?? []).some(x => 'gesture' in x && isRef(x.target))
  function motionOf(id: string): SceneEvaluation {
    let ev = motion.get(id); if (ev) return ev
    const a = specs[id]
    ev = evaluateScene(actorScene(id, a, {
      walks: resolvedWalks(id),
      looks: (a.looks ?? []).filter(l => !isRef(l.at)),
      actions: (a.actions ?? []).filter(x => !isHandover(x)).map(x => 'gesture' in x && isRef(x.target) ? { ...x, target: undefined } : x),
    }))
    motion.set(id, ev); return ev
  }
  // Where a part of an actor is at a time (from its motion pass), cached per frame and interpolated.
  const cache = new Map<string, Float64Array>()
  const track = (ref: ActorRef, seconds: number): V3 => {
    const key = `${ref.actor}|${ref.part ?? 'head'}`
    let arr = cache.get(key)
    if (!arr) {
      const ev = motionOf(ref.actor), hr = ev.rig.dims.headRadius
      arr = new Float64Array(frames * 3)
      for (let f = 0; f < frames; f++) {
        const w = ev.sample(f).world, part = ref.part ?? 'head'
        const p = part === 'head' ? [w.head.p[0], w.head.p[1] + hr * 0.35, w.head.p[2]] : part === 'chest' ? w.chest.p : part === 'body' ? [w.pelvis.p[0], w.pelvis.p[1] + 0.25, w.pelvis.p[2]] : w[part === 'hand.L' ? 'wrist.L' : 'wrist.R'].p
        arr[f * 3] = p[0]; arr[f * 3 + 1] = p[1]; arr[f * 3 + 2] = p[2]
      }
      cache.set(key, arr)
    }
    const x = Math.min(frames - 1, Math.max(0, seconds * fps)), i = Math.floor(x), j = Math.min(frames - 1, i + 1), u = x - i
    return [arr[i * 3] + (arr[j * 3] - arr[i * 3]) * u, arr[i * 3 + 1] + (arr[j * 3 + 1] - arr[i * 3 + 1]) * u, arr[i * 3 + 2] + (arr[j * 3 + 2] - arr[i * 3 + 2]) * u]
  }
  // Handover points from where the two stand (pass 1) when the giver holds the object out.
  const apart = new Map<string, { d: number; ok: number }>(), detail = new Map<string, HandoverDetail>(), extraDiags: Diagnostic[] = [], released = new Map<string, number>()
  for (const p of pairs) {
    const g = specs[p.giver].actions![p.gi] as HandleObject, r = specs[p.receiver].actions![p.ri] as HandleObject
    const tm = receiveTiming(g, r.end), gH = g.hand ?? 'L', rH = r.hand ?? 'L'
    const gEv = motionOf(p.giver), rEv = motionOf(p.receiver)
    const gs = gEv.sampleAt(tm.open).world[`shoulder.${gH}`].p, rs = rEv.sampleAt(tm.open).world[`shoulder.${rH}`].p
    const armG = gEv.rig.dims.upperArm + gEv.rig.dims.forearm, armR = rEv.rig.dims.upperArm + rEv.rig.dims.forearm
    const o = (sc.objects ?? []).find(x => x.id === p.object)!, q = qY(o.yaw ?? 0), half = halfHeight(o.shape)
    const tb = sc.table, top = tb ? tb.center[1] + tb.size[1] / 2 : 0
    let H: V3 = g.give!.at ? [g.give!.at[0], g.give!.at[1], g.give!.at[2]] : [(gs[0] + rs[0]) / 2, (gs[1] + rs[1]) / 2 - 0.35 * (armG + armR) / 2, (gs[2] + rs[2]) / 2]
    // Over the table, the point stays well above it (the object and the receiving hand must clear the top).
    const overTable = (x: number, z: number) => { if (!tb) return false; const c = Math.cos(tb.yaw ?? 0), sn = Math.sin(tb.yaw ?? 0), dx = x - tb.center[0], dz = z - tb.center[2]; return Math.abs(c * dx - sn * dz) < tb.size[0] / 2 + 0.08 && Math.abs(sn * dx + c * dz) < tb.size[2] / 2 + 0.08 }
    if (tb && !g.give!.at && overTable(H[0], H[2])) H = [H[0], Math.max(H[1], top + half + 0.15), H[2]]
    apart.set(`${p.giver}|${p.receiver}|${p.object}`, { d: dist(gs, rs), ok: 0.9 * (armG + armR) - 0.05 })
    // Where the receiver puts it down: the table under the handover point, a little towards the receiver; when the
    // point is not over the table, the spot on the table nearest the receiver's hand.
    let place: V3 | undefined = r.place ? [r.place[0], r.place[1], r.place[2]] : undefined
    if (!place && tb) {
      const pel = rEv.sampleAt(r.end).world.pelvis.p, dx = pel[0] - H[0], dz = pel[2] - H[2], dl = Math.hypot(dx, dz) || 1
      const rsh = rEv.sampleAt(r.end).world[`shoulder.${rH}`].p, from = overTable(H[0], H[2]) ? [H[0] + (dx / dl) * 0.12, H[2] + (dz / dl) * 0.12] : [rsh[0], rsh[2]]
      const c = Math.cos(tb.yaw ?? 0), sn = Math.sin(tb.yaw ?? 0), ox = from[0] - tb.center[0], oz = from[1] - tb.center[2]
      const m = Math.max(0.06, 1.3 * (o.shape.kind === 'box' ? Math.max(o.shape.size[0], o.shape.size[2]) / 2 : o.shape.radius))
      const lx = Math.max(-tb.size[0] / 2 + m, Math.min(tb.size[0] / 2 - m, c * ox - sn * oz)), lz = Math.max(-tb.size[2] / 2 + m, Math.min(tb.size[2] / 2 - m, sn * ox + c * oz))
      place = [tb.center[0] + c * lx + sn * lz, top + half, tb.center[2] - sn * lx + c * lz]
    }
    // While both hold it, the receiver's fingers close onto the object or the giver's hand, whichever comes first.
    const giver = p.giver, win = [tm.start, tm.released + 0.1], cacheH = new Map<number, (x: V3) => number>()
    const avoid = (t: number) => {
      if (t < win[0] || t > win[1]) return undefined
      const f = Math.round(t * fps); let fn = cacheH.get(f)
      if (!fn) { const perf = actors[giver].performance as unknown as { plan: { hands: Record<'L' | 'R', HandModel> }; sample(f: number): { world: Record<string, Anchor>; hands: Record<'L' | 'R', HandPose> } }, s = perf.sample(f); fn = handSdf(perf.plan.hands[gH], s.world[`wrist.${gH}`], s.hands[gH]); cacheH.set(f, fn) }
      return fn
    }
    detail.set(`${p.giver}|${p.gi}`, { to: { p: H, q }, give: true })
    detail.set(`${p.receiver}|${p.ri}`, { from: { p: H, q }, to: place ? { p: place, q } : undefined, pause: tm.pause, avoid })
    released.set(`${p.giver}|${p.gi}`, tm.released); released.set(`${p.receiver}|${p.ri}`, tm.released)
  }
  // An object moved by an earlier action (a handover, a place) is taken from where it was left, by any actor.
  {
    const loc = new Map<string, Anchor>(), restOf = (o: string) => { const x = (sc.objects ?? []).find(y => y.id === o)!; return { p: [x.at[0], x.at[1], x.at[2]] as V3, q: qY(x.yaw ?? 0) } }
    const all = ids.flatMap(id => (specs[id].actions ?? []).flatMap((x, i) => isHand(x) ? [{ id, i, x }] : [])).sort((a, b) => a.x.start - b.x.start || Number(!!a.x.give) - Number(!!b.x.give))
    for (const { id, i, x } of all) {
      const key = `${id}|${i}`, dd = detail.get(key), here = loc.get(x.object)
      if (here && !dd?.from) detail.set(key, { ...dd, from: here, ...(dd?.to || x.give ? {} : { to: x.place ? { p: [x.place[0], x.place[1], x.place[2]], q: here.q } : here }) })
      const now = detail.get(key)
      if (x.give) continue // the receive (from) takes over; its place is where the object ends
      const end = now?.to ?? (x.place ? { p: [x.place[0], x.place[1], x.place[2]] as V3, q: (now?.from ?? restOf(x.object)).q } : now?.from)
      if (end) loc.set(x.object, end)
    }
  }
  const withHandovers = (id: string, a: ActorSpec): ActorSpec => !detail.size || ![...detail.keys()].some(k => k.startsWith(`${id}|`)) ? a : { ...a, actions: (a.actions ?? []).map((x, i) => { const dd = detail.get(`${id}|${i}`); return dd ? { ...x, [HANDOVER]: dd } as unknown as SceneAction : x }) }

  // Pass 2, "final": actors with targets on other actors (or a handover), evaluated against the others' motion. The rest reuse pass 1.
  const actors: Record<string, SceneEvaluation> = {}
  const order = [...ids].sort((a, b) => Number(pairs.some(p => p.receiver === a)) - Number(pairs.some(p => p.receiver === b)))
  for (const id of order) actors[id] = hasTargets(specs[id]) || involved.has(id) || [...detail.keys()].some(k => k.startsWith(`${id}|`)) ? evaluateScene(actorScene(id, withHandovers(id, specs[id]), { walks: resolvedWalks(id) }), hasTargets(specs[id]) ? track : undefined) : motionOf(id)
  // A handover that cannot happen (either hand cannot reach the point) is an error: the object would float.
  for (const p of pairs) for (const [who, i] of [[p.giver, p.gi], [p.receiver, p.ri]] as const) {
    const x = specs[who].actions![i] as HandleObject
    const pa = (actors[who].performance as unknown as { plan?: { actions: readonly { object: string; start: number; reachable: boolean }[] } }).plan?.actions.find(a => a.object === x.object && Math.abs(a.start - x.start * fps) < 1e-6)
    if (pa && !pa.reachable) extraDiags.push({ code: 'HANDOVER_INCOMPLETE', actor: who, frame: Math.round(x.start * fps), target: p.object, severity: 'error', observed: +(apart.get(`${p.giver}|${p.receiver}|${p.object}`)?.d ?? 0).toFixed(3), unit: 'm', suggestion: `${who} cannot reach the handover point of "${p.object}", so the handover does not happen (shoulders ${apart.get(`${p.giver}|${p.receiver}|${p.object}`)?.d.toFixed(2)} m apart). Bring ${p.giver} and ${p.receiver} closer (about ${apart.get(`${p.giver}|${p.receiver}|${p.object}`)?.ok.toFixed(2)} m or less), or set give: { at } where both can reach.` })
  }

  // Space: bodies that pass through each other or through the table (sampled every 0.1 s, one report per pair).
  {
    const step = Math.max(1, Math.round(fps / 10)), radius = (id: string) => Math.max(0.12, (actors[id].rig.dims.torsoDepth ?? 0.15) * 1.05)
    const tb = sc.table, seen = new Set<string>()
    for (let f = 0; f < frames; f += step) {
      const pos = ids.map(id => actors[id].sample(f).world.pelvis.p)
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          const key = `${ids[i]}|${ids[j]}`, gap = Math.hypot(pos[i][0] - pos[j][0], pos[i][2] - pos[j][2]) - radius(ids[i]) - radius(ids[j])
          if (gap < 0 && !seen.has(key)) { seen.add(key); extraDiags.push({ code: 'ACTORS_OVERLAP', actor: ids[i], frame: f, target: ids[j], observed: +(-gap).toFixed(3), unit: 'm', severity: 'warning', suggestion: `${ids[i]} and ${ids[j]} overlap by ${(-gap * 100).toFixed(0)} cm at ${(f / fps).toFixed(1)} s (characters do not steer around each other). Move a start point or a walk, time the walks so they do not cross, or use walks: [{ to: { actor, distance } }].` }) }
        }
        if (tb && !seen.has(`${ids[i]}|table`)) {
          const c = Math.cos(tb.yaw ?? 0), sn = Math.sin(tb.yaw ?? 0), dx = pos[i][0] - tb.center[0], dz = pos[i][2] - tb.center[2]
          const lx = Math.abs(c * dx - sn * dz) - tb.size[0] / 2, lz = Math.abs(sn * dx + c * dz) - tb.size[2] / 2
          const out = Math.hypot(Math.max(0, lx), Math.max(0, lz)) + Math.min(0, Math.max(lx, lz)) - radius(ids[i]) * 0.8
          if (out < 0) { seen.add(`${ids[i]}|table`); extraDiags.push({ code: 'ACTOR_IN_TABLE', actor: ids[i], frame: f, target: 'table', observed: +(-out).toFixed(3), unit: 'm', severity: 'warning', suggestion: `${ids[i]}'s body is ${(-out * 100).toFixed(0)} cm inside the table at ${(f / fps).toFixed(1)} s. Walks go straight: route around the table with an extra floor point, or move the start/stand point.` }) }
        }
      }
    }
  }

  // Ownership: who holds each object when. A give holds until the giver's fingers have opened; its receive from then.
  const holds = [...ids.flatMap(id => (specs[id].actions ?? []).flatMap((a, i) => isHand(a) ? [{ id, o: a.object, a: a.give ? a.start : released.get(`${id}|${i}`) ?? a.start, b: a.give ? released.get(`${id}|${i}`) ?? a.end : a.end }] : [])),
    // A two-handed carry owns its object from the grip to the release (and the carrier's frames keep it where it was put).
    ...ids.flatMap(id => (specs[id].carries ?? []).map(c => ({ id, o: c.object, a: c.start + 0.7, b: c.end - 0.45 })))]
  const clamp = (n: number) => Math.min(frames - 1, Math.max(0, n))
  const owner = (o: string, n: number) => { const t = clamp(n) / fps; return holds.find(h => h.o === o && t >= h.a && t <= h.b)?.id }
  // Not held: where the last holder left it (its own evaluation keeps it there), else where the scene put it.
  const lastHolder = (o: string, t: number) => { let best: { id: string; b: number } | undefined; for (const h of holds) if (h.o === o && h.b < t && (!best || h.b > best.b)) best = h; return best?.id }
  const sample = (n: number): WorldFrame => {
    if (!Number.isFinite(n)) throw new Error(`scene: frame ${n} is not a number`)
    const fr: Record<string, SceneFrame> = {}
    for (const id of ids) fr[id] = actors[id].sample(n)
    const first = fr[ids[0]], props: Record<string, Anchor> = { ...first.props }
    const t = clamp(n) / fps
    for (const o of sc.objects ?? []) { const who = owner(o.id, n) ?? lastHolder(o.id, t); if (who) props[o.id] = fr[who].props[o.id] }
    return { frame: first.frame, t: first.t, actors: fr, props }
  }
  const keys: readonly CameraKey[] | undefined = Array.isArray(sc.camera) ? [...sc.camera].sort((a, b) => a.at - b.at) : undefined
  const view = (n: number, aspect: number, adjust: ViewAdjust = {}): View => {
    const t = clamp(n) / fps
    const aimOf = (aim: CameraAim, who: string | undefined): V3 => Array.isArray(aim) ? aim as V3 : actors[who ?? ids[0]].view(n, aspect, { aim }).target
    let target: V3, size: number, angle: number, lift = 0
    if (keys) {
      let i = 0; while (i < keys.length - 1 && keys[i + 1].at <= t) i++
      const a = keys[i], b = keys[Math.min(keys.length - 1, i + 1)], u = b === a ? 0 : smoother(t, a.at, b.at)
      const pa = adjust.aim ? aimOf(adjust.aim, a.actor) : aimOf(a.aim, a.actor), pb = adjust.aim ? aimOf(adjust.aim, b.actor) : aimOf(b.aim, b.actor)
      target = [pa[0] + (pb[0] - pa[0]) * u, pa[1] + (pb[1] - pa[1]) * u, pa[2] + (pb[2] - pa[2]) * u]
      size = adjust.size ?? a.size + (b.size - a.size) * u
      angle = adjust.angle ?? (a.angle ?? 0) + ((b.angle ?? 0) - (a.angle ?? 0)) * u
      lift = (a.lift ?? 0) + ((b.lift ?? 0) - (a.lift ?? 0)) * u
    } else {
      // 'follow': everyone in the frame, centred on the group.
      const ps = ids.map(id => actors[id].sample(n).world.pelvis.p), xs = ps.map(p => p[0]), zs = ps.map(p => p[2])
      const tall = Math.max(...ids.map(id => actors[id].rig.height))
      target = adjust.aim ? aimOf(adjust.aim, undefined) : [(Math.min(...xs) + Math.max(...xs)) / 2, 0.55 * tall, (Math.min(...zs) + Math.max(...zs)) / 2]
      size = adjust.size ?? Math.max(1.35 * tall * Math.min(1, aspect), (Math.max(...xs) - Math.min(...xs) + 1.2) / Math.max(1, aspect) * Math.min(1, aspect))
      angle = adjust.angle ?? 0
    }
    size /= adjust.zoom ?? 1
    angle += adjust.orbit ?? 0
    const height = Math.max(size, size / aspect)
    return { position: [target[0] + 12 * Math.sin(angle), target[1] + (0.8 + lift) * 2.4, target[2] + 12 * Math.cos(angle)], target, height }
  }
  return {
    scene: sc, fps, frames, duration: sc.duration, ids, actors,
    diagnostics: [...ids.flatMap(id => actors[id].diagnostics.map(d => ({ ...d, actor: id }))), ...extraDiags],
    owner, sample, sampleAt: sec => sample(sec * fps), view,
  }
}

/** A single-actor evaluation seen as a world of one actor (the same object: sampling and views are unchanged). */
export function worldOf(ev: SceneEvaluation): WorldEvaluation {
  const sc = ev.scene, fps = ev.fps, frames = ev.frames, id = sc.character?.id ?? 'lead'
  return {
    scene: sc, fps, frames, duration: sc.duration, ids: [id], actors: { [id]: ev }, diagnostics: ev.diagnostics,
    owner: (o, n) => { const t = Math.min(frames - 1, Math.max(0, n)) / fps; return (sc.actions ?? []).some(a => 'object' in a && a.object === o && t >= (a.start ?? 0) && t <= a.end) ? id : undefined },
    sample: n => { const s = ev.sample(n); return { frame: s.frame, t: s.t, actors: { [id]: s }, props: s.props } },
    sampleAt: sec => { const s = ev.sampleAt(sec); return { frame: s.frame, t: s.t, actors: { [id]: s }, props: s.props } },
    view: ev.view,
  }
}

/**
 * Listening (ActorSpec.listen): while another actor speaks, the listener looks at them where no look of its own covers
 * that time, gives a small nod at the end of each of their phrases and a brow flash after a question. Generated cues
 * never overlap the listener's own (they are skipped instead), so authored direction always wins. Deterministic.
 */
function withListening(actors: Readonly<Record<string, ActorSpec>>, duration: number): Readonly<Record<string, ActorSpec>> {
  const ids = Object.keys(actors)
  if (!ids.some(id => actors[id].listen)) return actors
  const out: Record<string, ActorSpec> = { ...actors }
  for (const id of ids) {
    const a = actors[id], opt = a.listen === true ? {} : a.listen
    if (!opt) continue
    const looks = [...(a.looks ?? [])], heads = [...(a.head ?? [])], exprs = [...(a.expressions ?? [])]
    const own = (a.speech ?? []).map(l => [l.start - 0.2, (l.end ?? l.start + 0.068 * (l.text?.length ?? 10)) + 0.2] as const)
    const free = (t0: number, t1: number, spans: readonly (readonly [number, number])[]) => !spans.some(([x, y]) => t0 < y && x < t1) && !own.some(([x, y]) => t0 < y && x < t1)
    const headSpans = () => heads.map(h => [h.at, h.at + headGestureDuration(h)] as const)
    for (const other of ids) {
      if (other === id) continue
      for (const line of actors[other].speech ?? []) {
        const end = line.end ?? line.start + 0.068 * (line.text?.length ?? 10)
        if (opt.gaze !== false) { const t0 = Math.max(0, line.start - 0.15), t1 = Math.min(duration, end + 0.6); if (free(t0, t1, looks.map(l => [l.start, l.end] as const))) looks.push({ at: { actor: other }, start: t0, end: t1 }) }
        if (opt.nods === false || !line.text) continue
        // Ends of phrases, spread over the line like the letters are.
        const text = line.text, ends: { t: number; q: boolean }[] = []
        for (let i = 0; i < text.length; i++) if (/[,.!?;]/.test(text[i]) && (i === text.length - 1 || /\s/.test(text[i + 1]))) ends.push({ t: line.start + ((i + 1) / text.length) * (end - line.start), q: text[i] === '?' })
        if (!ends.length || ends[ends.length - 1].t < end - 0.05) ends.push({ t: end, q: false })
        for (const e of ends) {
          const nod = { gesture: 'nod_small', at: +(e.t + 0.12).toFixed(3), amount: 0.9 }
          if (!e.q && nod.at + headGestureDuration(nod) < duration && free(nod.at, nod.at + headGestureDuration(nod), headSpans())) heads.push(nod)
          if (e.q && e.t + 1 < duration && !exprs.some(x => x.start < e.t + 1 && (x.end ?? x.start + 1) > e.t)) exprs.push({ name: 'raise_eyebrows', start: +(e.t + 0.05).toFixed(3) })
        }
      }
    }
    out[id] = { ...a, looks, head: heads.sort((x, y) => x.at - y.at), expressions: exprs }
  }
  return out
}
