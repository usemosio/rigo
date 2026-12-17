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
| `@usemosio/rigo/three` | Browser (your Three.js) | Stable (v1), new in V5.4 | **Native integration:** characters as `THREE.Group`s in a scene, renderer and camera you own |
| `@usemosio/rigo/player` | Browser (WebGL) | Stable (v1) | Convenience: draw a scene into a canvas of its own; follow a host timeline (built on `@usemosio/rigo/three`) |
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
- `evaluateWorld(scene | spec): WorldEvaluation` evaluates a scene with one or several actors (see *Multi-actor
  scenes*); for a single-actor scene its only actor is exactly `evaluateScene(scene)`.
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
| `actors` | none | Multi-actor scene: `{ [id]: ActorSpec }` instead of `character` (see below) |
| `character` | required (or `actors`) | Character JSON (`character()` spec). A missing `hands` means `'articulated'` (the handling path). Other hands take the basic motion path (Experimental); actions the character cannot do are refused, see `capabilities()` |
| `start` | `{ at: [0, 0], facing: 0 }` | `facing` is a yaw in radians: 0 faces +z (towards the default camera), π/2 faces +x (screen right) |
| `walks` | none | `{ to: [x, z] \| 'table', at, face? }`. `'table'` (first walk only) picks the spot every object is reachable from (on the basic path: the spot in front of the table) |
| `table` | none | `{ center, size: [width, thickness, depth], yaw?, color? }` |
| `objects` | none | `{ id, shape, at, yaw?, look?, color? }`. Shapes: box, cylinder, sphere |
| `actions` | none | Handle `{ object, hand?, start, end, use?: 'show' \| 'drink', present? }` or gesture `{ gesture: wave \| point \| palm \| fist, hand?, start, end, target?, cycles? }`. One action per hand at a time (defaults: gestures R, objects L); an overlap on the same hand is refused |
| `looks` | none | `{ at: point \| objectId \| 'camera', start, end }` |
| `expressions` | none | `{ name, amount?, start, end }`; names: neutral, happy, joy, surprise, sad, angry, laugh |
| `blinks` | `'auto'` | Or times, or `false` |
| `speech` | none | `{ start, end?, text?, phones? }`. The mouth only; the audio belongs to the host. `phonesFromAlignment(alignment, offset)` turns TTS character timing (ElevenLabs "with timestamps" `alignment`) into exact `phones` |
| `camera` | `'follow'` | Orthographic keys (replaced by the player's `camera` option while set) `{ at, aim: body \| chest \| head \| hand \| table \| [x, y, z], size, angle?, lift? }` |
| `stage` | opaque warm background and floor | `{ background?: color \| 'transparent', floor?: color \| false, floorRadius?, floorCenter? }` |

### Acting style (Experimental, `acting`)

`SceneSpec.acting` or `ActorSpec.acting`: `'cartoon'`, or
`{ style: 'cartoon', energy?, auto?, cues?, poses?, keywords?, talk? }`.

The layer overrides the upper body's local rotations and recomputes forward kinematics. Legs and handling are
unchanged. It adds face, finger and `body.stretch` channels; `@usemosio/rigo/three` applies squash and stretch
about the ground point.
- `cues`: `{ pose: name | ActingPose, at, hold? }`; explicit cues win over automatic ones.
- `poses`: your own named poses.
- `keywords`: `{ words, pose }`, checked before the built-in ones.
- Exports: `ACTING_POSES`, `ACTING_POSE_NAMES`, `cuesFromSpeech(lines, seed, options)`, `actingProblems(options,
  duration)`, and the types `ActingOptions`, `ActingPose`, `ActingCue`.

`scene()` validates pose names, angle ranges and cue times. The layer is pure, so it is as deterministic and seekable
as the rest. The pose reference is in `skills/rigo/acting-style.md`.

### Multi-actor scenes

```ts
scene({ duration: 20, table, objects, actors: {
  arif: { character: arif, walks: [{ to: 'table', at: 0.6 }], looks: [{ at: { actor: 'joni' }, start: 3.6, end: 6.4 }],
          actions: [{ object: 'kopi', hand: 'L', use: 'drink', start: 7, end: 12.6 }] },
  joni: { character: joni, start: { at: [0, -0.75] }, actions: [{ gesture: 'wave', start: 3, end: 4.2, target: { actor: 'arif' } }] },
  ujang: { character: ujang, walks: [{ to: { actor: 'arif', distance: 1.15 }, at: 14.3 }] },
} })
```

- `ActorSpec` holds the per-character fields: `character`, `start`, `walks`, `actions`, `looks`, `expressions`,
  `blinks`, `speech`, `seed`. The table, the objects, the camera and the stage are shared.
- **Targets on other actors.** `{ actor, part? }` (`part`: head (default), chest, body, hand.L, hand.R).
  - `looks[].at`: the gaze follows the actor as they move.
  - `actions[].target`: wave, point and palm aim at where the actor is when the gesture starts.
  - `walks[].to = { actor, distance? }`: walks to `distance` metres (default 0.9) from where that actor is when the
    walk starts, and faces them.
- **Shared objects, one owner at a time.** While an actor handles an object, the world's prop transform is that
  actor's; otherwise the object stays where its last holder left it. Two actors handling the same object at
  overlapping times are refused, except a handover. `WorldEvaluation.owner(id, frame)` tells who holds it.
- **Handover** (new in V5.5). The giver's action has `give: { actor, at? }`; the receiver's has `from: '<giver>'` and
  only an `end` (its start is derived):

  ```ts
  joni: { …, actions: [{ object: 'cup', hand: 'R', start: 1, end: 6.5, give: { actor: 'arif' } }] },
  arif: { …, actions: [{ object: 'cup', hand: 'R', from: 'joni', end: 12.5, use: 'drink', place: [0.06, 0.8055, 0.13] }] },
  ```

  - The giver lifts the object from the table and carries it upright to the handover point. By default the point
    is between the two shoulders, below shoulder height and above the table; `at` sets it. The giver holds it
    there, still.
  - The receiver reaches for it and closes its grip just before the giver's fingers open. Its fingers close onto
    the object or the giver's hand, whichever comes first, so neither hand enters the other. It waits until the
    giver has let go, then shows or drinks.
  - At the end the receiver puts it down at `place`. By default that is the table under the handover point, a
    little towards the receiver.
  - Ownership changes once, when the giver's fingers have opened. The object never exists twice and never jumps.
  - `HANDOVER_INCOMPLETE` (error): either hand cannot reach the point. It gives how far apart the two stand and
    how close they must be.
  - Refused, with the fix in the message:
    - a receive with a `start`;
    - a give without a matching receive, or the other way round;
    - a give that also drinks, presents or places;
    - a receive that ends too early;
    - a handover in a single-actor scene.
- **`place`** (any object action, single- or multi-actor): put the object down somewhere else on the table instead
  of where it was taken from.
- **Refused with a message that names the field:** unknown or self targets, walks towards actors that form a
  cycle, and overlapping use of one hand.
- **Evaluation.** Each actor is evaluated by `evaluateScene()`, so the motion is the same as in a single-actor
  scene. An actor that looks or gestures at others is evaluated twice: first for its motion, then with targets on
  the other actors' motion. Walks towards actors are resolved before either pass.
- **Space diagnostics** (warnings, sampled every 0.1 s):
  - `ACTORS_OVERLAP`: two bodies pass through each other;
  - `ACTOR_IN_TABLE`: a body goes through the table.

  Each names the time and how to fix it. Characters do not steer around each other or around obstacles on their
  own: walks go straight to their floor point.
- **Not supported yet:**
  - automatic path finding or steering around actors and obstacles;
  - several tables;
  - handing over between more than two hands at once;
  - one actor reacting automatically to another (direct reactions with times).
- **Composition.** Per actor, these run together: walking, speaking, gaze, expressions, and one action per hand,
  for example walking while waving, holding a cup while waving with the other hand, or speaking while pointing.

## `@usemosio/rigo/three` (Stable v1, new in V5.4)

Rigo characters as ordinary Three.js objects. The host owns:
- the renderer and the canvas;
- the camera, the lights and the environment;
- post-processing;
- the master timeline.

Rigo owns the characters and their performance. It creates no canvas, no renderer, no scene, no loop and no clock.

```ts
import { createCast } from '@usemosio/rigo/three'
const cast = createCast(story, { castShadow: true, blobShadows: false })   // evaluation runs once, here
world.add(cast.object)                                                     // any THREE.Scene or THREE.Group
function renderAt(t) { cast.evaluate(t); renderer.render(world, camera) } // pure: any t, any order
```

- `createActor(characterSpec | sceneSpec | scene | evaluation, options?)` gives one actor. A bare character idles.
- `createCast(sceneSpec | scene | worldEvaluation, options?)` gives every actor of a scene plus its furniture.
- `Actor` members:
  - `object`: a `THREE.Group`;
  - `evaluate(seconds)`, `evaluateFrame(frame)`, `apply(frame)`;
  - `socket(name, out?)`, in world space; names are `grip.L`, `grip.R`, `head.center`, `head.top`, `chest.front`,
    `sole.L`, …;
  - `sockets`, `dispose()`, `disposed`.
- `Cast` members: `object`, `actors`, `props`, `evaluate`, `evaluateFrame`, `bindProp(id, yourObject3D)`,
  `dispose()`, `disposed`, `evaluation`.
- **Transforms.** The host may move, rotate and scale `actor.object` and `cast.object`; Rigo never writes their
  own transform, only their children. Scene coordinates (start points, walks, the table, objects) are the local
  coordinates of that object: metres, y up, floor at y = 0. Root motion (walking) moves the body inside it.
  Sockets are returned in world space through the parent transforms.
- **Depth, lights and shadows.** Depth, lights and shadows are the host's, because the characters are ordinary
  meshes in its scene.
  - Rigo uses standard materials (MeshStandard and MeshToon).
  - `castShadow` and `receiveShadow` opt into shadow maps.
  - `blobShadows: false` turns off Rigo's soft contact shadows when the host draws real ones.
- **Objects.** By default Rigo draws the scene's table and objects. `furniture: { table: false }` leaves the table
  to the host (put the host's at the same place). `bindProp(id, obj)` makes a host mesh follow an object and hides
  Rigo's model of it.
- **Disposal.** `dispose()` frees only the geometry and materials Rigo made, detaches the group and is idempotent.
  The host's objects, bound props and renderer are never disposed. Using an actor after disposal throws.
- **three.js.** A required peer dependency, `>=0.170 <0.188` (tested r172 and r187; Mosio pins r187). Rigo
  imports `three` and `three/examples/jsm/geometries/RoundedBoxGeometry.js`. Keep both external when you bundle, so
  your app and Rigo share one three.js. In a Mosio scene the import map maps them to `/_lib/three@0.187.0/…`.
- **Timing.** `evaluate()` needs no camera and keeps no history, so independent render workers give identical
  frames.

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
- `player.world` (every actor) and `player.cast` (the Three.js objects) expose the shared implementation. A
  multi-actor scene plays like a single-actor one; its orthographic camera keys can name the actor an aim refers
  to (`actor`).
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

There are two ways to embed Rigo in Mosio.
- **Native (recommended with a 3D world).** Add a cast to the `mosio-three` scene:
  - `createCast(story)` in `setup(ctx)`, which runs under Mosio's frame barrier;
  - `ctx.scene.add(cast.object)`;
  - `cast.evaluate(t)` in `update(t)`.

  One renderer, one camera, shared depth and shadows. Bundle the Rigo layer as an ES module with `three` external.
  Example: `examples/mosio/warung-kopi`.
- **Layer.** `mountMosio(canvas, scene)` draws into a transparent canvas of its own above or below HTML layers.

`mountMosio()` implements all of this. The Rigo layer is an esbuild bundle that ships with the Mosio project as a
shared asset (`shared/rigo-*.js`); no CDN is needed. It carries its own three.js, independent of the version Mosio
pins for `mosio-three`.

**Transparency.** `background: 'transparent'` gives a premultiplied-alpha canvas; the layers behind it (HTML, CSS,
SVG, a 3D canvas) show wherever Rigo draws nothing. **Deterministic seeking.** `seek(t)` depends only on `t`, so
`"seek": "direct"` is safe: frames requested out of order are pixel-identical to a sequential replay.

Verified (V5.4, `node tools/mosio-clean.ts warung-kopi` with `MOSIO_BIN`): the four-character native project from
a clean install of the tarball passes check, frames (direct = replayed hashes), stills and render. The render used
3 workers that each seek independently.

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
