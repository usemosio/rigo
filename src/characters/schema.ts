// Character definition schema (rigo.character/1): one table of customizable parameters. It drives validation,
// the generator's ranges, machine-readable discovery (for agents and future UIs) and the generated reference
// docs (tools/character-schema.ts). The TypeScript type is CharacterSpec in author/character.ts; this table
// describes the same fields as data. Plain JSON only: no functions, runtime objects or renderer resources.
import { EXPRESSIONS } from '../core/face.ts'
import { PERSONALITIES } from '../core/personality.ts'
import type { CharacterSpec } from '../author/character.ts'

export const CHARACTER_SCHEMA_ID = 'rigo.character/1' as const
export type ParamGroup = 'identity' | 'body' | 'appearance' | 'face' | 'clothing' | 'style' | 'motion'
export type ParamType = 'number' | 'integer' | 'enum' | 'color' | 'boolean' | 'string' | 'colors'

export type CharacterParam = {
  /** Dotted path in the character JSON, e.g. "proportions.height". */
  readonly path: string
  readonly label: string
  readonly group: ParamGroup
  readonly type: ParamType
  readonly default?: unknown
  readonly options?: readonly (string | number | boolean | null)[]
  readonly min?: number
  readonly max?: number
  /** Range that reads well and is proven by tests; outside it the value works but is flagged. */
  readonly recommended?: readonly [number, number]
  readonly description: string
  /** Allows null as "none" (e.g. shoes: null for bare feet). */
  readonly nullable?: boolean
}

const PATTERNS = ['plain', 'plaid', 'check', 'stripes', 'dots', 'batik', 'floral', 'knit'] as const
const LIMBS = ['tube', 'stroke', 'segments', 'none'] as const
export const FOUNDATION_NAMES = ['stylized', 'cartoon', 'stickman', 'blocky', 'flat2d', 'sticktoon'] as const
export type FoundationName = (typeof FOUNDATION_NAMES)[number]

