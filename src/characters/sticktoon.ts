// Sticktoon Classic presets: eight professions (and any new one) as configuration of one foundation and one rig.
import type { CharacterSpec } from '../author/character.ts'
import type { SticktoonCostume } from '../figure/sticktoon.ts'
import { fromFoundation } from './foundations.ts'

export type { SticktoonCostume } from '../figure/sticktoon.ts'
export type SticktoonPreset = { readonly skin: string; readonly costume: SticktoonCostume; readonly proportions?: Readonly<Record<string, number>>; /** Hold each pose this many frames (stop-motion, pixel art). */ readonly steps?: number; /** Suggested backdrop colour for the style. */ readonly backdrop?: string }

export const STICKTOON_PRESETS = {
  detective: { skin: '#fde3cc', costume: { coat: { kind: 'suit', color: '#a8703a', shirt: '#ffffff', tie: '#3b2412', notch: true }, hat: { kind: 'fedora', color: '#a8703a', band: '#4a2a12' } } },
  scientist: { skin: '#fde3cc', costume: { coat: { kind: 'labcoat', color: '#ffffff', shirt: '#b9a3d6', tie: null, pockets: true }, hair: { style: 'bun', color: '#151515' }, glasses: '#151515' } },
  farmer: { skin: '#fde3cc', costume: { coat: { kind: 'overalls', color: '#3d6db5', shirt: '#c94a3a' }, hat: { kind: 'straw', color: '#f2c86b' }, hair: { style: 'fringe', color: '#e07b2a' } } },
  builder: { skin: '#8a5a3c', costume: { coat: { kind: 'vest', color: '#f7e43a', shirt: '#9aa0a6', stripes: '#c8ccd0' }, hat: { kind: 'hardhat', color: '#f5c518' }, hair: { style: 'curly', color: '#1b1b1b' } } },
  pilot: { skin: '#fde3cc', costume: { coat: { kind: 'suit', color: '#1f2a4a', shirt: '#ffffff', tie: '#151515', notch: true, buttons: { count: 1, color: '#f1c40f' }, cuffs: '#f1c40f' }, hat: { kind: 'pilot', color: '#1f2a4a', band: '#151515' }, hair: { style: 'tufts', color: '#f2c14e' } } },
  teacher: { skin: '#d9a066', costume: { coat: { kind: 'jacket', color: '#e3c9a0', shirt: '#f4ecdd', tie: null }, bottom: { kind: 'skirt', color: '#6b5440' }, hijab: '#3a9b97' } },
  chef: { skin: '#fde3cc', costume: { coat: { kind: 'chef', color: '#ffffff', buttons: { count: 6 }, neckerchief: '#d6392b' }, hat: { kind: 'chef', color: '#ffffff' }, hair: { style: 'tufts', color: '#bdbdbd' }, moustache: '#9a9a9a' } },
  student: { skin: '#8a5a3c', costume: { coat: { kind: 'hoodie', color: '#ffffff', backpack: '#3d6db5' }, bottom: { kind: 'shorts', color: '#2f4f86' }, hair: { style: 'curly', color: '#2a1a10' } } },
} as const satisfies Record<string, SticktoonPreset>
export type SticktoonPresetName = keyof typeof STICKTOON_PRESETS | keyof typeof STICK_STYLES

/**
 * Stick-figure styles: each is a construction recipe (head, body, limbs, hands, feet, face, line quality, palette) on
 * the same rig. Designed from common stick-animation grammars (hollow-head line figures, filled silhouettes, rubber
 * hose, paper cut-outs, pixel art, sketchy pen…); the characters and palettes are original.
 */
