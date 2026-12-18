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
| `proportions` | `height` (m, default 1.6), `headRatio` (0.13 realistic … 0.5 chibi), `build`, `belly`, `shoulders` (0–1), `legRatio`, `armRatio`, `headWidth`, `headShape: 'sphere'\|'box'\|'bean'\|'none'`, `torsoShape: 'pear'\|'barrel'\|'column'\|'box'\|'bean'\|'stroke'\|'none'`, `torsoProfile: [[u, k], …]` (custom silhouette, u hips→shoulders, k radius factor), `torsoDepth` (front/back depth ratio, 0.88 default, ~0.6 realistic) |
| `skin` | color |
| `face` | `eyes {style: 'cartoon'\|'dot'\|'sleepy'\|'almond'\|'none', size, spacing, height, iris, lashes}`, `brows {style: 'thick'\|'thin'\|'none', color}`, `nose {style: 'button'\|'long'\|'none'}`, `mouth {style: 'cartoon'\|'line'\|'none', lip}`, `cheeks {blush: boolean, color}`, `ears: boolean` |
| `hair` | `{ style: 'none'\|'short'\|'bun'\|'bob'\|'spiky'\|'long', color }` |
| `facialHair` | `{ moustache?: color, beard?: color }` |
| `top` | `{ kind: 'shirt'\|'tunic'\|'kebaya'\|'tshirt'\|'coat'\|'shell', color, pattern, colors, sleeves: 'long'\|'short'\|'none' }` |
| `bottom` | `{ kind: 'pants'\|'shorts'\|'sarong'\|'skirt'\|'long-skirt'\|'robot', color, pattern, colors }` |
| `pattern` | `'plaid'\|'check'\|'stripes'\|'dots'\|'batik'\|'floral'\|'knit'` (with `colors: [...]`) |
| `shoes` | color, or `null` for none |
| `hands` | `'cartoon'\|'mitten'\|'claw'\|'none'` (`none` removes grip capabilities) |
| `headwear` | `{ kind, color, pattern, colors, side?, drape? }`. Kinds and their look: `hijab` (head shell with a face opening; hides ears and all hair; `drape: 'short'` default collar to the shoulders, `'cape'` over shoulders and chest, `'none'`; a `hair.style: 'bun'` becomes a covered bump), `kopiah` (black cap/peci), `cap` (baseball cap with brim), `beret` (tilts to `side`), `helmet`, `bandana` (thin band around the forehead, **not** a headscarf), or a custom part name |
| `accessories` | `{ kind: 'glasses', shape: 'round'\|'square' }`, `{ kind: 'apron', color }`, or any part spec |
| `parts` | extra `{ kind, attach?, params? }` parts — built-in (`antenna`, `screen`, `wheel`, `scarf`, …) or custom (§3) |
| `personality` | preset name or `{ energy, tension, confidence, age, expressiveness }` (0–1 each) |
| `capabilities` | `{ add?: [...], remove?: [...] }` |
| `rig` | escape hatch: override any derived `Proportions` field |
| `outline` | `{ color, width }` or `false` |
| `look` | `{ shading: 'standard'\|'toon'\|'flat'\|'clay'\|'lowpoly', detail?: number, stroke?: { color, width } }`: the rendering technique for every material (parts that call `c.material` follow it); `detail` scales geometry segments (0.2–0.4 = faceted) |
| `limbs` | `{ arms?, legs?: 'tube'\|'stroke'\|'segments'\|'none', armRadius?, legRadius? }`: soft tubes, ink strokes (line art; with `torsoShape: 'stroke'` they meet at neck and hips like a stick figure), rigid segments with ball joints, or nothing (draw limbs in a part) |
| `motion` | `{ steps?: number, snap?: 0..1 }`: `steps: 2` holds every pose for 2 frames (stop-motion "on twos"); `snap` shortens transitions and removes overshoot (mechanical) |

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
optional in the type, so write `c.rig.dims.torsoDepth ?? 0.15` under `strict`). The visible torso is
`c.figure.torso.radius` (meters, half-width) by `radius * c.figure.torso.depth` (half-depth front/back; `depth` is a
ratio). Anchor frames: +Y up, +Z forward, +X the character's left; `chest` sits at the bottom of the chest segment
(top of the spine, about mid-torso), `neck` at the base of the neck, `head` at the head centre, `pelvis` at the hips.
Other fields: `params`, `head {rx, ry, rz, shape}`,
`surf(u, v, d)` / `surfQuat(u, v)` (points on the face surface, u,v ∈ [−1, 1]), `material(spec | color)`,
`outline(mesh)`, `anchors` (`root, pelvis, spine, chest, neck, head, head.top, face, wrist.L/R, hand.L/R, ankle.L/R`).
Also `shading` and `detail` (match the character's look) and anchors for every limb joint (`shoulder.L/R`,
`elbow.L/R`, `hip.L/R`, `knee.L/R`) so a part can draw its own limbs, pads or tentacles; `update`'s `ctx.world` has every joint's
world transform. Return `{ update?, hidesFace?, hidesEars?, hidesHairTop? }`. `update(pose, ctx)` gets the sampled pose: `pose.face`
channels (`smile`, `mouth.open`, `mouth.round`, `lid.L`, `brow.L`, `eye.x`, custom channels from your verbs…).

