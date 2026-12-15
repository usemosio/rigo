# Rigo architecture

```
 shot file (TS)                                   Node / browser (pure, no deps)
 ┌──────────────┐   evaluateShot   ┌───────────────────────────────────────────────┐
 │ cast:Recipes │ ───────────────▶ │ rig(recipe) → Rig   compile(score,rig,world) → │
 │ performance  │                  │ Plan (footsteps, seats, carry timelines,       │
 │ camera,stage │                  │ holds, reaches, blinks, diagnostics)           │
 └──────────────┘                  │ sample(plan, frame) → Pose (joints, face,      │
                                   │ gaze, held props, per-frame diagnostics)       │
                                   └──────────────┬────────────────────────────────┘
                                                  │ Pose per role, per frame
                       browser (three)            ▼
 ┌─────────────────────────────────────────────────────────────────────────────────┐
 │ mount(canvas, shot, extras): adapters (figure / illustrated / custom) apply poses│
 │ stage (sets, pieces, prop models) · camera fn(frame, ctx) · seek-only clock      │
 └──────────────┬──────────────────────────────────────────────────────────────────┘
                │ boot(): preview UI | manual mode | headless capture (window.__rigo)
                ▼
 CLI (Node): esbuild bundle → Playwright/Chromium (SwiftShader) → PNG frames → ffmpeg x264
             → MP4 + expect.json + frames.json + reference PNGs → verify core|render|full
```

## Layers and dependency rule

| Layer | Path | May import |
|---|---|---|
| core math, rig, compile, sample, verbs | `src/core` | nothing outside core |
| authoring (character, anatomy) | `src/author` | core |
| shot, cameras | `src/shot.ts`, `src/cinema.ts` | core, author |
| procedural modeling | `src/model` | three |
| renderers | `src/figure`, `src/actors/*/three.ts`, `src/render` | core types, model, three |
| CLI | `src/cli` | everything; node, esbuild, playwright, ffmpeg |

Motion never depends on rendering: recipes' `style` is opaque to the core, and renderers receive poses only.
This is what makes Node-side `verify core`, golden tests and seek-order determinism possible.

## Key decisions

1. **Pure evaluation.** `sample(plan, frame)` has no state. Time is rational (`frame·fpsDen/fpsNum`); randomness is
   seeded by `seed` + actor id. Preview, stills and export run the same code path and agree bit-for-bit on poses.
2. **World-space contacts.** Footsteps, seats, prop rest/held positions and gaze targets live in world space, solved
   with two-bone IK and a leg-reach constraint on the pelvis — so feet don't slide, hands meet handles, and actors
   handing a prop over agree on where it is.
3. **Semantic verbs over keyframes.** A track is `[verb, start, end, opts]`. Verbs are versioned `VerbDef`s with
   envelopes, priorities, masks, capability requirements and explicit fallbacks. Locomotion/contact verbs are
   compiled (`core: true`); gesture verbs are layered functions of `GestureCtx`.
4. **Explicit registration by value.** Custom verbs come in through `shot({ extensions })`; adapters, sets and prop
   models through `shot({ adapters })` modules, collected with `collectExtras`. No side-effect imports, so bundlers
   can tree-shake (`sideEffects: false`) without dropping anything.
5. **One generic renderer + escape hatches.** `character()` produces data for `rigo.figure@1`. Level 2 helpers build
   geometry; level 3 parts and full adapters cover anything else, without core branches.
6. **Personality as continuous parameters** (energy, tension, confidence, age, expressiveness) mapped to motion
   factors shared by all verbs — not per-character animation sets.
7. **Verification is part of the product.** Every render writes what it expected (frames, rate, size, motion per frame,
   reference frames); `verify` compares and fails loudly. Diagnostics carry remedies an agent can act on.

## Runtime details

- `mount` builds one mesh per prop id; the holder is chosen per frame (holder → most recent releaser → first role).
- GPU sync before capture uses a 1-pixel `readPixels` (SwiftShader ignores `gl.finish`).
- Rendering is chunked: N browser pages render disjoint frame ranges out of order; determinism makes chunks seamless.
- The HyperFrames bridge in `boot` (`hf-seek` messages, `__hfThreeTime`) exists but has not been tested in a real host.

## Known limits

Software rendering only (SwiftShader); no audio track; procedural mouth is not lip sync (timed visemes are a hook);
no cloth or physics simulation; scenery does not collide with actors (author world points); single generic figure
renderer (no SVG/2D backend yet).
