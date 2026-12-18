// The V5.3 character workflow through public imports only. Writes characters/*.character.json and
// out/characters-report.json; exits non-zero if any check fails.  Run: node characters.ts
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { FOUNDATIONS, GENERATOR, characterSchema, paramAt, generateCharacter, saveCharacter, loadCharacter, validateCharacter, capabilities } from '@usemosio/rigo'
import { scene, evaluateScene } from '@usemosio/rigo/scene'

const checks: { name: string; ok: boolean; detail?: unknown }[] = []
const check = (name: string, ok: boolean, detail?: unknown) => { checks.push({ name, ok, detail }); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}`) }
const throws = (f: () => unknown, re: RegExp) => { try { f(); return '' } catch (e) { return re.test(String((e as Error).message)) ? String((e as Error).message) : '' } }

// 1. Discover foundations and parameters.
const foundations = Object.keys(FOUNDATIONS)
check('four foundations', foundations.join() === 'stylized,cartoon,stickman,blocky', foundations)
check('schema metadata', characterSchema().parameters.length > 50 && paramAt('proportions.height')?.min === 0.6)

// 2. Generate and customize (deterministic; overrides win).
const busri = generateCharacter({ foundation: 'stylized', seed: 'bu-sri', id: 'bu-sri', overrides: {
  headwear: { kind: 'hijab', color: '#7c4f8a' }, top: { kind: 'kebaya', color: '#e9c46a', pattern: 'floral', colors: ['#c0392b', '#2e7d32'] },
  bottom: { kind: 'long-skirt', color: '#5b3a29', pattern: 'batik' }, personality: 'elderly' } })
const again = generateCharacter({ foundation: 'stylized', seed: 'bu-sri', id: 'bu-sri', overrides: {
  headwear: { kind: 'hijab', color: '#7c4f8a' }, top: { kind: 'kebaya', color: '#e9c46a', pattern: 'floral', colors: ['#c0392b', '#2e7d32'] },
  bottom: { kind: 'long-skirt', color: '#5b3a29', pattern: 'batik' }, personality: 'elderly' } })
check('deterministic generation', saveCharacter(busri.spec) === saveCharacter(again.spec))
check('overrides win', busri.spec.headwear?.kind === 'hijab' && busri.spec.top?.kind === 'kebaya')
const stick = generateCharacter({ foundation: 'stickman', seed: 'ujang' }).spec
check('generator version recorded', busri.spec.generator?.version === GENERATOR.version)

// 3. Save, reload.
mkdirSync('characters', { recursive: true }); mkdirSync('out', { recursive: true })
writeFileSync('characters/bu-sri.character.json', saveCharacter(busri.spec))
writeFileSync('characters/ujang-stickman.character.json', saveCharacter(stick))
const reloaded = loadCharacter(readFileSync('characters/bu-sri.character.json', 'utf8')).spec
check('save/load round trip', saveCharacter(reloaded) === saveCharacter(busri.spec))
const bad = validateCharacter({ id: 'x', hair: { style: 'spikey' } })
check('validation diagnostic with fix', !bad.ok && /spiky/.test(bad.diagnostics[0]?.fix ?? ''), bad.diagnostics)

// 4. Capabilities, and refusal instead of substitution.
const capB = capabilities(reloaded), capS = capabilities(stick)
check('stylized handles objects', capB.actions.drink.support === 'full' && capB.motionPath === 'handling')
// Since 0.1.0-alpha.1 a stickman holds objects on its hand socket ('simplified'; scenes that used to be refused now
// run, nothing that ran before changes). A fist still needs articulated hands and is still refused.
check('stickman: objects simplified (hand socket), gestures supported', capS.actions.drink.support === 'simplified' && capS.actions.wave.support !== 'unsupported')
const refusal = throws(() => scene({ duration: 4, character: stick, actions: [{ gesture: 'fist', start: 0.5, end: 3.5 }] }), /not supported/)
check('scene refuses an unsupported action with a clear message', !!refusal, refusal)

// 5. Animate both, and seek deterministically (any order, fresh evaluation).
for (const [name, character] of [['bu-sri', reloaded], ['ujang', stick]] as const) {
  const sc = scene({ duration: 5, size: [540, 960], character, walks: [{ to: [0.4, 0.3], at: 0.3 }], actions: [{ gesture: 'wave', hand: 'R', start: 2.8, end: 4.2 }], speech: [{ start: 3, text: 'Halo!' }] })
  const a = evaluateScene(sc), b = evaluateScene(sc)
  const at = (e: typeof a, t: number) => JSON.stringify(e.sampleAt(t).pose)
  const ts = [4.1, 0, 2.2, 3.3, 1.05]
  const scrambled = new Map(ts.map(t => [t, at(a, t)]))                       // a: scrambled order
  const sequential = new Map([...ts].sort((x, y) => x - y).map(t => [t, at(b, t)]))  // b: fresh, in order
  check(`${name}: seek is order-independent`, ts.every(t => scrambled.get(t) === sequential.get(t)))
}

const pass = checks.every(c => c.ok)
writeFileSync('out/characters-report.json', JSON.stringify({ pass, checks }, null, 2))
console.log(pass ? 'characters: pass' : 'characters: FAIL')
process.exit(pass ? 0 : 1)
