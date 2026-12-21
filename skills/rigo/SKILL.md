---
name: rigo
description: Create original animated character videos in code with Rigo (@usemosio/rigo), the character animation engine of the Mosio ecosystem. Add characters as ordinary objects to a Three.js scene (or a Mosio mosio-three scene), direct several characters in one shared world (looking at, pointing at and walking towards each other, sharing objects), cut between camera shots, and render the video. Generate or customize a character as versioned JSON from six foundations (stylized, cartoon, stickman, blocky, flat2d and sticktoon: drawn 2D), discover what it can do, describe a scene (a character walks, looks, gestures, takes/shows/drinks from objects, speaks with lip-sync, changes expression) in seconds, preview it, embed it in a Mosio composition with HTML/CSS layers, render MP4 and verify. Also covers the multi-actor shot API (stickman, grandpa, bean card, custom anatomies).
---

# Rigo — character scenes for agents

You describe **what the character does and when** (seconds, metres). Rigo does the walking, balance, reaching,
grasping, fingers, gaze, blinking and lip-sync. Never set bones, IK, finger angles or renderer internals.

**Loop (always):**
1. Pick or generate the characters and check `capabilities()`.
2. Write the story with `scene({ actors })`.
3. Run `npx rigo verify core story.ts`.
4. Put the cast into your Three.js or Mosio scene.
5. Take stills of key frames and **look at the PNGs**.
6. Fix what is wrong.
7. Render, then verify.

Passing numbers are not proof: look at the frames.

**Drawn 2D:** `flat2d` (or `look: { render: 'card' }` on any character) draws the same rig as flat ink-line 2D art on a card that always faces the camera; motion, handling and handovers are unchanged.

**Built-in characters:** `builtinCharacter(id)` gives one of 36 ready-made characters (families kubo, bata, robo, tanah, rimba, nila, kertas, selang, malam, bayang, ugh, gaya; each with two more variations such as `robo-medis`, `nila-merah`, `malam-bara`). `BUILTIN_CHARACTER_IDS` lists them.

**Sticktoon Classic:** `sticktoonCharacter(id, 'detective' | 'scientist' | 'farmer' | 'builder' | 'pilot' | 'teacher' | 'chef' | 'student', { costume })` gives a clean stick-cartoon (round head, dot eyes, bean costume, line limbs) on the same rig; a new profession is just a costume object. 16 expressions (smile, proud, suspicious, worried, wink…). `postures: [{ kind: 'crouch' | 'sit', start, end }]` lowers the body with the feet planted. Use walks with pace: 'run' for jogging or 'cartoon-sprint' for a stylized sprint. See examples/native-sprint/story.ts. Two-handed carries and pulls are separate cue arrays.

**Walks with character:** cartoon, stickman, blocky and flat2d characters walk `'cartoon'` by default (knee bend at each landing, squash and stretch, big arm arcs), stylized ones `'natural'`; set `walkStyle` to change it (`'proud'`, `'tired'`, `'none'`). Queue walks back to back to walk a curved path; leave a gap to stop at a waypoint.

**Animated, not stiff:** add `acting: 'cartoon'` to the scene or to an actor. It gives poses on every phrase,
cartoon timing, accents, and squash and stretch. You can define your own poses and keywords:
[acting-style.md](acting-style.md).

**A video (several characters, your world, your cameras)** goes in [production.md](production.md): native Three.js,
multi-actor stories, shots and cuts, Mosio, revisions, performance and common problems.

## Recipes (verified, public imports only)

| Task | Where |
|---|---|
| 1. Generate a character | §2 below; twelve customized examples in `examples/gallery/characters.ts` |
| 2. Add characters to an existing Three.js scene | `README.md` "A minute to first frame", the code `tools/vite-clean.ts` builds and renders |
| 3. Animate one character | §3 below (walk, table, take, drink, look, speak) |
| 4. Several characters | [production.md](production.md) §2: `scene({ actors })`, looks and walks at actors |
| 5. Dialogue and expressions | §4b below; `examples/acting/dialog.scene.ts` |
| 6. Objects and handovers | [production.md](production.md) Objects: `give` / `from`, `place` |
| 7. A custom look (your geometry and shaders) | `examples/three/custom-character.ts`; `docs/API.md` "Levels of control" |
| 8. Mosio | [mosio.md](mosio.md); a complete project in `examples/mosio/kopi-terakhir` |
| 9. Render and verify | §3 commands; for your own renderer, the checklist in [production.md](production.md) |
| 10. Common errors | §5 below; diagnostic codes in [production.md](production.md) |

## 1. Install

