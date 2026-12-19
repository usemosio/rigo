// Level 1 authoring: character(spec) → a serializable Recipe (rig measurements + figure description + personality).
// Everything has defaults; every default can be overridden; unknown part kinds are passed to custom part builders.
import type { Capability, Proportions, Recipe } from '../core/types.ts'
import { type Personality, type PersonalityName, motionFactors, resolvePersonality } from '../core/personality.ts'
import { handLength } from '../core/handmodel.ts'
import type { Color, FaceSpec, FigureSpec, LimbStyle, MaterialSpec, PartSpec, Pattern, Shading } from './figure.ts'

export type Garment = { readonly kind?: string; readonly color?: Color; readonly pattern?: Pattern | Pattern['kind']; readonly colors?: readonly Color[]; readonly sleeves?: 'long' | 'short' | 'none' }
export type CharacterSpec = {
  /** Definition format ('rigo.character/1'). Optional: definitions without it are read as version 1. */
  readonly schema?: 'rigo.character/1'
  /** Style foundation it was made from (informational): stylized, cartoon, stickman, blocky, flat2d. */
  readonly foundation?: 'stylized' | 'cartoon' | 'stickman' | 'blocky' | 'flat2d' | 'sticktoon'
  /** Set by generateCharacter(): generator version and seed, so the definition can be traced and regenerated. */
  readonly generator?: { readonly name: string; readonly version: number; readonly seed: string; readonly foundation: string }
  /** Stable actor id (seeds blinks and variation). */
  readonly id: string
  readonly name?: string
  /** Anatomy family: selects rig layout, capabilities and locomotion. Built-in: humanoid, roller. */
  readonly anatomy?: string | Anatomy
  /** Renderer id (adapter). Default: the generic procedural figure renderer. */
  readonly renderer?: string
  readonly proportions?: {
    readonly height?: number // meters (top of head, without hats)
    readonly headRatio?: number // head height / total height (0.13 realistic … 0.5 chibi)
    readonly build?: number // 0 slim … 1 heavy
    readonly belly?: number // 0 … 1
    readonly legRatio?: number // share of the body below the head used by legs (default 0.5)
    readonly armRatio?: number // arm length / height (default from body length)
    readonly shoulders?: number // 0 narrow … 1 broad
    readonly headShape?: 'sphere' | 'box' | 'bean' | 'none'
    readonly torsoShape?: 'pear' | 'barrel' | 'column' | 'box' | 'bean' | 'stroke' | 'none'
    readonly headWidth?: number // horizontal head scale (1 = round)
    /** Custom torso silhouette: [u, k] pairs from hips (u=0) to shoulders (u=1), k = radius multiplier. */
    readonly torsoProfile?: readonly (readonly [number, number])[]
    /** Front-to-back depth of the torso as a fraction of its width (default 0.88; ~0.6 for realistic adults). */
    readonly torsoDepth?: number
    /** How far the head sits down into the collar, in head radii (0 = default; ~0.14 tucks the chin onto the collar). */
    readonly headDrop?: number
  }
  readonly skin?: Color
  readonly face?: { readonly eyes?: Partial<FaceSpec['eyes']> & { style?: FaceSpec['eyes']['style'] }; readonly brows?: Partial<FaceSpec['brows']>; readonly nose?: Partial<FaceSpec['nose']>; readonly mouth?: Partial<FaceSpec['mouth']>; readonly cheeks?: Partial<FaceSpec['cheeks']>; readonly ears?: boolean }
  readonly hair?: { readonly style: 'none' | 'short' | 'bun' | 'bob' | 'spiky' | 'long'; readonly color?: Color }
  readonly facialHair?: { readonly moustache?: Color; readonly beard?: Color }
  readonly top?: Garment & { readonly kind?: 'shirt' | 'tunic' | 'kebaya' | 'tshirt' | 'coat' | 'shell'; /** Rolled collar colour. */ readonly collar?: Color; /** Front buttons: a count, or a count and colour. */ readonly buttons?: number | { readonly count: number; readonly color?: Color } }
  readonly bottom?: Garment & { readonly kind?: 'pants' | 'shorts' | 'sarong' | 'skirt' | 'long-skirt' | 'robot' }
  /** Shoe colour, or null for no shoes (bare feet, stick legs). */
  readonly shoes?: Color | null
  /** 'articulated': phalanges, a two-part thumb, life-size hands and a sleeve that grows out of the torso (opt-in). */
  readonly hands?: 'cartoon' | 'mitten' | 'claw' | 'articulated' | 'none'
  readonly headwear?: {
    readonly kind: 'hijab' | 'cap' | 'beret' | 'kopiah' | 'helmet' | 'bandana' | (string & {}); readonly color?: Color; readonly pattern?: Pattern | Pattern['kind']; readonly colors?: readonly Color[]
    /** beret: which side it tilts to. */
    readonly side?: 'left' | 'right'
    /** hijab: 'short' (default: a collar to the shoulders; arms stay visible), 'cape' (covers shoulders and chest), 'none'. */
    readonly drape?: 'cape' | 'short' | 'none'
  }
  readonly accessories?: readonly (PartSpec | { readonly kind: 'glasses'; readonly shape?: 'round' | 'square'; readonly color?: Color; /** Lens radius in eye sizes (default 1.5). */ readonly size?: number } | { readonly kind: 'apron'; readonly color?: Color })[]
  /** Extra parts (built-in or custom kinds). */
  readonly parts?: readonly PartSpec[]
  readonly personality?: PersonalityName | Partial<Personality>
  readonly capabilities?: { readonly add?: readonly Capability[]; readonly remove?: readonly Capability[] }
  /** Escape hatch: override any derived rig measurement. */
  readonly rig?: Partial<Proportions>
  readonly outline?: { readonly color?: Color; readonly width?: number } | false
  /** Rendering technique for every material (and parts), geometry detail, and stroke ink for line-art limbs. */
  readonly look?: { /** 'mesh' (default): 3D geometry. 'card': drawn flat 2D ink art on a card facing the camera (same rig and motion). */ readonly render?: 'mesh' | 'card'; /** Card drawing style: 'ink' (default) or 'classic' (Sticktoon Classic, with a costume). */ readonly card?: { readonly style?: 'ink' | 'classic'; readonly costume?: Readonly<Record<string, unknown>> }; readonly shading?: Shading; readonly detail?: number; /** Head material: 'skin' or 'top' (default: top for a box head, skin otherwise). */ readonly headMaterial?: 'skin' | 'top'; readonly stroke?: { readonly color?: Color; readonly width?: number } }
  /** Limb drawing: 'tube' (default), 'stroke' (ink lines), 'segments' (rigid parts), 'none' (draw them in a part). */
  readonly limbs?: { readonly arms?: LimbStyle; readonly legs?: LimbStyle; readonly armRadius?: number; readonly legRadius?: number }
  /** Motion style: steps = hold each pose N frames (stop-motion "on twos"); snap 0..1 = sharper, mechanical transitions. */
  readonly motion?: { readonly steps?: number; readonly snap?: number }
  /** Own expression recipes (face channels by name). They take precedence over the built-in names for this character. */
  readonly expressions?: Readonly<Record<string, Readonly<Record<string, number>>>>
}

