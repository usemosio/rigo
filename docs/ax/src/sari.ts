// Mbok Jamu Sari: a jamu gendong seller in her fifties, short and sturdy, batik kebaya + sarong,
// hair in a bun under a headscarf, woven bakul (custom part, see bakul.ts) on her back.
import { character } from '@usemosio/rigo'

export const sari = character({
  id: 'mbokSari', name: 'Mbok Jamu Sari',
  proportions: { height: 1.47, headRatio: 0.28, build: 0.75, belly: 0.6, shoulders: 0.45, legRatio: 0.42 },
  skin: '#b5784c',
  face: {
    eyes: { size: 0.17 }, brows: { style: 'thin', color: '#3a2a22' },
    nose: { style: 'button' }, mouth: { style: 'cartoon' }, cheeks: { blush: true, color: '#d9775e' },
  },
  hair: { style: 'none' },   // her bun is under the kerudung (a 'bun' pokes through the built-in hijab)
  headwear: { kind: 'hijab', color: '#c8553d', pattern: 'dots', colors: ['#9b3a26', '#f6dfb4'] },   // kerudung over the bun
  top: { kind: 'kebaya', color: '#e8b04b', pattern: 'batik', colors: ['#9a5b1e', '#fbe9c4', '#5b3412'], sleeves: 'long' },
  bottom: { kind: 'sarong', color: '#5b3a26', pattern: 'batik', colors: ['#2f1d12', '#d9a35b', '#1a100a'] },
  shoes: '#4a3024',
  parts: [{ kind: 'bakul', attach: 'chest', params: { color: '#c99a58', cloth: '#2f7d6d' } }],
  personality: { energy: 0.7, tension: 0.2, confidence: 0.8, age: 0.5, expressiveness: 0.9 },
})
