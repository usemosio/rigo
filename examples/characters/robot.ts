// M6 acceptance 3 · Stylized robot with unusual proportions: box head with a screen face, antenna,
// very long arms, stubby legs, claw hands.
import { character } from '../../src/index.ts'

export const robot = character({
  id: 'bolt', name: 'Bolt',
  proportions: { height: 1.25, headRatio: 0.34, build: 0.8, legRatio: 0.3, armRatio: 0.5, headShape: 'box', headWidth: 1.25 },
  skin: '#9aa3ad',
  face: { eyes: { style: 'none' }, mouth: { style: 'none' }, nose: { style: 'none' }, brows: { style: 'none' }, cheeks: { blush: false }, ears: false },
  top: { kind: 'shell', color: '#e8833a', sleeves: 'long' },
  bottom: { kind: 'robot', color: '#59626e' },
  hands: 'claw',
  shoes: '#30353d',
  parts: [{ kind: 'screen', attach: 'face' }, { kind: 'antenna', attach: 'head.top', params: { offset: 0.5 } }],
  personality: 'nervous',
})
