# Rigo by Mosio — Characters for Agents

Rigo is a TypeScript character-animation framework for AI coding agents. Write an original character in a few lines,
direct it with semantic actions (walk, sit, carry, hand over, point, speak, react), preview it, inspect exact frames,
and render an MP4 — all from code, deterministically (any frame, any order, same pixels).

**Alpha (contract v1): scenes for Mosio.** Describe what one character does, in seconds. Rigo walks it, balances
it, reaches, grasps, gazes, blinks and lip-syncs, then draws it into a canvas on a host-controlled timeline. A
transparent background lets it composite with HTML, CSS and SVG layers. See [docs/API.md](docs/API.md) and the agent
skill [skills/rigo/SKILL.md](skills/rigo/SKILL.md).

```ts
import { scene } from '@usemosio/rigo/scene'
import { mountMosio } from '@usemosio/rigo/player'
const tea = scene({ duration: 12, character: arif, walks: [{ to: 'table', at: 0.5 }], table, objects,
  actions: [{ gesture: 'wave', hand: 'R', start: 3.4, end: 5.6 }, { object: 'cup', hand: 'L', use: 'drink', start: 6.2, end: 11.2 }] })
// Inside a Mosio scene: waits for Mosio's frame barrier, then draws from __mosio.onSeek (pure seek, any order).
await mountMosio(canvas, tea, { background: 'transparent' })
// Elsewhere: const p = await createPlayer(canvas, tea); p.seek(seconds)
```

**Native Three.js (V5.4).** Characters are ordinary `THREE.Group`s in your scene. You own the renderer, camera,
lights and timeline; Rigo poses its characters when you ask, with no canvas, loop or clock of its own. Several
characters share one world: they look at, point at and walk towards each other, and share objects (one owner at a
time).

```ts
import { createCast } from '@usemosio/rigo/three'
import { scene } from '@usemosio/rigo/scene'
const story = scene({ duration: 20, table, objects, actors: {
  arif: { character: arif, walks: [{ to: 'table', at: 0.6 }], actions: [{ object: 'kopi', hand: 'L', use: 'drink', start: 7, end: 12.6 }] },
  joni: { character: joni, start: { at: [0, -0.75] }, looks: [{ at: { actor: 'arif' }, start: 1.6, end: 12 }] },
} })
const cast = createCast(story)          // evaluation runs once
world.add(cast.object)                  // your THREE.Scene
cast.evaluate(t); renderer.render(world, camera)   // any t, any order
```

Four-character Mosio shorts, built this way:
- `examples/mosio/warung-kopi` ("Kopi Siapa?", 20 s, seven camera setups);
- `examples/mosio/kopi-terakhir` ("Kopi Terakhir", 26 s, two handovers between characters, audio made from code).

Plain Three.js: `examples/three/shop.ts`. The same Kopi Terakhir story runs in a plain Three.js app with its own
renderer: `examples/three/vanilla-kopi`.

Pass `camera: (t) => ({ position, target, fov })` (Experimental) to draw with the host's perspective camera: give the
same function to a `mosio-three` layer and the character stands in that 3D world. Working example:
`examples/mosio/joni-taman` in the repository (github.com/usemosio/rigo; Mosio project, 3D park + Joni).

**Characters (V5.3).** A character is versioned, plain JSON. Start from one of four foundations, generate variations
from a seed, override anything, and ask what it can do before directing it:

```ts
import { generateCharacter, saveCharacter, loadCharacter, capabilities, validateCharacter } from '@usemosio/rigo'
const { spec } = generateCharacter({ foundation: 'cartoon', seed: 'ujang', overrides: { hair: { style: 'bun' } } })
const json = saveCharacter(spec)                       // stable JSON text; loadCharacter(json).spec round-trips
capabilities(spec).actions.drink.support               // 'full' | 'simplified' | 'unsupported'
validateCharacter({ id: 'x', hair: { style: 'spikey' } }).diagnostics[0].fix   // 'did you mean "spiky"?'
```

| Foundation | Look | Motion path | Objects |
|---|---|---|---|
| `stylized` | Soft-shaded 3D, articulated hands (Pak Arif) | handling (V5.1) | yes |
| `cartoon` | Flat colour, ink outline, big eyes (Joni) | handling (V5.1) | yes |
| `stickman` | Ink strokes, dot face, no hands | basic (Experimental) | no: refused with a diagnostic |
| `blocky` | Box head and torso, segmented limbs, mittens | basic (Experimental) | no: refused with a diagnostic |

Parameters, ranges and rules: [docs/CHARACTER-SCHEMA.md](docs/CHARACTER-SCHEMA.md). Comparison benchmark and
capability matrix: `examples/foundations/`.

The rest of this page covers the shot API: several actors, other characters and styles.

