# Characters as JSON: foundations, generation, capabilities

A character is plain JSON with `"schema": "rigo.character/1"`. Every field is optional except `id`. Older
definitions without `schema` stay valid. Never invent fields: `validateCharacter` warns about unknown ones (with a
"did you mean").

## 1. Discover

```ts
import { FOUNDATIONS, characterSchema, paramAt } from '@usemosio/rigo'
for (const f of Object.values(FOUNDATIONS)) console.log(f.id, f.label, f.description)
characterSchema().groups.face        // every face parameter: path, label, type, default, options, min/max, recommended
paramAt('proportions.headRatio')     // { min: 0.1, max: 0.55, recommended: [0.18, 0.42], ... }
characterSchema().rules              // dependencies, e.g. articulated hands need tube arms
```

| Foundation | Use it for | Motion |
|---|---|---|
| `stylized` | Soft 3D people (Pak Arif) | Handling path: walk, gestures, take/show/drink/place objects |
| `cartoon` | Flat-colour, ink-outlined people with big eyes (Joni) | Handling path, same as stylized |
| `stickman` | Explainers, whiteboard style | Basic path: walk, wave, point, palm (simplified), look, react, speak |
| `blocky` | Toy-like, modular, geometric figures | Basic path, same as stickman |

## 2. Generate, customize, save

```ts
import { generateCharacter, fromFoundation, saveCharacter, loadCharacter } from '@usemosio/rigo'
const a = generateCharacter({ foundation: 'stylized', seed: 'bu-sri' })              // deterministic
const b = generateCharacter({ foundation: 'stylized', seed: 'bu-sri', overrides: {   // overrides win
  headwear: { kind: 'hijab', color: '#7c4f8a' }, top: { kind: 'kebaya', color: '#e9c46a', pattern: 'floral' },
  personality: 'elderly' } })
const c = fromFoundation('blocky', { id: 'robo', skin: '#9bb0c4' })                 // no randomness
writeFileSync('bu-sri.character.json', saveCharacter(b.spec))                        // sorted keys, schema first
// Round-trip: saveCharacter(loadCharacter(text).spec) === text (the saved text is identical; compare text, not objects, whose key order differs)
const back = loadCharacter(readFileSync('bu-sri.character.json', 'utf8')).spec     // throws on errors
```

- The same `seed` with the same `GENERATOR.version` always gives the same JSON. Try several seeds for variety.
- `generateCharacter` throws when overrides break a rule. Its message names the field and the fix.
- `b.diagnostics` holds the warnings and info that are left, for example `OUTSIDE_RECOMMENDED` when a value is outside
  the tested range. Such a value still renders, but its motion quality is not proven.

To import a saved JSON file in TypeScript (`import def from './bu-sri.character.json' with { type: 'json' }`),
turn on `"resolveJsonModule": true` in your tsconfig. Then use `loadCharacter(def).spec`, which validates it.

## 3. Ask what it can do, then direct

```ts
import { capabilities } from '@usemosio/rigo'
const cap = capabilities(b.spec)
cap.motionPath                // 'handling' | 'basic'
cap.actions.drink             // { support: 'full' }  or  { support: 'unsupported', note: '...' }
cap.objectInteraction, cap.expressions, cap.lipSync, cap.attachments, cap.customization
```

Direct only actions that are not `unsupported`. If you direct one anyway, `scene()` throws, for example
`actions[1] "show" is not supported by character "stickman-ujang" (basic motion, hands "none"): object handling
needs articulated hands`. Do not work around this by faking the action with another gesture: tell the user, or
change the foundation.

## 4. Verify

Render stills at the key beats and look at them. Use front, three-quarter, side and rear views when you design a
new look: `examples/foundations/bench.ts` (`views()`) shows the pattern. Known look limits: a stickman's flat face
disc reads as a line from the side; big cartoon eyes stick out past the head outline in profile.

Reference: `docs/CHARACTER-SCHEMA.md` (generated from the parameter table), `docs/character.schema.json` (for
editors), `examples/foundations/` (the four benchmark characters, their scenes and `CAPABILITIES.md`).
