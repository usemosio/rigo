// Pak Arif narrates a short fact, the same performance with and without the cartoon acting layer.
import { scene, type SceneSpec } from '@usemosio/rigo/scene'
import type { CharacterSpec } from '@usemosio/rigo'
import arif from '../scenes/pak-arif.character.json' with { type: 'json' }

export const LINES = [
  { start: 0.4, end: 2.4, text: 'Tahukah kamu? Otak kita paling kreatif,' },
  { start: 2.5, end: 4.2, text: 'justru saat mau tidur!' },
  { start: 4.6, end: 6.3, text: 'Pertama, kamu rileks...' },
  { start: 6.5, end: 8.4, text: 'lalu pikiranmu mulai melayang.' },
  { start: 8.7, end: 10.0, text: 'Tiba-tiba, ide muncul!' },
  { start: 10.2, end: 12.0, text: 'Jadi, taruh catatan di samping bantal!' },
]

export const narasi = (acting?: SceneSpec['acting']) => scene({
  name: acting ? 'narasi-cartoon' : 'narasi-plain', duration: 12.6, fps: 30, size: [720, 1280], seed: 5,
  character: arif as CharacterSpec,
  start: { at: [0, 0.6] },
  speech: LINES,
  expressions: [{ name: 'happy', amount: 0.45, start: 0, end: 12.6 }, { name: 'surprise', amount: 0.7, start: 8.6, end: 9.6 }, { name: 'joy', amount: 0.6, start: 10.2, end: 12.4 }],
  camera: [{ at: 0, aim: 'chest', size: 1.25, angle: 0.25 }, { at: 6, aim: 'chest', size: 1.05, angle: 0.15 }, { at: 12.6, aim: 'chest', size: 1.15, angle: 0.3 }],
  stage: { background: '#2f3b36', floor: '#6b5440' },
  ...(acting ? { acting } : {}),
})
