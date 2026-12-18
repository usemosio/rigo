# Release audit (public alpha candidate)

Audit of `main` at 2bb84b0 (V5.5) on 2026-12-18, done on branch `dev/rc1`. Findings were taken from renders, the
package contents, the documentation and tests, not from the code alone.

## P0: blocking, resolved

| # | Finding | Evidence | Resolution |
|---|---|---|---|
| P0-1 | The npm package shipped adopted MIT code without its MIT notices: three-procedural-locomotion compiled into `dist/`, and the motion-engine catalog | `npm pack --dry-run` had no LICENSE or NOTICE files | Added `THIRD_PARTY_NOTICES.md` with the full MIT texts, and put the `src/adopted/*/LICENSE` and `ORIGIN.md` files in `files` |
| P0-2 | No root license: legally "all rights reserved" | Repository | **Owner decision.** A recommendation (MIT) is in `LICENSE-RECOMMENDATION.md`. `"private": true` stays as the safeguard against accidental publication |
| P0-3 | The CLI entry check and a docs test broke on Windows (`URL.pathname`, CRLF) | GitHub Actions run 50205521423 | Fixed in V5.5 (c93a30f); CI green on Ubuntu, macOS and Windows |

## P1: significant, resolved in this RC

| # | Finding | Evidence | Resolution |
|---|---|---|---|
| P1-1 | Round heads (stylized, cartoon): the far eye stood off the head outline in three-quarter view | `evidence/before-stylized.jpg`, `audit-cartoon` grid | Eyes are bent to the head's curvature, and pupils follow it (`evidence/eyes-after.jpg`) |
| P1-2 | Box heads (blocky): sphere hair rendered as stray patches, the cap floated | `evidence/before-blocky.jpg` | Modular box hair (short, bob, long, spiky, bun) and a box cap |
| P1-3 | Blocky joints were metallic grey bands (a robot look) on every character | Same | Joints use the sleeve or trouser material; metal stays only on robot legs |
| P1-4 | Generator: independent random picks gave repetitive outfits (always buttoned shirts), unnatural hair (purple hair and moustache), and never used skirts, shorts, kebaya, coats or thin brows | Seeds 1–6 grid (`evidence/before-stylized.jpg`) | Generator v3 with design archetypes. 800 generated without warnings; v2 still reproducible (`evidence/generator-v3-*.jpg`) |
| P1-5 | Stickman and blocky could not hold anything | `capabilities()` | They hold objects on the hand socket (simplified, documented); handovers are refused with a fix |
| P1-6 | Changing only a colour re-planned all the motion (about 0.8–1.7 s) | `docs/v55/PERFORMANCE.md` | Motion-plan cache keyed by motion data: 831 ms → 1 ms, identical poses (test) |
| P1-7 | README written as an internal milestone log; no CONTRIBUTING, SECURITY, CHANGELOG or templates | Repository | Rewritten README; community files added |
| P1-8 | No check that a standard bundler consumer works | — | `tools/vite-clean.ts`: Vite production build, one `three`, deterministic frames |

## P1: known, not resolved in this RC

| # | Finding | Why not now | Workaround |
|---|---|---|---|
| P1-9 | Preparing scenes with object handling takes 8–10 s for two handovers | Profiled: the arm-path search of the planner. A faster search changes the results and needs its own validation | One-time per scene (Mosio `setup()`); appearance edits are cached |
| P1-10 | Blocky shoulders still protrude above the torso on very wide-shouldered blocky characters (`shoulders` ≥ 0.85) | It is the shoulder joint position, not a mesh error; changing it moves the rig | Keep blocky `shoulders` ≤ 0.8 for a cleaner silhouette |
| P1-11 | Glasses temples on the stickman extend past the head outline in profile | A small visual detail | Use front or three-quarter views |
| P1-12 | Acting (`acting: 'cartoon'`) is Experimental | Fewer measured scenarios than the motion systems | Documented as Experimental |

## P2: future work

- Steering and obstacle avoidance (only diagnostics today).
- Several tables per scene.
- Handovers with more than two hands.
- Running, jumping, sit-to-stand in scenes.
- glTF rig retargeting.
- Per-vertex deformation beyond `body.stretch`.
- Custom easing curves for overrides.
- Phoneme maps for more languages.
- Verifying Mosio's cloud renderer.
- Remotion and HyperFrames adapters (out of scope for this RC).
- Tests for asymmetric smiles (FACS `AU12_L` maps to half of a single `smile` channel).

## Areas checked and found sound

- **Determinism.** Scrambled and reverse seeks give identical results:
  - unit tests;
  - `three-native`, `three-custom`, `vite-clean` and `vanilla-clean`;
  - Mosio direct versus replayed hashes.
- **Native Three.js.**
  - no extra canvas or renderer;
  - the host keeps transforms and visibility;
  - nested groups and orthographic cameras work;
  - disposal is idempotent and remounting is stable.
- **Multi-character.**
  - targets on other actors;
  - handovers with ownership changing exactly once;
  - space diagnostics;
  - listening.
- **Peer dependency:** one copy of `three` in consumers (Vite check).
- **Package:** no media, fonts or models; no private paths; no secrets.
