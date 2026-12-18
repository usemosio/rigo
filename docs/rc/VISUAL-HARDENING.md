# Visual quality hardening (before the public alpha)

Branch `dev/rc1`, on top of the RC commit 70a697a ("before" in every comparison). Local commits only: nothing pushed,
merged or published. License: **MIT** (`LICENSE`, "Copyright (c) 2026 Mosio"); `"private": true` is kept as the
guard against an accidental publish.

The acceptance criterion was visual. Every change below was found and checked on renders (stills, contact sheets,
MP4s), then pinned with a regression test where a number can describe it.

## Evidence

| What | File |
|---|---|
| Outline, blocky, before / after (3/4, profile, back) | `visual/outline-blocky-before-after.jpg` |
| The 12 gallery characters, before / after | `visual/gallery-before-after.jpg` |
| Six views per foundation (front, left and right profile, front and rear 3/4, back), before / after | `visual/views-before-after.jpg` |
| Body types per foundation (short, regular, tall, broad, narrow), before / after | `visual/lineup-before-after.jpg` |
| Same timestamps at 24, 30 and 60 fps (rows), blocky and stylized | `visual/fps-blocky.jpg`, `visual/fps-stylized.jpg` |
| Motion frames (walk, wave, point, talk) per foundation, after | `visual/motion-*.jpg` |
| Close-ups: blocky mitten, cartoon hijab, stickman | `visual/hand.jpg`, `visual/c-cartoon1.jpg`, `visual/c-stick.jpg` |
| Motion numbers, before / after | `visual/motion-check-before.json`, `visual/motion-check.json` |
| MP4s (not committed: in the review bundle and `out/vq/final/`) | `motion-<foundation>-before-after.mp4` (idle, walk out and back, wave, point/reach, talk with expressions), `turnaround-before-after.mp4` (360° per foundation), `motion-all-after.mp4` |

## P0: outlines

**Cause.** The inverted-hull outline pushed each vertex along its own shading normal, in object space. Box, cylinder
and lathe geometry duplicate vertices along seams with different normals, so the hull tore open at every seam:
disconnected and doubled strokes on box heads and hair, strokes not meeting at corners, spikes, seam lines on
sleeves. In object space a mesh's own non-uniform scale (stretched limb segments, scaled spheres) also thinned or
thickened the line.

**Fix** (`src/model/index.ts`):
- `outlineNormals(geometry)` adds an `outlineNormal` attribute: the average normal of every vertex sharing a position,
  so the copies move together and the hull stays closed. Its length is a miter factor (each face keeps the full
  width at a hard edge, capped at 2). Shading normals are untouched, so creases stay sharp. Coincident groups are
  cached; deforming tubes (`TaperedTube`) refresh after each `update()`, and group their UV seam by topology.
- The extrusion happens in view space, along `normalMatrix * outlineNormal`, with the width in world units scaled by
  the parent's uniform scale (scale an actor, the line follows; stretch a limb segment, it does not).
- An optional per-vertex weight (`userData.rigoOutlineWeight`) thins the line where a part is buried, and an
  optional depth bias (pushing the hull back along the view ray, same place on screen) hides hulls that only graze
  out of a neighbour. Used for the articulated sleeve root and the hijab collar, which drew stray ticks on the shirt.
- `addOutline(mesh, material, hull?)` gives each outlined mesh its own material instance (one shared shader program)
  and accepts a separate hull geometry.
- Outlines are never disabled.

**Overlapping pieces.** Box hair, the box cap and mittens were several overlapping boxes. Each piece's hull poked out
through its neighbour as internal strokes. `roundedBoxUnion` (`src/model/sdf.ts`, a signed distance field meshed with
surface nets, vertices projected onto the exact surface) builds one closed surface instead, so strokes appear only on
the real silhouette and creases. Deterministic; about 30 ms for a hair piece and 20 ms per mitten pose, cached and
mirrored left/right.

