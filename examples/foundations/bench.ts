// The V5.3 foundation benchmark: one script for every foundation, the same stage, light and camera.
// Idle → Walk → Stop → Look at camera → Wave → React → Speak → (object, where supported) → Turn → Walk away.
import { scene, type Scene } from '@usemosio/rigo/scene'
import { capabilities, type CharacterSpec } from '@usemosio/rigo'

export const DURATION = 16

export function benchmark(character: CharacterSpec, size: readonly [number, number] = [640, 640]): Scene {
  const objects = capabilities(character).objectInteraction !== 'unsupported'
  return scene({
    name: `foundation-${character.foundation ?? character.id}`,
    duration: DURATION,
    size: [size[0], size[1]],
    seed: 7,
    character,
    start: { at: [-1.5, 0.5], facing: Math.PI / 2 },
    table: { center: [0.153, 0.735, 1.904], size: [0.89, 0.046, 0.318] },
    // The cup is part of the set for everyone; only characters that can handle objects pick it up.
    objects: [{ id: 'cup', shape: { kind: 'cylinder', radius: 0.036, height: 0.095 }, at: [0.3, 0.8055, 1.86], look: 'cup' }],
    walks: [{ to: 'table', at: 1.0 }, { to: [2.0, 0.7], at: 12.4 }],
    actions: [
      { gesture: 'wave', hand: 'R', start: 3.9, end: 5.5 },
      ...(objects ? [{ object: 'cup', hand: 'L' as const, use: 'show' as const, start: 8.1, end: 12.1 }] : []),
    ],
    looks: [{ at: 'camera', start: 3.6, end: 8.0 }],
    expressions: [
      { name: 'happy', amount: 0.45, start: 0, end: DURATION },
      { name: 'surprise', amount: 0.85, start: 5.6, end: 6.4 },
      { name: 'joy', amount: 0.7, start: 6.5, end: 8.0 },
    ],
    speech: [{ start: 6.5, end: 7.9, text: 'Halo, apa kabar?' }],
    camera: [{ at: 0, aim: [0.1, 0.92, 1.35], size: 2.1, angle: 0.3 }],
  })
}

/** Front, three-quarter, side and rear views of the character standing still (one view per second). */
export const VIEW_ANGLES = [['front', 0], ['three-quarter', Math.PI / 4], ['side', Math.PI / 2], ['rear', Math.PI]] as const
export function views(character: CharacterSpec, size: readonly [number, number] = [480, 640]): Scene {
  return scene({
    name: `views-${character.foundation ?? character.id}`, duration: VIEW_ANGLES.length, size: [size[0], size[1]], seed: 7, character,
    start: { at: [0, 0.8], facing: 0 },
    camera: VIEW_ANGLES.map(([, angle], i) => ({ at: i, aim: 'body' as const, size: 2.1, angle })),
  })
}