export type Anatomy = {
  readonly id: string
  readonly capabilities: readonly Capability[]
  readonly proportions: (spec: CharacterSpec) => Proportions
}

const pat = (p: Garment['pattern'], colors?: readonly Color[]): Pattern | undefined => (typeof p === 'string' ? { kind: p, colors } : p ? { ...p, colors: p.colors ?? colors } : undefined)
const mat = (g: Garment | undefined, fallback: Color, extra: Partial<MaterialSpec> = {}): MaterialSpec => ({ color: g?.color ?? fallback, pattern: pat(g?.pattern, g?.colors), roughness: 0.85, ...extra })

/** Humanoid measurements from a few semantic proportions. */
export function humanoidProportions(spec: CharacterSpec): Proportions {
  const P = spec.proportions ?? {}
  const H = P.height ?? 1.6
  const headRatio = P.headRatio ?? 0.24
  const build = P.build ?? 0.4, belly = P.belly ?? 0.2, shoulders = P.shoulders ?? 0.5
  const headR = (headRatio * H) / 2
  const hc = H - headR // head centre
  const neckBase = hc - headR * 0.82
  const legRatio = P.legRatio ?? 0.5
  const ankleHeight = 0.028 * H
  const pelvisHeight = Math.max(ankleHeight + 0.08 * H, legRatio * neckBase)
  const trunk = neckBase - pelvisHeight
  const spine = 0.3 * trunk, chest = 0.38 * trunk, neck = trunk - spine - chest
  const torsoR = (0.12 + 0.07 * build + 0.07 * belly) * neckBase * 0.92 + 0.01
  const shoulderWidth = torsoR * (0.82 + 0.35 * shoulders)
  const shoulderY = neckBase - 0.07 * trunk - 0.02
  const chestY = pelvisHeight + spine + chest
  const armLen = (P.armRatio ?? Math.min(0.42, 0.36 * (neckBase / H) + 0.08)) * H
  const upperArm = 0.5 * armLen, forearm = 0.42 * armLen, gripDistance = 0.08 * armLen
  const spread = Math.min(0.9, Math.max(0.12, Math.asin(Math.min(0.9, Math.max(0, (torsoR * 1.1 - shoulderWidth) / (upperArm + forearm)))) + 0.14))
  return {
    height: H, pelvisHeight, hipWidth: torsoR * 0.42, hipDrop: 0.025 * H, ankleHeight, thighRatio: 0.5, stanceWidth: torsoR * 0.5, footLength: 0.12 * Math.max(0.9, H),
    spine, chest, neck, headPivot: 0.02 * H, headCenter: hc - neckBase - 0.02 * H - (P.headDrop ?? 0) * headR, headRadius: headR,
    shoulderWidth, shoulderHeight: shoulderY - chestY, upperArm, forearm, gripDistance, armSpread: spread, torsoDepth: torsoR,
  }
}

