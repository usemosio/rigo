// Twelve original characters, three per foundation, made with the public customization API only (fromFoundation +
// fields). They differ in silhouette, age, proportions and personality, not only in colour. Use them as starting
// points: every field can be changed, and saveCharacter(spec) writes the JSON.
import { fromFoundation, type CharacterSpec } from '@usemosio/rigo'

export const GALLERY: Readonly<Record<'stylized' | 'cartoon' | 'stickman' | 'blocky', readonly CharacterSpec[]>> = {
  stylized: [
    fromFoundation('stylized', { id: 'bu-ratna', personality: 'elderly', skin: '#d08b5b', proportions: { height: 1.46, headRatio: 0.29, build: 0.55, belly: 0.3, shoulders: 0.5 }, hair: { style: 'bun', color: '#b8b2aa' }, accessories: [{ kind: 'glasses', shape: 'round', color: '#42251d' }], top: { kind: 'kebaya', color: '#8a5a2b', pattern: 'batik', colors: ['#e9c27a', '#8a5a2b'], buttons: 0 }, bottom: { kind: 'long-skirt', color: '#2a201c' }, shoes: '#1c1410' }),
    fromFoundation('stylized', { id: 'dimas', personality: 'energetic', skin: '#e6995c', proportions: { height: 1.42, headRatio: 0.32, build: 0.25, belly: 0, shoulders: 0.4, legRatio: 0.42 }, hair: { style: 'spiky', color: '#1c1410' }, top: { kind: 'tshirt', color: '#f2b33d', pattern: 'stripes', colors: ['#2b3f73', '#f2b33d'], buttons: 0 }, bottom: { kind: 'shorts', color: '#2b3d55' }, shoes: '#f0f0f0', face: { eyes: { size: 0.24 } } }),
    fromFoundation('stylized', { id: 'laras', personality: 'confident', skin: '#f2c29b', proportions: { height: 1.6, headRatio: 0.25, build: 0.3, belly: 0.05, shoulders: 0.55, legRatio: 0.5 }, hair: { style: 'long', color: '#4a3020' }, top: { kind: 'coat', color: '#2b3f73', buttons: 0 }, bottom: { kind: 'pants', color: '#3a3d46' }, shoes: '#2a201c', face: { brows: { style: 'thin' }, nose: { style: 'button' } } }),
  ],
  cartoon: [
    fromFoundation('cartoon', { id: 'pak-kumis', personality: 'confident', skin: '#b87a50', proportions: { height: 1.5, headRatio: 0.28, build: 0.75, belly: 0.3, shoulders: 0.85 }, hair: { style: 'short', color: '#1c1410' }, facialHair: { moustache: '#1c1410' }, headwear: { kind: 'cap', color: '#c4613d' }, top: { kind: 'shirt', color: '#3f6e3a', pattern: 'plaid', colors: ['#d9b46a', '#3f6e3a'] }, bottom: { kind: 'pants', color: '#5a4632' } }),
    fromFoundation('cartoon', { id: 'nadia', personality: 'playful', skin: '#f2c29b', proportions: { height: 1.52, headRatio: 0.3, build: 0.3, belly: 0.05, shoulders: 0.45 }, headwear: { kind: 'hijab', color: '#1e6f6f' }, top: { kind: 'tunic', color: '#f3e6c8', pattern: 'floral', colors: ['#f08a6c', '#f3e6c8'] }, bottom: { kind: 'long-skirt', color: '#1e6f6f' } }),
    fromFoundation('cartoon', { id: 'oki', personality: 'lazy', skin: '#6b4127', proportions: { height: 1.6, headRatio: 0.26, build: 0.2, belly: 0, shoulders: 0.4, legRatio: 0.52 }, hair: { style: 'bob', color: '#2f8f83' }, top: { kind: 'tshirt', color: '#d9677f' }, bottom: { kind: 'shorts', color: '#d8c8a8' }, shoes: '#f0f0f0' }),
  ],
  stickman: [
    fromFoundation('stickman', { id: 'garis', personality: 'neutral' }),
    fromFoundation('stickman', { id: 'profesor', personality: 'elderly', look: { shading: 'flat', stroke: { color: '#1d2a4d', width: 0.016 } }, outline: { color: '#1d2a4d', width: 0.012 }, headwear: { kind: 'beret', color: '#c9446f', side: 'left' }, accessories: [{ kind: 'glasses', shape: 'round', color: '#1d2a4d' }], proportions: { height: 1.45, headRatio: 0.33 } }),
    // The bean-head variation: a bean head and body with soft arms and mitten hands, on the stickman's line legs
    // (existing shapes and limb styles of the schema).
    fromFoundation('stickman', { id: 'kacang', personality: 'playful', skin: '#f6d3b3', hands: 'mitten', limbs: { arms: 'tube', legs: 'stroke' }, proportions: { height: 1.4, headRatio: 0.34, headShape: 'bean', torsoShape: 'bean' }, top: { kind: 'shirt', color: '#f2b33d', sleeves: 'none' }, bottom: { kind: 'pants', color: '#2b3d55' }, face: { eyes: { style: 'cartoon', size: 0.22, spacing: 0.4 }, brows: { style: 'thick' }, mouth: { style: 'cartoon' }, cheeks: { blush: true } } }),
  ],
  blocky: [
    fromFoundation('blocky', { id: 'tukang', personality: 'energetic', skin: '#d08b5b', proportions: { height: 1.7, headRatio: 0.21, build: 0.8, shoulders: 0.9, headWidth: 1.05 }, hair: { style: 'short', color: '#2b1d16' }, headwear: { kind: 'cap', color: '#f2b33d' }, top: { kind: 'tshirt', color: '#c4613d', sleeves: 'short' }, bottom: { kind: 'pants', color: '#3f5f8c' }, shoes: '#3a2a20' }),
    fromFoundation('blocky', { id: 'kotak-mira', personality: 'playful', skin: '#f2c29b', proportions: { height: 1.5, headRatio: 0.25, build: 0.45, headWidth: 1.12 }, hair: { style: 'bob', color: '#8c3b22' }, top: { kind: 'tunic', color: '#9bb59a', pattern: 'dots', colors: ['#4a6b52', '#9bb59a'] }, bottom: { kind: 'skirt', color: '#4a6b52' }, shoes: '#7a2d2d' }),
    fromFoundation('blocky', { id: 'mbah-blok', personality: 'elderly', skin: '#8d5a3b', proportions: { height: 1.5, headRatio: 0.23, build: 0.6, belly: 0.3, headWidth: 1.1 }, hair: { style: 'short', color: '#d9d4cc' }, top: { kind: 'coat', color: '#6c4c8f' }, bottom: { kind: 'pants', color: '#2f2f38' }, shoes: '#2a201c' }),
  ],
}
