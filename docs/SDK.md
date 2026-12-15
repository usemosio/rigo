# Rigo SDK reference

Everything here is public API. Import paths:

| Path | Runs in | Contents |
|---|---|---|
| `@usemosio/rigo` | Node + browser, no deps | `character`, `shot`, `performance`, verbs, cameras, `compile`/`sample`, built-in recipes |
| `@usemosio/rigo/figure` | browser (three) | `definePart`, `figureAdapterWith`, `figureAdapter` (generic renderer) |
| `@usemosio/rigo/model` | browser (three) | procedural geometry and material helpers |
| `@usemosio/rigo/render` | browser (three) | `defineAdapter`, `defineSet`, `definePropModel`, `mount`, `boot` |
| `@usemosio/rigo/actors/<grandpa\|stickman\|beanVendor>/three` | browser | built-in illustrated adapters |

Units: meters, seconds, frames (integer). World: Y up; an actor at yaw 0 faces **+Z** (toward the default camera);
anatomical right is **−X**. All motion is a pure function of `(shot, frame)`; renderers never feed back into poses.

---

## 1. A shot file

A shot file default-exports `shot({...})`. The CLI (`rigo preview|still|render|verify`) bundles it with esbuild.

```ts
import { shot, performance, character, framing } from '@usemosio/rigo'

export default shot({
  name: 'hello',                       // output file prefix (default: file name)
  fps: 24, frames: 96, size: [1080, 1920], seed: 1,
  cast: { lead: character({ id: 'ana' }) },             // role → Recipe
  performance: performance('lead', [['wave', 0, 48, { hand: 'right' }]], { frames: 96 }),
  camera: framing({ role: 'lead', size: 'full' }),      // optional (default: shopCamera())
  stage: { kind: 'studio', background: '#eef2f5' },      // optional (default: the shop counter scene)
  extensions: [],                                         // custom verbs (defineExtension)
  adapters: [],                                           // render modules, paths relative to this file
})
```

### `performance(role, tracks, { frames, world?, props?, start? })`

- `tracks`: `[verb, startFrame, endFrame, opts]` tuples. Tracks may overlap; layers are blended by verb priority,
  envelope (`opts.in`, `opts.out` in seconds override it) and masks.
- `world`: named points `{ mark: [x, y, z] }`. Any verb option that names a target (`target`, `to`, `seat`, `gaze`)
  takes a world name, another role name (multi-actor), `'camera'`, or a literal `[x, y, z]`.
- `props`: `PropDef[]` (see §5). `start`: `{ p: [x, 0, z], yaw }` initial placement (default origin, facing +Z;
  `enter` and a frame-0 `sit` choose their own start).

### Several actors

Write a `Performance` object with one build per role (see `examples/benchmarks/c-street-food.ts`):

```ts
import { scoreFromTuples, type Performance } from '@usemosio/rigo'
const perf: Performance = {
  id: 'meet', roles: ['a', 'b'],
  build: role => ({
    score: scoreFromTuples({ fpsNum: 24, fpsDen: 1, durationFrames: 120 }, role === 'a' ? aTracks : bTracks),
    world, props: [bowl],                 // give every actor the props it touches
    start: role === 'a' ? { p: [-0.6, 0, 0], yaw: Math.PI / 2 } : { p: [0.6, 0, 0], yaw: -Math.PI / 2 },
  }),
}
```

Role names are valid gaze/target names for the other actors (`{ gaze: 'b' }`, `{ target: 'b' }`).
A prop is drawn once; the renderer shows it in the hand of whoever holds it (holder → most recent releaser → first role).
For a handover, time the receiver's `take` so its grip lands while the giver's `place` releases (Benchmark C).

`clip(tracks)` returns a reusable list you can offset: `...hearsNoise(at)`; see `a-newspaper.ts`.

---

## 2. Characters

### `character(spec): Recipe` (level 1)

Pure data (JSON-serializable). Every field is optional except `id`.

