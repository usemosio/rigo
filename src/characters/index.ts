// Character system: versioned JSON definitions, schema metadata, validation, foundations, seeded generation and
// capability discovery. Pure data (no DOM, no Three.js); exported from @usemosio/rigo.
export { CHARACTER_SCHEMA_ID, CHARACTER_PARAMS, CHARACTER_RULES, FOUNDATION_NAMES, characterSchema, validateCharacter, saveCharacter, loadCharacter, paramAt, type CharacterParam, type CharacterRule, type CharacterDiagnostic, type CharacterValidation, type FoundationName, type ParamGroup, type ParamType } from './schema.ts'
export { FOUNDATIONS, GENERATOR, generateCharacter, fromFoundation, type Foundation, type GenerateOptions, type Generated } from './foundations.ts'
export { STICKTOON_PRESETS, STICK_STYLES, type StickStyleName, STICKTOON_EXPRESSIONS, STICKTOON_EXPRESSION_NAMES, sticktoonCharacter, type SticktoonCostume, type SticktoonPreset, type SticktoonPresetName } from './sticktoon.ts'
export { BUILTIN_FAMILIES, BUILTIN_CHARACTER_IDS, builtinCharacter, type BuiltinFamily } from './builtin.ts'
export { capabilities, withSceneDefaults, SCENE_ACTIONS, type Capabilities, type SceneActionName, type SupportLevel } from './capabilities.ts'
export {mascot,type MascotSpec} from './mascot.ts'
