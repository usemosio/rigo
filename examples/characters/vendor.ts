// M6 acceptance 2 · Cartoon street-food vendor (3D figure, big head, apron, bandana, moustache).
import { character } from '../../src/index.ts'

export const vendor = character({
  id: 'pakBudi', name: 'Pak Budi',
  proportions: { height: 1.55, headRatio: 0.36, build: 0.7, belly: 0.65, legRatio: 0.42, headWidth: 1.1 },
  skin: '#b87a4b',
  face: { eyes: { style: 'dot', size: 0.2, spacing: 0.3 }, brows: { style: 'thick', color: '#1d1410' }, nose: { style: 'long' } },
  facialHair: { moustache: '#1d1410' },
  headwear: { kind: 'bandana', color: '#c0392b', pattern: 'dots', colors: ['#922b21', '#fdebd0'] },
  top: { kind: 'tshirt', color: '#f1f1e6', pattern: 'stripes', colors: ['#2e86c1', '#f8f9f9'] },
  bottom: { kind: 'pants', color: '#2c3e50' },
  accessories: [{ kind: 'apron', color: '#f5e6c8' }],
  personality: 'playful',
})