| Field | Values |
|---|---|
| `id` | simple identifier; seeds blinks and variation |
| `anatomy` | `'humanoid'` (default), `'roller'`, or an `Anatomy` object (§2.3) |
| `proportions` | `height` (m, default 1.6), `headRatio` (0.13 realistic … 0.5 chibi), `build`, `belly`, `shoulders` (0–1), `legRatio`, `armRatio`, `headWidth`, `headShape: 'sphere'\|'box'\|'bean'\|'none'`, `torsoShape: 'pear'\|'barrel'\|'column'\|'box'\|'bean'\|'none'` |
| `skin` | color |
| `face` | `eyes {style: 'cartoon'\|'dot'\|'sleepy'\|'none', size, spacing, height, iris, lashes}`, `brows {style: 'thick'\|'thin'\|'none', color}`, `nose {style: 'button'\|'long'\|'none'}`, `mouth {style: 'cartoon'\|'line'\|'none', lip}`, `cheeks {blush, color}`, `ears` |
| `hair` | `{ style: 'none'\|'short'\|'bun'\|'bob'\|'spiky'\|'long', color }` |
| `facialHair` | `{ moustache?: color, beard?: color }` |
| `top` | `{ kind: 'shirt'\|'tunic'\|'kebaya'\|'tshirt'\|'coat'\|'shell', color, pattern, colors, sleeves: 'long'\|'short'\|'none' }` |
| `bottom` | `{ kind: 'pants'\|'shorts'\|'sarong'\|'skirt'\|'long-skirt'\|'robot', color, pattern, colors }` |
| `pattern` | `'plaid'\|'check'\|'stripes'\|'dots'\|'batik'\|'floral'\|'knit'` (with `colors: [...]`) |
| `shoes` | color |
| `hands` | `'cartoon'\|'mitten'\|'claw'\|'none'` (`none` removes grip capabilities) |
| `headwear` | `{ kind: 'hijab'\|'cap'\|'beret'\|'kopiah'\|'helmet'\|'bandana'\|<custom part>, color, pattern, colors, side }` |
| `accessories` | `{ kind: 'glasses', shape: 'round'\|'square' }`, `{ kind: 'apron', color }`, or any part spec |
| `parts` | extra `{ kind, attach?, params? }` parts — built-in (`antenna`, `screen`, `wheel`, `scarf`, …) or custom (§3) |
| `personality` | preset name or `{ energy, tension, confidence, age, expressiveness }` (0–1 each) |
| `capabilities` | `{ add?: [...], remove?: [...] }` |
| `rig` | escape hatch: override any derived `Proportions` field |
| `outline` | `{ color, width }` or `false` |

Personality presets: `neutral, confident, nervous, elderly, energetic, lazy, angry, exhausted, playful`.
They change tempo, amplitude, stride, bob, arm swing, stoop, fidget, overshoot and gesture onset — not the score.

Built-in illustrated recipes: `grandpa(opts)`, `stickman(opts)`, `beanVendor(opts)` (2D bean-head card in 3D;
`beanVendor({ hat: null })` removes the hat). Override `actor` to cast two of the same: `{ ...beanVendor(), actor: 'b' }`.

### 2.1 Anatomy and capabilities

Capabilities gate verbs: `locomotion.biped`, `locomotion.roll`, `arm.left|right`, `grip.left|right`, `face.eyes`,
`face.brows`, `face.mouth`, `gaze`, plus any custom string (e.g. `'lid'`). A verb whose `requires` are missing uses
its declared `fallbacks` (diagnostic `CAPABILITY_FALLBACK`), else is skipped with `UNSUPPORTED_CAPABILITY`.

```ts
import { character, humanoidProportions, type Anatomy } from '@usemosio/rigo'
const appliance: Anatomy = {
  id: 'appliance',
  capabilities: ['locomotion.biped', 'face.eyes', 'face.mouth', 'gaze', 'lid'],   // no arms
  proportions: s => humanoidProportions({ ...s, proportions: { height: 0.8, headRatio: 0.76, legRatio: 0.42, ...s.proportions } }),
}
character({ id: 'nasi', anatomy: appliance, hands: 'none', proportions: { headShape: 'none', torsoShape: 'none' }, parts: [{ kind: 'cooker', attach: 'head' }] })
```

