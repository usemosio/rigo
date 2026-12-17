// "Kopi Terakhir" — four characters in one shared world (seconds, metres; y up, floor y = 0). The counter top is the
// scene's table. Two handovers: Joni serves the last coffee to Rina; Rina gives it to Pak Darmo, who was waiting.
import { scene, type SpeechLine } from '@usemosio/rigo/scene'
import { loadCharacter } from '@usemosio/rigo'
import rina from '../characters/rina.character.json' with { type: 'json' }
import joni from '../characters/joni.character.json' with { type: 'json' }
import darmo from '../characters/darmo.character.json' with { type: 'json' }
import blok from '../characters/blok.character.json' with { type: 'json' }

export const COUNTER = { center: [0, 0.735, 0] as [number, number, number], size: [1.6, 0.046, 0.44] as [number, number, number] }
export const KOPI_AT: [number, number, number] = [0.12, 0.8055, -0.1]
export const TEH_AT: [number, number, number] = [-0.32, 0.8055, -0.1]
export const DURATION = 26

/** Every spoken line: who, when, what. The captions (HTML) and the voice track are made from this list. */
export const LINES: readonly (SpeechLine & { readonly who: 'rina' | 'joni' | 'darmo'; readonly name: string; readonly text: string; readonly end: number })[] = [
  { who: 'joni', name: 'Joni', start: 3.2, end: 4.6, text: 'Pagi! Mau kopi?' },
  { who: 'rina', name: 'Rina', start: 4.8, end: 5.8, text: 'Satu, Mas!' },
  { who: 'darmo', name: 'Pak Darmo', start: 10.1, end: 11.7, text: 'Lho, kopinya tinggal satu?' },
  { who: 'joni', name: 'Joni', start: 12.0, end: 13.2, text: 'Iya, habis, Pak.' },
  { who: 'rina', name: 'Rina', start: 14.5, end: 15.8, text: 'Buat Bapak aja.' },
  { who: 'darmo', name: 'Pak Darmo', start: 18.9, end: 20.1, text: 'Wah, makasih, Nak!' },
  { who: 'joni', name: 'Joni', start: 21.6, end: 23.0, text: 'Tenang, masih ada teh!' },
]
const say = (who: string) => LINES.filter(l => l.who === who).map(({ start, end, text }) => ({ start, end, text }))
const calm = { style: 'cartoon', timing: 'smooth' } as const

export default scene({
  name: 'kopi-terakhir', duration: DURATION, fps: 30, size: [1280, 720], seed: 21,
  table: COUNTER,
  objects: [
    { id: 'kopi', shape: { kind: 'cylinder', radius: 0.036, height: 0.095 }, at: KOPI_AT, look: 'cup', color: '#f4efe6' },
    { id: 'teh', shape: { kind: 'cylinder', radius: 0.034, height: 0.09 }, at: TEH_AT, look: 'cup', color: '#9fd4a0' },
  ],
  actors: {
    // Rina: walks in, orders, takes the coffee from Joni, then gives it to Pak Darmo.
    rina: {
      character: loadCharacter(rina).spec, acting: calm,
      start: { at: [-3.4, 1.8], facing: Math.PI / 2 },
      walks: [{ to: [0.02, 0.56], at: 0.5, face: Math.PI }],
      looks: [{ at: { actor: 'joni' }, start: 3.0, end: 7.4 }, { at: { actor: 'darmo' }, start: 10.3, end: 12.0 }, { at: { actor: 'joni' }, start: 12.0, end: 13.4 }, { at: { actor: 'darmo' }, start: 14.2, end: 21.4 }, { at: { actor: 'joni' }, start: 21.5, end: 26 }],
      actions: [
        { gesture: 'palm', hand: 'L', start: 4.7, end: 6.2, target: { actor: 'joni' } },
        { object: 'kopi', hand: 'R', from: 'joni', end: 13.8, place: [0.26, 0.8055, 0.14] },
        { object: 'kopi', hand: 'R', start: 14.0, end: 19.4, give: { actor: 'darmo' } },
      ],
      expressions: [{ name: 'happy', amount: 0.5, start: 0, end: 10.2 }, { name: 'surprise', amount: 0.7, start: 10.3, end: 11.8 }, { name: 'sad', amount: 0.4, start: 11.8, end: 14.2 }, { name: 'happy', amount: 0.8, start: 14.2, end: 21.5 }, { name: 'laugh', amount: 0.9, start: 22.8, end: 26 }],
      speech: say('rina'),
    },
    // Joni, the cashier: greets, serves the last coffee, and has the answer at the end.
    joni: {
      character: loadCharacter(joni).spec, acting: calm,
      start: { at: [0.02, -0.52], facing: 0 },
      looks: [{ at: { actor: 'rina' }, start: 1.8, end: 10.1 }, { at: { actor: 'darmo' }, start: 10.2, end: 13.4 }, { at: { actor: 'rina' }, start: 13.5, end: 21.4 }],
      actions: [
        { gesture: 'wave', hand: 'L', start: 2.9, end: 4.2, target: { actor: 'rina' } },
        { object: 'kopi', hand: 'R', start: 5.6, end: 10.6, give: { actor: 'rina' } },
        { object: 'teh', hand: 'R', start: 19.4, end: 25.4 },
      ],
      expressions: [{ name: 'happy', amount: 0.6, start: 0, end: 10.2 }, { name: 'sad', amount: 0.5, start: 11.9, end: 13.6 }, { name: 'happy', amount: 0.6, start: 13.6, end: 21.4 }, { name: 'joy', amount: 0.9, start: 21.4, end: 26 }],
      speech: say('joni'),
    },
    // Pak Darmo: waits his turn, sees the last coffee go, receives it as a gift.
    darmo: {
      character: loadCharacter(darmo).spec, acting: calm,
      start: { at: [1.55, 1.0], facing: -1.1 },
      walks: [{ to: [0.72, 0.58], at: 12.6, face: Math.PI - 0.5 }],
      looks: [{ at: { actor: 'joni' }, start: 0.5, end: 9.6 }, { at: 'kopi', start: 9.7, end: 10.4 }, { at: { actor: 'rina' }, start: 10.5, end: 21.3 }, { at: { actor: 'joni' }, start: 21.4, end: 26 }],
      actions: [
        { gesture: 'point', hand: 'L', start: 10.2, end: 11.9, target: 'kopi' },
        { object: 'kopi', hand: 'L', from: 'rina', end: 25.6, use: 'drink' },
      ],
      expressions: [{ name: 'neutral', start: 0, end: 9.8 }, { name: 'surprise', amount: 0.9, start: 9.9, end: 11.8 }, { name: 'sad', amount: 0.5, start: 11.8, end: 14.4 }, { name: 'joy', amount: 0.9, start: 14.6, end: 26 }],
      speech: say('darmo'),
    },
    // Blok, the courier, crosses the back of the shop with a parcel run, unaware of it all.
    blok: {
      character: loadCharacter(blok).spec,
      start: { at: [-4.6, -2.0], facing: Math.PI / 2 },
      walks: [{ to: [4.6, -2.0], at: 0.8 }],
      looks: [{ at: { actor: 'joni' }, start: 4.0, end: 5.4 }],
    },
  },
})
