// Writes the four benchmark characters as JSON. Stylized and cartoon start from the Pak Arif and Joni
// references; stickman and blocky are generated from a seed. Run: node tools/foundation-characters.ts
// The committed files are saved characters (generator version 1, recorded in each file's `generator`); running this
// with a newer generator version gives different stickman and blocky characters, as any seed does across versions.
import { writeFileSync, readFileSync } from 'node:fs'
import { fromFoundation, generateCharacter, saveCharacter, sticktoonCharacter, type CharacterSpec } from '../src/index.ts'

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8')) as CharacterSpec
const out: Record<string, CharacterSpec> = {
  stylized: fromFoundation('stylized', { ...read('../examples/scenes/pak-arif.character.json'), hands: 'articulated' }),
  cartoon: fromFoundation('cartoon', { ...read('../examples/scenes/joni.character.json'), hands: 'articulated' }),
  stickman: generateCharacter({ foundation: 'stickman', seed: 'ujang' }).spec,
  blocky: generateCharacter({ foundation: 'blocky', seed: 'ujang' }).spec,
  flat2d: generateCharacter({ foundation: 'flat2d', seed: 'ujang' }).spec,
  sticktoon: sticktoonCharacter('sticktoon-detective', 'detective', { name: 'Detective' }),
}
for (const [k, spec] of Object.entries(out)) writeFileSync(new URL(`../examples/foundations/${k}.character.json`, import.meta.url), saveCharacter(spec))
console.log('wrote', Object.keys(out).join(', '))
