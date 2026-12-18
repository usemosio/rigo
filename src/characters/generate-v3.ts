// Generator version 3: authored design rules instead of independent random picks. A seed chooses an archetype (kid,
// young adult, professional, elder, traditional, creative, sporty); the archetype chooses everything else together:
// an outfit palette that goes together, garments that suit it, natural hair colours (dyed ones only where the
// archetype allows), proportions and personality cues that read its age and energy, and compatible accessories.
// Pure data, deterministic (mulberry32 on the seed); the result goes through the same validation as every character.
import type { CharacterSpec } from '../author/character.ts'
import type { FoundationName } from './schema.ts'

type R = { pick<T>(xs: readonly T[]): T; range(a: number, b: number, d?: number): number; chance(p: number): boolean }
type Outfit = { readonly top: string; readonly accent: string; readonly bottom: string; readonly shoes: string }

/** Outfit palettes: a main colour, an accent (collar, pattern, cap) and trousers and shoes that go with them. */
export const OUTFITS: Readonly<Record<string, Outfit>> = {
  denim: { top: '#efe9dc', accent: '#3c568f', bottom: '#3f5f8c', shoes: '#2b2b33' },
  forest: { top: '#3f6e3a', accent: '#d9b46a', bottom: '#5a4632', shoes: '#3a2a20' },
  terracotta: { top: '#c4613d', accent: '#f0c27a', bottom: '#3b3b44', shoes: '#2a201c' },
  navy: { top: '#2b3f73', accent: '#e3a72f', bottom: '#6b6f78', shoes: '#5a3a28' },
  plum: { top: '#6c4c8f', accent: '#e8c2d8', bottom: '#2f2f38', shoes: '#2a201c' },
  lagoon: { top: '#1e6f6f', accent: '#f08a6c', bottom: '#d8c8a8', shoes: '#7a2d2d' },
  sunny: { top: '#f2b33d', accent: '#2b3f73', bottom: '#2b3d55', shoes: '#f0f0f0' },
  rose: { top: '#d9677f', accent: '#fbe2d3', bottom: '#4a5a3a', shoes: '#f0f0f0' },
  charcoal: { top: '#3a3d46', accent: '#e07a4f', bottom: '#1f2228', shoes: '#2a201c' },
  sage: { top: '#9bb59a', accent: '#4a6b52', bottom: '#5a4632', shoes: '#3a2a20' },
  sky: { top: '#7fb2d9', accent: '#f7f3ea', bottom: '#2b3d55', shoes: '#f0f0f0' },
  cocoa: { top: '#8a5a2b', accent: '#e9c27a', bottom: '#2a201c', shoes: '#1c1410' },
  cream: { top: '#f3e6c8', accent: '#8f2a1b', bottom: '#5a4632', shoes: '#5a3a28' },
}
const SKIN = ['#f6d3b3', '#f2c29b', '#e6995c', '#d08b5b', '#b87a50', '#8d5a3b', '#6b4127', '#4a2c1d']
const HAIR_NATURAL = ['#1c1410', '#1c1410', '#2b1d16', '#2b1d16', '#4a3020', '#7a4b2a', '#8c3b22', '#b5792f', '#d8b36a']
const HAIR_GREY = ['#8f8a85', '#b8b2aa', '#d9d4cc']
const HAIR_DYED = ['#3b2a6b', '#c9446f', '#2f8f83', '#e07a4f']

type Archetype = {
  readonly name: string
  readonly outfits: readonly string[]
  readonly build: (r: R, human: boolean, f: FoundationName) => Partial<CharacterSpec>
}
const human = (f: FoundationName) => f === 'stylized' || f === 'cartoon'
/** Height range: articulated-hand characters stay inside the proportions where object handling is proven (V5.4). */
const height = (f: FoundationName, r: R, a: number, b: number) => human(f) ? r.range(Math.max(1.42, a), Math.min(1.6, b)) : r.range(a, b)

