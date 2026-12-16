import { loadCharacter } from '@usemosio/rigo'
import { benchmark } from './bench.ts'
import def from './blocky.character.json' with { type: 'json' }

export default benchmark(loadCharacter(def).spec)
