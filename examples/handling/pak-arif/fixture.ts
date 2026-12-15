// Pak Arif · three objects: scene data (character, table, objects, choreography). No engine logic here.
import { character, type CharacterSpec, type HandleAction, type HandledObject, type Support } from '@usemosio/rigo'

export const FPS = 24, FRAMES = 384, SIZE: [number, number] = [1200, 900]

const spec = {
  id: 'arif', skin: '#e6995c', hair: { style: 'short', color: '#c7bab0' },
  face: { eyes: { size: 0.209, height: 0.107, spacing: 0.365 }, brows: { color: '#583528' }, mouth: { drop: 0.49 } },
  headwear: { kind: 'beret', color: '#184e49' }, accessories: [{ kind: 'glasses', shape: 'round', color: '#42251d', size: 1.45 }], outline: false,
  proportions: { height: 1.5, headRatio: 0.30, shoulders: 0.745, belly: 0.42, build: 0.44, legRatio: 0.45 },
  top: { kind: 'shirt', sleeves: 'long', color: '#b83926', pattern: 'plaid', colors: ['#cc4528', '#772721', '#f8b355'], collar: '#882d21', buttons: 5 },
  bottom: { kind: 'pants', color: '#283f53' }, shoes: '#472d26',
  hands: 'articulated',
  // The head rests low on the collar (3.2 cm below the default head centre for these proportions).
  rig: { headCenter: 0.1225 },
} satisfies CharacterSpec

export const arif = character(spec)
/** The same character with the default renderer's arms and hands (for before/after comparisons). */
export const arifDefault = character({ ...spec, hands: 'cartoon' })

/** Table top (slab) and the three objects resting on it. World metres, +Y up, the actor walks along +Z. */
export const TABLE_TOP = 0.758
export const table: Support = { id: 'table', center: [0.153, TABLE_TOP - 0.023, 1.904], size: [0.89, 0.046, 0.318] }
const onTable = (x: number, z: number, half: number, yaw = 0): HandledObject['rest'] => ({ p: [x, TABLE_TOP + half, z], q: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] })
export const objects: HandledObject[] = [
  { id: 'botol', shape: { kind: 'cylinder', radius: 0.026, height: 0.126 }, rest: onTable(0.376, 1.877, 0.063) },
  { id: 'jeruk', shape: { kind: 'sphere', radius: 0.054 }, rest: onTable(0.162, 1.825, 0.054) },
  { id: 'kotak', shape: { kind: 'box', size: [0.084, 0.12, 0.074] }, rest: onTable(-0.052, 1.934, 0.06, -0.88) },
]

/** Choreography: one take–show–return per object, timed to the dialogue (seconds × fps). */
const at = (s: number) => s * FPS
export const actions: HandleAction[] = [
  { object: 'botol', hand: 'L', start: at(1.85), end: at(6.35), present: { pitch: -0.37, yaw: -0.39, roll: -0.16, offset: [-0.008, 0.014, 0] } },
  { object: 'jeruk', hand: 'L', start: at(6.35), end: at(10.85), present: { pitch: -0.37, yaw: 0.46, roll: 0.22, offset: [0.016, -0.019, 0] } },
  { object: 'kotak', hand: 'L', start: at(10.85), end: at(15.35), present: { pitch: -0.37, yaw: 0.7, roll: -0.13, offset: [0.04, -0.031, 0] } },
]