Model helpers (`@usemosio/rigo/model`): `ellipsoid`, `roundedBox`, `lathe(profile)`, `loft(sections)`, `TaperedTube`,
`torsoProfile`, `patternTexture`, `materialFrom`, `flatMaterial`, `outlineMaterial`/`addOutline`, `onEllipsoid`,
`normalQuat`, `mirrored(sign => …)`, `disposeDeep`, `outlineNormals`.

Outlines: `addOutline(mesh, outlineMaterial(color, width))` draws an inverted hull that stays closed at seams (it is
pushed along `outlineNormal`, the average normal of coincident vertices, computed on first use) and keeps `width`
(world units, scaled by the parents' uniform scale) under a mesh's own non-uniform scale. Options:
`outlineMaterial(color, width, depthBias)` hides hulls grazing out of a neighbour (in widths, default 0.25);
`addOutline(mesh, mat, hull)` outlines with another geometry (e.g. without caps buried in a joint);
`geometry.userData.rigoOutlineWeight` (0..1 per vertex) thins the line locally; `TaperedTube.outlineFade(a, b)` fades it
at the tube's root. Overlapping pieces of one silhouette (hair blocks) read best as one mesh.

### Custom adapters

For a renderer that is not the generic figure (sprites, a hand-made rig, SVG-like cards), implement `ActorAdapter`
and export `defineAdapter(recipeId, (recipe, rig, three) => adapter)`; set the recipe's `id` (or `character({ renderer })`)
to the same `recipeId`. The `ActorAdapter` interface is in `dist/src/render/adapter.d.ts`; the built-in illustrated
actors (`@usemosio/rigo/actors/stickman/three`) are adapters of this kind. An adapter receives the pose each
frame and must not change motion.

---

## 4. Verbs

Common options on every track: `in`/`out` (envelope seconds), `priority`, `mask` (subset of
`'arm.L' | 'arm.R' | 'body' | 'head' | 'face' | 'gaze'`), `hand: 'left'|'right'`.

| Verb | Options | Notes |
|---|---|---|
| `walkTo` / `runTo` | `target`, `face?`, `gait?: 'run'`, `avoid?: false` | world-space footsteps; run has a flight phase; curves around obstacles (stage piece footprints and `performance({ obstacles })`) unless `avoid: false` (info `PATH_DETOUR`) |
| `enter` / `exit` | `to`, `from: 'left'\|'right'` / `to: 'left'\|'right'\|<target>` | walk in from / out of frame |
| `turn` / `turnTo` | `face: '+Z'\|'-Z'\|'+X'\|'-X'\|<target>` / `target` | in-place stepping turn |
| `sit` / `stand` | `seat: <target on the seat surface>`, `facing?` / — | anticipation lean, hands on thighs |
| `take` | `prop`, `hand` or `hands: 'both'` | reach, grip, lift from its rest/current place. The hand travels in a straight line from the hanging pose to the handle (no path planning): keep furniture tops out of that line (prop at or above hand height, or walk closer). The grip closes 60% into the track; the prop follows the hand after that |
| `carry` | `prop`, `hand`/`hands`, `at`, `attached?`, `facing?: 'upright'\|'actor'\|'away'`, `tilt?`, `yaw?` | `attached: true` = already in hand at track start. Presets: `read` (two hands in front of the face, tilted toward the actor), `chest` (in front of the chest), `tray` (level, lower chest, two hands), `lap` (on the thighs while seated), `present` (raised forward-sideways at shoulder height, shown to the viewer), `offer` (arm extended forward at upper-chest height — the handing gesture), `side` (hanging by the hip). Or `[x, y, z]` in **chest space**: meters from the chest joint, +X the actor's left, +Y up, +Z forward (shoulders are at about y ≈ +0.1…0.2; full reach ≈ arm length) |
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
| `idle`, `hold` | — | `hold` = intentional stillness: suppresses idle weight shifts and quiets breathing |

Emotions: `happy, surprise, sad, angry, laugh, joy, neutral` (aliases `shock, mad, senang, kaget, sedih, kesal, tertawa`).
Add your own with `defineExtension({ id, expressions: { smug: { smile: 0.4, 'brow.L': 0.5, 'mouth.side': 0.8 } } })`:
any channel name works (custom ones reach parts through `pose.face`). Unknown names give `UNKNOWN_EXPRESSION`.
Helpers in `@usemosio/rigo/model`: `styledMaterial(spec, repeat, shading)`, `toonGradient()`, `clayBumpTexture()`, `limbPath`.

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

### Built-in motion behaviour (no tracks needed)

Every actor gets these from the shared sampler, scaled by personality (amplitude, overshoot, onset lag, fidget):
- **Gaze leads the body:** eyes and head turn to the next walk destination or turn direction ~0.3 s before the body.
  Eyes also go to an object during `take` and `place`.
- **Anticipation and settle:** a small dip and back-lean before a walk, a lean into the first steps, and a forward
  overshoot that settles at the stop. Shoulders lead hips into a turn.
- **Idle:** breathing, plus aperiodic weight shifts (seeded poses held between irregular transitions) and idle
  saccades. `hold` turns the shifts off.
- **Overlapping action:** gesture arms overshoot and settle, the wrist follows the arm, and the fingers follow the
  wrist. In faces, brows and eyes lead and the mouth and cheeks follow and release last.
- **Contacts:** `take` reaches on an arc that arrives from above and inserts an approach step when the prop is out of
  reach (info `REACH_APPROACH`; `UNREACHABLE_TARGET` when even that is not enough; `approach: 'none'` forbids it).
  Hands are kept out of the torso during gestures and carries.

All of it is analytic in time: any frame can be sampled in any order and gives the same pose.

## 5. Stage, sets and props

```ts
stage: { kind: 'set', set: 'livingRoom', params: { wall: '#e8d8c0' },
         pieces: [{ kind: 'armchair', at: [0, 0, -0.4], yaw: 0, params: { seatHeight: 0.42 } }] }
```

`kind: 'shop' | 'studio' | 'set'`. Built-in sets/pieces and their params:

| Piece | Params |
|---|---|
| `livingRoom` | `wall` |
| `streetBackdrop` | `signs: string[]` (shop-sign texts, repeated left → right over the shophouses), `tarpX` (canopy centre) |
| `armchair` | `color`, `seatHeight` (0.42; seat 0.70 wide × 0.62 deep, centred on `at`) |
| `sideTable` | `color`, `height` (0.5; round top radius 0.24) |
| `window` | `width`, `height`, `sill`, `sky`, `curtain`, `birdAt` (seconds) |
| `lamp`, `plant` | `height` / — |
| `rug` | `color`, `width`, `depth` |
| `wallArt` | `text` |
| `chart` | `values`, `labels`, `title`, `colors`, `width`, `height`, `at: [t0, t1]` (bars grow) |
| `priceTag` | `prices: [...]`, `label`, `at: [t0, t1]` (price steps) |
| `cart` | `color`, `counterHeight`, `name` |
| `stool` | `color` (seat height 0.44, radius 0.17) |

Scenery is visual, plus floor footprints that walks avoid. Built-in footprints: armchair, sideTable, stool, plant,
lamp, cart. Set `footprint: <radius> | [{ at, r }] | false` on any piece. Put seat/table heights into your `world`
points yourself (e.g. `seat: [0, 0.44, -0.4]`). Arms are not collided against scenery: keep tables out of the swing
of a hanging arm, and check the grip frames.

`PropDef`: `{ id, model?, handle: [x,y,z], sockets?: { left, right }, rest: anchor([x, y, z]) }`.
Built-in models (prop space: origin at the bottom centre, +Y up; sizes in meters):

| Model | Size | Typical `handle` |
|---|---|---|
| `cup` | Ø 0.094, h 0.10, handle on −X | `[-0.062, 0.05, 0]` (right hand) |
| `glass` | Ø 0.07 (top), h 0.12 | `[±0.035, 0.05, 0]` |
| `bowl` | Ø 0.17, h 0.06 | sockets `left [-0.08, 0.03, 0]`, `right [0.08, 0.03, 0]` |
| `plate` | Ø 0.22, h 0.02 | `[±0.1, 0.01, 0]` |
| `money` | 0.15 × 0.075 note | `[-0.06, 0, 0]` |
| `box` | 0.16 × 0.10 × 0.12 | `[±0.08, 0.05, 0]` |
| `phone` | 0.07 × 0.14 × 0.01 | `[0, -0.04, 0]` |
| `newspaper` | width from `sockets.left/right` (+0.06), height 0.72 × width | sockets at the two edges |

`handle` is the point the hand closes on, in prop space. Prop axes match world axes at rest, so for an actor facing
+Z the left hand (+X side) grips a handle at **+X** and the right hand one at **−X**. Two-hand carries use
`sockets.left/right` (the actor's left/right).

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
| `fixedCamera`, `orbitCamera({ role, azimuth, elevation?, distance? })`, `keyedCamera`, `shopCamera` | utilities (orbit inside `sequence` makes a turnaround) |

**Angles are world-space degrees** for every helper: azimuth 0 looks from +Z (the front of an actor at yaw 0),
positive azimuth moves the camera toward **+X** (that actor's left), 90 = from +X, 180 = from behind. Elevation is
degrees above the subject (default 6). If the actor has turned, add its yaw yourself. `framing` defaults to
azimuth −10 and, when another actor blocks the view, rotates in ±15° steps up to ±90° until the view is clear —
pass `avoid: false` to keep your exact angle, or `avoid: ['role']` to consider only some actors. Scenery is never
considered: check stills for poles or furniture in front of faces.

Shot sizes (`framing`): `wide` = 3.2 × body height; `full` = whole body (1.22 × height); `medium` = from the waist
(chest joint minus chest length) to the top of the head × 1.3; `closeup` = 1.55 × head diameter around the head
centre; `extremeCloseup` = 1.05 ×. They are measured from the actual body, so a big-headed character's `medium` is
chest-up. For "knees-up" or custom framing use `heightFraction` or `establishing` with an explicit distance.

Portrait (`[1080, 1920]`) and landscape use the same camera code; render both with `--size`.

---

## 7. Inspect, verify and diagnostics

```bash
npx rigo still shot.ts --frames 0,48,96        # out/stills/<name>-<W>x<H>-f000.png … — look at them
npx rigo render shot.ts --size 1920x1080       # MP4 + expect.json + frames.json (per-frame diagnostics/timing)
npx rigo verify core shot.ts                   # compile errors, determinism, finite values (no browser)
npx rigo verify full shot.ts out/video/<name>-<W>x<H>.mp4   # release gate: exits non-zero on any failure
```

Every render writes `<name>.provenance.json`: content hashes of the shot file, the local modules it imports,
render-only modules (adapters, parts, sets), bundled assets, the framework files and package versions, the render
configuration (frames, fps, size, seed, variant, encoder), fingerprints of every character recipe and of every
frame's poses and camera, and the SHA-256 of the MP4 and its reference frames. Paths are project-relative and there
are no timestamps, so a moved checkout or CRLF line endings do not invalidate a render.

`verify render|full` rebuilds the **current** source, recomputes this record and compares:

| Code | Meaning | Fails? |
|---|---|---|
| `STALE_RENDER` | the MP4 does not match the current source (frames whose pose/camera changed are listed; in `full`, also when frames re-rendered now differ in pixels) | yes |
| `SOURCE_CHANGED` | the shot file changed | yes if output changed; info if not (comments, refactors) |
| `DEPENDENCY_CHANGED` | an imported module, a render module, the framework or a package version changed | yes (info for an imported module whose change has no effect) |
| `ASSET_CHANGED` | a bundled image/font/model/data file changed | yes |
| `CONFIG_CHANGED` | frames, fps, size, seed, variant options or encoder settings changed | yes |
| `ARTIFACT_MISMATCH` | the MP4 or a reference frame was modified or replaced after rendering | yes |
| `PROVENANCE_MISSING` | no provenance next to the MP4 | `full`: yes · `render`: warning |

`verify full` also renders the inspect frames from the current source and compares them with the MP4 (worst 8×8
tile and PSNR), which catches changes no fingerprint can see (for example a texture fetched at runtime). Skip that
step with `--fresh false`.

`verify render` also fails on: missing/empty/corrupt file, wrong resolution, frame count, rate or duration, blank frames,
frozen video where motion was expected, and (full) reference frames that do not match the render (PSNR).

### Visual diagnostics: `rigo inspect shot.ts`

Analyses what a viewer will see using the same evaluator and camera as the renderer. It needs no MP4 and takes about
a second. Every issue lists the actor, the frame range, the frame worth looking at, the joint or object, a severity,
the measured value with the expected range, and a suggested fix. The report is printed for humans and written as
JSON to `out/inspect/<name>.json`. A contact sheet of the first, worst and last frame of each warning goes to
`out/inspect/<name>-issues.png` (`--sheet false` skips it).

| Category | Code | Flags when |
|---|---|---|
| screen | `EXPRESSION_NOT_VISIBLE` | a face-driving beat (react, express, speak, …) is performed facing away from the camera for > 60% of the beat |
| screen | `FACE_OCCLUDED` | another actor's head or torso blocks the face during an expressive beat (> 60%) |
| screen | `ACTOR_OUT_OF_FRAME` | the actor's head is off-screen for > 60% of a beat (entrances and exits are exempt) |
| screen | `IMPORTANT_PROP_OCCLUDED` | a prop is off-screen or hidden by a body during its `take` or `place` |
| screen | `GESTURE_UNREADABLE` | the gesturing hand is off-screen or hidden for most of a gesture |
| screen | `CAMERA_TOO_CLOSE` | the camera is within 12 cm of an actor's body |
| geometric | `FOOT_SLIDING`, `UNEXPECTED_POSE_DISCONTINUITY` | a planted foot moves; a joint jumps (stop-motion `motion.steps` is respected) |
| geometric | `HAND_CLIPPING`, `BODY_INTERSECTION` | a hand or elbow inside a table, counter or seat (footprint + height); a hand inside another actor |
| geometric | `FLOATING_PROP` | a resting prop has no known surface under it |
| judgment (info) | `EXPRESSION_IN_PROFILE`, `EXPRESSION_TOO_SMALL` | readability hints; never errors |

Profiles, brief occlusions, entrances, stylised stepping and intentional framing are not flagged as warnings. The tool
never changes the shot: it reports. `rigo inspect` exits non-zero only on `error` severity.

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
