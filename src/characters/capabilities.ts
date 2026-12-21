// What a character can do, derived from its definition (never from its name). Agents and UIs read this before
// directing; scene() uses the same table to refuse actions a character cannot perform.
import { character, type CharacterSpec } from '../author/character.ts'
import { rigFromRecipe } from '../core/recipe.ts'
import { EXPRESSIONS } from '../core/face.ts'
import { CHARACTER_PARAMS, type ParamGroup } from './schema.ts'

/** Semantic actions of scenes. */
export const SCENE_ACTIONS = ['idle', 'walk', 'turn', 'look', 'wave', 'point', 'palm', 'fist', 'react', 'speak', 'pickUp', 'show', 'drink', 'place'] as const
export type SceneActionName = (typeof SCENE_ACTIONS)[number]
/** full: the complete behaviour; simplified: documented simpler behaviour; unsupported: refused with a diagnostic. */
export type SupportLevel = 'full' | 'simplified' | 'unsupported'

export type Capabilities = {
  readonly foundation?: string
  /** Which motion system drives it: 'handling' (articulated hands, V5.1 upper body) or 'basic' (semantic verbs). */
  readonly motionPath: 'handling' | 'basic'
  /** Supported values of walks[].pace in scene authoring. */
  readonly walkPaces: readonly ('walk' | 'run' | 'sprint' | 'cartoon-sprint')[]
  readonly hands: { readonly kind: string; readonly articulated: boolean; readonly grip: boolean }
  readonly actions: Readonly<Record<SceneActionName, { readonly support: SupportLevel; readonly note?: string }>>
  readonly objectInteraction: SupportLevel
  readonly expressions: readonly string[]
  readonly lipSync: boolean
  /** World attachment points (sockets) of the rig, e.g. hand.L, head.top. */
  readonly attachments: readonly string[]
  readonly customization: Readonly<Record<ParamGroup, readonly string[]>>
}

/** The defaults scene() applies: a missing `hands` means 'articulated' (the V5.2 scene contract). */
export const withSceneDefaults = (c: CharacterSpec): CharacterSpec => ({ ...c, hands: c.hands ?? 'articulated' })

/** Describe what a character supports in a scene (scene() defaults applied). */
export function capabilities(input: CharacterSpec): Capabilities {
  const spec = withSceneDefaults(input)
  const recipe = character(spec)
  const rig = rigFromRecipe(recipe)
  const handKind = spec.hands ?? 'cartoon'
  const articulated = handKind === 'articulated'
  const has = (c: string) => rig.capabilities.includes(c) || recipe.capabilities?.includes?.(c)
  const arms = has('arm.left') && has('arm.right') && spec.limbs?.arms !== 'none'
  const walks = has('locomotion.biped')
  const mouth = spec.face?.mouth?.style !== 'none' && spec.proportions?.headShape !== 'none'
  const full = (note?: string) => ({ support: 'full' as const, ...(note ? { note } : {}) })
  const simple = (note: string) => ({ support: 'simplified' as const, note })
  const no = (note: string) => ({ support: 'unsupported' as const, note })
  const handling = articulated
  const actions: Record<SceneActionName, { support: SupportLevel; note?: string }> = {
    idle: full(),
    walk: walks ? full(handling ? undefined : 'procedural walk of the shot system (no adopted locomotion yet)') : no('no legs to walk with'),
    turn: walks ? full() : no('no legs to turn with'),
    look: full(),
    wave: arms ? full() : no('no arms'),
    point: arms ? full() : no('no arms'),
    palm: arms ? (handling ? full() : simple('open-hand presenting gesture (present)')) : no('no arms'),
    fist: arms ? (handling ? full() : no('a fist needs articulated hands (hands: "articulated")')) : no('no arms'),
    react: full(),
    speak: mouth ? full() : simple('body rhythm only: no mouth to lip-sync'),
    pickUp: handling ? full() : arms ? simple('the object attaches to the hand socket (no finger grasp); no handovers') : no('no arms to hold an object'),
    show: handling ? full() : arms ? simple('the object attaches to the hand socket (no finger grasp); no handovers') : no('no arms to hold an object'),
    drink: handling ? full() : arms ? simple('the object attaches to the hand socket (no finger grasp); no handovers') : no('no arms to hold an object'),
    place: handling ? full() : arms ? simple('the object attaches to the hand socket (no finger grasp); no handovers') : no('no arms to hold an object'),
  }
  const customization = {} as Record<ParamGroup, string[]>
  for (const p of CHARACTER_PARAMS) (customization[p.group] ??= []).push(p.path)
  return {
    foundation: spec.foundation, motionPath: handling ? 'handling' : 'basic',
    walkPaces: !walks ? [] : handling ? ['walk', 'run', 'sprint', 'cartoon-sprint'] : ['walk', 'run'],
    hands: { kind: handKind, articulated, grip: handling },
    actions, objectInteraction: handling ? 'full' : arms ? 'simplified' : 'unsupported',
    expressions: Object.keys(EXPRESSIONS), lipSync: mouth,
    attachments: Object.keys(rig.sockets ?? {}).sort(),
    customization,
  }
}
