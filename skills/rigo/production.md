# Video production: several characters in your own Three.js world

Orientation: yaw (`start.facing`, `walks[].face`) is in radians about the vertical axis. 0 faces +z (towards the
default camera), π/2 faces +x (screen right), −π/2 faces −x, π faces away.

Separate the layers so each can change without touching the others:

| Layer | Where | Changes without touching |
|---|---|---|
| Identity and look | `characters/*.character.json` | motion, cameras |
| Performance (who does what, when) | `story.ts`: `scene({ actors })` | the world, the cameras |
| World (set, lights) | your Three.js code or the Mosio scene | the performance |
| Cinematography (shots and cuts) | a camera function of `t` | the performance |
| Typography, audio, composition | Mosio, HTML, GSAP | everything above |

## 1. The story: one scene, several actors

```ts
import { scene } from '@usemosio/rigo/scene'
import { loadCharacter } from '@usemosio/rigo'
import arif from './characters/arif.character.json' with { type: 'json' }   // tsconfig: "resolveJsonModule": true
export default scene({
  duration: 20, fps: 30, size: [1280, 720],
  table: { center: [0, 0.735, 0], size: [1.6, 0.046, 0.5] },
  objects: [{ id: 'kopi', shape: { kind: 'cylinder', radius: 0.036, height: 0.095 }, at: [0.18, 0.8055, 0.06], look: 'cup' }],
  actors: {
    arif: { character: loadCharacter(arif).spec, start: { at: [-3.4, 1.6], facing: Math.PI / 2 },
      walks: [{ to: 'table', at: 0.6 }, { to: { actor: 'ujang', distance: 1.15 }, at: 14.3 }],
      looks: [{ at: { actor: 'joni' }, start: 3.6, end: 6.4 }],
      actions: [{ object: 'kopi', hand: 'L', use: 'drink', start: 7, end: 12.6 }, { gesture: 'palm', hand: 'R', start: 16, end: 18.6, target: { actor: 'ujang' } }],
      expressions: [{ name: 'surprise', amount: 1, start: 12.9, end: 14.6 }],
      speech: [{ start: 16.1, end: 17.5, text: 'Waduh, maaf, Jang!' }] },
    joni: { character: joni, start: { at: [0, -0.75] }, looks: [{ at: { actor: 'arif' }, start: 1.6, end: 12.6 }] },
    ujang: { character: ujang, start: { at: [1.9, 1.05], facing: -1.2 }, actions: [{ gesture: 'point', start: 11.2, end: 13.4, target: { actor: 'arif' } }] },
  },
})
```

- Targets on actors use `{ actor: 'id', part? }`.
  - The gaze follows a moving actor.
  - A gesture aims where the actor is when it starts.
  - `walks[].to: { actor, distance }` stops near them, facing them.
- **Compose:** walking, speaking, gaze and expressions run together, with one action per hand at a time.
  Overlapping use of one hand is refused; the message gives the fix.
- **Objects:** one owner at a time. To hand one over:

  ```ts
  cashier: { actions: [{ object: 'cup', hand: 'R', start: 1, end: 6.5, give: { actor: 'guest' } }] },
  guest:   { actions: [{ object: 'cup', hand: 'R', from: 'cashier', end: 12.5, use: 'drink' }] },   // no start: derived
  ```

  - Stand them so that their shoulders are at most about 0.85 m apart; 0.9 m is the edge, where a handover can
    fail. `HANDOVER_INCOMPLETE` says how much closer they must be.
  - Objects need about 8 cm of height for a side grip: a flat box fails with `BLOCKED_APPROACH`, and the message
    says so. Cylinders (cups, bottles, cans) are the most reliable.
  - The giver holds the object out from about 2.2 s into its action. Make that moment readable: a close-up of the
    hands (`aim: [x, y, z]` at the handover point), with both actors looking at the object or at each other.
  - `place: [x, y, z]` on the receiver's action puts the object down somewhere else on the table.
