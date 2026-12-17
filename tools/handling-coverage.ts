// How often a generated character with articulated hands can take a cup from a table and drink, for many seeds.
// A measurement, not a test: it reports the share of seeds whose plan has no failing diagnostic
// (UNREACHABLE_TARGET, BLOCKED_APPROACH, SUPPORT_TOO_HIGH) and how many have clearance warnings.
// Usage: node tools/handling-coverage.ts [seeds=20]
import { scene, evaluateScene } from '../src/scene/index.ts'
import { generateCharacter } from '../src/index.ts'
const FAIL = ['UNREACHABLE_TARGET', 'BLOCKED_APPROACH', 'SUPPORT_TOO_HIGH']
const n = Number(process.argv[2] ?? 20), out: Record<string, unknown> = {}
for (const foundation of ['stylized', 'cartoon'] as const) for (const [label, top] of [['table 0.758 m', () => 0.735], ['table at 0.49 × height', (h: number) => +(0.49 * h).toFixed(3)]] as const) {
  let ok = 0, warned = 0; const failed: string[] = []
  for (let i = 0; i < n; i++) {
    const ch = generateCharacter({ foundation, seed: `cover-${i}` }).spec, y = top(ch.proportions!.height!)
    const s = scene({ duration: 6, character: ch, start: { at: [-2, 1], facing: Math.PI / 2 }, walks: [{ to: 'table', at: 0.2 }], table: { center: [0, y, 0], size: [1.6, 0.046, 0.5] }, objects: [{ id: 'cup', shape: { kind: 'cylinder', radius: 0.036, height: 0.095 }, at: [0.18, y + 0.0705, 0.06] }], actions: [{ object: 'cup', hand: 'L', use: 'drink', start: 2.6, end: 5.9 }] })
    const codes = evaluateScene(s).diagnostics.filter(d => d.severity !== 'info').map(d => d.code)
    if (codes.some(c => FAIL.includes(c))) failed.push(`cover-${i} (h ${ch.proportions!.height}, head ${ch.proportions!.headRatio}, belly ${ch.proportions!.belly}): ${[...new Set(codes)].join(',')}`)
    else { ok++; if (codes.length) warned++ }
  }
  out[`${foundation}, ${label}`] = { succeed: `${ok}/${n}`, withClearanceWarnings: warned, failed }
  console.log(`${foundation}, ${label}: ${ok}/${n} (${warned} with clearance warnings)`)
}
console.log(JSON.stringify(out, null, 1))