const anatomies = new Map<string, Anatomy>()
export const defineAnatomy = (a: Anatomy): Anatomy => { anatomies.set(a.id, a); return a }
const HUMANOID_CAPS: Capability[] = ['locomotion.biped', 'arm.left', 'arm.right', 'grip.left', 'grip.right', 'face.eyes', 'face.brows', 'face.mouth', 'gaze']
export const HUMANOID = defineAnatomy({ id: 'humanoid', capabilities: HUMANOID_CAPS, proportions: humanoidProportions })
/** Rolls on a wheel/base instead of walking (no leg joints; walkTo glides, wheels read pose.travel). */
export const ROLLER = defineAnatomy({
  id: 'roller', capabilities: ['locomotion.roll', 'arm.left', 'arm.right', 'grip.left', 'grip.right', 'face.eyes', 'face.brows', 'face.mouth', 'gaze'],
  proportions: s => { const p = humanoidProportions({ ...s, proportions: { legRatio: 0.18, ...s.proportions } }); return { ...p, hipDrop: 0.01, ankleHeight: 0.01, stanceWidth: p.hipWidth } },
})
export const getAnatomy = (id: string): Anatomy => { const a = anatomies.get(id); if (!a) throw new Error(`Unknown anatomy "${id}". Built-in: ${[...anatomies.keys()].join(', ')}. Add one with defineAnatomy().`); return a }

export const FIGURE_RENDERER = 'rigo.figure@1'