`roller` rolls instead of stepping; wheel parts read `pose.travel`.

---

## 3. Custom parts (level 3)

Parts are Three.js builders attached to rig anchors. They are trusted TypeScript in a module listed in
`shot({ adapters: ['./parts.ts'] })`. That module must export a figure adapter that knows the parts:

```ts
import { definePart, figureAdapterWith } from '@usemosio/rigo/figure'
import { ellipsoid } from '@usemosio/rigo/model'

export const pin = definePart('flower-pin', c => {
  const g = new c.three.Group(); c.anchors.head.add(g)
  g.position.set(c.head.rx * 1.1, c.head.ry * 0.3, c.head.rz * 0.4)     // sized from the head → follows any head size
  const m = new c.three.Mesh(ellipsoid(c.head.rx * 0.1), c.material({ color: '#f7a1c4' })); g.add(m); c.outline(m)
  return { update: (pose, ctx) => { g.rotation.z = 0.05 * Math.sin(ctx.t * 1.3) } }   // optional, deterministic in ctx.t
})
export default figureAdapterWith([pin])
```

`PartContext`: `three`, `figure`, `rig` (`rig.dims` = proportions in meters; a few fields such as `torsoDepth` are
optional in the type, so write `c.rig.dims.torsoDepth ?? 0.15` under `strict`), `params`, `head {rx, ry, rz, shape}`,
`surf(u, v, d)` / `surfQuat(u, v)` (points on the face surface, u,v ∈ [−1, 1]), `material(spec | color)`,
`outline(mesh)`, `anchors` (`root, pelvis, spine, chest, neck, head, head.top, face, wrist.L/R, hand.L/R, ankle.L/R`).
Return `{ update?, hidesFace?, hidesEars?, hidesHairTop? }`. `update(pose, ctx)` gets the sampled pose: `pose.face`
channels (`smile`, `mouth.open`, `mouth.round`, `lid.L`, `brow.L`, `eye.x`, custom channels from your verbs…).

Model helpers (`@usemosio/rigo/model`): `ellipsoid`, `roundedBox`, `lathe(profile)`, `loft(sections)`, `TaperedTube`,
`torsoProfile`, `patternTexture`, `materialFrom`, `flatMaterial`, `outlineMaterial`/`addOutline`, `onEllipsoid`,
`normalQuat`, `mirrored(sign => …)`, `disposeDeep`.

### Custom adapters

For a renderer that is not the generic figure (sprites, a hand-made rig, SVG-like cards), implement `ActorAdapter`
and export `defineAdapter(recipeId, (recipe, rig, three) => adapter)`; set the recipe's `id` (or `character({ renderer })`)
to the same `recipeId`. See `src/actors/stickman/three.ts` for a compact example. An adapter receives the pose each
frame and must not change motion.

---

## 4. Verbs

Common options on every track: `in`/`out` (envelope seconds), `priority`, `mask` (subset of
`'arm.L' | 'arm.R' | 'body' | 'head' | 'face' | 'gaze'`), `hand: 'left'|'right'`.