export const CHARACTER_PARAMS: readonly CharacterParam[] = [
  // identity
  { path: 'schema', label: 'Schema', group: 'identity', type: 'enum', options: [CHARACTER_SCHEMA_ID], default: CHARACTER_SCHEMA_ID, description: 'Format of this definition. Older definitions without it are read as rigo.character/1.' },
  { path: 'id', label: 'Id', group: 'identity', type: 'string', description: 'Stable identifier (letters, digits, . _ -; starts with a letter). Seeds blinking and gait variation.' },
  { path: 'name', label: 'Name', group: 'identity', type: 'string', description: 'Display name.' },
  { path: 'foundation', label: 'Foundation', group: 'identity', type: 'enum', options: FOUNDATION_NAMES, description: 'Style foundation the character was made from (informational; see capabilities()).' },
  // body
  { path: 'proportions.height', label: 'Height', group: 'body', type: 'number', min: 0.6, max: 2.4, recommended: [1.25, 1.9], default: 1.6, description: 'Metres, top of the head without hats.' },
  { path: 'proportions.headRatio', label: 'Head size', group: 'body', type: 'number', min: 0.1, max: 0.55, recommended: [0.18, 0.42], default: 0.24, description: 'Head height / total height (0.13 realistic … 0.5 chibi).' },
  { path: 'proportions.build', label: 'Build', group: 'body', type: 'number', min: 0, max: 1, default: 0.44, description: '0 slim … 1 heavy.' },
  { path: 'proportions.belly', label: 'Belly', group: 'body', type: 'number', min: 0, max: 1, recommended: [0, 0.8], default: 0.42, description: '0 flat … 1 round.' },
  { path: 'proportions.shoulders', label: 'Shoulders', group: 'body', type: 'number', min: 0, max: 1, default: 0.5, description: '0 narrow … 1 broad.' },
  { path: 'proportions.legRatio', label: 'Leg length', group: 'body', type: 'number', min: 0.25, max: 0.65, recommended: [0.3, 0.55], default: 0.5, description: 'Share of the body below the head used by the legs.' },
  { path: 'proportions.armRatio', label: 'Arm length', group: 'body', type: 'number', min: 0.18, max: 0.55, recommended: [0.24, 0.4], description: 'Arm length / height (default derived from the body).' },
  { path: 'proportions.headShape', label: 'Head shape', group: 'body', type: 'enum', options: ['sphere', 'box', 'bean', 'none'], default: 'sphere', description: 'Head primitive.' },
  { path: 'proportions.headWidth', label: 'Head width', group: 'body', type: 'number', min: 0.7, max: 1.6, default: 1.04, description: 'Horizontal head scale (1 = round).' },
  { path: 'proportions.torsoShape', label: 'Torso shape', group: 'body', type: 'enum', options: ['pear', 'barrel', 'column', 'box', 'bean', 'stroke', 'none'], description: 'Torso silhouette (default from belly and top).' },
  { path: 'proportions.headDrop', label: 'Neck', group: 'body', type: 'number', min: 0, max: 0.35, default: 0, description: 'How far the head sits into the collar, in head radii.' },
  // appearance
  { path: 'skin', label: 'Skin', group: 'appearance', type: 'color', default: '#e0a36f', description: 'Skin colour.' },
  { path: 'hair.style', label: 'Hair', group: 'appearance', type: 'enum', options: ['none', 'short', 'bun', 'bob', 'spiky', 'long'], description: 'Hair style (hidden under a hijab).' },
  { path: 'hair.color', label: 'Hair colour', group: 'appearance', type: 'color', default: '#2b1d16', description: 'Hair colour (also the default brow colour).' },
  { path: 'facialHair.moustache', label: 'Moustache', group: 'appearance', type: 'color', description: 'Moustache colour (absent = none).' },
  { path: 'facialHair.beard', label: 'Beard', group: 'appearance', type: 'color', description: 'Beard colour (absent = none).' },
  { path: 'headwear.kind', label: 'Headwear', group: 'appearance', type: 'enum', options: ['hijab', 'cap', 'beret', 'kopiah', 'helmet', 'bandana'], description: 'Hat or head covering.' },
  { path: 'headwear.color', label: 'Headwear colour', group: 'appearance', type: 'color', description: 'Headwear colour.' },
  { path: 'headwear.side', label: 'Beret tilt', group: 'appearance', type: 'enum', options: ['left', 'right'], description: 'Beret only: the side it tilts to.' },
  { path: 'headwear.drape', label: 'Hijab drape', group: 'appearance', type: 'enum', options: ['short', 'cape', 'none'], default: 'short', description: 'Hijab only: short collar, cape over the shoulders, or none.' },
  // face
  { path: 'face.eyes.style', label: 'Eyes', group: 'face', type: 'enum', options: ['cartoon', 'dot', 'sleepy', 'almond', 'none'], default: 'cartoon', description: 'Eye style.' },
  { path: 'face.eyes.size', label: 'Eye size', group: 'face', type: 'number', min: 0.08, max: 0.4, recommended: [0.14, 0.3], default: 0.2, description: 'In head units.' },
  { path: 'face.eyes.spacing', label: 'Eye spacing', group: 'face', type: 'number', min: 0.2, max: 0.6, default: 0.34, description: 'In head units.' },
  { path: 'face.eyes.height', label: 'Eye height', group: 'face', type: 'number', min: -0.2, max: 0.3, default: 0.06, description: 'Above the head centre, in head units.' },
  { path: 'face.eyes.iris', label: 'Iris', group: 'face', type: 'color', default: '#3b2416', description: 'Iris colour.' },
  { path: 'face.eyes.lashes', label: 'Lashes', group: 'face', type: 'boolean', default: false, description: 'Eyelashes.' },
  { path: 'face.brows.style', label: 'Brows', group: 'face', type: 'enum', options: ['thick', 'thin', 'none'], default: 'thick', description: 'Brow style.' },
  { path: 'face.brows.color', label: 'Brow colour', group: 'face', type: 'color', description: 'Brow colour (default: hair colour).' },
  { path: 'face.nose.style', label: 'Nose', group: 'face', type: 'enum', options: ['button', 'long', 'none'], default: 'button', description: 'Nose style.' },
  { path: 'face.mouth.style', label: 'Mouth', group: 'face', type: 'enum', options: ['cartoon', 'line', 'none'], default: 'cartoon', description: 'Mouth style ("none" disables lip-sync).' },
  { path: 'face.mouth.lip', label: 'Lip colour', group: 'face', type: 'color', default: '#2a1414', description: 'Mouth and lip colour.' },
  { path: 'face.mouth.drop', label: 'Mouth height', group: 'face', type: 'number', min: 0.2, max: 0.7, default: 0.42, description: 'Below the eyes, in head units.' },
  { path: 'face.cheeks.blush', label: 'Blush', group: 'face', type: 'boolean', default: true, description: 'Cheek blush.' },
  { path: 'face.cheeks.color', label: 'Blush colour', group: 'face', type: 'color', default: '#f07a5a', description: 'Cheek blush colour.' },
  { path: 'face.ears', label: 'Ears', group: 'face', type: 'boolean', default: true, description: 'Visible ears (off under a hijab).' },
  // clothing
  { path: 'top.kind', label: 'Top', group: 'clothing', type: 'enum', options: ['shirt', 'tshirt', 'tunic', 'kebaya', 'coat', 'shell'], default: 'shirt', description: 'Upper garment ("shell" for robots).' },
  { path: 'top.color', label: 'Top colour', group: 'clothing', type: 'color', description: 'Main colour of the top.' },
  { path: 'top.pattern', label: 'Top pattern', group: 'clothing', type: 'enum', options: PATTERNS, default: 'plain', description: 'Pattern drawn with top.colors.' },
  { path: 'top.colors', label: 'Pattern colours', group: 'clothing', type: 'colors', description: 'Colours of the pattern (2–3).' },
  { path: 'top.sleeves', label: 'Sleeves', group: 'clothing', type: 'enum', options: ['long', 'short', 'none'], description: 'Sleeve length (articulated hands always draw long sleeves).' },
  { path: 'top.collar', label: 'Collar', group: 'clothing', type: 'color', description: 'Rolled collar colour.' },
  { path: 'top.buttons', label: 'Buttons', group: 'clothing', type: 'integer', min: 0, max: 10, description: 'Front buttons.' },
  { path: 'bottom.kind', label: 'Bottom', group: 'clothing', type: 'enum', options: ['pants', 'shorts', 'sarong', 'skirt', 'long-skirt', 'robot'], default: 'pants', description: 'Lower garment.' },
  { path: 'bottom.color', label: 'Bottom colour', group: 'clothing', type: 'color', description: 'Colour of the lower garment.' },
  { path: 'bottom.pattern', label: 'Bottom pattern', group: 'clothing', type: 'enum', options: PATTERNS, description: 'Pattern drawn with bottom.colors.' },
  { path: 'bottom.colors', label: 'Bottom pattern colours', group: 'clothing', type: 'colors', description: 'Colours of the bottom pattern.' },
  { path: 'shoes', label: 'Shoes', group: 'clothing', type: 'color', nullable: true, default: '#2a201c', description: 'Shoe colour; null for bare feet or stick legs.' },
  // style
  { path: 'hands', label: 'Hands', group: 'style', type: 'enum', options: ['articulated', 'cartoon', 'mitten', 'claw', 'none'], default: 'articulated', description: 'Hand representation. "articulated" enables per-finger grasping and object handling. scene() treats a missing value as "articulated"; the low-level character() builder as "cartoon".' },
  { path: 'look.render', label: 'Render', group: 'style', type: 'enum', options: ['mesh', 'card'], default: 'mesh', description: 'mesh: 3D geometry. card: drawn flat 2D ink art on a card that faces the camera (same rig and motion; the flat2d foundation uses it).' },
  { path: 'look.card.style', label: 'Card style', group: 'style', type: 'enum', options: ['ink', 'classic'], default: 'ink', description: 'Drawing style of a card: ink (soft ink cartoon) or classic (Sticktoon Classic: round head, dot eyes, costume from look.card.costume).' },
  { path: 'look.shading', label: 'Shading', group: 'style', type: 'enum', options: ['standard', 'toon', 'flat', 'clay', 'lowpoly'], default: 'standard', description: 'Rendering technique of every material.' },
  { path: 'look.detail', label: 'Detail', group: 'style', type: 'number', min: 0.15, max: 2, default: 1, description: 'Geometry detail (lower = faceted).' },
  { path: 'look.headMaterial', label: 'Head material', group: 'style', type: 'enum', options: ['skin', 'top'], description: 'Skin, or the top garment\'s material (default: top for a box head, skin otherwise).' },
  { path: 'look.stroke.color', label: 'Ink colour', group: 'style', type: 'color', default: '#1b1b1f', description: 'Ink of line-art (stroke) limbs and torso.' },
  { path: 'look.stroke.width', label: 'Ink width', group: 'style', type: 'number', min: 0.004, max: 0.04, default: 0.012, description: 'Metres.' },
  { path: 'outline.color', label: 'Outline colour', group: 'style', type: 'color', default: '#2a1a14', description: 'Ink outline around every part (outline: false turns it off).' },
  { path: 'outline.width', label: 'Outline width', group: 'style', type: 'number', min: 0, max: 0.05, recommended: [0.006, 0.025], default: 0.012, description: 'Metres.' },
  { path: 'limbs.arms', label: 'Arm drawing', group: 'style', type: 'enum', options: LIMBS, default: 'tube', description: 'tube, stroke (ink line), segments (rigid parts) or none.' },
  { path: 'limbs.legs', label: 'Leg drawing', group: 'style', type: 'enum', options: LIMBS, default: 'tube', description: 'tube, stroke, segments or none.' },
  { path: 'limbs.armRadius', label: 'Arm thickness', group: 'style', type: 'number', min: 0.01, max: 0.12, description: 'Metres (default from the body).' },
  { path: 'limbs.legRadius', label: 'Leg thickness', group: 'style', type: 'number', min: 0.01, max: 0.15, description: 'Metres (default from the body).' },
  // motion
  { path: 'personality', label: 'Personality', group: 'motion', type: 'enum', options: Object.keys(PERSONALITIES), default: 'neutral', description: 'How actions move (tempo, amplitude, posture), or an object of energy/tension/confidence/age/expressiveness 0–1.' },
  { path: 'personality.energy', label: 'Energy', group: 'motion', type: 'number', min: 0, max: 1, description: 'Tempo and amplitude.' },
  { path: 'personality.tension', label: 'Tension', group: 'motion', type: 'number', min: 0, max: 1, description: 'Stiffness and fidgeting.' },
  { path: 'personality.confidence', label: 'Confidence', group: 'motion', type: 'number', min: 0, max: 1, description: 'Posture and gesture size.' },
  { path: 'personality.age', label: 'Age', group: 'motion', type: 'number', min: 0, max: 1, description: 'Stoop and slowness.' },
  { path: 'personality.expressiveness', label: 'Expressiveness', group: 'motion', type: 'number', min: 0, max: 1, description: 'Face and gesture amplitude.' },
  { path: 'motion.steps', label: 'Stepped motion', group: 'motion', type: 'integer', min: 1, max: 4, default: 1, description: 'Hold each pose N frames (2 = "on twos").' },
  { path: 'motion.snap', label: 'Snap', group: 'motion', type: 'number', min: 0, max: 1, default: 0, description: 'Sharper, mechanical transitions.' },
]