## P1: construction

- **Blocky limbs.** The two cylinders per limb did not share a radius with the joint ball, and each had a full hull,
  so the elbow and knee showed a ring and a step. Now each limb is a capsule chain: frustums meeting a joint ball of the
  same radius, hulls without the end caps buried in the joint (the far end keeps its cap). The upper arm is kept
  outside a box torso (it sank into the flat side face and its outline broke off), and the shoulder ball sits at the
  torso's top edge.
- **Mitten hands.** Before: two small ovals. Now: a palm and finger block meshed as one surface (no stroke across the
  knuckles), three curl states chosen by the hand's openness, a separate thumb, thinner ink than the body. Square
  edges on box heads, rounded otherwise; a blocky mitten is at least as wide as the forearm.
- **Stick figures.** Stroke limbs and spine end in round caps instead of flat cuts. Tube-arm shoulder caps are
  outlined. The beret is seated on the head instead of floating above a white sliver.
- **Hair.** Box hair is one surface (see above). Round-head hair already used one shell per style.
- Articulated hands and sleeves (stylized and cartoon) were already continuous geometry; the only defect found there
  was the stray ticks at the shoulder, fixed by the outline weight and depth bias.
- Everything stays parameterized by the figure (radii, hand size, head shape). No character-specific code.

## P2: motion (24, 30, 60 fps)

Measured with `tools/vq/motion-check.ts` on the regression scene (idle, walk, walk back with a turn, wave, point,
talk) at 120 Hz, per foundation. "Pop" is a single 120 Hz step much larger than both neighbours, which is a
discontinuity rather than fast motion.

| | Before | After |
|---|---|---|
| Basic path (stickman, blocky): same timestamps at 24 vs 60 fps | 74 to 77 mm apart | **0.2 mm** |
| Articulated path (stylized, cartoon): same timestamps at 24 vs 60 fps | 0.6 mm | 0.6 mm |
| Worst pop, stylized | 10.5 cm (knee at walk start) | 1.5 cm (knee, end of an in-place turn; see limitations) |
| Worst pop, cartoon | 11.1 cm (knee at walk start) | 0.7 cm |
| Worst pop, blocky | 1.9 cm (knee at walk stop) | 0.2 cm |
| Worst pop, stickman | 0.4 cm | 0.7 cm (knee, small) |
| Wrist snaps (angular step much larger than its neighbours) | none | none |
| Idle jitter (second difference over the first 1.4 s) | ≤ 1.4 mm | unchanged |
| Planted sole travel, basic path | 0.1 cm | 0.1 cm |

Fixes:
1. **Frame-rate dependence, basic path.** The plan was compiled at the output rate with event times snapped to its
   frames. It is now compiled at a fixed 120 Hz (a multiple of 24, 30 and 60) and sampled by time
   (`src/scene/index.ts`, `BASIC_RATE`).
2. **Walk-start pop, articulated path.** The gait resumed inside the trailing foot's heel-lift window, so the heel
   appeared half raised in one frame (a 6 cm ankle step). A marked patch in the adopted locomotion
   (`src/adopted/locomotion/.../LocomotionController.ts`, logged in `ORIGIN.md`) ramps that first heel lift in over
   0.16 s and joins the first swing to the foot's actual take-off pose.
3. **Single-tick pops in the baked walk** (mode switches inside the gait): the bake now inertializes them, removing the
   jump and blending it back over 0.12 s (`src/locomotion/index.ts`). Ankles are left to the simulation, since moving
   them would slide a planted foot.
4. **Walk-stop pelvis pop, basic path.** The leg-reach drop was a weighted maximum that switched off the instant a walk
   ended and jumped at toe-off. It is now a smoothed average, never less than the instant's need
   (`src/core/sample.ts`).
5. **Mid-wave hand jump.** The push that keeps the hand clear of the head changed direction all at once as the target
   crossed the clearance sphere. It now fades in over 4 cm (`src/core/handling.ts`).

