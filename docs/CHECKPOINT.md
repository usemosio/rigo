# Rigo · development checkpoint

Read this first after any context reset. Then `git log --oneline -15` and `git status`.

- Repo: local `/home/user/mosio-character`, remote `origin = github.com/usemosio/rigo` (main = b675cf4).
- Working branch: `dev/m5-m9` (local only; **no push/publish without explicit authorization**).
- Review baseline: b675cf4. No later remote commits existed when M5 started.

## Existing architecture (at b675cf4)
- `src/core` — renderer-independent evaluator: rig from proportions, score (tuples), compile() → Plan (root path,
  footsteps, reach/grip/approach, blinks), sample(plan, frame) → Pose (pure, bit-identical across seek orders).
  Verbs (gestures) via registry. Diagnostics.
- `src/actors/<name>/recipe.ts` (data) + `three.ts` (Three.js adapter). grandpa (3D), stickman (strokes), beanVendor
  (Canvas card projected along camera rays + depth layer for reaching arms).
- `src/render` — adapter contract, runtime `mount()` (seek-only), stage (shop), `boot()` page entry.
- `src/shot.ts` — author API: shot(), cupScene(), performance(), cameras.
- `tools/` — build (esbuild page), render (Playwright capture → ffmpeg), audit, verify, evidence, profile, preview.

## Verified capabilities (evidence in docs/EVIDENCE.md, still valid for the evaluator)
Determinism (gate A), contacts (gate B, by construction), adapter-removal key test, cast swap, fixture failure
diagnostics, MP4 export + supplied verify.mjs, 4th actor via extension.

## Known problems (review of b675cf4, reproduced on dev/m5-m9)
1. M5.1 `No adapter registered for "mosio.grandpa@1"` in source builds. Root cause: `package.json#sideEffects` lists only
   `dist/` files; esbuild applies it to `src/*.ts` too, so side-effect-only adapter imports are dropped.
2. M5.2 Playwright not declared; `tools/browser.ts` falls back to `/opt/node-tools/...`; `rm -rf` in scripts (Windows).
3. M5.3 `tools/verify.ts` exits 0 when requested MP4s are missing; frozen detection relies on unique-frame counts.

## Technical decisions (keep these; record changes here)
- D1 Explicit registration: adapters/verbs are exported *values* (`defineAdapter`, `defineVerb`, `defineExtension`) and
  passed to `mount/boot/compile`. The global registry stays only as a convenience fallback. `sideEffects: false`.
- D2 Built-in verbs are loaded by value from `core/gestures.ts` (registry lookups fall back to them); no side effects.
- D3 One CLI `rigo` (preview / still / render / verify) ships in the package; `esbuild` and `playwright` are optional
  peers needed only by the CLI; `three` is a peer needed only for rendering. Core import has no runtime deps.
- D4 Character SDK: `character(spec)` → serializable recipe incl. a part-based model spec; a generic procedural 3D
  adapter (`rigo.figure@1`) renders it; custom parts/adapters/verbs via extensions.

## Active milestone
M6 (authoring SDK). Order: M5 → M6 → M7 → M8 → M9.

## Remaining work
See task list in this file's "Status" section (updated as milestones progress).

## Status
| Milestone | Status | Evidence |
|---|---|---|
| M5 | COMPLETE (local) | registration tests (src, minified), verify negative tests (13), `npm run test:integration` PASS 17/17 (clean copy → npm ci → build → pack → fresh consumer w/ custom actor+verb → still/render/verify full/preview), `npm run verify` PASS (portrait+landscape), CI workflow added (not run on GitHub: no push authorization) |
| M6 | not started | — |
| M7 | not started | — |
| M8 | not started | — |
| M9 | not started | — |

## Exact next steps
1. M6: `src/author/character.ts` (character(), anatomy), `src/model/` (L2 helpers), `src/figure/three.ts` (generic figure adapter, parts registry), examples/characters/{nenek,vendor,robot}.ts, add `@usemosio/rigo/figure` export.