/** Fields that exist in CharacterSpec but carry structured or free-form data validated elsewhere. */
const OPEN_FIELDS = ['expressions', 'look.card.costume', 'accessories', 'parts', 'capabilities', 'rig', 'anatomy', 'renderer', 'generator', 'proportions.torsoProfile', 'proportions.torsoDepth', 'proportions.drape', 'top.buttons.count', 'top.buttons.color', 'outline', 'personality']

export type CharacterDiagnostic = { readonly code: string; readonly severity: 'error' | 'warning' | 'info'; readonly path: string; readonly message: string; readonly fix?: string }
export type CharacterValidation = { readonly ok: boolean; readonly diagnostics: readonly CharacterDiagnostic[] }

const COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i
const byPath = new Map(CHARACTER_PARAMS.map(p => [p.path, p]))
const get = (o: unknown, path: string): unknown => path.split('.').reduce<unknown>((a, k) => (a && typeof a === 'object' ? (a as Record<string, unknown>)[k] : undefined), o)
const closest = (k: string, keys: readonly string[]) => {
  const dist = (a: string, b: string) => { const d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let prev = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const tmp = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = tmp } } return d[b.length] }
  let best = '', bd = Infinity; for (const c of keys) { const v = dist(k, c); if (v < bd) { bd = v; best = c } }
  return bd <= Math.max(2, k.length / 3) ? best : undefined
}

