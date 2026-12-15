// M6 acceptance 1 · Indonesian grandmother wearing a hijab (public authoring API only).
import { character } from '../../src/index.ts'

export const nenek = character({
  id: 'nenek', name: 'Nenek Sri',
  proportions: { height: 1.48, headRatio: 0.3, build: 0.55, belly: 0.55, legRatio: 0.44 },
  skin: '#c98e62',
  face: { eyes: { size: 0.17, height: 0.02 }, brows: { style: 'thin', color: '#7b6a60' }, cheeks: { color: '#e07b63' } },
  headwear: { kind: 'hijab', color: '#7c4f8a', pattern: 'dots', colors: ['#5d3a69', '#e8d5ec'] },
  top: { kind: 'kebaya', color: '#e9c46a', pattern: 'floral', colors: ['#b5651d', '#fff4dc'] },
  bottom: { kind: 'long-skirt', color: '#6b3e26', pattern: 'batik', colors: ['#3a2216', '#e2b77a', '#1e120c'] },
  shoes: '#4a2f22',
  accessories: [{ kind: 'glasses', shape: 'round', color: '#3b2a24' }],
  personality: 'elderly',
})
