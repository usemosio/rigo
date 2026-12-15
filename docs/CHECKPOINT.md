# Rigo · development checkpoint

Read this first after any context reset. Then `git log --oneline -15` and `git status`.

- Repo: local `/home/user/mosio-character`, remote `origin = github.com/usemosio/rigo` (main = b675cf4).
- M5–M9 merged to `main` (ca0063b) with the user's authorization. Current work: branch `dev/m10-m15` (local; **no push without explicit authorization**).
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

## M10–M15 (brief: production reliability, natural acting, creative freedom)
| Milestone | Status | Notes |
|---|---|---|
| M10 | COMPLETE (local) | provenance (src/cli/provenance.ts) + verify recomputes from current source + fresh re-render pixel check; codes STALE_RENDER/SOURCE_CHANGED/DEPENDENCY_CHANGED/ASSET_CHANGED/CONFIG_CHANGED/ARTIFACT_MISMATCH/PROVENANCE_MISSING; test/provenance.test.ts 16 cases; examples use public imports via `source` export condition; integration 30/30 incl. every shipped example from the packed package; docs/LICENSING.md (no license chosen) |
| M11 | COMPLETE (local) | src/core/nuance.ts (anticipation/settle, gaze lead, aperiodic idle + hold stillness, overshoot, wrist/finger follow-through, face lead/lag); take arc + auto approach + UNREACHABLE; walk detours around obstacles (stage footprints, PATH_DETOUR); hands out of torso; limb fillets fix elbow/knee crease (src/model/limb.ts); test/motion.test.ts 9; before/after in out/m11 (regenerate: render examples/lab/motion-lab.ts). Benchmark MP4s are now stale → re-render at the end |
| M12–M15, final short | pending | |

## Active milestone
M9 (agent experience). M5–M8 done locally. Order: M5 → M6 → M7 → M8 → M9.

## Status
| Milestone | Status | Evidence |
|---|---|---|
| M5 | COMPLETE (local) | registration tests (src, minified); verify negative tests (15); `npm run test:integration` PASS 20/20 (clean copy → npm ci → build → pack → fresh consumer: custom actor + verb, character() + custom part, built-in; still/render/verify full/preview; docs+skills shipped); `npm run verify` PASS; GitHub Actions CI green on ubuntu/macOS/windows × node 22/24 + integration (run 49554776142) |
| M6 | COMPLETE (local) | `character()` + `@usemosio/rigo/model` + `definePart`/`figureAdapterWith`/`defineAnatomy`; 3 unseen characters (nenek, pakBudi, bolt) 13 lines each, no core branches; docs/M6-AUTHORING.md; test/character.test.ts |
| M7 | COMPLETE (local) | sit/stand, take/carry/place (two-hand, handover), run, enter/exit, turnTo, nod/shake/glance/lean/listen/speak/shrug/present/pointAt/think/pose, personality, masks/priorities, saccades, PROP_IN_BODY; test/acting.test.ts (9) |
| M8 | COMPLETE (local) | 4 benchmarks, 6 MP4s all `verify full` PASS, contact sheets + stills in docs/benchmarks, numbers + limitations in docs/M8-BENCHMARKS.md; verifier now pixel-space |
| M9 | COMPLETE (local; AX = self-test) | CLI `rigo preview/still/render/verify/doctor`; README, docs/SDK.md, docs/ARCHITECTURE.md, skills/rigo (7 files); freeze dd9ee35 → fresh-agent authoring test: success, first valid MP4 6.9 min, 14 errors, 11 doc gaps → docs fixed + hijab drape/hair fix; docs/ax/, EVIDENCE.md |

## Exact next steps
1. `dev/m5-m9` is pushed and CI is green. Next decisions are the user's: PR/merge to `main`, commit author identity, LICENSE, npm publish.
2. Open items: path planning for `take`, elbow crease artifacts, sky/time-of-day for sets, back-of-head art for
   bean cards, SVG/2D backend, audio + lip sync repeat AX test with a second fresh agent on the updated docs.