/** A dependency or incompatibility between parameters (metadata for agents and UIs; validateCharacter applies them). */
export type CharacterRule = {
  readonly code: 'INCOMPATIBLE' | 'HIDDEN' | 'IGNORED' | 'NO_LIP_SYNC'
  readonly severity: 'error' | 'warning' | 'info'
  /** The parameter the diagnostic is reported on. */
  readonly path: string
  /** Every parameter the rule reads. */
  readonly involves: readonly string[]
  /** Plain-language statement of the rule. */
  readonly rule: string
  readonly message: string | ((spec: object) => string)
  readonly fix?: string
  readonly applies: (spec: object) => boolean
}
const at = (spec: object, path: string) => get(spec, path)
export const CHARACTER_RULES: readonly CharacterRule[] = [
  { code: 'INCOMPATIBLE', severity: 'warning', path: 'top.sleeves', involves: ['hands', 'top.sleeves'], rule: 'Articulated hands are always drawn with a long sleeve.', message: 'Articulated hands are drawn with a long sleeve; the sleeve setting is ignored.', applies: s => at(s, 'hands') === 'articulated' && at(s, 'top.sleeves') !== undefined && at(s, 'top.sleeves') !== 'long' },
  { code: 'INCOMPATIBLE', severity: 'error', path: 'limbs.arms', involves: ['hands', 'limbs.arms'], rule: 'Articulated hands need tube arms (a drawn card may use ink-line arms).', message: s => `Articulated hands need tube arms (got "${String(at(s, 'limbs.arms'))}").`, fix: 'remove limbs.arms, or use hands "cartoon"/"mitten"/"none"', applies: s => at(s, 'hands') === 'articulated' && at(s, 'limbs.arms') !== undefined && at(s, 'limbs.arms') !== 'tube' && at(s, 'look.render') !== 'card' },
  { code: 'INCOMPATIBLE', severity: 'warning', path: 'limbs.arms', involves: ['proportions.torsoShape', 'limbs.arms'], rule: 'A stroke torso goes with stroke arms and legs.', message: 'A stroke torso reads best with stroke arms and legs.', applies: s => at(s, 'proportions.torsoShape') === 'stroke' && at(s, 'limbs.arms') !== 'stroke' },
  { code: 'HIDDEN', severity: 'info', path: 'hair.style', involves: ['headwear.kind', 'hair.style'], rule: 'A hijab hides the hair (a bun shows as a covered bump).', message: 'Hair is hidden under a hijab (a bun shows as a covered bump).', applies: s => at(s, 'headwear.kind') === 'hijab' && !!at(s, 'hair.style') && at(s, 'hair.style') !== 'bun' },
  { code: 'IGNORED', severity: 'info', path: 'headwear.side', involves: ['headwear.kind', 'headwear.side'], rule: 'headwear.side applies to a beret only.', message: 'headwear.side only applies to a beret.', applies: s => at(s, 'headwear.side') !== undefined && at(s, 'headwear.kind') !== 'beret' },
  { code: 'NO_LIP_SYNC', severity: 'info', path: 'face.mouth.style', involves: ['face.mouth.style'], rule: 'Without a mouth there is no lip-sync.', message: 'Without a mouth, speech has no lip-sync.', applies: s => at(s, 'face.mouth.style') === 'none' },
]