- **Diagnostics:** `evaluateWorld(story).diagnostics` (or `npx rigo verify core story.ts`) lists items of the form
  `{ code, severity: 'info' | 'warning' | 'error', actor, frame, target?, observed?, unit?, suggestion }`.
  - `frame` is a frame number at the scene's fps, and `suggestion` says what to change.
  - `verify core` prints the same codes with a `PLAN_` prefix (`PLAN_UNREACHABLE_TARGET`); search the docs without
    the prefix.
  - The approach margins (`APPROACH_MARGIN`, `APPROACH_CLEARANCE`) are measured against the other objects, the table
    and the sleeve.
- **A prop's position** (for a camera that follows the object):
  `cast.props[id].getWorldPosition(new THREE.Vector3())`. Use `cast.actors[id].socket('head.center')` for a point on
  a character (sockets: `actor.sockets`).
- **Rendering your own world to MP4.** Make `renderAt(t)` a pure function in your page, then capture it frame by
  frame:

  ```js
  // render.mjs — node render.mjs (page.html loads your bundle and defines window.renderAt)
  import { createRequire } from 'node:module'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process'
  const { chromium } = createRequire(import.meta.url)('playwright')
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-gl=angle'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); await page.goto('file://' + process.cwd() + '/page.html')
  fs.mkdirSync('frames', { recursive: true }); const FPS = 30, N = 16 * FPS
  for (let f = 0; f < N; f++) { const png = await page.evaluate(t => { window.renderAt(t); return document.querySelector('canvas').toDataURL('image/png') }, f / FPS)
    fs.writeFileSync(`frames/f${String(f).padStart(4, '0')}.png`, Buffer.from(png.split(',')[1], 'base64')) }
  await browser.close()
  execFileSync('ffmpeg', ['-y', '-framerate', String(FPS), '-i', 'frames/f%04d.png', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', 'out.mp4'])
  ```

  Use `WebGLRenderer({ preserveDrawingBuffer: true })` so that `toDataURL` reads the frame. Add audio with a second
  ffmpeg input. Mosio does all of this for you (`mosio render`).
- **Checking a video your own renderer made** (Three.js, Mosio). `rigo verify full` compares against a render by
  Rigo's own player, so it cannot check your MP4. Check these instead:
  1. `diagnostics` has no warnings or errors you did not expect.
  2. A few frames sampled in a scrambled order give the same pixels as in order (your renderer must be a pure
     function of t).
  3. Stills of every shot, which you look at: faces, hands at the objects, nothing inside a body, no back of a head
     in a close-up.
  4. The audio, captions and cuts line up with the `speech` times.
