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
| `@usemosio/rigo` → character system (`validateCharacter`, `saveCharacter`, `loadCharacter`, `generateCharacter`, `capabilities`, …) | Node and browser | Stable (v1), new in V5.3 | Versioned character JSON `rigo.character/1`, foundations, seeded generation, capability discovery |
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
- **Experimental:** `SceneEvaluation.motionPath` (`'handling'` or `'basic'`) and the basic motion path itself.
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
| `character` | required | Character JSON (`character()` spec). A missing `hands` means `'articulated'` (the handling path). Other hands take the basic motion path (Experimental); actions the character cannot do are refused, see `capabilities()` |
| `start` | `{ at: [0, 0], facing: 0 }` | |
| `walks` | none | `{ to: [x, z] \| 'table', at, face? }`. `'table'` (first walk only) picks the spot every object is reachable from (on the basic path: the spot in front of the table) |
| `table` | none | `{ center, size: [width, thickness, depth], yaw?, color? }` |
| `objects` | none | `{ id, shape, at, yaw?, look?, color? }`. Shapes: box, cylinder, sphere |
| `actions` | none | Handle `{ object, hand?, start, end, use?: 'show' \| 'drink', present? }` or gesture `{ gesture: wave \| point \| palm \| fist, hand?, start, end, target?, cycles? }` |
| `looks` | none | `{ at: point \| objectId \| 'camera', start, end }` |
| `expressions` | none | `{ name, amount?, start, end }`; names: neutral, happy, joy, surprise, sad, angry, laugh |
| `blinks` | `'auto'` | Or times, or `false` |
| `speech` | none | `{ start, end?, text?, phones? }`. The mouth only; the audio belongs to the host |
| `camera` | `'follow'` | Orthographic keys (replaced by the player's `camera` option while set) `{ at, aim: body \| chest \| head \| hand \| table \| [x, y, z], size, angle?, lift? }` |
| `stage` | opaque warm background and floor | `{ background?: color \| 'transparent', floor?: color \| false, floorRadius?, floorCenter? }` |

## `@usemosio/rigo/player` (Stable v1)

- `createPlayer(canvas, scene | spec | evaluation, options?): Promise<Player>` resolves when the first frame has been
  drawn. Options: `width`, `height`, `pixelRatio` (default 1), `background` (a colour or `'transparent'`), `floor`,
  `antialias`, and **Experimental** `camera: (seconds) => { position, target, fov, up?, near?, far? }` (see below).
- The `Player` has these members:
  - `seek(seconds)` and `renderFrame(frame)` draw that moment; they are pure, and work in any order and at any rate;
  - `fps`, `frames`, `duration`, `width`, `height`, `canvas`, `evaluation`;
  - `setView(adjust | null)` (preview: orbit, zoom, aim);
  - `resize(width, height, pixelRatio?)`;
  - `resources()`;
  - `dispose()`: idempotent; it removes the player's host subscriptions, releases the GPU memory and the WebGL
    context, and later use throws. A disposed canvas cannot hold a new player (browsers refuse to restore a released
    context): use a new `<canvas>`;
  - `disposed`.
- Creating a player on a canvas that already has one retires the old player (its subscriptions and GPU memory) and
  reuses the context. A failed setup cleans up after itself and leaves the canvas usable.
- `connectMosio(player, { host?, offset? })` draws from `window.__mosio.onSeek((t) => …)` and returns `stop()`.
  Mosio's `onSeek` has no unsubscribe: the listener goes inert on `stop()` or `dispose()`; a host whose `onSeek`
  returns a function is unsubscribed for real. Mounting again never adds a second live listener.
- `mountMosio(canvas, scene, options & { host?, offset? })`: `createPlayer` + `connectMosio` under Mosio's
  frame-ready barrier (`__mosio.delayFrame('rigo:setup')`), so the first captured frame waits for the character.
  A setup failure is reported as `__mosio.fail('E_RIGO_SETUP', message)` instead of an empty layer.
- **Host camera (Experimental).** With `camera`, the player draws with the host's perspective camera instead of the
  scene's orthographic keys. Units are the scene's world units (metres, y up, floor y = 0). Pass the same pure
  function to the host's 3D layer (for example `mosio-three`) and the character stands in that world: same
  perspective, same camera moves, shared coordinates. Place the character with `start`/`walks` in those coordinates.
- The renderer never starts a loop, never reads the clock and keeps no history. A transparent player is a
  premultiplied-alpha canvas; place it in the page like any other layer.
- WebGL missing: it throws. It never falls back to another renderer, and exports refuse frames that were not drawn by
  the scene player.

## Mosio integration

The contract followed is the one in Mosio's composition guide and its runtime (`window.__mosio`):
- a scene file is an HTML page the size of the video;
- motion lives on a paused GSAP timeline registered with `window.__mosio.timeline(tl)`;
- other libraries pause their own loop and draw from `window.__mosio.onSeek((t) => ...)` (t in seconds);
- frames wait for `__mosio.delayFrame(label).done()`; `__mosio.fail(code)` marks a frame as failed;
- no `requestAnimationFrame`, timers, `Date` or unseeded `Math.random` in the scene; the default rate is 30 fps.

`mountMosio()` implements all of this. The Rigo layer is an esbuild bundle that ships with the Mosio project as a
shared asset (`shared/rigo-*.js`); no CDN is needed. It carries its own three.js, independent of the version Mosio
pins for `mosio-three`.

**Transparency.** `background: 'transparent'` gives a premultiplied-alpha canvas; the layers behind it (HTML, CSS,
SVG, a 3D canvas) show wherever Rigo draws nothing. **Deterministic seeking.** `seek(t)` depends only on `t`, so
`"seek": "direct"` is safe: frames requested out of order are pixel-identical to a sequential replay.

Verified (V5.2.1, `node tools/joni-clean.ts` with `MOSIO_BIN` set, against the Mosio CLI built from source):
- `examples/mosio/joni-taman` installed from the packed tarball in a clean folder, then `mosio check`, `mosio frames`,
  `mosio stills` and `mosio render` all pass;
- frame hashes of a replayed sequence equal those of the same frames requested in scrambled order (direct seek);
- the shared perspective camera between `mosio-three` and Rigo (visual inspection of stills and the render).

**Not yet verified:**
- a render on Mosio's hosted (cloud) renderer: only the local CLI was run;
- WebGL behaviour on a CPU-only (software) renderer in Mosio's cloud; locally Chromium uses its own GL;
- `camera` combined with the scene's orthographic framing helpers (`view()` is orthographic only).

## Character system (`@usemosio/rigo`, new in V5.3)

A character is plain, versioned JSON (`"schema": "rigo.character/1"`); existing definitions without the field stay
valid. The parameter table `CHARACTER_PARAMS` is the single source for validation, documentation
([CHARACTER-SCHEMA.md](CHARACTER-SCHEMA.md), [character.schema.json](character.schema.json)) and UIs.

| Function | Tier | What it does |
|---|---|---|
| `validateCharacter(json)` | Stable | `{ ok, diagnostics }`; each diagnostic has `code`, `severity`, `path`, `message`, `fix?` |
| `saveCharacter(spec)` / `loadCharacter(json)` | Stable | Stable, sorted JSON text; load validates and throws on errors |
| `characterSchema()`, `CHARACTER_PARAMS`, `CHARACTER_RULES`, `paramAt(path)` | Stable | Names, labels, types, defaults, options, min/max, tested ranges, groups, dependencies |
| `FOUNDATIONS`, `fromFoundation(name, fields)` | Stable | `stylized`, `cartoon`, `stickman`, `blocky` starting definitions |
| `generateCharacter({ foundation, seed, overrides?, id? })` | Stable | Seeded (no `Math.random`); the same seed and `GENERATOR.version` give the same JSON; overrides win; invalid results throw |
| `capabilities(spec)` | Stable (fields); Experimental (notes) | Motion path, hands, per-action support (`full`, `simplified`, `unsupported`), objects, expressions, lip-sync, attachments, customization |

Motion: characters with articulated hands use the V5.1 handling path (adopted locomotion, grasp, upper body).
Others use the basic path (Experimental): the scene's walks, gestures, looks, expressions and speech are mapped to the
existing `shot()` verbs. `scene()` refuses any action the character cannot do, naming the action, the motion path and
the reason; nothing is substituted. The matrix for the four foundations: `examples/foundations/CAPABILITIES.md`.

## Changing the contract

- Additive changes ship in any release.
- A breaking change to a Stable field needs a new `version` of the scene format. The previous version stays readable
  for at least one release, with a deprecation diagnostic.
- `examples/consumers/pak-arif-short` is the compatibility fixture. Every release must pass
  `node tools/consumer-short.ts` against its **unchanged** source.
