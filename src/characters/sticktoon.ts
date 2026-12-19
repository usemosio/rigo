// Sticktoon Classic presets: eight professions (and any new one) as configuration of one foundation and one rig.
import type { CharacterSpec } from '../author/character.ts'
import type { SticktoonCostume } from '../figure/sticktoon.ts'
import { fromFoundation } from './foundations.ts'

export type { SticktoonCostume } from '../figure/sticktoon.ts'
export type SticktoonPreset = { readonly skin: string; readonly costume: SticktoonCostume; readonly proportions?: Readonly<Record<string, number>> }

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
export type SticktoonPresetName = keyof typeof STICKTOON_PRESETS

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
  const p: SticktoonPreset = typeof preset === 'string' ? STICKTOON_PRESETS[preset] : preset
  if (!p) throw new Error(`sticktoonCharacter: unknown preset "${String(preset)}" (${Object.keys(STICKTOON_PRESETS).join(', ')})`)
  const base = p.costume as Record<string, unknown>, ov = (over.costume ?? {}) as Record<string, unknown>
  const costume: Record<string, unknown> = { hat: null, hair: null, bottom: null, glasses: null, moustache: null, hijab: null, ...base }
  for (const [k, v] of Object.entries(ov)) costume[k] = v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object' ? { ...(base[k] as object), ...v } : v
  const coat = costume.coat as { color?: string } | undefined
  return fromFoundation('sticktoon', {
    id, ...(over.name ? { name: over.name } : {}), skin: over.skin ?? p.skin,
    ...(over.personality ? { personality: over.personality } : {}),
    proportions: { height: 1.5, headRatio: 0.353, build: 0.3, belly: 0.2, shoulders: 0.4, legRatio: 0.6, armRatio: 0.3, headWidth: 1, ...(p.proportions ?? {}), ...(over.proportions ?? {}) },
    top: { kind: 'shirt', color: coat?.color ?? '#a8703a', sleeves: 'long', buttons: 0 },
    rig: { hipWidth: 0.12, stanceWidth: 0.13 },
    expressions: STICKTOON_EXPRESSIONS,
    look: { render: 'card', card: { style: 'classic', costume }, shading: 'flat', stroke: { color: '#151515', width: 0.022 } },
  } as never)
}
