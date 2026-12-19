// Style foundations and seeded character generation. A foundation is a starting point (geometry, drawing style,
// hands, motion path), not a fixed identity: every field can be customized afterwards. Generation is plain data:
// the same foundation, seed and generator version always give the same definition (mulberry32, no Math.random).
import type { CharacterSpec } from '../author/character.ts'
import { designV3 } from './generate-v3.ts'
import { CHARACTER_SCHEMA_ID, type FoundationName, FOUNDATION_NAMES, validateCharacter, type CharacterDiagnostic } from './schema.ts'

/**
 * Version 3 (default): authored design rules (archetypes with coherent outfits, natural hair colours, age and
 * personality cues). Version 2 (V5.4) is kept unchanged: pass `version: 2` to reproduce characters generated with it.
 * Both keep articulated-hand characters inside the proportions where object handling is proven.
 */
export const GENERATOR = { name: 'rigo.generate', version: 3 } as const
export const GENERATOR_VERSIONS = [2, 3] as const

export type Foundation = {
  readonly id: FoundationName
  readonly label: string
  readonly description: string
  /** The definition every character of this foundation starts from. */
  readonly base: Omit<CharacterSpec, 'id'>
}

export const FOUNDATIONS: Readonly<Record<FoundationName, Foundation>> = {
  stylized: {
    id: 'stylized', label: 'Stylized 3D', description: 'Soft-shaded cartoon humanoid with articulated hands: full object handling (take, show, drink, put back), the quality reference (Pak Arif).',
    base: { foundation: 'stylized', hands: 'articulated', outline: false, proportions: { height: 1.55, headRatio: 0.3, build: 0.45, belly: 0.4, shoulders: 0.7, legRatio: 0.45, headDrop: 0.14 }, top: { kind: 'shirt', sleeves: 'long', buttons: 5 }, bottom: { kind: 'pants' }, face: { eyes: { size: 0.21, spacing: 0.36, height: 0.1 }, mouth: { drop: 0.48 } } },
  },
  cartoon: {
    id: 'cartoon', label: 'Expressive cartoon', description: 'Flat colours and an ink outline, big eyes, articulated hands: reads as 2D animation, keeps full object handling (Joni).',
    base: { foundation: 'cartoon', hands: 'articulated', look: { shading: 'flat' }, outline: { color: '#141018', width: 0.02 }, proportions: { height: 1.6, headRatio: 0.31, build: 0.3, belly: 0.15, shoulders: 0.45, legRatio: 0.47, headDrop: 0.1 }, top: { kind: 'shirt', sleeves: 'long', buttons: 0 }, bottom: { kind: 'pants' }, face: { eyes: { size: 0.26, spacing: 0.42, height: 0.1 }, mouth: { drop: 0.46 } } },
  },
  stickman: {
    id: 'stickman', label: 'Stickman', description: 'Ink-line limbs and spine with a round head: minimal geometry, expressive body language and face. No hands to grip with (gestures only).',
    base: { foundation: 'stickman', hands: 'none', shoes: null, skin: '#fffdf7', look: { shading: 'flat', stroke: { color: '#1d1f24', width: 0.014 } }, outline: { color: '#1d1f24', width: 0.012 }, limbs: { arms: 'stroke', legs: 'stroke' }, proportions: { height: 1.55, headRatio: 0.3, legRatio: 0.5, torsoShape: 'stroke', headShape: 'sphere' }, top: { kind: 'shirt', color: '#fffdf7', sleeves: 'none' }, bottom: { kind: 'pants', color: '#fffdf7' }, face: { eyes: { style: 'dot', size: 0.16, spacing: 0.4, height: 0.08 }, brows: { style: 'thin' }, nose: { style: 'none' }, cheeks: { blush: false }, ears: false } },
  },
  blocky: {
    id: 'blocky', label: 'Blocky humanoid', description: 'Modular geometric body: box head and torso, rigid limb segments, mitten hands, flat colours. Rigid articulation; gestures and walking, no object handling yet.',
    base: { foundation: 'blocky', hands: 'mitten', look: { shading: 'flat', headMaterial: 'skin' }, outline: { color: '#1b1d24', width: 0.012 }, limbs: { arms: 'segments', legs: 'segments' }, proportions: { height: 1.55, headRatio: 0.27, build: 0.6, shoulders: 0.8, legRatio: 0.46, headShape: 'box', torsoShape: 'box', headWidth: 1.15 }, top: { kind: 'shirt', sleeves: 'long' }, bottom: { kind: 'pants' }, face: { eyes: { style: 'dot', size: 0.2, spacing: 0.44, height: 0.1 }, brows: { style: 'thick' }, nose: { style: 'none' }, mouth: { style: 'line' }, cheeks: { blush: false }, ears: false } },
  },  sticktoon: {
    id: 'sticktoon', label: 'Sticktoon Classic (drawn)', description: 'Clean vector stick-cartoon on a camera-facing card: round head, dot eyes, line mouth, bean costume, curved line arms with dot hands, line legs with black oval feet. The costume (look.card.costume) makes the profession. Same rig, motion and object handling as the 3D foundations.',
    base: { foundation: 'sticktoon', hands: 'articulated', skin: '#fde3cc', shoes: null, look: { render: 'card', card: { style: 'classic', costume: { coat: { kind: 'suit', color: '#a8703a', shirt: '#ffffff', tie: '#3b2412', notch: true }, hat: { kind: 'fedora', color: '#a8703a', band: '#4a2a12' } } }, shading: 'flat', stroke: { color: '#151515', width: 0.022 } }, outline: { color: '#151515', width: 0.018 }, limbs: { arms: 'stroke', legs: 'stroke' }, proportions: { height: 1.5, headRatio: 0.353, build: 0.3, belly: 0.2, shoulders: 0.4, legRatio: 0.6, armRatio: 0.3, headWidth: 1 }, top: { kind: 'shirt', color: '#a8703a', sleeves: 'long', buttons: 0 }, bottom: { kind: 'pants', color: '#151515' }, face: { eyes: { style: 'dot', size: 0.18, spacing: 0.3, height: 0.16 }, brows: { style: 'thin', color: '#151515' }, nose: { style: 'none' }, mouth: { style: 'line', drop: 0.37 }, cheeks: { blush: false }, ears: false } },
  },
  flat2d: {
    id: 'flat2d', label: 'Flat 2D (drawn)', description: 'Drawn 2D cartoon on a card that faces the camera: soft bean head, bean torso, thin ink-line limbs, dot hands, tapered ink. Same rig, motion and full object handling as the 3D foundations.',
    base: { foundation: 'flat2d', hands: 'articulated', look: { render: 'card', shading: 'flat', stroke: { color: '#2a1b26', width: 0.016 } }, outline: { color: '#2a1b26', width: 0.016 }, limbs: { arms: 'stroke', legs: 'stroke' }, proportions: { height: 1.6, headRatio: 0.27, build: 0.4, belly: 0.3, shoulders: 0.4, legRatio: 0.5, headWidth: 1.08 }, top: { kind: 'shirt', sleeves: 'long', buttons: 0 }, bottom: { kind: 'pants' }, face: { eyes: { style: 'dot', size: 0.19, spacing: 0.34, height: 0.06 }, brows: { style: 'thin' }, nose: { style: 'none' }, mouth: { drop: 0.42 }, cheeks: { blush: false }, ears: false } },
  },

}

