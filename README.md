# Mosio Character · prototype

A TypeScript framework in which a coding agent designs original actors and directs **one reusable performance**
across radically different visual styles: a procedural 3D grandpa, a 3D stroke stickman, an illustrated Canvas card,
and any actor you register yourself.

> **Status: isolated prototype.** Built without a Mosio checkout. Host integration (HyperFrames clock, player,
> inspector) is **unverified**; see `docs/EVIDENCE.md`.

## Quick start

```bash
npm install                     # three, esbuild, typescript (Chromium + ffmpeg must already be on the machine)
npm test                        # evaluator tests: determinism, contacts, diagnostics, isolation
npm run preview                 # http://127.0.0.1:5173/?ui=1 (scrub, play, manual action/expression, orbit, zoom)
npm run still -- --frame 207    # out/stills/cup-scene-1080x1920-f207.png
npm run render                  # out/video/cup-scene-1080x1920.mp4 (H.264, yuv420p, faststart, 24 fps, silent)
npm run render -- --size 1920x1080
npm run verify                  # audit.json + MP4 checks with the supplied fixtures/verify.mjs
```

Every command takes `--shot <file>` (default `examples/cup-scene.ts`). Useful flags:
`--cast lead=stickman|beanVendor|grandpa` (swap actors without editing the shot), `--size WxH`,
`--camera shop|fixed|closeup|orbit:<azimuth>:<elevation>`, `--frames 0,48,207`, `--chunks 3` (parallel export, joined in order).

## Use it as a library

```bash
npm run build:lib          # dist/ (ESM + .d.ts)
npm pack                   # mosio-character-0.1.0.tgz (private: not published)
npm install ./mosio-character-0.1.0.tgz three        # in your app (+ @types/three for TypeScript)
npm run test:package       # does exactly that in an empty project and renders a frame
```

| Import | What | Needs |
|---|---|---|
| `mosio-character` | evaluator (`compile`, `sample`), author API (`shot`, `cupScene`, `performance`, cameras), recipes (`grandpa`, `stickman`, `beanVendor`), `registerVerb` | nothing (runs in Node) |
| `mosio-character/render` | `mount`, `boot`, `registerAdapter`, `buildStage` | browser + `three` |
| `mosio-character/actors/<grandpa\|stickman\|beanVendor>/three` | one built-in adapter each; import only the actors you cast | browser + `three` |

```ts
import { shot, cupScene, shopCamera, stickman } from 'mosio-character'
import { boot } from 'mosio-character/render'
import 'mosio-character/actors/stickman/three'

boot(shot({ fps: 24, frames: 336, size: [1080, 1920], seed: 1729, cast: { lead: stickman() }, performance: cupScene('lead'), camera: shopCamera() }))
```

## Write a shot (one file)

```ts
// examples/cup-scene.ts
import { shot, cupScene, shopCamera } from '../src/shot.ts'
import { grandpa } from '../src/actors/grandpa/recipe.ts'

const cast = { lead: grandpa({ shirt: 'red-plaid' }) }
export default shot({
  name: 'cup-scene', fps: 24, frames: 336, size: [1080, 1920], seed: 1729,
  cast, performance: cupScene('lead'), camera: shopCamera(),
})
```

No render loop, joint math, browser automation or ffmpeg script is needed by the author.

### Change the actor
Replace the recipe: `const cast = { lead: stickman() }` (from `src/actors/stickman/recipe.ts`), `beanVendor()`, or your own.
The performance and camera stay untouched. Actors without some ability (e.g. no hands) get explicit fallbacks or a
diagnostic, never silent failure.

### The cup scene timeline (fixtures.json, 24 fps, 336 frames)

| frames | verb | | frames | verb |
|---|---|---|---|---|
| 0–48 | `wave {hand: right, gaze: camera}` | | 176–208 | `reach {hand: right, target: cup.handle}` |
| 48–144 | `walkTo {target: destination}` | | 208–268 | `grip` (with `lift` 212–236, `lower` 244–268) |
| 104–148 | `lookAt {target: cup.handle}` | | 268–280 | `release` |
| 144–168 | `turn {face: +Z}` | | 280–336 | `react {emotion: joy}` |
| 154–193 | `react {emotion: surprise}` | | | |

### Diagnostics
`still` and `render` print plan diagnostics to the terminal (`[warning] lead UNSUPPORTED_CAPABILITY @frame 176: ...`):
capability gaps and fallbacks, unreachable targets, inserted approach steps. The render summary JSON repeats them
(`planDiagnostics`, `frameDiagnostics`), and per-frame codes are in `out/video/<name>.frames.json`.
An actor without hands (the radio) cannot pick up the cup: you will see `UNSUPPORTED_CAPABILITY` for reach/grip/release.

`npm run verify` checks the fixture benchmark (grandpa, stickman, beanVendor audit + the two cup-scene MP4s); it does not audit custom shots.

### Change timing or add tracks
`cupScene('lead', { edit: tracks => tracks.map(...) })` receives the fixture tracks as tuples
`[verb, startFrame, endFrame, options]` (zero based, end exclusive). Or write your own with
`performance('lead', [[verb, start, end, opts], ...], { frames, world })`. The shot's `frames` must cover the score.

Verbs: `idle`, `wave {hand, gaze}`, `walkTo {target, faceTravel}`, `march`, `turn {face: '+Z'|'-X'|targetId}`,
`lookAt {target}`, `point {hand, target}`, `talk`, `panic`, `react {emotion, weight}`, `express {emotion}`,
`reach {hand, target, approach?: 'none'}`, `grip {hand, target}`, `lift {delta}`, `lower {delta}`, `release {hand}`, `hold`.
Emotions: `happy`, `surprise`, `sad`, `angry`, `laugh`, `joy`, `neutral`.
Targets are ids from the world (`start`, `destination`, `camera`) or prop sockets (`cup.handle`).

### Camera
`shopCamera({ closeUps: [{ from, to }] })` tracks the lead and recomposes for portrait/landscape; `closeUps`
pushes in on the face between two frames (e.g. `{ from: 150, to: 200 }` around the surprise at 154).
Also `fixedCamera()`, `orbitCamera({ azimuth, elevation })`, `keyedCamera([...])`, or any function
`(frame, ctx) => ({ pos, look, fov })`. The camera never changes the pose.

### Outfits
`withStyle(recipe, { hat: { kind: 'beret', side: 'left' } })` or factory options (`grandpa({ shirt: 'green-plaid', raincoat: true })`).
Style changes never change motion.

## Add your own actor or gesture (no core edits)

See `examples/extensions/radio.ts`: a recipe (pure data), `registerVerb()` for new gestures and fallbacks, and
`registerAdapter('<recipe id>', factory)` for its look. List the module in `shot({ modules: ['examples/extensions/radio.ts'] })`.

## Layout

```
src/core/       evaluator: math, rig, score, footsteps, IK, gestures, compile(), sample()   (no DOM / Three.js)
src/actors/*/   recipe.ts (data) + three.ts (adapter) per actor; independent of each other
src/render/     adapter contract, shop stage, runtime (seek-only clock), boot (page + HyperFrames bridge)
src/shot.ts     author API: shot(), cupScene(), performance(), cameras
tools/          build, preview, render (temporary ffmpeg bridge), audit, verify, evidence, profile
examples/       cup-scene, stickman-alone, trio, expressions, legacy-duo, extensions/
test/           node:test suites
docs/           M0 baseline, evidence report, contract changes, checkpoint
```
