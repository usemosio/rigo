// Shared performances for the M12 creative-diversity benchmark. Every character gets the same turnaround, expression
// sheet and 20-second reel (idle → walk → object interaction → short performance), so differences come from the
// character (anatomy, look, personality, custom verbs and expressions) and not from the score.
import { shot, performance, keyedCamera, framing, sequence, establishing, anchor, type Shot, type Recipe, type Extension, type PropDef, type StageSpec, type TrackTuple } from '@usemosio/rigo'

export type Kit = {
  name: string
  recipe: Recipe
  extensions?: Extension[]
  /** Render modules (parts, sets), relative to the shot file that calls these helpers. */
  adapters?: string[]
  /** Expressions shown on the sheet (built-in or the character's own). */
  expressions: string[]
  /** The character's signature reaction in the reel. */
  signature: string
  line: string
  /** Optional signature verb track (e.g. a double take), placed during the performance. */
  signatureTrack?: (at: number) => TrackTuple
  stage?: StageSpec
  size?: [number, number]
}
const s = (sec: number) => Math.round(sec * 24)
const studio: StageSpec = { kind: 'studio', background: '#eef1f4', post: null, shelf: false }

/** Four views in four frames: front, profile (from the character's left), rear, three-quarter. */
export function turnaround(k: Kit): Shot {
  const h = k.recipe.proportions.height, d = h * 1.75 + 0.6, y = h * 0.52
  const at = (az: number) => ({ pos: [Math.sin(az) * d, y + 0.05, Math.cos(az) * d] as [number, number, number], look: [0, y, 0] as [number, number, number], fov: 34 })
  return shot({
    name: `${k.name}-turnaround`, fps: 24, frames: 4, size: [1080, 1080], seed: 1, cast: { lead: k.recipe },
    performance: performance('lead', [['hold', 0, 4, {}]], { frames: 4 }),
    camera: keyedCamera([0, Math.PI / 2, Math.PI, Math.PI / 4].map((az, frame) => ({ frame, ...at(az) }))),
    stage: k.stage ?? studio, extensions: k.extensions, adapters: k.adapters,
  })
}

/** One expression per second, close-up; stills at frame 24·i + 16 show each at its peak. */
export function expressionSheet(k: Kit): Shot {
  const n = k.expressions.length
  const tracks: TrackTuple[] = k.expressions.map((e, i) => ['express', i * 24, i * 24 + 24, { emotion: e, in: 0.15, out: 0.1 }])
  return shot({
    name: `${k.name}-expressions`, fps: 24, frames: n * 24, size: [1080, 1080], seed: 2, cast: { lead: k.recipe },
    performance: performance('lead', [...tracks, ['hold', 0, n * 24, {}]], { frames: n * 24 }),
    camera: framing({ role: 'lead', size: 'closeup', azimuth: 8, elevation: 2, smooth: 0 }),
    stage: k.stage ?? studio, extensions: k.extensions, adapters: k.adapters,
  })
}
export const expressionFrames = (k: Kit) => k.expressions.map((_, i) => i * 24 + 16)

/** The reel: 0–4 s idle, 4–8 s walk, 8–13 s object interaction, 13–20 s performance. */
export function reel(k: Kit): Shot {
  const FR = s(20)
  const tableA: [number, number, number] = [1.15, 0, -0.55], tableB: [number, number, number] = [-1.15, 0, -0.55]
  // Table height suits the character (a chest-high table makes short characters clip their arms into it).
  const H = Math.min(0.74, Math.max(0.5, 0.5 * k.recipe.proportions.height))
  const cup: PropDef = { id: 'cup', model: 'glass', handle: [-0.035, 0.05, 0], rest: anchor([tableA[0] - 0.08, H, tableA[2] + 0.12]) }
  const tracks: TrackTuple[] = [
    // idle 0–4
    ['walkTo', s(4), s(6.0), { target: 'right' }],
    ['turnTo', s(6.0), s(6.9), { target: 'mid' }],
    ['walkTo', s(6.9), s(8.1), { target: 'byA' }],
    ['turnTo', s(8.1), s(8.7), { target: 'cupSpot' }],
    ['take', s(8.7), s(9.8), { prop: 'cup', hand: 'right' }],
    ['carry', s(9.8), s(12.2), { prop: 'cup', hand: 'right', at: 'chest' }],
    ['walkTo', s(9.9), s(11.6), { target: 'byB' }],
    ['turnTo', s(11.6), s(12.0), { target: 'placeSpot' }],
    ['place', s(12.0), s(13.0), { prop: 'cup', hand: 'right', target: 'placeSpot' }],
    // performance 13–20
    ['turn', s(13.0), s(13.6), { face: '+Z' }],
    ['wave', s(13.5), s(14.8), { hand: 'left', gaze: 'camera' }],
    ['speak', s(14.6), s(16.4), { text: k.line }],
    ['react', s(16.4), s(18.0), { emotion: k.signature, weight: 1 }],
    ['shrug', s(18.0), s(19.2), {}],
    ['hold', s(19.2), FR, {}],
  ]
  if (k.signatureTrack) tracks.push(k.signatureTrack(s(16.4)))
  const world = {
    right: [1.0, 0, 0.35] as [number, number, number], mid: [0, 0, 0.4] as [number, number, number],
    byA: [tableA[0] - 0.46, 0, tableA[2] + 0.34] as [number, number, number], cupSpot: [tableA[0] - 0.08, H, tableA[2] + 0.12] as [number, number, number],
    byB: [tableB[0] + 0.46, 0, tableB[2] + 0.34] as [number, number, number], placeSpot: [tableB[0] + 0.06, H, tableB[2] + 0.1] as [number, number, number],
  }
  const stage = k.stage ?? studio
  return shot({
    name: `${k.name}-reel`, fps: 24, frames: FR, size: k.size ?? [1920, 1080], seed: 3, cast: { lead: k.recipe },
    performance: performance('lead', tracks, { frames: FR, world, props: [cup], start: { p: [-0.6, 0, 0.4], yaw: 0.3 } }),
    camera: sequence([
      { from: 0, camera: framing({ role: 'lead', size: 'full', azimuth: 12, elevation: 4 }) },
      { from: s(4), camera: establishing({ center: [0, 0.8, -0.1], distance: 4.6, height: 0.35 }), blend: s(0.8) },
      // The take: camera in front of the table so the cup and the hand are visible (not behind the actor's back).
      { from: s(8.4), camera: establishing({ center: [tableA[0] - 0.3, H + 0.05, tableA[2] + 0.2], distance: 2.2 + 0.4 * k.recipe.proportions.height, height: 0.25, azimuth: 70 }), blend: s(0.6) },
      { from: s(10), camera: establishing({ center: [0, 0.8, -0.2], distance: 4.2, height: 0.4, azimuth: 8 }), blend: s(0.8) },
      { from: s(13), camera: framing({ role: 'lead', size: 'full', azimuth: 0, elevation: 4 }), blend: s(0.6) },
      { from: s(16.2), camera: framing({ role: 'lead', size: 'medium', azimuth: 10, elevation: 3 }), blend: s(0.4) },
    ]),
    stage: { ...stage, pieces: [...(stage.pieces ?? []), { kind: 'sideTable', at: tableA, params: { height: H } }, { kind: 'sideTable', at: tableB, params: { height: H } }] },
    extensions: k.extensions, adapters: k.adapters,
  })
}
/** Segment boundaries of the reel (seconds) for clips. */
export const REEL_SEGMENTS = { idle: [0, 4], walk: [4, 8.4], interaction: [8.4, 13], performance: [13, 20] } as const