| Verb | Options | Notes |
|---|---|---|
| `walkTo` / `runTo` | `target`, `face?`, `gait?: 'run'` | world-space footsteps; run has a flight phase |
| `enter` / `exit` | `to`, `from: 'left'\|'right'` / `to: 'left'\|'right'\|<target>` | walk in from / out of frame |
| `turn` / `turnTo` | `face: '+Z'\|'-Z'\|'+X'\|'-X'\|<target>` / `target` | in-place stepping turn |
| `sit` / `stand` | `seat: <target on the seat surface>`, `facing?` / — | anticipation lean, hands on thighs |
| `take` | `prop`, `hand` or `hands: 'both'` | reach, grip, lift from its rest/current place |
| `carry` | `prop`, `hand`/`hands`, `at: 'read'\|'chest'\|'tray'\|'lap'\|'present'\|'offer'\|'side'\|[x,y,z]`, `attached?`, `facing?`, `tilt?`, `yaw?` | `attached: true` = already in hand at track start |
| `place` | `prop`, `hand`/`hands`, `target` | lowers, releases; the prop stays there |
| `reach` / `grip` / `lift` / `lower` / `release` | `target`/`prop`, `hand`, `delta` | low-level contact verbs (cup scene) |
| `lookAt` / `glanceAt` | `target` | head+eyes; glance returns |
| `wave` | `hand`, `gaze?` | |
| `pointAt` | `hand`, `target` | arm aims at a world point |
| `present` | `hand`, `target?` | open palm toward a target |
| `nod` / `shakeHead` | `count`, `amount` | |
| `lean` | `direction: 'forward'\|'back'\|'left'\|'right'`, `amount` | |
| `listen` | `target` | tilt, attentive face, small nods |
| `speak` / `talk` | `text`, `visemes?: [{ t, v }]`, `gestures?` | procedural mouth from text (info diagnostic `PROCEDURAL_MOUTH`); timed visemes when given |
| `shrug`, `think`, `panic` | — | |
| `react` | `emotion`, `weight` | short emotional beat |
| `express` | `emotion`, `weight` | sustained expression |
| `pose` | `keys: [{ at: 0..1, face?, body?, arms? }]` | hand-keyed override layer |
| `idle`, `hold` | — | |

Emotions: `happy, surprise, sad, angry, laugh, joy, neutral` (aliases `shock, mad, senang, kaget, sedih, kesal, tertawa`).

### Custom verbs

```ts
import { defineVerb, defineExtension, smoother } from '@usemosio/rigo'
export const hop = defineVerb({
  id: 'me.hop@1', verb: 'hop', envelope: { in: 0.1, out: 0.2 }, parts: ['body', 'face'],
  body: c => ({ pelvisY: 0.06 * Math.max(0, Math.sin(c.local * 9)) }),
  face: c => ({ smile: 0.6 * smoother(c.u * 3) }),
})
export const myExt = defineExtension({ id: 'me', verbs: [hop], fallbacks: { wave: ['hop'] } })
// shot({ extensions: [myExt], ... })
```

`GestureCtx`: `t`, `local` (seconds since start, personality-shifted), `start`, `dur`, `u` (0..1), `weight`, `opts`,
`side`, `rig`, `actor`, `seed`, `personality`, `shoulder`, `reach`, `rest`, `toChest(world)`, `target(id)`.
Return values: `arms` → `{ L?, R? }` chest-space goals (`{ target: [x,y,z], pole: [x,y,z], hand?, open?, point? }`;
start from `c.rest[side]`), `body` → deltas (`pelvisX|Y`, `spine|chest Pitch/Roll/Yaw`, `headPitch|Yaw|Roll`), `face` → channel values, `gaze` → target id or point.
Use `validate(opts, rig)` to emit diagnostics with remedies. Verbs must be pure functions of their inputs.

---

## 5. Stage, sets and props

```ts
stage: { kind: 'set', set: 'livingRoom', params: { wall: '#e8d8c0' },
         pieces: [{ kind: 'armchair', at: [0, 0, -0.4], yaw: 0, params: { seatHeight: 0.42 } }] }
```

`kind: 'shop' | 'studio' | 'set'`. Built-in sets/pieces and their params:

| Piece | Params |
|---|---|
| `livingRoom` | `wall` |
| `streetBackdrop` | `signs`, `tarpX` |
| `armchair` | `color`, `seatHeight` |
| `sideTable` | `color`, `height` |
| `window` | `width`, `height`, `sill`, `sky`, `curtain`, `birdAt` (seconds) |
| `lamp`, `plant` | `height` / — |
| `rug` | `color`, `width`, `depth` |
| `wallArt` | `text` |
| `chart` | `values`, `labels`, `title`, `colors`, `width`, `height`, `at: [t0, t1]` (bars grow) |
| `priceTag` | `prices: [...]`, `label`, `at: [t0, t1]` (price steps) |
| `cart` | `color`, `counterHeight`, `name` |
| `stool` | `color` |

