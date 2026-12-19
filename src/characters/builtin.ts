// Built-in characters: twelve original families, three variations each. Every one is plain character JSON on Rigo's
// rig and motion: 3D figures (voxel, robot, clay, low-poly, toon) and drawn 2D cards (paper cut, rubber hose, noir hood,
// silhouette, caveman, meme). Use them as they are, or as a starting point: builtinCharacter('kubo-mint', { id: 'mint' }).
import type { CharacterSpec } from '../author/character.ts'
import { fromFoundation } from './foundations.ts'
import { sticktoonCharacter, type SticktoonCostume } from './sticktoon.ts'

type Variant = { readonly id: string; readonly name: string; readonly spec: () => CharacterSpec }
export type BuiltinFamily = { readonly family: string; readonly label: string; readonly kind: '3d' | 'card'; readonly variants: readonly Variant[] }

const noFace = { eyes: { style: 'none' }, brows: { style: 'none' }, nose: { style: 'none' }, mouth: { style: 'none' }, cheeks: { blush: false }, ears: false } as const

/** A voxel figure: cube head with square eyes, a slim square-rod body and limbs. */
function voxel(id: string, name: string, head: string, limbs: string, o: { eyes?: string; sprouts?: string | null; cap?: string } = {}): CharacterSpec {
  return fromFoundation('blocky', {
    id, name, skin: head, shoes: limbs, outline: false, look: { shading: 'standard', headMaterial: 'skin' },
    proportions: { height: 1.42, headRatio: 0.31, headShape: 'box', headWidth: 1.0, torsoShape: 'box', build: 0, shoulders: 0, belly: 0, legRatio: 0.52 },
    limbs: { arms: 'segments', legs: 'segments', armRadius: 0.024, legRadius: 0.028 },
    top: { kind: 'shirt', color: limbs, sleeves: 'long' }, bottom: { kind: 'pants', color: limbs },
    face: noFace,
    parts: [
      { kind: 'voxel-eyes', attach: 'face', params: { color: o.eyes ?? '#111111' } },
      ...(o.sprouts !== null ? [{ kind: 'sprouts', attach: 'head.top', params: { color: o.sprouts ?? '#111111' } }] : []),
      ...(o.cap ? [{ kind: 'block-cap', attach: 'head.top', params: { color: o.cap } }] : []),
    ],
    rig: { torsoDepth: 0.055, shoulderWidth: 0.075, hipWidth: 0.04, stanceWidth: 0.06 },
  } as never)
}
function robot(id: string, name: string, shell: string, body: string, legs: string, screen: string, tip: string): CharacterSpec {
  return fromFoundation('blocky', {
    id, name, skin: shell, look: { shading: 'standard', headMaterial: 'top' },
    top: { kind: 'shirt', color: body, sleeves: 'long' }, bottom: { kind: 'pants', color: legs }, shoes: '#2b2f36', face: noFace,
    parts: [{ kind: 'antenna', attach: 'head.top', params: { tip } }, { kind: 'screen', attach: 'face', params: { foreground: screen } }],
  } as never)
}
const card = (id: string, name: string, style: Parameters<typeof sticktoonCharacter>[1], costume?: SticktoonCostume, skin?: string) => sticktoonCharacter(id, style, { name, ...(costume ? { costume } : {}), ...(skin ? { skin } : {}) })

