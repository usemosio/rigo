# Rigo by Mosio: public alpha release candidate

- **Branch:** `dev/rc1`, from `main` 2bb84b0.
- **SHA:** the commit that contains this report (`git log -1 -- docs/rc/REPORT.md`).
- **Version:** `0.1.0-alpha.1`.
- **Git state:** local commits only. Nothing was pushed, merged or published.

## Verdict: READY WITH DOCUMENTED LIMITATIONS, pending the owner's visual review

Update 2026-12-18: license decided (MIT). A visual quality hardening pass followed (outlines, construction, motion
at 24/30/60 fps): see [`VISUAL-HARDENING.md`](VISUAL-HARDENING.md). The tables below are from the RC run; the
hardening run's results (182/182 tests, all consumers, integration 49/49) are in that file.

Engineering is release-candidate quality. The evidence:
- all test suites pass;
- four consumer types work from a clean install;
- an independent agent produced and revised a video using only the package;
- the visible defects found in the audit are fixed and verified on renders.

Two things stand between this and a public alpha:
1. **License (owner).** There is no root license, so the code is all rights reserved. MIT is recommended
   (`LICENSE-RECOMMENDATION.md`). `"private": true` stays in place until the choice is made.
2. **Remote CI for this branch.** It needs a push, which was not authorised in this task. `main` at V5.5 was green on
   Ubuntu, macOS and Windows.

## 1. What changed in the RC

| Area | Change | Evidence |
|---|---|---|
| Licensing (P0) | The MIT notices of the adopted code now ship in the package (`THIRD_PARTY_NOTICES.md`, `src/adopted/*/LICENSE`) | `npm pack --dry-run` |
| Faces | Eyes are bent to the curvature of round heads; pupils follow the curve | `evidence/eyes-after.jpg`; pixel diff limited to the eyes (`evidence/pixel-diff-eyes-only.jpg`) |
| Blocky | Modular box hair (short, bob, long, spiky, bun), a box cap, sleeve-coloured joints, flatter shoulder caps | `evidence/before-blocky.jpg` → `../media/characters.jpg` |
| Generator v3 | Design archetypes with coherent outfits, natural hair, and age and personality cues; v2 kept reproducible | `evidence/generator-v3-*.jpg`; 800 characters without warnings |
| Gallery | Twelve original characters from the public customization API, including a bean-head stickman | `examples/gallery`, `../media/characters.jpg` |
| Basic-path objects | Stickman and blocky take, show or drink, and put back objects on the hand socket (simplified); handovers refused with a fix | `evidence/basic-hold.jpg`, test |
| Performance | Appearance-only edits reuse the motion plan: 831 ms → 1 ms, identical poses | test |
| Agent experience | `null` overrides, small-object hint, handover safety margin, acting `quiet` windows, render-your-world recipe, recipes index in SKILL.md | `BENCHMARK.md`, tests |
| Public repository | README for first-time visitors; CONTRIBUTING, SECURITY, CHANGELOG, issue and PR templates | repository root |
| Showcase | "Kopi Terakhir" re-rendered with the improved characters; GIF, MP4, screenshots | `../media/` |

## 2. Validation (this machine, 2026-12-18)

| Check | Result |
|---|---|
| `npm test` | **173/173 passed, 0 skipped** |
| `npm run typecheck` | Passed |
| `node tools/character-docs.ts --check` | Passed |
| Motion vs V5.5 `main` (Pak Arif cup scene: joint, face and prop hash) | **Identical** |
| Stills vs `main` c1764a1 (pixels) | 12/17 identical. The 5 that differ are round-head characters, differing in the eyes only (intended; `evidence/pixel-diff-eyes-only.jpg`) |
| `tools/three-native.ts` (host renderer, orthographic camera, transforms, remount, handover) | Passed |
| `tools/three-custom.ts` (original "Lumo" character) | Passed: deterministic, 7/7 distinct frames |
| `tools/player-lifecycle.ts` | Passed |
| `tools/vite-clean.ts` (Vite production build) | Passed: one `three`, deterministic, no errors |
| `tools/vanilla-clean.ts` (fresh folder, own renderer, 780 frames) | Passed: deterministic, one canvas |
| `tools/mosio-clean.ts kopi-terakhir` (tarball, clean folder, Mosio CLI) | Passed: check, replayed vs scrambled direct seeks identical, stills, render |
| `tools/joni-clean.ts` (V5.2 consumer, unchanged) | Passed |
| `tools/consumer-short.ts` (contract v1 player fixture, Pak Arif) | Passed |
| `tools/consumer-characters.ts` | Failed at first: the fixture asserted that a stickman cannot hold objects, which is the old behaviour. The fixture now checks `simplified` holding and that a fist is still refused. It passed on the re-run |
| `tools/integration.ts` (clean copy: npm ci, typecheck, unit tests, browser checks, pack, fresh consumer, every shipped scene) | **INTEGRATION PASS**, 49/49 steps |
| Remote CI (this branch) | **Not run** (requires a push) |

## 3. Consumers

| Consumer | How | Result |
|---|---|---|
| Fresh vanilla Three.js | `tools/vanilla-clean.ts`: tarball, `three@0.187`, esbuild, own renderer, 780 frames to MP4 | Passed |
| Existing Three.js project | Agent benchmark B: Rigo added to the agent's own world (V5.5: an existing town-square project) | Passed |
| Mosio composition | `tools/mosio-clean.ts kopi-terakhir`, the real Mosio CLI from a clean folder | Passed |
| Standard Vite | `tools/vite-clean.ts` | Passed |
| Standalone player (contract v1) | `tools/consumer-short.ts` (Pak Arif) and `tools/player-lifecycle.ts` | Passed |