export const ARCHETYPES: readonly Archetype[] = [
  { name: 'kid', outfits: ['sunny', 'sky', 'rose', 'lagoon', 'terracotta'], build: (r, h, f) => ({
    proportions: { height: height(f, r, 1.35, 1.46), headRatio: f === 'blocky' ? r.range(0.24, 0.26) : r.range(h ? 0.3 : 0.31, h ? 0.32 : 0.34), build: r.range(0.2, 0.4), belly: r.range(0, 0.1), shoulders: r.range(0.35, 0.5), legRatio: r.range(0.4, 0.44) },
    top: { kind: 'tshirt', sleeves: 'short' }, bottom: { kind: r.pick(['shorts', 'shorts', 'skirt', 'pants'] as const) },
    hair: { style: r.pick(['short', 'spiky', 'bun', 'bob'] as const) }, personality: r.pick(['energetic', 'playful'] as const),
  }) },
  { name: 'young', outfits: ['denim', 'lagoon', 'rose', 'sky', 'terracotta', 'plum'], build: (r, h, f) => ({
    proportions: { height: height(f, r, 1.48, 1.7), headRatio: f === 'blocky' ? r.range(0.21, 0.25) : r.range(h ? 0.26 : 0.25, h ? 0.3 : 0.3), build: r.range(0.25, 0.6), belly: r.range(0, 0.15), shoulders: r.range(0.4, 0.75), legRatio: r.range(0.44, 0.5) },
    top: { kind: r.pick(['tshirt', 'tshirt', 'shirt'] as const), sleeves: r.pick(['short', 'long'] as const) }, bottom: { kind: r.pick(['pants', 'pants', 'skirt'] as const) },
    hair: { style: r.pick(['short', 'bob', 'long', 'spiky', 'bun'] as const) }, personality: r.pick(['playful', 'confident', 'neutral', 'nervous'] as const),
  }) },
  { name: 'professional', outfits: ['navy', 'charcoal', 'sage', 'forest', 'plum', 'cream'], build: (r, h, f) => ({
    proportions: { height: height(f, r, 1.5, 1.72), headRatio: f === 'blocky' ? r.range(0.2, 0.23) : r.range(h ? 0.25 : 0.24, 0.28), build: r.range(0.35, 0.65), belly: r.range(0.05, 0.25), shoulders: r.range(0.5, 0.8), legRatio: r.range(0.45, 0.5) },
    top: { kind: r.pick(['shirt', 'shirt', 'coat'] as const), sleeves: 'long' }, bottom: { kind: r.pick(['pants', 'pants', 'long-skirt'] as const) },
    hair: { style: r.pick(['short', 'bob', 'bun'] as const) }, personality: r.pick(['confident', 'neutral'] as const),
  }) },
  { name: 'elder', outfits: ['cocoa', 'forest', 'plum', 'sage', 'terracotta', 'cream'], build: (r, h, f) => ({
    proportions: { height: height(f, r, 1.42, 1.62), headRatio: f === 'blocky' ? r.range(0.21, 0.24) : r.range(h ? 0.27 : 0.26, 0.31), build: r.range(0.35, 0.65), belly: r.range(0.15, h ? 0.3 : 0.45), shoulders: r.range(0.4, 0.7), legRatio: r.range(0.42, 0.47) },
    top: { kind: r.pick(['shirt', 'coat', 'kebaya'] as const), sleeves: 'long' }, bottom: { kind: r.pick(['pants', 'pants', 'sarong', 'long-skirt'] as const) },
    hair: { style: r.pick(['short', 'short', 'bun', 'none'] as const) }, personality: 'elderly',
  }) },
  { name: 'traditional', outfits: ['cocoa', 'terracotta', 'forest', 'navy', 'cream', 'plum'], build: (r, h, f) => ({
    proportions: { height: height(f, r, 1.45, 1.66), headRatio: f === 'blocky' ? r.range(0.21, 0.25) : r.range(h ? 0.26 : 0.25, 0.3), build: r.range(0.3, 0.6), belly: r.range(0, 0.2), shoulders: r.range(0.4, 0.75), legRatio: r.range(0.44, 0.5) },
    top: { kind: r.pick(['kebaya', 'tunic', 'shirt'] as const), sleeves: 'long' }, bottom: { kind: r.pick(['long-skirt', 'sarong', 'pants'] as const) },
    hair: { style: r.pick(['bun', 'bob', 'short', 'long'] as const) }, personality: r.pick(['neutral', 'confident', 'playful'] as const),
  }) },
  { name: 'creative', outfits: ['plum', 'lagoon', 'rose', 'sunny', 'charcoal', 'sky'], build: (r, h, f) => ({
    proportions: { height: height(f, r, 1.46, 1.7), headRatio: f === 'blocky' ? r.range(0.22, 0.26) : r.range(h ? 0.27 : 0.26, h ? 0.32 : 0.32), build: r.range(0.2, 0.5), belly: r.range(0, 0.15), shoulders: r.range(0.35, 0.65), legRatio: r.range(0.44, 0.5) },
    top: { kind: r.pick(['tunic', 'tshirt', 'coat'] as const), sleeves: r.pick(['long', 'short'] as const) }, bottom: { kind: r.pick(['pants', 'skirt', 'shorts'] as const) },
    hair: { style: r.pick(['bob', 'long', 'bun', 'spiky'] as const) }, personality: r.pick(['playful', 'energetic'] as const),
  }) },
  { name: 'sporty', outfits: ['sunny', 'denim', 'lagoon', 'terracotta', 'charcoal', 'sky'], build: (r, h, f) => ({
    proportions: { height: height(f, r, 1.5, 1.75), headRatio: f === 'blocky' ? r.range(0.2, 0.23) : r.range(h ? 0.25 : 0.24, 0.28), build: r.range(0.5, 0.78), belly: r.range(0, 0.12), shoulders: r.range(0.7, 0.9), legRatio: r.range(0.46, 0.52) },
    top: { kind: 'tshirt', sleeves: 'short' }, bottom: { kind: r.pick(['shorts', 'pants'] as const) },
    hair: { style: r.pick(['short', 'spiky', 'bun', 'none'] as const) }, personality: r.pick(['energetic', 'confident', 'lazy'] as const),
  }) },
]