- **Editing a line changes more than the mouth.** The acting layer and the listeners' nods and gaze come from the
  words. With `acting`, a new text can move that speaker's arms for the length of the line (`acting: { style:
  'cartoon', quiet: [{ start, end }] }` keeps the arms still for a line; `auto: false` keeps only your own `cues`).
  Through gaze and the
  handover point, the other characters can shift by a few millimetres around it. A colour change moves nothing.
- **Space:** characters do not steer around each other or the table. `ACTORS_OVERLAP` and `ACTOR_IN_TABLE` warn
  with the time; move a start point or a walk, or time the walks so they do not cross.
- **Object handling** needs articulated hands (`stylized`, `cartoon`). Keep the table top near 0.735 m, or about
  half the character's height, and the object near the front edge. `npx rigo verify core` fails with
  `UNREACHABLE_TARGET` or `BLOCKED_APPROACH` when a take cannot happen, and suggests a fix.

## 2. Into your Three.js scene

```ts
import { createCast } from '@usemosio/rigo/three'
const cast = createCast(story, { castShadow: true, blobShadows: false })   // the expensive part, once
world.add(cast.object)                       // move/rotate/scale cast.object freely; Rigo writes only its children
function renderAt(t: number) {
  cast.evaluate(t)                           // pure: any t, any order, no clock, no loop
  const face = cast.actors.arif.socket('head.center')   // world-space point to aim a camera at
  camera.position.set(face.x - 1.4, face.y + 0.3, face.z - 0.5); camera.lookAt(face)
  renderer.render(world, camera)
}
```

- Bundle with `three` external (`esbuild --external:three --external:'three/*'`), so there is one three.js.
- `furniture: { table: false }` leaves the table to you: build yours at the same centre and size.
- `cast.bindProp('kopi', myMesh)` makes your mesh follow the object.
- `cast.dispose()` frees only Rigo's resources.
- Sockets include `grip.L`, `grip.R`, `head.center`, `head.top`, `chest.front`, `sole.L` and `sole.R`.

## 3. Shots and cuts

A camera is a pure function of `t`. Keep the cut list in one file and switch shots by start time:

```js
export const SHOTS = [
  [0.0, 'wide', () => ({ position: [0.3, 2.3, 8.2], target: [-0.2, 1, 0], fov: 38 })],
  [7.0, 'hand insert', at => { const h = at('arif', 'grip.L'); return { position: [h[0] - 0.55, h[1] + 0.12, h[2] + 0.95], target: h, fov: 22 } }],
  [11.0, 'over the shoulder', at => { /* behind arif's head, aimed at ujang's head */ }],
]
```

- A cut changes only the camera. The performance and the identity are untouched, so continuity across cuts is
  automatic.
- Close-ups of faces and hands aim at sockets.
- A face is visible only from the side the character faces. For a close-up of someone facing a counter, put the
  camera to the side, behind the counter line, above any props.

## 4. In Mosio (mosio-three)

```html
<script type="importmap">{"imports":{"three":"/_lib/three@0.187.0/build/three.module.js","three/examples/jsm/":"/_lib/three@0.187.0/examples/jsm/"}}</script>
<script type="module">
import * as THREE from "three";
import { createStage } from "/_lib/mosio-three@0.1.0/mosio-three.js";
import { createCast, story } from "/shared/rigo-story.js";     // your esbuild ES-module bundle (three external)
import { cameraAt } from "/shared/shots.js";
await createStage({ THREE, canvas: document.getElementById("world"), backend: "webgl", shadows: true, toneMapping: THREE.NoToneMapping,
  async setup(ctx) { /* build the set */ const cast = createCast(story, { castShadow: true, blobShadows: false }); ctx.scene.add(cast.object); ctx.parts = { cast } },
  update(t, frame, ctx) { const { cast } = ctx.parts; cast.evaluate(t); const c = cameraAt(t, (id, s) => cast.actors[id].socket(s).toArray());
    ctx.camera.fov = c.fov; ctx.camera.updateProjectionMatrix(); ctx.camera.position.set(...c.position); ctx.camera.lookAt(...c.target) } });