```bash
npm install ./usemosio-rigo-<version>.tgz three esbuild playwright@1.63.0   # or @usemosio/rigo from npm once published; three r170–r187, one copy shared with your app
npx playwright install chromium   # the Chromium that matches this Playwright; skip if already installed
npx rigo doctor
```

## 2. A character (JSON, `rigo.character/1`)

```ts
import { FOUNDATIONS, generateCharacter, fromFoundation, saveCharacter, loadCharacter, validateCharacter, capabilities, FACIAL_EXPRESSION_NAMES } from '@usemosio/rigo'
Object.keys(FOUNDATIONS)                                  // stylized, cartoon, stickman, blocky, flat2d, sticktoon
const { spec, diagnostics } = generateCharacter({ foundation: 'cartoon', seed: 'ujang',   // same seed → same JSON
  overrides: { skin: '#c98a5e', hair: { style: 'bun', color: '#1d1410' } } })           // overrides always win
writeFileSync('ujang.character.json', saveCharacter(spec))                              // reload: loadCharacter(text).spec
generateCharacter({ foundation: 'cartoon', seed: 7, overrides: { headwear: null, accessories: [] } })   // null removes what the seed added
fromFoundation('cartoon', { id: 'pip', hair: { style: 'bob', color: '#8c3b22' } })      // no randomness: exactly what you write
validateCharacter(json)          // { ok, diagnostics: [{ code, severity, path, message, fix? }] }
capabilities(spec).actions       // per action: 'full' | 'simplified' | 'unsupported' (+ note)
```

- Only direct actions that `capabilities()` does not mark `unsupported`. `scene()` refuses the others with a message
  naming the action and the reason; it never substitutes a different motion.
- `stylized` and `cartoon` (articulated hands) can walk, gesture and handle objects, including handovers.
- `stickman` and `blocky` walk, wave, point, look, react and speak. They hold objects on the hand socket: take, show
  or drink, put back, reported as `simplified`. They cannot do handovers or fists.
- `generateCharacter` (v3) picks a coherent design archetype per seed. Pass `version: 2` to reproduce characters made
  before the RC.
- Parameters, ranges and rules: `characterSchema()` or `node_modules/@usemosio/rigo/docs/CHARACTER-SCHEMA.md`.
  Workflow and examples: [characters.md](characters.md).

## 3. A scene (verified example)

```ts
// scene.ts
import { scene } from '@usemosio/rigo/scene'
import { character } from '@usemosio/rigo'   // or a JSON character spec

export default scene({
  name: 'tea', duration: 12, fps: 30, size: [1080, 1920],
  character: { id: 'arif', proportions: { height: 1.5, headRatio: 0.3 }, skin: '#e6995c',
    hair: { style: 'short', color: '#c7bab0' }, headwear: { kind: 'beret', color: '#184e49' },
    accessories: [{ kind: 'glasses', shape: 'round' }],
    top: { kind: 'shirt', sleeves: 'long', color: '#b83926', pattern: 'plaid' }, bottom: { kind: 'pants', color: '#2b3d55' } },
  start: { at: [-1.2, 0.4] },
  walks: [{ to: 'table', at: 0.5 }],                                    // walks to where it can reach every object
  table: { center: [0.153, 0.735, 1.904], size: [0.89, 0.046, 0.318] },  // top surface at y = 0.758
  objects: [{ id: 'cup', shape: { kind: 'cylinder', radius: 0.036, height: 0.095 }, at: [0.3, 0.8055, 1.86], look: 'cup' }],
  actions: [
    { gesture: 'wave', hand: 'R', start: 3.4, end: 5.6 },
    { object: 'cup', hand: 'L', use: 'drink', start: 6.2, end: 11.2 },  // takes, drinks, puts back exactly
  ],
  looks: [{ at: 'camera', start: 3.2, end: 5.8 }],
  expressions: [{ name: 'happy', amount: 0.5, start: 0, end: 12 }, { name: 'joy', amount: 0.6, start: 3.6, end: 5.4 }],
  speech: [{ start: 3.8, end: 5.2, text: 'Halo, selamat pagi!' }],         // mouth only; audio is the host's
  camera: [{ at: 0, aim: 'body', size: 2.4, angle: 0.5 }, { at: 3, aim: 'chest', size: 1.5 }, { at: 6.5, aim: 'hand', size: 0.9, angle: 0.4 }],
})
```

```bash
npx rigo verify core scene.ts                       # validates, evaluates, lists diagnostics; FAILS if an action cannot happen
npx rigo still scene.ts --frames 0,100,170,250      # → out/stills/tea-1080x1920-f000.png …
npx rigo preview scene.ts                           # http://127.0.0.1:5173/?ui=1 (scrub, play, orbit)
npx rigo render scene.ts [--size 1920x1080]         # → out/video/tea-<W>x<H>.mp4 (+ provenance)
npx rigo verify full scene.ts out/video/tea-1080x1920.mp4
```