/** The archetype-driven fields for one character (the caller merges them onto the foundation's base). */
export function designV3(foundation: FoundationName, r: R): { archetype: string; fields: Partial<CharacterSpec> } {
  const a = r.pick(ARCHETYPES), o = OUTFITS[r.pick(a.outfits)], h = human(foundation)
  const base = a.build(r, h, foundation) as Record<string, unknown> & Partial<CharacterSpec>
  const out: Record<string, unknown> = { personality: base.personality }
  const props = { ...(base.proportions as object) } as Record<string, number>
  if (foundation === 'stickman') { delete props.build; delete props.belly; delete props.shoulders }
  if (foundation === 'blocky') props.headWidth = r.range(1.0, 1.18)
  out.proportions = props
  // Hair: natural colours; grey for elders; dyed only for creative characters.
  const hairColor = a.name === 'elder' ? r.pick(HAIR_GREY) : a.name === 'creative' && r.chance(0.4) ? r.pick(HAIR_DYED) : r.pick(HAIR_NATURAL)
  const hairStyle = (base.hair as { style: string }).style
  if (foundation === 'stickman') {
    // Minimal by design (the stickman head draws no hair): a few characters get a hat; the ink colour and head size carry the rest.
    const ink = r.pick(['#1d1f24', '#1d2a4d', '#3b1d1d', '#24402f'])
    out.look = { shading: 'flat', stroke: { color: ink, width: r.range(0.012, 0.018) } }; out.outline = { color: ink, width: 0.012 }
    if (r.chance(0.35)) out.headwear = { kind: r.pick(['cap', 'beret'] as const), color: o.top }
    if (r.chance(0.2)) out.accessories = [{ kind: 'glasses', shape: r.pick(['round', 'square'] as const), color: ink }]
    out.face = { eyes: { size: r.range(0.14, 0.2), spacing: r.range(0.36, 0.44) }, brows: { style: r.pick(['thin', 'thick'] as const) } }
    return { archetype: a.name, fields: out as Partial<CharacterSpec> }
  }
  out.skin = r.pick(SKIN)
  const top = { ...(base.top as object) } as Record<string, unknown>
  top.color = o.top
  // Patterns where they suit the garment: batik and floral on traditional clothes, stripes and dots on casual ones.
  const pat = top.kind === 'kebaya' || top.kind === 'tunic' ? r.pick(['batik', 'floral', 'plain'] as const) : a.name === 'professional' ? r.pick(['plain', 'plain', 'check'] as const) : r.pick(['plain', 'plain', 'stripes', 'dots', 'plaid'] as const)
  if (pat !== 'plain') { top.pattern = pat; top.colors = [o.accent, o.top] }
  if (h && top.kind === 'shirt') top.collar = o.accent
  // Articulated hands are always drawn with a long sleeve (CHARACTER_RULES): short sleeves only on the other foundations.
  if (h) top.sleeves = 'long'
  out.top = top
  out.bottom = { ...(base.bottom as object), color: o.bottom }
  out.shoes = o.shoes
  if (hairStyle !== 'none') out.hair = { style: hairStyle, color: hairColor }
  // Headwear and accessories that belong to the archetype.
  if (a.name === 'traditional' && r.chance(0.45)) out.headwear = r.chance(0.6) ? { kind: 'hijab', color: o.accent } : { kind: 'kopiah', color: '#1d1d1d' }
  else if ((a.name === 'sporty' || a.name === 'kid') && r.chance(0.35)) out.headwear = { kind: 'cap', color: o.accent }
  else if (a.name === 'creative' && r.chance(0.3) && foundation !== 'blocky') out.headwear = { kind: 'beret', color: o.accent, side: r.pick(['left', 'right'] as const) }
  const glasses = a.name === 'elder' ? 0.6 : a.name === 'professional' ? 0.4 : a.name === 'kid' ? 0.08 : 0.2
  if (h && r.chance(glasses)) out.accessories = [{ kind: 'glasses', shape: r.pick(['round', 'square'] as const), color: '#42251d' }]
  const hidden = (out.headwear as { kind?: string } | undefined)?.kind === 'hijab'
  if (h && !hidden && (a.name === 'elder' || a.name === 'professional') && r.chance(0.25)) out.facialHair = { moustache: hairColor }
  // Faces: bigger eyes for kids and the cartoon style, thinner brows for some, a nose on some stylized faces.
  const kid = a.name === 'kid'
  if (h) out.face = {
    eyes: { size: foundation === 'cartoon' ? r.range(kid ? 0.26 : 0.22, kid ? 0.3 : 0.28) : r.range(kid ? 0.21 : 0.17, kid ? 0.25 : 0.22), spacing: r.range(0.33, 0.43), height: r.range(0.06, 0.12) },
    brows: { style: r.pick(['thick', 'thick', 'thin'] as const) }, mouth: { drop: r.range(0.42, 0.5) },
    ...(foundation === 'stylized' && r.chance(0.35) ? { nose: { style: 'button' } } : {}),
  }
  else out.face = { eyes: { size: r.range(kid ? 0.21 : 0.16, kid ? 0.25 : 0.21), spacing: r.range(0.38, 0.47) }, brows: { style: r.pick(['thick', 'thin'] as const) } }
  return { archetype: a.name, fields: out as Partial<CharacterSpec> }
}