## 4. Agent experience assessment

- **Discovery.**
  - The README opens with the minimal example, which is the code the Vite check builds.
  - SKILL.md starts with a work loop and a recipes table for the ten common tasks.
  - The detail sits in focused pages (production, acting, characters, Mosio).
- **Independent evidence.**
  - V5.5: a fresh agent built and revised a three-character video in an existing project.
  - RC: a second fresh agent did the comedy benchmark with Rigo (`BENCHMARK.md`).
- **What agents struggled with**, and what was done about it:

| Struggle | Status |
|---|---|
| The seed added unwanted headwear | `null` overrides; `fromFoundation` shown in SKILL.md |
| Flat boxes are not grippable | The message now says so; the 8 cm rule is documented |
| The handover distance sat on the edge | Margin in the message and the docs |
| Expression names | List deduplicated; `FACIAL_EXPRESSION_NAMES` documented |
| Rendering your own world | Recipe added |
| Automatic acting gestures | `quiet` windows |

- **Honest result.** Rigo halves the code and lifts character and motion quality. In a short, simple piece a capable
  agent writing raw Three.js was faster and used fewer tokens (n = 1).

## 5. Performance

Full numbers: `docs/v55/PERFORMANCE.md`.

| Measure | Result |
|---|---|
| npm tarball | ~0.95 MB (unpacked 4.1 MB) |
| Vite production bundle of the minimal app, three included | 1.2 MB |
| Per-frame evaluation | about 1.2 ms for four characters (Node) and 3.8 / 7.7 / 8.2 ms in the browser for 1 / 2 / 4 |
| Rendering per frame | 12.7 / 22.3 / 27.2 ms for 1 / 2 / 4 actors (software GPU) |
| Planning, once per scene | 0.65 s (1 actor) to 1.8 s (4 actors); 8–10 s with two handovers (profiled: the planner's arm-path search) |
| Appearance-only edits | about 1 ms (cached plan) |

## 6. Licensing audit

- Distributed third-party material:
  - three-procedural-locomotion (MIT): compiled code;
  - motion-engine (MIT): catalog data only.

  Their notices are in `THIRD_PARTY_NOTICES.md` and ship in the package.
- No fonts, images, models or audio in the package.
- The example audio is generated from code.
- Restricted items, kept out of the repository and the package:
  - the demo voice WAVs (CC BY-NC-SA);
  - the motion-engine demo avatar;
  - the Ricks-kit material.
- Root license: MIT (decided 2026-12-18).

## 7. Verified, experimental, unsupported, blocked

- **Verified:**
  - native Three.js integration;
  - multi-character scenes with gaze, walking, handovers, listening and space diagnostics;
  - the four foundations and the generator;
  - stickman and blocky socket holding;
  - FACS expressions, head gestures, overrides;
  - determinism under any seek order;
  - the player;
  - Mosio local rendering;
  - the Vite and vanilla consumers.
- **Experimental:**
  - the cartoon acting layer, including overlap and `quiet`;
  - the stickman and blocky motion path;
  - the bean-head stickman variant.
- **Unsupported:**
  - steering and obstacle avoidance;
  - several tables;
  - handovers with more than two hands;
  - glTF rig retargeting;
  - running and jumping in scenes;
  - per-vertex deformation beyond stretch.
- **Blocked by external factors:**
  - the root license (owner);
  - remote CI for this branch (push);
  - Mosio cloud rendering (not available here);
  - npm publication (by instruction).

## 8. Deliverables

1. **Source:** branch `dev/rc1`.
2. **Tarball:** the release ZIP (`usemosio-rigo-0.1.0-alpha.1.tgz`).
3. **API:** `docs/API.md`.
4. **Skill:** `skills/rigo/`.
5. **Foundations:** `src/figure`, `src/characters`.
6. **Customization:** `examples/gallery`.
7. **Native Three.js:** README minimal example, `examples/three/vanilla-kopi`.
8. **Multi-character video:** `examples/mosio/kopi-terakhir`.
9. **Mosio:** the same project.
10. **Custom character:** `examples/three/custom-character.ts`.
11. **Flagship MP4:** `docs/media/kopi-terakhir.mp4` (960p), and 720p in the ZIP.
12. **Preview:** `docs/media/kopi-terakhir.gif`.
13. **Character sheet:** `docs/media/characters.jpg`.
14. **Visual evidence:** `docs/rc/evidence/`, `docs/media/shots.jpg`.
15. **Performance:** §5.
16. **Consumers:** §3.
17. **Agent experience:** §4 and `BENCHMARK.md`.
18. **Licensing:** §6, `THIRD_PARTY_NOTICES.md`.
19. **Release checklist:** `RELEASE-CHECKLIST.md`.
20. **ZIP:** `out/release/rigo-rc-<sha>.zip` (`node tools/release-bundle.ts`).

## 9. Reproduction

Every check is one command in the repository. They need Node ≥ 22.18, ffmpeg and Playwright's Chromium; the Mosio
check also needs the Mosio CLI.

```bash
npm ci
```

```bash
npm test
```

```bash
npm run typecheck
```

```bash
node tools/three-native.ts
```

```bash
node tools/three-custom.ts
```

```bash
node tools/vite-clean.ts
```

```bash
node tools/vanilla-clean.ts
```

```bash
MOSIO_BIN=/path/to/mosio node tools/mosio-clean.ts kopi-terakhir
```

```bash
node tools/integration.ts
```

```bash
node tools/release-bundle.ts
```

Gallery stills (and `cartoon`, `stickman`, `blocky`):

```bash
node src/cli/main.ts still examples/gallery/stylized.scene.ts --frames 0
```