Field reference, positioning recipes and quality rules: [scenes.md](scenes.md).

## 4. Mosio embedding (character as one layer of a composition)

```ts
import { mountMosio } from '@usemosio/rigo/player'
import tea from './scene.ts'
const canvas = document.getElementById('rigo') as HTMLCanvasElement   // a <canvas> in your scene HTML
mountMosio(canvas, tea, { width: canvas.width, height: canvas.height, background: 'transparent' })
// waits on __mosio.delayFrame, draws from __mosio.onSeek(t); a setup error becomes __mosio.fail('E_RIGO_SETUP')
```

Bundle it (esbuild) into the project's `shared/` folder, put the canvas between your HTML/CSS layers, keep text on
GSAP. With a 3D background, pass the same `camera: (t) => ({ position, target, fov })` to `mountMosio` and to the 3D
layer so the character stands in that world. Seeking is pure, so `"seek": "direct"` works. Details: [mosio.md](mosio.md).

## 4b. Directing the acting (you are the director)

You decide every emotion, gesture, reaction and its timing while writing the scene. Rigo plays it back exactly:
it does no inference at runtime.
- **One clear intention per beat.** Give each line a facial cue that matches its subtext, not only its words.
  The names are in `FACIAL_EXPRESSION_NAMES`, plus the classic happy, joy, surprise, sad, angry, laugh and neutral.
  An unknown name is refused, and the message lists the valid ones:
  `expressions: [{ name: 'nervous', start, end }]`. The catalog has 40 names (`FACIAL_EXPRESSION_NAMES`): curious,
  skeptical, pleading, relieved, wistful, proud, shy, amused, confused, pensive, …
- **Beats punctuate:** `{ name: 'wink' | 'raise_eyebrows' | 'eyeroll' | 'look_down', start }` play their own short
  envelope. Use one or two per line at most.
- **Head gestures carry yes, no and doubt:** `head: [{ gesture: 'nod' | 'nod_small' | 'shake' | 'tilt' | 'bow', at }]`,
  one at a time. Put them on the stressed word or just after it.
- **The listener matters as much as the speaker.** Set `listen: true` on everyone in a dialogue: they look at the
  speaker, nod at phrase ends, and flash their brows at questions. Then add the one reaction that tells the story
  (a surprise, a skeptical brow), placed 0.2–0.4 s after the line that causes it.
- **Change emotion on a cut or a turn, not mid-word.** Overlap an expression change by about 0.3 s with the line
  that causes it.
- **Close-ups need a face cue.** A neutral face in a close-up reads as dead. In a wide shot, the body (acting poses,
  gestures) carries more than the face.
- **Exaggerate in proportion to the style.** Cartoon faces take `amount: 1–1.3` and `acting: { energy: 1.2 }`;
  calm or holding scenes take `timing: 'smooth'`.
- **Full control when you need it:**
  - `aus: { AU1: 0.5, AU12_L: 0.4 }` builds your own expression;
  - `faceKeys` and `poseKeys` key any channel or joint;
  - overrides always win, and blend back afterwards.
- **Check close-ups in stills:** brows, lids, the mouth during speech, and gaze direction.

Example: `examples/acting/dialog.scene.ts`. Details, precedence and extension points: `docs/API.md`
(Levels of control; Acting direction) and [acting-style.md](acting-style.md).

## 5. Troubleshooting

| Symptom | Fix |
|---|---|
| `… is not supported by character …` | The character cannot do that action (see `capabilities(spec)`): pick another action, or a foundation with articulated hands |
| `generateCharacter: the result is invalid` | An override broke a rule; the message names the field and the fix |
| `scene: …` error | The message names the field; fix that field (times must be inside `duration`, object ids must exist) |
| `UNREACHABLE_TARGET` | Object too far from where the character stands: move it closer to the table's front edge, or let it walk to `'table'` |
| `BLOCKED_APPROACH` | No path for the hand without touching a neighbour: space the objects ≥ 0.15 m apart |
| `SUPPORT_TOO_HIGH` | Table top at shoulder height: lower the table or make the character taller |
| `CORRECTIVE_STEP` (info) | The character sidesteps before reaching; fine. Give it ~0.6 s before the action |
| Character cut off | Raise camera `size` (metres across the frame's SHORT side: the width in portrait); full body in portrait ≈ 1.1 × height |
| `Cannot find package '@usemosio/rigo'` from still/render | Keep `RIGO_OUT` inside your project (the page bundle is built there and resolves packages from it) |
| Hand at the face during a wave | Character still turning when the wave starts: start gestures ≥ 0.5 s after a walk ends |
| Black or empty frames | WebGL missing: headless Chromium needs `--use-angle=swiftshader --enable-unsafe-swiftshader` (the CLI does this) |

## 6. Limitations

- **Characters:** any number per scene (`actors`), one table. Handover between two actors: `give` + `from` (production.md). Characters do not steer around each other: `ACTORS_OVERLAP` / `ACTOR_IN_TABLE` warn with the time.
- **Objects:** box, cylinder or sphere, one hand per object. Handling needs articulated hands (stylized, cartoon);
  stickman and blocky use the basic motion path (Experimental): a simpler walk, no objects, no fists.
- **Speech:** lip-sync from `text` is approximate; pass `phones` from your TTS (`phonesFromAlignment(alignment, offset)` for ElevenLabs timestamps). Rigo plays no audio.
- **Cameras:** the scene file's own camera is orthographic. Perspective cameras and cuts are yours (Three.js or
  Mosio).
