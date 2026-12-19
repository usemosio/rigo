// Visual-regression scenes for the foundations (outline, construction and motion quality).
// motion(): idle → walk out → walk back → wave → reach (point) → talk with expressions, fixed three-quarter camera.
// turnaround(): the camera circles a standing character once (360°).
// lineup(): the four body types of one foundation side by side.
// Every scene is deterministic; `fps` only changes sampling, so frames at the same time match across 24/30/60.
import { scene, type Scene } from '@usemosio/rigo/scene'
import { fromFoundation, type CharacterSpec } from '@usemosio/rigo'

export type Foundation = 'stylized' | 'cartoon' | 'stickman' | 'blocky' | 'flat2d'
export type Body = 'regular' | 'short' | 'tall' | 'broad' | 'narrow'
const BODY: Record<Body, Record<string, number>> = {
  regular: {},
  short: { height: 1.3, headRatio: 0.31 },
  tall: { height: 1.85, headRatio: 0.21, legRatio: 0.52 },
  broad: { build: 0.95, shoulders: 1, belly: 0.25 },
  narrow: { build: 0.1, shoulders: 0.25, belly: 0 },
}
const LOOK: Record<Foundation, Record<string, unknown>> = {
  stylized: { hair: { style: 'short', color: '#3a2a20' }, top: { kind: 'tshirt', color: '#2f7d6b' }, bottom: { kind: 'pants', color: '#2b3d55' } },
  cartoon: { hair: { style: 'bob', color: '#2b1d16' }, top: { kind: 'shirt', color: '#d9677f' }, bottom: { kind: 'pants', color: '#3f5f8c' } },
  stickman: {},
  blocky: { hair: { style: 'short', color: '#2b1d16' }, top: { kind: 'shirt', color: '#c4613d' }, bottom: { kind: 'pants', color: '#3f5f8c' } },
  flat2d: { skin: '#f2c29b', hair: { style: 'short', color: '#2b1d16' }, top: { kind: 'shirt', color: '#e8a33a' }, bottom: { kind: 'pants', color: '#3f5f8c' }, shoes: '#3a2a22' },
}
export function character(f: Foundation, body: Body = 'regular'): CharacterSpec {
  const base = LOOK[f] as Record<string, unknown>
  return fromFoundation(f, { id: `vq-${f}-${body}`, ...base, ...(Object.keys(BODY[body]).length ? { proportions: BODY[body] } : {}) } as never)
}
const stage = { background: '#efe6d6', floor: '#d9c8ad' }

export const MOTION_DURATION = 13
export function motion(f: Foundation, fps = 30, body: Body = 'regular', size: readonly [number, number] = [720, 720]): Scene {
  return scene({
    name: `vq-motion-${f}-${body}-${fps}`, duration: MOTION_DURATION, fps, size: [size[0], size[1]], seed: 11,
    character: character(f, body),
    start: { at: [-0.9, 0], facing: 0.5 },
    walks: [{ to: [0.9, 0.3], at: 1.5 }, { to: [0, 0.2], at: 4.2, face: 0.35 }],
    actions: [
      { gesture: 'wave', hand: 'R', start: 6.6, end: 8.2 },
      { gesture: 'point', hand: 'L', start: 8.6, end: 10.0, target: [1.6, 1.25, 1.1] },
    ],
    looks: [{ at: 'camera', start: 6.3, end: 8.4 }, { at: [1.6, 1.25, 1.1], start: 8.6, end: 10.0 }, { at: 'camera', start: 10.2, end: 13 }],
    expressions: [{ name: 'happy', amount: 0.4, start: 0, end: 13 }, { name: 'surprise', amount: 0.8, start: 10.3, end: 11.0 }, { name: 'joy', amount: 0.7, start: 11.1, end: 12.8 }],
    speech: [{ start: 11.1, end: 12.7, text: 'Halo, apa kabar semua?' }],
    camera: [{ at: 0, aim: [0, 0.85, 0.1], size: 2.3, angle: 0.35 }],
    stage,
  })
}

export function turnaround(f: Foundation, body: Body = 'regular', fps = 30, size: readonly [number, number] = [560, 720]): Scene {
  const keys = Array.from({ length: 9 }, (_, i) => ({ at: i * 0.5, aim: 'body' as const, size: 2.0, angle: (i / 8) * Math.PI * 2 }))
  return scene({ name: `vq-turn-${f}-${body}`, duration: 4, fps, size: [size[0], size[1]], seed: 11, character: character(f, body), start: { at: [0, 0], facing: 0 }, camera: keys, stage })
}

export function lineup(f: Foundation, facing = -0.5, size: readonly [number, number] = [1600, 640]): Scene {
  const bodies: Body[] = ['short', 'regular', 'tall', 'broad', 'narrow']
  return scene({
    name: `vq-lineup-${f}-${facing.toFixed(2)}`, duration: 1, fps: 30, size: [size[0], size[1]], seed: 11,
    actors: Object.fromEntries(bodies.map((b, i) => [b, { character: character(f, b), start: { at: [-2.4 + i * 1.2, 0] as [number, number], facing }, blinks: false as const }])),
    camera: [{ at: 0, aim: [0, 0.95, 0], size: 2.3 }], stage,
  })
}

/** Walk forward, turn left and walk on (the case that read robotic), with a walk style. */
export function walkTurn(f: Foundation, walkStyle: 'default' | 'none' | 'natural' | 'cartoon' | 'proud' | 'tired' = 'default', fps = 30, size: readonly [number, number] = [640, 540]): Scene {
  return scene({
    name: `vq-walkturn-${f}-${walkStyle}`, duration: 7, fps, size: [size[0], size[1]], seed: 11, character: character(f),
    start: { at: [-1.2, -0.6], facing: Math.PI / 2 },
    walks: [{ to: [0.2, -0.6], at: 0.5 }, { to: [0.2, 1.2], at: 2.4 }],
    ...(walkStyle === 'default' ? {} : { walkStyle }),
    camera: [{ at: 0, aim: [-0.3, 0.8, 0.2], size: 2.6, angle: 0.5 }], stage,
  } as never)
}