</script>
```

- `mosio.json` needs these entries:
  - `"libraries": ["three@0.187.0", "mosio-three@0.1.0", "gsap@3.15.1"]`;
  - `"shared": ["shared/rigo-story.js", "shared/shots.js"]`;
  - `"seek": "direct"`.
- Subtitles and titles are HTML on the paused GSAP timeline (`__mosio.timeline(tl)`). Time them to the `speech`
  lines.
- The audio belongs to the host. Lip-sync comes from `speech[].text`; pass `phones` from your TTS aligner for exact
  sync.
- Then run `mosio check .`, `mosio stills . --at 1s,7.8s,12.2s -o out/stills` (look at them) and `mosio render .`.
- `mosio.json` for that scene (the package ships the project without it, because `mosio check` reads every
  `mosio.json` under the folder, `node_modules` included):

  ```json
  { "mosio": 1, "name": "my-short", "width": 1280, "height": 720, "fps": 30, "seed": 1, "background": "#2b2420",
    "libraries": ["gsap@3.15.1", "mosio-three@0.1.0", "three@0.187.0"], "requires": ["webgl2"],
    "scenes": [{ "id": "main", "src": "scenes/01-main.html", "frames": 600, "seek": "direct" }],
    "shared": ["shared/rigo-story.js", "shared/shots.js"], "assets": [], "audio": [], "transitions": [] }
  ```

  `frames` = duration × fps. Run `mosio check .` from the project folder, and keep the project out of a folder that
  holds other Mosio projects.
- **Audio** (voice lines, music) is a Mosio project track. Example:
  `"audio": [{ "id": "voice", "src": "assets/audio/lines.wav", "start_frame": 0, "gain_db": 0 }]`. Mosio mixes it and
  normalises the loudness. Time the `speech` lines to it, and pass `phones` for exact lip-sync.
- Complete sources:
  - `node_modules/@usemosio/rigo/examples/mosio/warung-kopi` ("Kopi Siapa?", 20 s).
  - `node_modules/@usemosio/rigo/examples/mosio/kopi-terakhir` ("Kopi Terakhir", 26 s). It has two handovers, a
    hand insert at each, close-ups seen from behind the counter, captions, and an audio track made from code:
    `tools/audio.mjs` writes voice, effects and music, with the voice timed on the same phones as the mouths.

  Each has the story, scene HTML, shots, characters and `build.mjs`. To use one:
  1. Copy it and add the `mosio.json` above, with the `audio` tracks for kopi-terakhir.
  2. Run `npm install <the rigo tarball> esbuild`.
  3. Run `node build.mjs`. For kopi-terakhir, also run `node tools/audio.mjs`.
- **Close-ups of characters who face away from the room** (at a counter, a desk): put the camera behind the
  counter, beside the person serving, not in the room behind them. Check every shot with `mosio preview . --frames …`
  before you render. A close-up that shows the back of a head, or a camera inside a character, is easy to miss.
- **The same story elsewhere:** the story file and the character files run unchanged in a plain Three.js app with
  its own renderer (`examples/three/vanilla-kopi`).

### Previewing a story without your world

`npx rigo verify core story.ts`, `npx rigo still story.ts --frames …` and `npx rigo render story.ts` work on
multi-actor scene files too. They use the scene file's own orthographic camera (`camera` keys; `actor` names whose
body an aim refers to) and its plain stage, which is handy for checking the performance before the world exists.
In your own Three.js or Mosio world the scene's `camera` and `stage` are ignored: yours are used.

## 5. Revising

Make the smallest edit in the layer that owns the change:
- a colour goes in the character JSON;
- a line goes in `story.ts`, plus its subtitle;
- a framing goes in `shots.js`.

Then take stills of the affected moments, look at them, and render.

Two things to know:
- Changing a colour never changes motion.
- Changing one actor's timing can change how another actor's gaze follows them; that coupling is intended.

## 6. Performance

These figures are from a software GPU, so treat them as the order of magnitude:
- the story is evaluated once, in 0.6–1.7 s for four characters;
- after that, `evaluate(t)` costs about 2–7 ms per frame for all four;
- rendering is your renderer's cost.

Camera, lights, typography and the world never re-evaluate the story.

## 7. Common problems

| Symptom | Fix |
|---|---|
| `both use the R hand at the same time` | One action per hand: move one or use `hand: 'L'` |
| `targets actor "x", which is not one of the actors` | Spell the id as in `actors` |
| `walks towards actors form a cycle` | One of the two must walk to a point instead |
| `UNREACHABLE_TARGET` / `BLOCKED_APPROACH` | Object nearer the front edge, table height about half the character's height, more room between objects |
| Characters look washed out in Mosio | `toneMapping: THREE.NoToneMapping` in `createStage` (Rigo's colours are authored for it) |
| Double shadows | `blobShadows: false` when the host renders shadow maps |
| `Multiple instances of Three.js` / objects invisible | `three` must be external in your bundle and mapped once (import map) |
| Close-up shows the back of a head | Put the camera on the side the character faces (see §3) |
| Frames differ between workers | Something in your scene reads a clock or `Math.random`; Rigo itself does not |