```ts
// scene.ts
import { character, shot, performance, framing } from '@usemosio/rigo'

const nenek = character({
  id: 'nenek', proportions: { height: 1.48, headRatio: 0.3, belly: 0.55 },
  headwear: { kind: 'hijab', color: '#7c4f8a', pattern: 'dots' },
  top: { kind: 'kebaya', color: '#e9c46a', pattern: 'floral' }, bottom: { kind: 'long-skirt', pattern: 'batik' },
  accessories: [{ kind: 'glasses', shape: 'round' }], personality: 'elderly',
})

export default shot({
  fps: 24, frames: 120, size: [1080, 1920], seed: 1,
  cast: { lead: nenek },
  performance: performance('lead', [
    ['wave', 0, 36, { hand: 'right', gaze: 'camera' }],
    ['walkTo', 36, 96, { target: 'mark' }],
    ['react', 96, 120, { emotion: 'joy' }],
  ], { frames: 120, world: { start: [-1, 0, 0], mark: [0.4, 0, 0] } }),
  camera: framing({ role: 'lead', size: 'full' }),
})
```

```bash
npx rigo preview scene.ts          # interactive preview (scrub, play, orbit, manual action/expression)
npx rigo still scene.ts --frame 60 # exact frame → out/stills/*.png
npx rigo render scene.ts           # MP4 → out/video/*.mp4 (H.264, 24 fps)
npx rigo verify full scene.ts out/video/scene-1080x1920.mp4
```

## Install

```bash
npm install @usemosio/rigo three
npm install --save-dev esbuild playwright @types/three typescript
npx playwright install chromium
npx rigo doctor
```

Requirements and platform notes: [docs/INSTALL.md](docs/INSTALL.md). The core (`character`, `compile`, `sample`) has no
runtime dependencies and runs in Node; rendering uses Three.js in a browser; the CLI adds esbuild, Playwright and ffmpeg.

## What you can build

| Need | API | Docs |
|---|---|---|
| A new character from semantic options | `character({ ... })` | [SDK §Characters](docs/SDK.md#characters) |
| Custom geometry, garments, accessories | `definePart`, `@usemosio/rigo/model` helpers | [SDK §Parts](docs/SDK.md#custom-parts-level-3) |
| A completely custom renderer | `defineAdapter` | [SDK §Adapters](docs/SDK.md#custom-adapters) |
| Non-human anatomy (no arms, rolling, appliance) | `defineAnatomy` / anatomy object, capabilities, fallbacks | [SDK §Anatomy](docs/SDK.md#anatomy-and-capabilities) |
| Acting: walk, run, sit, carry, hand over, point, speak, react… | track tuples `[verb, start, end, opts]` | [SDK §Verbs](docs/SDK.md#verbs) |
| New gestures and motions | `defineVerb` + `defineExtension` | [SDK §Custom verbs](docs/SDK.md#custom-verbs) |
| Environments, props, animated set pieces | `stage`, `defineSet`, `definePropModel` | [SDK §Stage](docs/SDK.md#stage-sets-and-props) |
| Cameras and shot lists | `framing`, `overShoulder`, `establishing`, `sequence`, `dollyIn` | [SDK §Cameras](docs/SDK.md#cameras) |
| Inspection and release checks | `rigo still/verify`, diagnostics | [SDK §Inspect](docs/SDK.md#inspect-verify-and-diagnostics) |

Agent skills (short, task-oriented): [skills/](skills/). Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Benchmarks (source repository)

The scene sources ship in `examples/benchmarks/` (they import `../../src`; in your project import `@usemosio/rigo`).
The commands below run in a checkout of the repository, not in an installed package.

| Scene | Source | What it exercises |
|---|---|---|
| A · Grandpa and the Newspaper | `examples/benchmarks/a-newspaper.ts` | sit/stand, two-hand prop, place, gaze, weight transfer, shot list |
| B · Stickman Explains Inflation | `examples/benchmarks/b-inflation.ts` | enter, present, point at an animated chart, speech, reactions |
| C · Indonesian Street-Food Vendor | `examples/benchmarks/c-street-food.ts` | two illustrated bean-head actors, handover, payment, street set |
| D · Rice-Cooker Mascot | `examples/benchmarks/d-mascot.ts` + `d-mascot/` | custom anatomy & body part, no hands → declared fallbacks |

```bash
npm ci && npm test                      # unit + regression
npm run test:integration                # clean install → pack → consumer → render → verify
node src/cli/main.ts render examples/benchmarks/c-street-food.ts
```

In the repository: the current status, evidence and known limitations are in `docs/v55/REPORT.md` (V5.5). Earlier
milestones are in `docs/v54/`, `docs/v53/`, `docs/EVIDENCE.md` and `docs/M8-BENCHMARKS.md`.

Known limitations (V5.5):
- Characters do not steer around each other or obstacles. `ACTORS_OVERLAP` and `ACTOR_IN_TABLE` say when.
- One table per scene.
- A handover is between two hands.
- Lip-sync is exact only with `phones` (from your TTS timing). From text it is approximate.
- Stickman and blocky use the simpler motion path: no object handling.
- No license has been chosen yet (`docs/LICENSING.md`).