- **Setup time:** evaluating the story takes about 0.5–4 s per scene on a laptop-class CPU, and longer with object
  handling and handovers (planning searches the arm paths).
- **Known look issues:**
  - The cartoon foundation's cap brim can show a stray line in profile.
  - The far eye can poke past the head outline in steep three-quarter views on the cartoon and stylized faces.
  - Check close-ups in stills.

# Shot API (multi-actor, other characters and styles)

Work loop for shot files (always): **write shot file → `rigo verify core` → `rigo inspect` (shot files only) → `rigo still` key frames → look at them → fix → `rigo render` → `rigo verify full`**.
Never claim a video is good without looking at stills (Read the PNGs) and a passing `verify full`.

```bash
npx rigo doctor                                  # once: node, three, esbuild, playwright, chromium, ffmpeg
npx rigo verify core scene.ts                    # compile + diagnostics (fast, no browser)
npx rigo inspect scene.ts                        # visual problems + contact sheet of the frames
npx rigo still scene.ts --frames 0,40,80,120     # → out/stills/<name>-<W>x<H>-f000.png, …-f040.png, …
npx rigo render scene.ts [--size 1920x1080]      # → out/video/<name>-<W>x<H>.mp4
npx rigo verify full scene.ts out/video/<name>-<W>x<H>.mp4
npx rigo preview scene.ts                        # interactive page for a human
```

Minimal shot:

```ts
import { shot, performance, character, framing } from '@usemosio/rigo'
const ana = character({ id: 'ana', hair: { style: 'bob', color: '#3a2418' }, top: { kind: 'tshirt', color: '#2a9d8f' } })
export default shot({
  fps: 24, frames: 96, size: [1080, 1920], seed: 1, cast: { lead: ana },
  performance: performance('lead', [['wave', 0, 48, { hand: 'right', gaze: 'camera' }], ['react', 48, 96, { emotion: 'joy' }]], { frames: 96 }),
  camera: framing({ role: 'lead', size: 'full' }), stage: { kind: 'studio' },
})
```

Read only the guide you need:

| Task | Guide |
|---|---|
| Foundations, generation, JSON, capabilities | [characters.md](characters.md) |
| Design a character by hand (body, face, clothes, personality) | [character.md](character.md) |
| Unusual bodies, custom geometry/accessories, new anatomy | [modeling.md](modeling.md) |
| Acting: walk, sit, gestures, faces, speech, timing | [acting.md](acting.md) |
| Props: take, carry, place, hand over, multi-actor | [objects.md](objects.md) |
| Stage, sets, cameras, shot lists, portrait/landscape | [scene.md](scene.md) |
| Inspecting output, verify failures, common errors | [inspect.md](inspect.md) |

Full API: `node_modules/@usemosio/rigo/docs/SDK.md`. Working examples: `node_modules/@usemosio/rigo/examples/`
(they import repo sources: in your project use `@usemosio/rigo`, `@usemosio/rigo/figure`, `@usemosio/rigo/model`,
`@usemosio/rigo/render` instead of `../../src/...`).

Rules: units are meters/frames; actor faces +Z (camera side) at yaw 0; anatomical right is −X; camera azimuths are
world degrees (0 = from +Z, positive = from +X, i.e. the actor's left).
Keep motion deterministic (use `ctx.t`, never `Math.random`/`Date`). Do not edit the library; extend it via
`extensions` (verbs) and `adapters` (parts, sets, prop models) in your own files.

For a reusable 15-second acting example see examples/acting-benchmark/story.ts. Set motionStyle:'cartoon' once for cartoon walking and acting defaults. Use pace:'sprint' on supported articulated rigs. For timed pauses set chain:false on the next walk. To leave with a box, set holdToEnd:true and end equal to the simulation duration on the carry. Keep one script across characters and inspect reach, grip and turn timing with the example audit.
