# Rigo public API contract (alpha, contract version 1)

Rigo is a procedural character animation engine for AI agents. Mosio is its primary host: Mosio owns the master
timeline, the composition and the final video; Rigo owns the character's animation and its rendering into a canvas.

This page lists what consumer code may rely on. Anything not listed is internal and may change without notice.

## Stability tiers

| Tier | Meaning |
|---|---|
| **Stable (v1)** | Kept working across releases. Changes are additive: new optional fields and new functions only. Renamed or removed fields first go through a deprecation release that still accepts the old form. |
| **Experimental** | Works and is tested, but its shape may change in a minor release. Named in the docs and types with "Experimental". |
| **Internal** | Not part of the contract, even if it can be imported (for example `evaluation.performance`). |

## Entry points

| Import | Runs in | Tier | What it is for |
|---|---|---|---|
| `@usemosio/rigo/scene` | Node and browser; no DOM | Stable (v1) | Describe a scene and evaluate it as a pure function of time |
| `@usemosio/rigo/player` | Browser (WebGL) | Stable (v1) | Draw a scene into a canvas the host provides; follow a host timeline |
| `@usemosio/rigo` → `character()` | Node and browser | Stable (v1) | The character description used by scenes |
| `rigo` CLI on a scene file | Node + Playwright + ffmpeg | Stable (v1) | `verify core`, `still`, `render`, `verify full`, `preview` |
| `@usemosio/rigo` → `shot()`, `performance()`, verbs; `@usemosio/rigo/render` → `mount()` | as before | Stable (as before) | The multi-actor, multi-style shot API (stickman, grandpa, bean card, custom anatomies) |
| `@usemosio/rigo/locomotion`, `@usemosio/rigo/figure`, `@usemosio/rigo/model` | | Experimental | Building blocks under the scene path |
| `@usemosio/rigo/player/boot` | Browser | Internal | The page the CLI builds for a scene file |

## `@usemosio/rigo/scene` (Stable v1)

- `scene(spec: SceneSpec): Scene` validates the spec and fills the defaults. A mistake throws a message that names
  the field, for example `scene: actions[2] takes "teh", which is not in objects (cup)`.
- `evaluateScene(scene | spec): SceneEvaluation` runs the expensive part once: planning, locomotion simulation and
  caching. Afterwards these are pure and order-independent:
  - `sample(frame)`: fractional frames are allowed;
  - `sampleAt(seconds)`: clamped to the scene;
  - `view(frame, aspect)`.
- Also stable: `isScene`, `phonesFromText` and the types `SceneSpec`, `Scene`, `SceneObject`, `SceneTable`,
  `SceneAction`, `HandleObject`, `Gesture`, `Walk`, `Look`, `ExpressionCue`, `SpeechLine`, `Phone`, `CameraKey`,
  `CameraAim`, `View`, `SceneFrame`, `SceneEvaluation`.
- **Experimental:** `SceneFrame.metrics`, `SceneEvaluation.steps`, `SceneEvaluation.diagnostics` (the codes are
  stable; the messages are not), and `phonesFromText` accuracy.
- **Internal:** `SceneEvaluation.performance`.

`SceneSpec` v1 fields. Times are in seconds, lengths in metres, angles in radians. World axes: x to the right in the
default camera, y up, z towards the default camera; the floor is y = 0.

