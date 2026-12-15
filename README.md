# Rigo by Mosio — Characters for Agents

Rigo is a TypeScript character-animation framework for AI coding agents. Write an original character in a few lines,
direct it with semantic actions (walk, sit, carry, hand over, point, speak, react), preview it, inspect exact frames,
and render an MP4 — all from code, deterministically (any frame, any order, same pixels).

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

In the repository: status, measurements and known limitations in `docs/EVIDENCE.md` and `docs/M8-BENCHMARKS.md`.