/** Check a character definition against the schema: types, ranges, options, unknown fields, incompatibilities. */
export function validateCharacter(input: unknown): CharacterValidation {
  const out: CharacterDiagnostic[] = []
  const add = (d: CharacterDiagnostic) => out.push(d)
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, diagnostics: [{ code: 'NOT_AN_OBJECT', severity: 'error', path: '', message: 'A character definition is a JSON object.' }] }
  const spec = input as Record<string, unknown>
  if (spec.schema !== undefined && spec.schema !== CHARACTER_SCHEMA_ID) add({ code: 'SCHEMA_UNSUPPORTED', severity: 'error', path: 'schema', message: `"${String(spec.schema)}" is not supported (this package reads ${CHARACTER_SCHEMA_ID}).` })
  if (typeof spec.id !== 'string' || !/^[A-Za-z][\w.-]*$/.test(spec.id)) add({ code: 'ID_INVALID', severity: 'error', path: 'id', message: 'id is required: letters, digits, . _ -, starting with a letter.', fix: 'e.g. "ujang"' })
  // Values of known parameters.
  for (const p of CHARACTER_PARAMS) {
    const v = get(spec, p.path)
    if (v === undefined) continue
    if ((p.path === 'personality' || p.path === 'top.buttons') && typeof v === 'object' && v !== null) continue
    if (v === null) { if (!p.nullable) add({ code: 'VALUE_NULL', severity: 'error', path: p.path, message: `${p.label} cannot be null.` }); continue }
    const bad = (m: string, fix?: string, code = 'VALUE_INVALID') => add({ code, severity: 'error', path: p.path, message: `${p.label}: ${m}`, fix })
    if (p.type === 'number' || p.type === 'integer') {
      if (typeof v !== 'number' || !Number.isFinite(v)) { bad(`expected a number, got ${JSON.stringify(v)}`); continue }
      if (p.type === 'integer' && !Number.isInteger(v)) bad('expected a whole number')
      if ((p.min !== undefined && v < p.min) || (p.max !== undefined && v > p.max)) bad(`${v} is outside ${p.min}…${p.max}`, `use a value in ${p.min}…${p.max}${p.recommended ? ` (tested: ${p.recommended[0]}…${p.recommended[1]})` : ''}`, 'OUT_OF_RANGE')
      else if (p.recommended && (v < p.recommended[0] || v > p.recommended[1])) add({ code: 'OUTSIDE_RECOMMENDED', severity: 'warning', path: p.path, message: `${p.label} ${v} is outside the tested range ${p.recommended[0]}…${p.recommended[1]}; it renders, but motion quality is not proven there.` })
    } else if (p.type === 'enum') { if (!p.options!.includes(v as string)) bad(`"${String(v)}" is not one of ${p.options!.join(', ')}`, closest(String(v), p.options!.map(String)) ? `did you mean "${closest(String(v), p.options!.map(String))}"?` : undefined) }
    else if (p.type === 'color') { if (typeof v !== 'string' || !COLOR.test(v)) bad(`expected a #rrggbb colour, got ${JSON.stringify(v)}`) }
    else if (p.type === 'colors') { if (!Array.isArray(v) || !v.every(c => typeof c === 'string' && COLOR.test(c))) bad('expected a list of #rrggbb colours') }
    else if (p.type === 'boolean') { if (typeof v !== 'boolean') bad('expected true or false') }
    else if (p.type === 'string') { if (typeof v !== 'string') bad('expected text') }
  }
  // Unknown fields (typos) in the known sections.
  const known = new Set([...CHARACTER_PARAMS.map(p => p.path), ...OPEN_FIELDS])
  const walk = (o: Record<string, unknown>, prefix: string) => {
    for (const [k, v] of Object.entries(o)) {
      const path = prefix ? `${prefix}.${k}` : k
      if (OPEN_FIELDS.includes(path)) continue
      if (known.has(path)) continue
      if (v && typeof v === 'object' && !Array.isArray(v) && [...known].some(x => x.startsWith(path + '.'))) { walk(v as Record<string, unknown>, path); continue }
      const sibs = [...known].filter(x => x.split('.').length === path.split('.').length && x.startsWith(prefix ? prefix + '.' : ''))
      const near = closest(path, sibs)
      add({ code: 'UNKNOWN_FIELD', severity: 'warning', path, message: `"${path}" is not a character parameter and is ignored.`, fix: near ? `did you mean "${near}"?` : undefined })
    }
  }
  walk(spec, '')
  // Dependencies and incompatibilities (the CHARACTER_RULES table).
  for (const r of CHARACTER_RULES) if (r.applies(spec)) add({ code: r.code, severity: r.severity, path: r.path, message: typeof r.message === 'function' ? r.message(spec) : r.message, ...(r.fix ? { fix: r.fix } : {}) })
  const pers = get(spec, 'personality')
  if (pers && typeof pers === 'object') for (const [k, v] of Object.entries(pers as Record<string, unknown>)) if (!['energy', 'tension', 'confidence', 'age', 'expressiveness'].includes(k)) add({ code: 'UNKNOWN_FIELD', severity: 'warning', path: `personality.${k}`, message: `"${k}" is not a personality trait.` }); else if (typeof v !== 'number' || v < 0 || v > 1) add({ code: 'VALUE_INVALID', severity: 'error', path: `personality.${k}`, message: `${k} must be a number 0…1.` })
  return { ok: !out.some(d => d.severity === 'error'), diagnostics: out }
}