| Field | Default | Notes |
|---|---|---|
| `version` | `1` | Another value is refused |
| `duration` | required | Seconds |
| `fps` | `30` | The scene clock (Mosio's rate). Hosts may seek any time |
| `size` | `[1080, 1920]` | Pixels for rendering and export |
| `seed` | `1` | Gait variation and auto blinks |
| `name` | file name | Output names |
| `character` | required | `character()` spec. Articulated hands are always used; another `hands` value is refused |
| `start` | `{ at: [0, 0], facing: 0 }` | |
| `walks` | none | `{ to: [x, z] \| 'table', at, face? }`. `'table'` (first walk only) picks the spot every object is reachable from |
| `table` | none | `{ center, size: [width, thickness, depth], yaw?, color? }` |
| `objects` | none | `{ id, shape, at, yaw?, look?, color? }`. Shapes: box, cylinder, sphere |
| `actions` | none | Handle `{ object, hand?, start, end, use?: 'show' \| 'drink', present? }` or gesture `{ gesture: wave \| point \| palm \| fist, hand?, start, end, target?, cycles? }` |
| `looks` | none | `{ at: point \| objectId \| 'camera', start, end }` |
| `expressions` | none | `{ name, amount?, start, end }`; names: neutral, happy, joy, surprise, sad, angry, laugh |
| `blinks` | `'auto'` | Or times, or `false` |
| `speech` | none | `{ start, end?, text?, phones? }`. The mouth only; the audio belongs to the host |
| `camera` | `'follow'` | Orthographic keys `{ at, aim: body \| chest \| head \| hand \| table \| [x, y, z], size, angle?, lift? }` |
| `stage` | opaque warm background and floor | `{ background?: color \| 'transparent', floor?: color \| false, floorRadius?, floorCenter? }` |

## `@usemosio/rigo/player` (Stable v1)

- `createPlayer(canvas, scene | spec | evaluation, options?): Promise<Player>` resolves when the first frame has been
  drawn. Options: `width`, `height`, `pixelRatio` (default 1), `background` (a colour or `'transparent'`), `floor`,
  `antialias`.
- The `Player` has these members:
  - `seek(seconds)` and `renderFrame(frame)` draw that moment; they are pure, and work in any order and at any rate;
  - `fps`, `frames`, `duration`, `width`, `height`, `canvas`, `evaluation`;
  - `setView(adjust | null)` (preview: orbit, zoom, aim);
  - `resize(width, height, pixelRatio?)`;
  - `resources()`;
  - `dispose()`: idempotent; it releases the GPU memory and the WebGL context, and later use throws;
  - `disposed`.
- `connectMosio(player, { host?, offset? })` subscribes to `window.__mosio.onSeek((t) => …)` (see below).
- The renderer never starts a loop, never reads the clock and keeps no history. A transparent player is a
  premultiplied-alpha canvas; place it in the page like any other layer.
- WebGL missing: it throws. It never falls back to another renderer, and exports refuse frames that were not drawn by
  the scene player.

## Mosio integration

The contract followed is the one in Mosio's composition guide (`get_composition_guide`, Format section):
- a scene file is an HTML page the size of the video;
- motion lives on a paused GSAP timeline registered with `window.__mosio.timeline(tl)`;
- other libraries "pause their own loop and draw from `window.__mosio.onSeek((t) => ...)` (t in seconds)";
- no `requestAnimationFrame`, timers, `Date` or `Math.random` in the scene;
- the default scene rate is 30 fps.

`connectMosio()` implements exactly this.

Verified so far:
- the contract, locally, through `examples/consumers/pak-arif-short/host/mosio-contract-host.js` (a stand-in that
  implements those two calls);
- preview and MP4 export through that host.

**Not yet verified:**
- a render on Mosio's own servers. The library bundle (~2 MB) is not published to a CDN yet, so a Mosio project
  cannot load it;
- Mosio's handling of WebGL canvases on its CPU renderer. The guide advises against heavy custom WebGL; Rigo uses
  three.js, which the guide pins as an allowed library;
- how Mosio waits for asynchronous library initialisation. Rigo's `createPlayer` is effectively synchronous after the
  bundle loads: it yields one microtask and then computes and draws frame 0.

## Changing the contract

- Additive changes ship in any release.
- A breaking change to a Stable field needs a new `version` of the scene format. The previous version stays readable
  for at least one release, with a deprecation diagnostic.
- `examples/consumers/pak-arif-short` is the compatibility fixture. Every release must pass
  `node tools/consumer-short.ts` against its **unchanged** source.