export const STICK_STYLES = {
  /** Hollow circle head, one-line body and limbs, white on black; faceless. */
  lineDark: { skin: '#121212', backdrop: '#121212', proportions: { headRatio: 0.2, legRatio: 0.55 }, costume: { figure: { body: 'stick', face: 'none', ink: '#f2f2f2', headFill: '#121212', inkWidth: 0.02, limbWidth: 0.02, hands: 'none', feet: 'none' } } },
  /** The same in black on white. */
  lineLight: { skin: '#ffffff', backdrop: '#ffffff', proportions: { headRatio: 0.2, legRatio: 0.55 }, costume: { figure: { body: 'stick', face: 'none', ink: '#151515', inkWidth: 0.02, limbWidth: 0.02, hands: 'none', feet: 'none' } } },
  /** Solid ink dot head on a line body. */
  dotHead: { skin: '#151515', backdrop: '#f4f4f4', proportions: { headRatio: 0.17, legRatio: 0.55 }, costume: { figure: { body: 'stick', head: 'dot', ink: '#151515', limbWidth: 0.024, hands: 'none', feet: 'none' } } },
  /** Slim line figure with a knit beanie, a tee and shorts. */
  beanieTee: { skin: '#ffffff', backdrop: '#eef3f6', proportions: { headRatio: 0.22, legRatio: 0.55 }, costume: { coat: { kind: 'tee', color: '#2a9d8f' }, bottom: { kind: 'shorts', color: '#1f2933' }, hat: { kind: 'beanie', color: '#e9a23b', band: '#c98320' }, figure: { limbWidth: 0.018, inkWidth: 0.016 } } },
  /** Crude pen caveman: big head, scribbled hair, stubble, heavy brows, a spotted hide tunic; boiling line. */
  caveman: { skin: '#ffffff', backdrop: '#e8d3a6', proportions: { headRatio: 0.32, legRatio: 0.5 }, costume: { coat: { kind: 'tunic', color: '#c9a26b', spots: '#6b4b2a', belt: '#5a3a1e', length: 0.27 }, hair: { style: 'messy', color: '#2a1d14' }, stubble: '#4a3b2e', brows: 'thick', figure: { boil: 2, wobble: 0.6, ink: '#1b1714', limbWidth: 0.017 } } },
  /** Soft storybook figure: white filled head and tapered body inside a charcoal-brown outline, dot face. */
  cozy: { skin: '#ffffff', backdrop: '#e6dccb', proportions: { headRatio: 0.28, legRatio: 0.5 }, costume: { figure: { body: 'solid', ink: '#4a3f38', inkWidth: 0.014, limbWidth: 0.016, bodyColor: '#ffffff' } } },
  /** Night city figure: matte black head, big cream eyes, a hoodie, sturdy black limbs. */
  noirHood: { skin: '#1b1717', backdrop: '#3b2a3a', proportions: { headRatio: 0.27, legRatio: 0.5 }, costume: { coat: { kind: 'hoodie', color: '#2f6f73' }, figure: { headFill: '#1b1717', face: 'big-eyes', faceInk: '#f3e9d2', ink: '#151212', limbWidth: 0.032, feet: 'shoe', footColor: '#151212' } } },
  /** 1930s rubber hose: pie eyes, two hair sprouts, noodle limbs without elbows, white gloves, little shoes. */
  rubberHose: { skin: '#fbf8f0', backdrop: '#d9d6cc', proportions: { headRatio: 0.3, legRatio: 0.52 }, costume: { hair: { style: 'sprout', color: '#151515' }, figure: { body: 'stick', face: 'pie', limbs: 'hose', limbWidth: 0.016, hands: 'glove', feet: 'shoe', footColor: '#151515' } } },
  /** Block figure: white cube head, square eyes, a slim black rod body and limbs. */
  voxel: { skin: '#f6f6f2', backdrop: '#8fb7c9', proportions: { headRatio: 0.26, legRatio: 0.5 }, costume: { hair: { style: 'sprout', color: '#151515' }, figure: { head: 'cube', body: 'block', bodyColor: '#1b1b1b', limbColor: '#1b1b1b', legColor: '#1b1b1b', limbWidth: 0.04, inkWidth: 0.012, hands: 'none', feet: 'none' } } },
  /** Cut paper: ivory card head, charcoal paper-strip limbs, a soft drop shadow, held poses (stop motion). */
  paperCut: { skin: '#f1e6cf', backdrop: '#c98f62', steps: 2, proportions: { headRatio: 0.24, legRatio: 0.55 }, costume: { figure: { body: 'stick', ink: '#3a332c', inkWidth: 0.006, limbWidth: 0.03, hands: 'none', feet: 'none', shadow: 'rgba(60,35,15,0.38)', boil: 2, wobble: 0.35 } } },
  /** Fine-pen sketch: modest head, two hair tufts, long single-line body, small hands and feet; boiling line. */
  sketch: { skin: '#ffffff', backdrop: '#fdfdfc', proportions: { headRatio: 0.21, legRatio: 0.55 }, costume: { hair: { style: 'sprout', color: '#151515' }, figure: { body: 'stick', inkWidth: 0.011, limbWidth: 0.011, boil: 2, wobble: 0.5 } } },
  /** Hooded raincoat with a blank white mask face and white gloves. */
  raincoat: { skin: '#f4f4f2', backdrop: '#2a3440', proportions: { headRatio: 0.27, legRatio: 0.5 }, costume: { coat: { kind: 'raincoat', color: '#d9a531' }, hat: { kind: 'hood', color: '#d9a531' }, figure: { face: 'blank', hands: 'glove', feet: 'shoe', footColor: '#2b2b2b' } } },
  /** Meme story: big head, heavy brows, rosy cheeks, a beret and a coat, plum ink. */
  meme: { skin: '#fbf6ef', backdrop: '#f0c987', proportions: { headRatio: 0.4, legRatio: 0.48 }, costume: { coat: { kind: 'jacket', color: '#6b7f5a', shirt: '#f3e3c3', tie: null }, hat: { kind: 'beret', color: '#7a3b2e' }, blush: '#f2a7a0', brows: 'thick', figure: { ink: '#2b1d19', limbWidth: 0.02 } } },
  /** Pixel art: white line figure on a dark night, hard pixels, held poses. */
  pixel: { skin: '#ffffff', backdrop: '#1d2a44', steps: 2, proportions: { headRatio: 0.22, legRatio: 0.55 }, costume: { figure: { body: 'stick', ink: '#f2f2f2', faceInk: '#0c101c', pixel: 0.035, limbWidth: 0.06, inkWidth: 0.045, hands: 'none', feet: 'none' } } },
  /** Faceless filled white silhouette with thick rounded limbs, no outline. */
  silhouette: { skin: '#eef3f0', backdrop: '#1c2b36', proportions: { headRatio: 0.24, legRatio: 0.5 }, costume: { figure: { body: 'solid', face: 'none', ink: '#eef3f0', inkWidth: 0, bodyColor: '#eef3f0', limbColor: '#eef3f0', legColor: '#eef3f0', limbWidth: 0.055, hands: 'none', feet: 'none' } } },
  /** Bold explainer figure: thick outline and limbs, a big readable face. */
  bold: { skin: '#fbfaf8', backdrop: '#ebe7e1', proportions: { headRatio: 0.3, legRatio: 0.5 }, costume: { figure: { body: 'stick', inkWidth: 0.026, limbWidth: 0.036, feet: 'none' } } },
  /** Period figure: white head and neck, a belted tunic, black mitten hands. */
  tunic: { skin: '#ffffff', backdrop: '#e9d8b4', proportions: { headRatio: 0.25, legRatio: 0.5 }, costume: { coat: { kind: 'tunic', color: '#efe6d2', belt: '#b0703a' }, hair: { style: 'short', color: '#151515' }, figure: { hands: 'mitt', handColor: '#151515', limbWidth: 0.02 } } },
} as const satisfies Record<string, SticktoonPreset>
export type StickStyleName = keyof typeof STICK_STYLES