/** Serialize a definition as stable, pretty JSON (keys sorted; schema first). */
export function saveCharacter(spec: CharacterSpec): string {
  const v = validateCharacter(spec)
  if (!v.ok) throw new Error(`saveCharacter: ${v.diagnostics.filter(d => d.severity === 'error').map(d => `${d.path}: ${d.message}`).join('; ')}`)
  const sort = (x: unknown): unknown => Array.isArray(x) ? x.map(sort) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x as object).sort((a, b) => (a === 'schema' ? -1 : b === 'schema' ? 1 : a.localeCompare(b))).map(k => [k, sort((x as Record<string, unknown>)[k])])) : x
  return JSON.stringify(sort({ schema: CHARACTER_SCHEMA_ID, ...spec }), null, 2) + '\n'
}

/** Read a definition (JSON text or object), validate it, and return it with its diagnostics. Throws on errors. */
export function loadCharacter(json: string | object): { spec: CharacterSpec; diagnostics: readonly CharacterDiagnostic[] } {
  const obj = typeof json === 'string' ? JSON.parse(json) : json
  const v = validateCharacter(obj)
  if (!v.ok) throw new Error(`loadCharacter: ${v.diagnostics.filter(d => d.severity === 'error').map(d => `${d.path}: ${d.message}${d.fix ? ` (${d.fix})` : ''}`).join('; ')}`)
  return { spec: obj as CharacterSpec, diagnostics: v.diagnostics }
}

/** Machine-readable schema for agents and UIs (parameters grouped, expressions available to every face). */
export function characterSchema() {
  const groups: Record<ParamGroup, CharacterParam[]> = { identity: [], body: [], appearance: [], face: [], clothing: [], style: [], motion: [] }
  for (const p of CHARACTER_PARAMS) groups[p.group].push(p)
  return { id: CHARACTER_SCHEMA_ID, foundations: FOUNDATION_NAMES, expressions: Object.keys(EXPRESSIONS), groups, parameters: CHARACTER_PARAMS, rules: CHARACTER_RULES.map(({ applies, message, ...r }) => r) }
}
export const paramAt = (path: string) => byPath.get(path)
