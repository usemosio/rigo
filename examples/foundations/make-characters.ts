// Writes the four benchmark characters as JSON. Stylized and cartoon start from the Pak Arif and Joni
// references; stickman and blocky are generated from a seed. Run: node examples/foundations/make-characters.ts
import { writeFileSync, readFileSync } from 'node:fs'
import { fromFoundation, generateCharacter, saveCharacter, type CharacterSpec } from '@usemosio/rigo'

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8')) as CharacterSpec
const out: Record<string, CharacterSpec> = {
  stylized: fromFoundation('stylized', { ...read('../scenes/pak-arif.character.json'), hands: 'articulated' }),
  cartoon: fromFoundation('cartoon', { ...read('../scenes/joni.character.json'), hands: 'articulated' }),
  stickman: generateCharacter({ foundation: 'stickman', seed: 'ujang' }).spec,
  blocky: generateCharacter({ foundation: 'blocky', seed: 'ujang' }).spec,
}
for (const [k, spec] of Object.entries(out)) writeFileSync(new URL(`./${k}.character.json`, import.meta.url), saveCharacter(spec))
console.log('wrote', Object.keys(out).join(', '))