// ---------------------------------------------------------------- seeded generation
const hash = (s: string) => { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0 } return h }
function mulberry32(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

const SKIN = ['#f6d3b3', '#f2c29b', '#e6995c', '#d08b5b', '#b87a50', '#8d5a3b', '#6b4127', '#4a2c1d']
const HAIR = ['#1c1410', '#2b1d16', '#4a3020', '#7a4b2a', '#b5792f', '#d8b36a', '#c7bab0', '#3b2a6b', '#7c2d2d']
const CLOTH = [['#b83926', '#cc4528', '#8f2a1b'], ['#2b3f73', '#3c568f', '#1e2a4d'], ['#1e5858', '#368575', '#123d3d'], ['#f4b63c', '#d9952a', '#a8641a'], ['#6c4c8f', '#8a6bb0', '#4a335f'], ['#3f6e3a', '#5d8f4e', '#284a24'], ['#e07a4f', '#f0a07a', '#b0532d'], ['#2f2f38', '#4a4a57', '#1b1b22'], ['#c9446f', '#e0739a', '#8d2b4c']]
const BOTTOM = ['#2b3d55', '#3f6e8c', '#5a4632', '#3b3b44', '#6b6f78', '#4a5a3a', '#7a5c44']

export type GenerateOptions = {
  readonly foundation?: FoundationName
  /** Any text or number; the same seed gives the same character (for this generator version). */
  readonly seed: string | number
  /** Fields that win over the generated ones (deep-merged). `null` removes a generated field: `{ headwear: null, accessories: [] }`. */
  readonly overrides?: { readonly [K in keyof CharacterSpec]?: CharacterSpec[K] | null }
  /** Use another stable id instead of one derived from the seed. */
  readonly id?: string
  /** Generator version (default 3). 2 reproduces characters made with V5.4–V5.5 exactly. */
  readonly version?: 2 | 3
}
/** A null override removes the field (shoes: null keeps its meaning, "no shoes"). */
const dropNulls = (x: unknown) => Object.fromEntries(Object.entries(x as Record<string, unknown>).filter(([k, v]) => v !== null || k === 'shoes'))
export type Generated = { readonly spec: CharacterSpec; readonly diagnostics: readonly CharacterDiagnostic[] }

const merge = (a: unknown, b: unknown): unknown => (b && typeof b === 'object' && !Array.isArray(b) && a && typeof a === 'object' && !Array.isArray(a)
  ? Object.fromEntries([...new Set([...Object.keys(a as object), ...Object.keys(b as object)])].map(k => [k, k in (b as object) ? merge((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]) : (a as Record<string, unknown>)[k]]))
  : b === undefined ? a : b)

/**
 * A valid original character from a seed. Diversity comes from skin, hair, clothing palette and pattern,
 * headwear and glasses, face shape and body proportions within the tested ranges, and personality. Explicit
 * overrides win; an invalid result throws with the diagnostics (nothing invalid is returned).
 */
export function generateCharacter(o: GenerateOptions): Generated {
  const foundation = o.foundation ?? 'stylized'
  if (!FOUNDATION_NAMES.includes(foundation)) throw new Error(`generateCharacter: unknown foundation "${foundation}" (${FOUNDATION_NAMES.join(', ')})`)
  const seed = String(o.seed), version = o.version ?? GENERATOR.version
  if (!(GENERATOR_VERSIONS as readonly number[]).includes(version)) throw new Error(`generateCharacter: unknown generator version ${version} (${GENERATOR_VERSIONS.join(', ')})`)
  const slug0 = seed.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32)
  const id0 = o.id ?? `${foundation}-${/^[a-z]/.test(slug0) ? slug0 : 'c' + (slug0 || hash(seed).toString(36))}`
  if (version === 3) {
    const r3 = mulberry32(hash(`${GENERATOR.name}/3:${foundation}:${seed}`))
    const rr = { pick: <T,>(xs: readonly T[]): T => xs[Math.floor(r3() * xs.length) % xs.length], range: (a: number, b: number, d = 3) => +(a + (b - a) * r3()).toFixed(d), chance: (p: number) => r3() < p }
    const { fields } = designV3(foundation, rr)
    let spec3 = dropNulls(merge(merge(FOUNDATIONS[foundation].base, fields), o.overrides ?? {})) as CharacterSpec
    const top3 = spec3.top as { kind?: string; buttons?: number } | undefined
    if (top3 && top3.kind !== 'shirt' && top3.buttons) spec3 = { ...spec3, top: { ...spec3.top!, buttons: 0 } }
    spec3 = { ...spec3, schema: CHARACTER_SCHEMA_ID, id: o.overrides?.id ?? id0, foundation, generator: { name: GENERATOR.name, version: 3, seed, foundation } }
    const v3 = validateCharacter(spec3)
    if (!v3.ok) throw new Error(`generateCharacter: the result is invalid: ${v3.diagnostics.filter(d => d.severity === 'error').map(d => `${d.path}: ${d.message}${d.fix ? ` (${d.fix})` : ''}`).join('; ')}`)
    return { spec: spec3, diagnostics: v3.diagnostics }
  }
  const r = mulberry32(hash(`${GENERATOR.name}/2:${foundation}:${seed}`))
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length) % xs.length]
  const range = (a: number, b: number, d = 3) => +(a + (b - a) * r()).toFixed(d)
  const chance = (p: number) => r() < p
  const F = FOUNDATIONS[foundation]
  const cloth = pick(CLOTH), pattern = pick(['plain', 'plain', 'plaid', 'check', 'stripes', 'dots', 'batik'] as const)
  const human = foundation === 'stylized' || foundation === 'cartoon'
  type Mutable<T> = { -readonly [K in keyof T]: T[K] }
  const gen: Mutable<Partial<CharacterSpec>> = {
    proportions: {
      // Articulated hands (stylized, cartoon): heights, heads and bellies where taking objects from a table is proven
      // (see docs/v54/REPORT.md); other foundations keep the wider ranges.
      height: human ? range(1.42, 1.6) : range(foundation === 'stickman' ? 1.4 : 1.35, 1.8),
      headRatio: foundation === 'blocky' ? range(0.2, 0.26) : range(0.24, human ? 0.32 : 0.33),
      ...(foundation === 'stickman' ? {} : { build: range(0.2, 0.75), belly: range(0, human ? 0.3 : 0.65), shoulders: range(0.35, 0.9) }),
      legRatio: range(foundation === 'blocky' ? 0.47 : 0.4, foundation === 'blocky' ? 0.53 : 0.52),
    },
    personality: pick(['neutral', 'confident', 'energetic', 'playful', 'nervous', 'lazy', 'elderly'] as const),
  }
  if (foundation !== 'stickman') {
    Object.assign(gen, {
      skin: pick(SKIN),
      top: { color: cloth[0], ...(pattern === 'plain' ? {} : { pattern, colors: [cloth[1], cloth[2]] }), ...(human ? { collar: cloth[2] } : {}) },
      bottom: { color: pick(BOTTOM) },
      shoes: pick(['#2a201c', '#2b2b33', '#5a3a28', '#f0f0f0', '#7a2d2d']),
    })
  } else {
    const ink = pick(['#1d1f24', '#1d2a4d', '#3b1d1d'])
    Object.assign(gen, { look: { shading: 'flat', stroke: { color: ink, width: range(0.011, 0.017) } }, outline: { color: ink, width: 0.012 } })
  }
  if (human) {
    const hairStyle = pick(['short', 'short', 'bob', 'spiky', 'long', 'bun', 'none'] as const)
    gen.hair = { style: hairStyle, color: pick(HAIR) }
    if (chance(0.35)) gen.headwear = pick([{ kind: 'beret', color: pick(['#184e49', '#7c2d2d', '#2b3f73']) }, { kind: 'cap', color: cloth[1] }, { kind: 'kopiah', color: '#1d1d1d' }, { kind: 'hijab', color: cloth[1] }] as const)
    if (chance(0.3)) gen.accessories = [{ kind: 'glasses', shape: pick(['round', 'square'] as const), color: '#42251d' }]
    if (chance(0.15) && gen.headwear?.kind !== 'hijab') gen.facialHair = { moustache: gen.hair.color }
    gen.face = { eyes: { size: range(foundation === 'cartoon' ? 0.22 : 0.17, foundation === 'cartoon' ? 0.3 : 0.24), spacing: range(0.33, 0.44), height: range(0.06, 0.12) }, mouth: { drop: range(0.42, 0.5) } }
  } else if (foundation === 'blocky') {
    gen.face = { eyes: { size: range(0.16, 0.24), spacing: range(0.38, 0.48) } }
    gen.proportions = { ...gen.proportions, headWidth: range(1.0, 1.2), belly: range(0, 0.15), build: range(0.45, 0.8) }
  }
  const slug = seed.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32)
  const id = o.id ?? `${foundation}-${/^[a-z]/.test(slug) ? slug : 'c' + (slug || hash(seed).toString(36))}`
  let spec = dropNulls(merge(merge(F.base, gen), o.overrides ?? {})) as CharacterSpec
  spec = { ...spec, schema: CHARACTER_SCHEMA_ID, id: o.overrides?.id ?? id, foundation, generator: { name: GENERATOR.name, version: 2, seed, foundation } }
  const v = validateCharacter(spec)
  if (!v.ok) throw new Error(`generateCharacter: the result is invalid: ${v.diagnostics.filter(d => d.severity === 'error').map(d => `${d.path}: ${d.message}${d.fix ? ` (${d.fix})` : ''}`).join('; ')}`)
  return { spec, diagnostics: v.diagnostics }
}

/** A foundation's starting definition with your fields on top (no randomness). */
export function fromFoundation(foundation: FoundationName, fields: Partial<CharacterSpec> & { id: string }): CharacterSpec {
  const F = FOUNDATIONS[foundation]
  if (!F) throw new Error(`fromFoundation: unknown foundation "${foundation}" (${FOUNDATION_NAMES.join(', ')})`)
  return { ...(merge(F.base, fields) as CharacterSpec), schema: CHARACTER_SCHEMA_ID, foundation }
}
