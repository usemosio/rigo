// "Kopi Siapa?" — the performance of four characters in one shared world (seconds, metres; y up, floor y = 0).
// The counter top is the scene's table; the cup on it is the one object the characters share.
import { scene } from '@usemosio/rigo/scene'
import { loadCharacter } from '@usemosio/rigo'
import arif from '../characters/arif.character.json' with { type: 'json' }
import joni from '../characters/joni.character.json' with { type: 'json' }
import ujang from '../characters/ujang.character.json' with { type: 'json' }
import blok from '../characters/blok.character.json' with { type: 'json' }

export const COUNTER = { center: [0, 0.735, 0] as [number, number, number], size: [1.6, 0.046, 0.5] as [number, number, number] }
export const CUP_AT: [number, number, number] = [0.18, 0.8055, 0.06]

export default scene({
  name: 'kopi-siapa', duration: 20, fps: 30, size: [1280, 720], seed: 11,
  table: COUNTER,
  objects: [{ id: 'kopi', shape: { kind: 'cylinder', radius: 0.036, height: 0.095 }, at: CUP_AT, look: 'cup', color: '#f4efe6' }],
  actors: {
    // The customer: walks in, greets, takes the coffee on the counter, drinks — then learns it was not his.
    arif: {
      character: loadCharacter(arif).spec,
      start: { at: [-3.4, 1.6], facing: Math.PI / 2 },
      walks: [{ to: 'table', at: 0.6 }, { to: { actor: 'ujang', distance: 1.15 }, at: 14.3 }],   // then a step towards Ujang, facing him
      looks: [{ at: { actor: 'joni' }, start: 3.6, end: 6.4 }, { at: { actor: 'ujang' }, start: 13.0, end: 19.5 }],
      actions: [
        { gesture: 'wave', hand: 'R', start: 3.9, end: 5.2, target: { actor: 'joni' } },
        { object: 'kopi', hand: 'L', use: 'drink', start: 7.0, end: 12.6 },
        { gesture: 'palm', hand: 'R', start: 16.0, end: 18.6, target: { actor: 'ujang' } },
      ],
      expressions: [
        { name: 'happy', amount: 0.5, start: 0, end: 12.8 }, { name: 'joy', amount: 0.6, start: 9.2, end: 10.4 },
        { name: 'surprise', amount: 1, start: 12.9, end: 14.6 }, { name: 'sad', amount: 0.45, start: 14.6, end: 16.0 }, { name: 'laugh', amount: 0.8, start: 17.6, end: 20 },
      ],
      speech: [{ start: 4.0, end: 5.3, text: 'Pagi, Joni!' }, { start: 16.1, end: 17.5, text: 'Waduh, maaf, Jang!' }],
    },
    // The cashier behind the counter: greets, follows the customer with his eyes, laughs at the end.
    joni: {
      character: loadCharacter(joni).spec,
      start: { at: [0, -0.75], facing: 0 },
      looks: [{ at: { actor: 'arif' }, start: 1.6, end: 12.6 }, { at: { actor: 'ujang' }, start: 12.8, end: 15.5 }, { at: { actor: 'arif' }, start: 15.6, end: 20 }],
      actions: [{ gesture: 'wave', hand: 'R', start: 3.0, end: 4.2, target: { actor: 'arif' } }],
      expressions: [{ name: 'happy', amount: 0.6, start: 0, end: 12.8 }, { name: 'surprise', amount: 0.6, start: 12.9, end: 14.2 }, { name: 'laugh', amount: 1, start: 17.6, end: 20 }],
      speech: [{ start: 5.4, end: 6.6, text: 'Pagi, Pak Arif!' }],
    },
    // The customer who was first in line: waits, notices, protests, points.
    ujang: {
      character: loadCharacter(ujang).spec,
      start: { at: [1.9, 1.05], facing: -1.2 },
      looks: [{ at: { actor: 'joni' }, start: 0.5, end: 6.5 }, { at: 'kopi', start: 6.6, end: 9.4 }, { at: { actor: 'arif' }, start: 9.5, end: 20 }],
      actions: [{ gesture: 'point', hand: 'R', start: 11.2, end: 13.4, target: { actor: 'arif' } }],
      expressions: [{ name: 'neutral', start: 0, end: 7 }, { name: 'surprise', amount: 0.9, start: 7.2, end: 9.6 }, { name: 'angry', amount: 0.8, start: 9.6, end: 15.8 }, { name: 'laugh', amount: 0.8, start: 17.8, end: 20 }],
      speech: [{ start: 11.3, end: 13.0, text: 'Pak, itu kopi pesanan saya!' }],
    },
    // A courier crossing the shop at the back, unaware of all of it.
    blok: {
      character: loadCharacter(blok).spec,
      start: { at: [-4.6, -2.1], facing: Math.PI / 2 },
      walks: [{ to: [4.6, -2.1], at: 1.0 }],
      looks: [{ at: { actor: 'arif' }, start: 5.0, end: 6.4 }],
    },
  },
})