/** The 16 Sticktoon Classic expressions. Names shared with the FACS catalogue get bold stick-cartoon recipes here. */
export const STICKTOON_EXPRESSION_NAMES = ['neutral', 'smile', 'laugh', 'proud', 'curious', 'suspicious', 'thinking', 'confused', 'angry', 'scared', 'shocked', 'worried', 'sad', 'tired', 'wink', 'relieved'] as const
export const STICKTOON_EXPRESSIONS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  proud: { squint: 1, smile: 0.55, browAngle: 0.7, 'brow.L': -0.1, 'brow.R': -0.1 },
  curious: { 'brow.L': 0.9, 'brow.R': 0.05, 'mouth.open': 0.25, 'mouth.round': 1 },
  confused: { browAngle: -0.7, 'brow.L': 0.3, 'brow.R': 0.3, 'mouth.open': 0.2, 'mouth.round': 1 },
  wink: { 'lid.L': 1, smile: 0.65 },
  relieved: { 'lid.L': 0.9, 'lid.R': 0.9, smile: 0.55 },
  sad: { browAngle: -1, 'brow.L': 0.15, 'brow.R': 0.15, smile: -0.75, 'lid.L': 0.15, 'lid.R': 0.15 },
}

/**
 * A Sticktoon Classic character from a preset name (or a full preset), with optional overrides. Costume overrides
 * merge one level deep (e.g. { costume: { coat: { color: '#264653' } } } recolours the coat and keeps its details).
 */
export function sticktoonCharacter(id: string, preset: SticktoonPresetName | SticktoonPreset, over: { readonly name?: string; readonly skin?: string; readonly costume?: SticktoonCostume; readonly proportions?: Readonly<Record<string, number>>; readonly personality?: CharacterSpec['personality'] } = {}): CharacterSpec {
  const p: SticktoonPreset = typeof preset === 'string' ? (STICKTOON_PRESETS as Record<string, SticktoonPreset>)[preset] ?? (STICK_STYLES as Record<string, SticktoonPreset>)[preset] : preset
  if (!p) throw new Error(`sticktoonCharacter: unknown preset "${String(preset)}" (${[...Object.keys(STICKTOON_PRESETS), ...Object.keys(STICK_STYLES)].join(', ')})`)
  const base = p.costume as Record<string, unknown>, ov = (over.costume ?? {}) as Record<string, unknown>
  const costume: Record<string, unknown> = { hat: null, hair: null, bottom: null, glasses: null, moustache: null, hijab: null, ...base }
  for (const [k, v] of Object.entries(ov)) costume[k] = v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object' ? { ...(base[k] as object), ...v } : v
  const coat = costume.coat as { color?: string } | undefined
  return fromFoundation('sticktoon', {
    id, ...(over.name ? { name: over.name } : {}), skin: over.skin ?? p.skin,
    ...(over.personality ? { personality: over.personality } : {}),
    ...(p.steps ? { motion: { steps: p.steps } } : {}),
    proportions: { height: 1.5, headRatio: 0.353, build: 0.3, belly: 0.2, shoulders: 0.4, legRatio: 0.6, armRatio: 0.3, headWidth: 1, ...(p.proportions ?? {}), ...(over.proportions ?? {}) },
    top: { kind: 'shirt', color: coat?.color ?? '#a8703a', sleeves: 'long', buttons: 0 },
    rig: { hipWidth: 0.12, stanceWidth: 0.13 },
    expressions: STICKTOON_EXPRESSIONS,
    look: { render: 'card', card: { style: 'classic', costume }, shading: 'flat', stroke: { color: '#151515', width: 0.022 } },
  } as never)
}
