// Pak Arif · three objects: scene data (scene.json) turned into Rigo values. No engine logic here.
import { character, type CharacterSpec, type HandleAction, type HandledObject, type Support } from '@usemosio/rigo'
import scene from './scene.json' with { type: 'json' }

export const FPS = scene.fps, FRAMES = scene.frames, SIZE = scene.size as [number, number]
export const spec = scene.character as unknown as CharacterSpec
export const arif = character(spec)
/** The same character with the default renderer's arms and hands (for before/after comparisons). */
export const arifDefault = character({ ...spec, hands: 'cartoon' })
export const table = scene.table as unknown as Support
export const objects = scene.objects as unknown as HandledObject[]
export const actions = scene.actions as unknown as HandleAction[]