## P3: visual regression

Inspected by eye, all four foundations: the gallery, six views each, a 360° turnaround each, the five body types each,
and the motion scene each (MP4, before and after side by side). Findings that were fixed are listed above. What
remains is listed under limitations.

## P4: product unchanged

- Same public API. Additions only: `outlineNormals`, an optional `depthBias` on `outlineMaterial`, an optional `hull`
  on `addOutline`, and `TaperedTube.outlineFade`. `roundedBoxUnion` is internal (`src/model/sdf.ts`).
- Host-owned renderer, camera, scene and timeline; native `Object3D`; no canvas requirement; deterministic
  evaluation (tests: seek/replay/chunk identity, fps equivalence).
- Motion changed on purpose in three places: the basic path at non-120-multiple timing (now fps-independent), the
  walk start, and the leg-reach pelvis drop. Pose hashes of affected scenes differ from 70a697a by design.

## P5: validation

| Check | Result |
|---|---|
| `npm test` | **182/182**, 0 skipped (9 new: outline seams, miter, weights, dynamic tubes, union mesher, material; fps independence, walk stop, walk start and pops) |
| `npm run typecheck`, `node tools/character-docs.ts --check` | OK |
| Clean npm-packed consumers: `three-native`, `three-custom`, `player-lifecycle`, `vite-clean` (one `three`), `vanilla-clean` (fresh folder, tarball, 780 frames), `joni-clean`, `consumer-short`, `consumer-characters`, `mosio-clean kopi-terakhir` (real Mosio CLI: check, replayed vs scrambled seeks, stills, render) | **All passed** |
| `tools/integration.ts` (clean copy: npm ci, typecheck, unit tests, browser checks, pack, fresh consumer, every shipped scene) | **INTEGRATION PASS**, 49/49 steps |
| Remote CI | **Not run** (needs a push, not authorized) |

## Performance

| | Before | After |
|---|---|---|
| Scene evaluation, compile (13 s scene) | blocky 14 ms, stylized 532 ms | blocky 10 ms, stylized 600 ms (noise level) |
| Scene evaluation, per frame | 108 to 673 µs | 112 to 640 µs |
| Render, 120-frame turnaround (build + draw + encode) | blocky 10.9 s, cartoon 12.3 s | blocky 12.2 s, cartoon 12.4 s |
| Figure build, blocky | | about +100 ms the first time per hair style and hand size (union meshes; cached after) |
| Draw calls | one per outlined mesh (unchanged count); one material per outline (same program) | |

## Limitations (honest list)

- **In-place turn ending with a foot tap (articulated path):** a knee moves about 1.5 cm in one 120 Hz tick inside the
  adopted locomotion's settle step. Repro: `node --conditions=source tools/vq/motion-check.ts` (stylized, 6.83 s).
- **First toe-off after standing still:** the swing join removes the jump; inertialization does not touch ankles.
- **Pivoting stance foot:** turning in place pivots the planted foot about its ball; the sole centre travels
  7 to 10 cm while the ball stays put. That is a pivot, not a slide, but it reads as a shuffle in a close-up.
- **Big cartoon eyes** stick out past the head (and the hijab opening) in near-profile and rear three-quarter views.
- **Box heads on short or regular blocky builds** cover the top of the torso; shoulders sit just under the head.
- **Run** is not a scene verb; the regression scenes use walk.
- Mitten curl has three states (open, relaxed, fist), not continuous.

## Reproduce

```bash
npm test
node --conditions=source tools/vq/motion-check.ts --json out/motion-check.json
tools/vq/make-scenes.sh .
npx rigo render out/vq/s/motion-blocky-30.scene.ts --out out/motion-blocky.mp4
npx rigo render out/vq/s/turn-cartoon.scene.ts --out out/turn-cartoon.mp4
npx rigo still out/vq/s/lineup-stylized.scene.ts --frames 0
```