/** Build a character recipe. Pure data: works in Node, serializes to JSON, renders with the figure adapter. */
export function character(spec: CharacterSpec): Recipe {
  if (!spec.id || !/^[A-Za-z][\w.-]*$/.test(spec.id)) throw new Error(`character: id must be a simple identifier (got "${spec.id}")`)
  const anatomy = typeof spec.anatomy === 'object' ? spec.anatomy : getAnatomy(spec.anatomy ?? 'humanoid')
  const proportions: Proportions = { ...anatomy.proportions(spec), ...(spec.rig ?? {}) }
  const personality = resolvePersonality(spec.personality)
  const f = motionFactors(personality)
  const caps = new Set<Capability>(anatomy.capabilities)
  for (const c of spec.capabilities?.add ?? []) caps.add(c)
  for (const c of spec.capabilities?.remove ?? []) caps.delete(c)
  // No drawn hands means no grip by default, unless the author explicitly adds grip (e.g. a stick figure that holds things).
  if (spec.hands === 'none') for (const g of ['grip.left', 'grip.right'] as const) if (!spec.capabilities?.add?.includes(g)) caps.delete(g)
  const P = spec.proportions ?? {}
  const skin = spec.skin ?? '#e0a36f'
  const r = proportions.headRadius
  const face: FaceSpec = {
    eyes: { style: 'cartoon', size: 0.2, spacing: 0.34, height: 0.06, iris: '#3b2416', lashes: false, ...(spec.face?.eyes ?? {}) },
    brows: { style: 'thick', color: spec.hair?.color ?? '#2b1d16', ...(spec.face?.brows ?? {}) },
    nose: { style: 'button', ...(spec.face?.nose ?? {}) },
    mouth: { style: 'cartoon', lip: '#2a1414', ...(spec.face?.mouth ?? {}) },
    cheeks: { blush: true, color: '#f07a5a', ...(spec.face?.cheeks ?? {}) },
    ears: spec.face?.ears ?? spec.headwear?.kind !== 'hijab',
  }
  const parts: PartSpec[] = []
  // A hijab covers the hair completely; a bun under it becomes a covered bump (hijab param `bun`).
  const underHijab = spec.headwear?.kind === 'hijab'
  if (spec.hair && spec.hair.style !== 'none' && !underHijab) parts.push({ kind: 'hair', attach: 'head', params: { style: spec.hair.style, color: spec.hair.color ?? '#2b1d16' } })
  if (spec.facialHair?.moustache) parts.push({ kind: 'moustache', attach: 'face', params: { color: spec.facialHair.moustache } })
  if (spec.facialHair?.beard) parts.push({ kind: 'beard', attach: 'head', params: { color: spec.facialHair.beard } })
  if (spec.headwear) parts.push({ kind: spec.headwear.kind, attach: spec.headwear.kind === 'hijab' ? 'head' : 'head.top', params: { color: spec.headwear.color, pattern: pat(spec.headwear.pattern, spec.headwear.colors), side: spec.headwear.side, drape: spec.headwear.drape, bun: underHijab && spec.hair?.style === 'bun' ? true : undefined } })
  for (const a of spec.accessories ?? []) parts.push({ attach: a.kind === 'apron' ? 'spine' : a.kind === 'glasses' ? 'face' : 'chest', ...a, params: { ...('params' in a ? a.params : {}), ...Object.fromEntries(Object.entries(a).filter(([k]) => k !== 'kind' && k !== 'attach' && k !== 'params')) } } as PartSpec)
  for (const p of spec.parts ?? []) parts.push(p)
  const bottomKind = spec.bottom?.kind ?? (anatomy.id === 'roller' ? 'none' : 'pants')
  const figure: FigureSpec = {
    version: 1,
    head: { radius: r, scale: [P.headWidth ?? 1.04, 1, 0.98], shape: P.headShape ?? 'sphere', ...(spec.look?.headMaterial ? { material: spec.look.headMaterial } : {}) },
    skin: { color: skin, roughness: 0.75 },
    torso: { shape: P.torsoShape ?? (P.belly !== undefined && P.belly > 0.5 ? 'pear' : spec.top?.kind === 'shell' ? 'box' : 'bean'), radius: proportions.torsoDepth ?? 0.15, depth: P.torsoDepth ?? 0.88, material: 'top', profile: P.torsoProfile, collar: spec.top?.collar, buttons: spec.top?.buttons === undefined ? undefined : typeof spec.top.buttons === 'number' ? { count: spec.top.buttons, color: '#f5c077' } : { count: spec.top.buttons.count, color: spec.top.buttons.color ?? '#f5c077' } },
    arms: { radius: spec.limbs?.armRadius ?? Math.max(0.025, 0.24 * (proportions.torsoDepth ?? 0.15)), sleeve: spec.top?.sleeves ?? (spec.top?.kind === 'tshirt' ? 'short' : 'long'), material: 'top', hand: spec.hands ?? 'cartoon', handSize: spec.hands === 'articulated' ? handLength({ ...proportions, legLength: 0, thigh: 0, shin: 0, armLength: 0 }) : Math.max(0.045, r * 0.3), style: spec.limbs?.arms },
    legs: { radius: spec.limbs?.legRadius ?? Math.max(0.03, 0.3 * (proportions.torsoDepth ?? 0.15)), style: bottomKind, material: 'bottom', shoe: spec.shoes === null ? null : { color: spec.shoes ?? '#2a201c', roughness: 0.6 }, limb: spec.limbs?.legs },
    shading: spec.look?.shading, detail: spec.look?.detail, ...(spec.look?.render === 'card' ? { render: 'card' as const, ...(spec.look.card ? { card: spec.look.card } : {}) } : {}),
    stroke: spec.look?.stroke ? { color: spec.look.stroke.color ?? '#1b1b1f', width: spec.look.stroke.width ?? 0.012 } : undefined,
    face,
    materials: { top: mat(spec.top, '#3d7ea6'), bottom: mat(spec.bottom, '#33384a') },
    parts,
    outline: spec.outline === false ? undefined : { color: spec.outline?.color ?? '#2a1a14', width: spec.outline?.width ?? 0.012 },
  }
  return {
    id: spec.renderer ?? FIGURE_RENDERER, actor: spec.id, proportions, capabilities: [...caps],
    style: { name: spec.name ?? spec.id, anatomy: anatomy.id, figure },
    personality, timingOffset: f.onsetLag, ...(spec.motion ? { motion: spec.motion } : {}), ...(spec.expressions ? { expressions: spec.expressions } : {}),
  }
}
