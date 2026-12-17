// A two-character dialogue directed with the FACS expression catalog, head gestures and listening: Pak Arif tells Joni
// she broke his mug; Joni goes from curious to skeptical to forgiving. Every cue is authored (no classifier); the
// listener's nods and gaze come from listen: true and give way to authored cues.
// Render: npx rigo render examples/acting/dialog.scene.ts --size 1280x720
import { scene } from '@usemosio/rigo/scene'
import type { CharacterSpec } from '@usemosio/rigo'
import stylized from '../foundations/stylized.character.json' with { type: 'json' }
import cartoon from '../foundations/cartoon.character.json' with { type: 'json' }

const calm = { style: 'cartoon', timing: 'smooth' } as const
export default scene({
  name: 'dialog', duration: 16, fps: 30, size: [1280, 720], seed: 8,
  actors: {
    arif: {
      character: { ...(stylized as CharacterSpec), id: 'arif' }, acting: calm, listen: true,
      start: { at: [-0.55, 0], facing: 1.25 },
      speech: [
        { start: 0.6, end: 2.4, text: 'Joni, aku mau ngaku.' },
        { start: 5.6, end: 7.9, text: 'Mug kesayanganmu... pecah.' },
        { start: 11.2, end: 12.6, text: 'Beneran, nggak marah?' },
      ],
      expressions: [
        { name: 'nervous', start: 0.3, end: 4.8 },
        { name: 'pleading', start: 5.4, end: 9.6 },
        { name: 'look_down', start: 6.8 },
        { name: 'relieved', start: 10.6, end: 13.0 },
        { name: 'laugh', start: 14.3, end: 16 },
      ],
      head: [{ gesture: 'tilt', at: 11.1, amount: 0.8 }],
    },
    joni: {
      character: { ...(cartoon as CharacterSpec), id: 'joni' }, acting: calm, listen: true,
      start: { at: [0.55, 0], facing: -1.25 },
      speech: [
        { start: 2.9, end: 4.6, text: 'Ngaku apa? Penasaran nih.' },
        { start: 8.6, end: 10.6, text: 'Hmm... yang biru itu?' },
        { start: 12.9, end: 14.6, text: 'Nggak. Asal kamu traktir kopi!' },
      ],
      expressions: [
        { name: 'curious', start: 2.6, end: 5.4 },
        { name: 'surprise', start: 7.7, end: 8.5 },
        { name: 'skeptical', start: 8.5, end: 11.0 },
        { name: 'amused', start: 12.6, end: 14.0 },
        { name: 'wink', start: 14.0 },
        { name: 'laugh', start: 14.6, end: 16 },
      ],
      head: [{ gesture: 'shake', at: 12.9, amount: 0.7 }, { gesture: 'nod', at: 14.4 }],
    },
  },
  camera: [
    { at: 0, aim: [0, 1.0, 0], size: 1.55, angle: 0 },
    { at: 2.7, aim: [0, 1.0, 0], size: 1.55, angle: 0 },
    // Close-ups (the camera eases between keys; hold keys keep each framing).
    { at: 2.8, aim: 'head', actor: 'joni', size: 0.72, angle: -0.5 }, { at: 5.4, aim: 'head', actor: 'joni', size: 0.72, angle: -0.5 },
    { at: 5.5, aim: 'head', actor: 'arif', size: 0.72, angle: 0.5 }, { at: 8.4, aim: 'head', actor: 'arif', size: 0.72, angle: 0.5 },
    { at: 8.5, aim: 'head', actor: 'joni', size: 0.75, angle: -0.5 }, { at: 11.0, aim: 'head', actor: 'joni', size: 0.75, angle: -0.5 },
    { at: 11.1, aim: 'head', actor: 'arif', size: 0.75, angle: 0.5 }, { at: 12.7, aim: 'head', actor: 'arif', size: 0.75, angle: 0.5 },
    { at: 12.8, aim: 'head', actor: 'joni', size: 0.75, angle: -0.5 }, { at: 14.2, aim: 'head', actor: 'joni', size: 0.75, angle: -0.5 },
    { at: 14.3, aim: [0, 1.0, 0], size: 1.5, angle: 0 },
  ],
  stage: { background: '#f1e4cf', floor: '#d8c09a' },
})