Scenery is visual only: put seat/table heights into your `world` points yourself (e.g. `seat: [0, 0.44, -0.4]`).

`PropDef`: `{ id, model?, handle: [x,y,z], sockets?: { left, right }, rest: anchor([x, y, z]) }`.
Built-in models: `cup, newspaper, bowl, plate, glass, money, box, phone`. Two-hand carries use `sockets.left/right`.

Custom scenery/props (render module listed in `shot({ adapters })`):

```ts
import { defineSet, definePropModel } from '@usemosio/rigo/render'
export const stall = defineSet('stall', c => { const g = new c.three.Group(); /* … */ return { object: g, update: (t, frame) => {} } })
export const durian = definePropModel('durian', (prop, three) => new three.Mesh(new three.IcosahedronGeometry(0.1, 1), new three.MeshStandardMaterial({ color: '#9c3' })))
```

---

## 6. Cameras

| Helper | Use |
|---|---|
| `framing({ role, size, azimuth?, elevation?, fov?, offset?, smooth?, avoid? })` | follows a role; `size: 'wide'\|'full'\|'medium'\|'closeup'\|'extremeCloseup'`; spans measured from the sampled pose (big heads, sitting); searches azimuth to avoid occluding actors |
| `overShoulder({ from, to, side })` | dialogue coverage |
| `establishing({ center, distance, height?, azimuth?, fov? })` | static wide |
| `sequence([{ from, camera, blend? }])` | shot list: cut (no blend) or blend over N frames |
| `dollyIn(camera, { from, to, amount })` | push in |
| `fixedCamera`, `orbitCamera`, `keyedCamera`, `shopCamera` | utilities |

Azimuth/elevation are degrees relative to the actor's facing. Portrait (`[1080, 1920]`) and landscape use the same
camera code; render both with `--size`.

---

## 7. Inspect, verify and diagnostics

```bash
npx rigo still shot.ts --frames 0,48,96        # exact frames (PNG) — look at them
npx rigo render shot.ts --size 1920x1080       # MP4 + expect.json + frames.json (per-frame diagnostics/timing)
npx rigo verify core shot.ts                   # compile errors, determinism, finite values (no browser)
npx rigo verify full shot.ts out/video/<name>-<W>x<H>.mp4   # release gate: exits non-zero on any failure
```

`verify render` fails on: missing/empty/corrupt file, wrong resolution, frame count, rate or duration, blank frames,
frozen video where motion was expected, and (full) reference frames that do not match the render (PSNR).

Compile diagnostics (`compile()` / `rigo verify core`): `UNKNOWN_VERB`, `UNKNOWN_TARGET`, `UNKNOWN_PROP`,
`UNSUPPORTED_CAPABILITY`, `CAPABILITY_FALLBACK`, `LOCOMOTION_OVERLAP`, `STRIDE_TOO_LONG`, `UNREACHABLE_TARGET`,
`REACH_SHORT`, `CARRY_WITHOUT_TAKE`, `ALREADY_HELD`, `STAND_WITHOUT_SIT`, `PROCEDURAL_MOUTH`; per-frame:
`GAZE_LIMIT`, `FOOT_UNREACHABLE`, `PROP_IN_BODY`, `GRIP_MISS`. Each carries a `suggestion`.

Programmatic core (Node, no browser):

```ts
import { evaluateShot, sample } from '@usemosio/rigo'
const { plans } = evaluateShot(myShot)
const pose = sample(plans.lead, 48)       // joints, face channels, gaze, held props, diagnostics
```

## 8. Determinism contract

- Same shot + frame ⇒ same pose, regardless of seek order or machine (rational time `frame·fpsDen/fpsNum`).
- Randomness comes only from `seed` and actor ids. Parts and sets must animate from `ctx.t`/`frame` only.
- Recipes and scores are JSON; render modules are trusted code and are listed explicitly (no global registration).