export const BUILTIN_FAMILIES: readonly BuiltinFamily[] = [
  { family: 'kubo', label: 'Kubo (voxel)', kind: '3d', variants: [
    { id: 'kubo', name: 'Kubo', spec: () => voxel('kubo', 'Kubo', '#f2f1ea', '#161616') },
    { id: 'kubo-mint', name: 'Kubo Mint', spec: () => voxel('kubo-mint', 'Kubo Mint', '#bfe9d6', '#1d3b35', { sprouts: '#1d3b35', eyes: '#1d3b35' }) },
    { id: 'kubo-malam', name: 'Kubo Malam', spec: () => voxel('kubo-malam', 'Kubo Malam', '#2c2c36', '#e9e6dc', { sprouts: '#e9e6dc', eyes: '#f4d35e' }) },
  ] },
  { family: 'bata', label: 'Bata (voxel miner)', kind: '3d', variants: [
    { id: 'bata', name: 'Bata', spec: () => voxel('bata', 'Bata', '#d9773e', '#3a2a1c', { sprouts: null, cap: '#f0c419' }) },
    { id: 'bata-batu', name: 'Bata Batu', spec: () => voxel('bata-batu', 'Bata Batu', '#9a9a94', '#2f2f35', { sprouts: null, cap: '#c0392b' }) },
    { id: 'bata-lumut', name: 'Bata Lumut', spec: () => voxel('bata-lumut', 'Bata Lumut', '#6a9a4a', '#2b3a22', { sprouts: null, cap: '#2f6fae' }) },
  ] },
  { family: 'robo', label: 'Robo (robot)', kind: '3d', variants: [
    { id: 'robo', name: 'Robo', spec: () => robot('robo', 'Robo', '#c9ced6', '#8a96a8', '#5c6676', '#7dffd8', '#ff5a5a') },
    { id: 'robo-kuning', name: 'Robo Kuning', spec: () => robot('robo-kuning', 'Robo Kuning', '#f2c230', '#d9a21b', '#3a3f48', '#ffb347', '#3aa0ff') },
    { id: 'robo-medis', name: 'Robo Medis', spec: () => robot('robo-medis', 'Robo Medis', '#eef2f5', '#d5dde5', '#9aa6b2', '#6ec6ff', '#e63946') },
  ] },
  { family: 'tanah', label: 'Bu Tanah (clay)', kind: '3d', variants: [
    { id: 'tanah', name: 'Bu Tanah', spec: () => fromFoundation('stylized', { id: 'tanah', name: 'Bu Tanah', skin: '#c98b62', look: { shading: 'clay' }, hair: { style: 'bun', color: '#3a2418' }, top: { kind: 'shirt', color: '#b5654a', sleeves: 'long', buttons: 0 }, bottom: { kind: 'pants', color: '#5a4a3a' }, accessories: [{ kind: 'apron', color: '#e8dcc8' }] } as never) },
    { id: 'tanah-kebun', name: 'Bu Tanah Kebun', spec: () => fromFoundation('stylized', { id: 'tanah-kebun', name: 'Bu Tanah Kebun', skin: '#b97a52', look: { shading: 'clay' }, headwear: { kind: 'bandana', color: '#e0b94a' }, top: { kind: 'shirt', color: '#6f8f4a', sleeves: 'long', buttons: 0 }, bottom: { kind: 'pants', color: '#4a4032' } } as never) },
    { id: 'tanah-roti', name: 'Pak Roti', spec: () => fromFoundation('stylized', { id: 'tanah-roti', name: 'Pak Roti', skin: '#d9a073', look: { shading: 'clay' }, hair: { style: 'short', color: '#2a1d16' }, facialHair: { moustache: '#2a1d16' }, top: { kind: 'shirt', color: '#f3eee4', sleeves: 'long', buttons: 0 }, bottom: { kind: 'pants', color: '#3c3a38' }, accessories: [{ kind: 'apron', color: '#ffffff' }] } as never) },
  ] },
  { family: 'rimba', label: 'Rimba (low-poly)', kind: '3d', variants: [
    { id: 'rimba', name: 'Rimba', spec: () => fromFoundation('cartoon', { id: 'rimba', name: 'Rimba', skin: '#e0a370', look: { shading: 'lowpoly', detail: 0.32 }, outline: false, headwear: { kind: 'cap', color: '#2f6b3a' }, top: { kind: 'shirt', color: '#4f7f3a', sleeves: 'long', buttons: 0 }, bottom: { kind: 'pants', color: '#6b5a3a' }, shoes: '#3a2a1c' } as never) },
    { id: 'rimba-pendaki', name: 'Rimba Pendaki', spec: () => fromFoundation('cartoon', { id: 'rimba-pendaki', name: 'Rimba Pendaki', skin: '#c98b62', look: { shading: 'lowpoly', detail: 0.32 }, outline: false, headwear: { kind: 'cap', color: '#e07a2f' }, top: { kind: 'shirt', color: '#c0392b', sleeves: 'long', buttons: 0 }, bottom: { kind: 'pants', color: '#3a4a5a' }, shoes: '#2a2a2a' } as never) },
    { id: 'rimba-nelayan', name: 'Rimba Nelayan', spec: () => fromFoundation('cartoon', { id: 'rimba-nelayan', name: 'Rimba Nelayan', skin: '#8d5a3b', look: { shading: 'lowpoly', detail: 0.32 }, outline: false, headwear: { kind: 'bandana', color: '#2f6fae' }, top: { kind: 'shirt', color: '#3d8fb8', sleeves: 'long', buttons: 0 }, bottom: { kind: 'pants', color: '#d9c7a7' }, shoes: '#3a2a1c' } as never) },
  ] },
  { family: 'nila', label: 'Nila (toon)', kind: '3d', variants: [
    { id: 'nila', name: 'Nila', spec: () => fromFoundation('cartoon', { id: 'nila', name: 'Nila', skin: '#f2c29b', look: { shading: 'toon' }, hair: { style: 'bob', color: '#2b3f73' }, top: { kind: 'shirt', color: '#f2a541', sleeves: 'long', buttons: 0 }, bottom: { kind: 'pants', color: '#2b3f73' } } as never) },
    { id: 'nila-ungu', name: 'Nila Ungu', spec: () => fromFoundation('cartoon', { id: 'nila-ungu', name: 'Nila Ungu', skin: '#e6995c', look: { shading: 'toon' }, hair: { style: 'bun', color: '#2a1d16' }, top: { kind: 'shirt', color: '#7d5ba6', sleeves: 'long', buttons: 0 }, bottom: { kind: 'pants', color: '#2f2f38' } } as never) },
    { id: 'nila-merah', name: 'Nila Merah', spec: () => fromFoundation('cartoon', { id: 'nila-merah', name: 'Nila Merah', skin: '#f6d3b3', look: { shading: 'toon' }, hair: { style: 'long', color: '#7a4b2a' }, top: { kind: 'shirt', color: '#d64550', sleeves: 'long', buttons: 0 }, bottom: { kind: 'pants', color: '#3f5f8c' } } as never) },
  ] },
  { family: 'kertas', label: 'Kertas (paper cut)', kind: 'card', variants: [
    { id: 'kertas', name: 'Kertas', spec: () => card('kertas', 'Kertas', 'paperCut') },
    { id: 'kertas-kraft', name: 'Kertas Kraft', spec: () => card('kertas-kraft', 'Kertas Kraft', 'paperCut', { figure: { body: 'stick', ink: '#3a2a1e', inkWidth: 0.006, limbWidth: 0.03, hands: 'none', feet: 'none', shadow: 'rgba(60,35,15,0.38)', boil: 2, wobble: 0.35 } }, '#c9a06b') },
    { id: 'kertas-biru', name: 'Kertas Biru', spec: () => card('kertas-biru', 'Kertas Biru', 'paperCut', { figure: { body: 'stick', ink: '#1f3550', inkWidth: 0.006, limbWidth: 0.03, hands: 'none', feet: 'none', shadow: 'rgba(20,30,60,0.35)', boil: 2, wobble: 0.35 } }, '#cfe0f0') },
  ] },
  { family: 'selang', label: 'Selang (rubber hose)', kind: 'card', variants: [
    { id: 'selang', name: 'Selang', spec: () => card('selang', 'Selang', 'rubberHose') },
    { id: 'selang-topi', name: 'Selang Bertopi', spec: () => card('selang-topi', 'Selang Bertopi', 'rubberHose', { hair: null, hat: { kind: 'fedora', color: '#2b2b2b', band: '#8a2a2a' } }) },
    { id: 'selang-jerami', name: 'Selang Jerami', spec: () => card('selang-jerami', 'Selang Jerami', 'rubberHose', { hair: null, hat: { kind: 'straw', color: '#e6c36a' } }) },
  ] },
  { family: 'malam', label: 'Malam (noir hood)', kind: 'card', variants: [
    { id: 'malam', name: 'Malam', spec: () => card('malam', 'Malam', 'noirHood') },
    { id: 'malam-bara', name: 'Malam Bara', spec: () => card('malam-bara', 'Malam Bara', 'noirHood', { coat: { kind: 'hoodie', color: '#c8502a' } }) },
    { id: 'malam-emas', name: 'Malam Emas', spec: () => card('malam-emas', 'Malam Emas', 'noirHood', { coat: { kind: 'hoodie', color: '#c99a2e' } }) },
  ] },
  { family: 'bayang', label: 'Bayang (silhouette)', kind: 'card', variants: [
    { id: 'bayang', name: 'Bayang', spec: () => card('bayang', 'Bayang', 'silhouette') },
    { id: 'bayang-sian', name: 'Bayang Sian', spec: () => card('bayang-sian', 'Bayang Sian', 'silhouette', { figure: { body: 'solid', face: 'none', ink: '#d9f7f2', inkWidth: 0, bodyColor: '#d9f7f2', limbColor: '#d9f7f2', legColor: '#d9f7f2', limbWidth: 0.055, hands: 'none', feet: 'none', headFill: '#d9f7f2' } }, '#d9f7f2') },
    { id: 'bayang-hangat', name: 'Bayang Hangat', spec: () => card('bayang-hangat', 'Bayang Hangat', 'silhouette', { figure: { body: 'solid', face: 'none', ink: '#f6e7cf', inkWidth: 0, bodyColor: '#f6e7cf', limbColor: '#f6e7cf', legColor: '#f6e7cf', limbWidth: 0.055, hands: 'none', feet: 'none', headFill: '#f6e7cf' } }, '#f6e7cf') },
  ] },
  { family: 'ugh', label: 'Ugh (caveman)', kind: 'card', variants: [
    { id: 'ugh', name: 'Ugh', spec: () => card('ugh', 'Ugh', 'caveman') },
    { id: 'ugh-serigala', name: 'Ugh Serigala', spec: () => card('ugh-serigala', 'Ugh Serigala', 'caveman', { coat: { kind: 'tunic', color: '#8c8c84', spots: '#3a3a36', belt: '#2a2a26', length: 0.27 } }) },
    { id: 'ugh-sanggul', name: 'Uga', spec: () => card('ugh-sanggul', 'Uga', 'caveman', { coat: { kind: 'tunic', color: '#b07a4a', spots: '#5a3a1e', belt: '#3a2414', length: 0.25 }, hair: { style: 'bun', color: '#2a1d14' }, stubble: null }) },
  ] },
  { family: 'gaya', label: 'Gaya (meme)', kind: 'card', variants: [
    { id: 'gaya', name: 'Gaya', spec: () => card('gaya', 'Gaya', 'meme') },
    { id: 'gaya-topi', name: 'Gaya Bertopi', spec: () => card('gaya-topi', 'Gaya Bertopi', 'meme', { coat: { kind: 'suit', color: '#7a5a3a', shirt: '#f3e3c3', tie: '#3a2414' }, hat: { kind: 'fedora', color: '#5a3f2a', band: '#2a1d14' } }) },
    { id: 'gaya-kupluk', name: 'Gaya Kupluk', spec: () => card('gaya-kupluk', 'Gaya Kupluk', 'meme', { coat: { kind: 'jacket', color: '#3d6db5', shirt: '#f3e3c3', tie: null }, hat: { kind: 'beanie', color: '#d9433a', band: '#a8322b' } }) },
  ] },
]

/** Every built-in character id (36). */
export const BUILTIN_CHARACTER_IDS: readonly string[] = BUILTIN_FAMILIES.flatMap(f => f.variants.map(v => v.id))

/** A built-in character by id, optionally with a new id or name (to use two of the same in one scene). */
export function builtinCharacter(id: string, over: { readonly id?: string; readonly name?: string } = {}): CharacterSpec {
  for (const f of BUILTIN_FAMILIES) for (const v of f.variants) if (v.id === id) { const s = v.spec(); return { ...s, ...(over.id ? { id: over.id } : {}), ...(over.name ? { name: over.name } : {}) } }
  throw new Error(`builtinCharacter: unknown id "${id}" (${BUILTIN_CHARACTER_IDS.join(', ')})`)
}
