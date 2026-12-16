import { loadCharacter } from '@usemosio/rigo'
import { views } from './bench.ts'
import def from './stickman.character.json' with { type: 'json' }

export default views(loadCharacter(def).spec)
