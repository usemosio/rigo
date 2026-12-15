# Evidence report · Rigo by Mosio

Two parts. The first covers M5–M9 (branch `dev/m5-m9`, local only). The second is the earlier M0–M4 report
(baseline b675cf4), kept unchanged because its gates still hold for the evaluator.

All numbers were measured on 2026-12-15 in this container:
- 4 vCPU, Node 22.23.5.
- Chromium with **SwiftShader software WebGL**, ffmpeg 6.1 libx264.

Unit tests also ran on GitHub Actions (macOS, Windows, Ubuntu); rendering was only tested on Linux with software GL. Nothing was run on a GPU.

## M5–M9 summary

| Item | Command | Result |
|---|---|---|
| Unit + regression tests | `npm test` | 78/78 pass (determinism, contacts, isolation, registration with minified bundles, 15 verify negative tests, 9 acting, 5 character) |
| Typecheck | `npm run typecheck` | clean |
| Clean install → pack → consumer | `npm run test:integration` | **20/20 PASS**. Steps: copy of the tracked tree → npm ci → typecheck → test → build → pack → fresh consumer installs the tarball. The consumer then exercises: typecheck with the public API only; exports incl. `/figure` and `/model`; shipped docs and skills; `rigo doctor`; a custom actor + custom verb and a `character()` + custom part, each through `verify core`, still, render and `verify full`; the built-in grandpa; `verify full` failing on a missing MP4; preview serving. Report: `out/integration-report.json` |
| Release gate (cup scene) | `npm run verify` | PASS (fixture audit, supplied `fixtures/verify.mjs`, `verify core`, portrait + landscape MP4 with reference frames) |
| Benchmarks A–D | see docs/M8-BENCHMARKS.md | 6 MP4s, all `verify full` PASS; timings, contact sheets, stills, limitations |
| CI | `.github/workflows/ci.yml` on GitHub Actions | run 49554776142 (commit 26cb5d7): **all green**. Unit: ubuntu, macOS and Windows × Node 22 and 24. Integration: pack → fresh consumer → render → verify. The first run failed on Windows only: a test passed a `D:\\` path to `--import`; fixed |
| Authoring self-test | see "M9 authoring test" below | success: first valid MP4 in 6.9 min, 14 errors (9 docs/framework), 11 doc gaps → fixed |

Milestone evidence: M5 → this table + docs/INSTALL.md; M6 → docs/M6-AUTHORING.md; M7 → test/acting.test.ts and
benchmarks A/C; M8 → docs/M8-BENCHMARKS.md; M9 → README.md, docs/SDK.md, docs/ARCHITECTURE.md, skills/rigo/, below.

## M9 authoring test (self-test with a fresh agent)

**Label: self-test.**
- The author was a fresh general-purpose agent (same model family as the developer) started in this session.
- It received no conversation context, only a written brief. It was told to use only the project directory.
- It ran on the same machine, so isolation was by instruction, not by sandbox. It reported reading no library
  source beyond docs, skills, examples and `.d.ts` files. That claim was not independently audited.
- No independent human or external agent was available.

Setup:
- Framework frozen at commit dd9ee35; `npm pack` → a fresh project with the tarball, three, esbuild, playwright
  and typescript installed.
- Brief: docs/ax/BRIEF.md, an unseen character plus an original scene:
  - character: "Mbok Jamu Sari", a *jamu gendong* seller with a custom accessory;
  - scene: "Jamu Pagi", 1080x1920. She walks in, greets, takes a glass, offers it while speaking, then laughs.

| Measure | Result (from the agent's AX-REPORT, re-checked by me) |
|---|---|
| Task success | **Yes**: the MP4 (204 frames, 8.5 s, 1080x1920) passes `verify core` and `verify full` (I re-ran both: PASS). It has 4 framings, a custom part (woven basket with wobbling bottles + waist sash) and a turnaround check shot |
| Time to first passing `verify core` | 98 s |
| Time to first valid MP4 | 416 s (6.9 min) |
| Total time | 979 s (16.3 min) including 3 renders and many still iterations |
| Errors / wrong results | 14:<br>- 1 TypeScript error;<br>- 1 `verify core` failure (`LOCOMOTION_OVERLAP`, documented);<br>- 3 of its own bugs;<br>- 9 caused by missing or wrong docs or framework limits.<br>No crashes, no render errors |
| Library source read | none reported (docs, skills, examples, `.d.ts` only) |
| Framework changes needed during the test | none possible (frozen); 0 core edits |
| Code written | 151 lines of TS (character 20, custom part 62, scene 52, turnaround 17) + tsconfig |

Visual result (the agent's own assessment, which I confirmed on the contact sheet docs/ax/jamu-pagi-contact.jpg):
- Readable beats and clean contacts.
- Problems:
  - a bulky hijab cape gave a "matryoshka" silhouette and hid the arms;
  - a bun poked through the hijab;
  - the glass was hidden by the forearm during the grip;
  - the offer stayed close to the body;
  - small black artifacts at sharply bent elbows;
  - no time-of-day control.

Doc gaps found (11) and what was done after the test:
- Fixed in docs:
  - the camera azimuth convention: it is world space, and SDK.md wrongly said "relative to the actor";
  - shot-size definitions and the occlusion search with `avoid: false`;
  - built-in prop sizes and the handle side per hand;
  - `carry at` presets and the chest-space axes;
  - set-piece heights;
  - what each headwear looks like;
  - `blush` is a boolean;
  - torso and anchor geometry for parts;
  - the straight-line `take` approach;
  - the stills naming;
  - broken references to unshipped files.
- Fixed in the framework (generic, not test-specific):
  - the hijab now hides all hair, and a bun becomes a covered bump;
  - new `headwear.drape: 'short' | 'cape' | 'none'`, default `short`.
- Re-rendering the agent's unchanged scene with the fixed package gives a clearly better silhouette with visible arms:
  docs/ax/jamu-pagi-after-fixes.jpg.
- Still open:
  - path planning for `take`;
  - elbow crease artifacts;
  - sky/time-of-day;
  - a repeat AX run with a second fresh agent on the updated docs (not done).

Sources, report and images: docs/ax/.


---

# Part 2 · M0–M4 evidence (baseline)

## Evidence report · Mosio Character prototype (15 Dec 2026)

**Host:** isolated harness. No Mosio checkout was available (no GitHub account linked to the session), so the HyperFrames
bridge in `src/render/boot.ts` (`window.__hfThreeTime` + `hf-seek`) is written to the documented contract but **untested
against a real host**. Machine: 4 vCPU Intel Xeon 2.3 GHz, 16 GB, Node 22.23.5, Chromium 158 headless, WebGL through
**SwiftShader (software)**, ffmpeg libx264. All numbers below were produced by the commands listed, in this environment.

## Gate table

| Gate | Command and environment | Expected | Measured / worst frame | Evidence path | Result |
|---|---|---|---|---|---|
| A · repeatability | `npm test` (test/determinism.test.ts), Node, evaluator only | linear = seek(fresh) = reverse = 2 chunks; ≤1e-5 m, ≤1e-4 rad, ≤1e-5 | **0 difference (bit-identical)** for all 3 actors; 48 fps doubling: pos 0, rot 0 | `test/determinism.test.ts` | Pass |
| A · repeated sample | same | no drift sampling a frame repeatedly | 0 (legacy PoC: 0.151 on frame 160 sampled twice; 0.326 after 160→240→160) | `docs/M0-baseline.md` | Pass |
| A · end-exclusive | same | track [a,b) has no effect at b | wave[0,48) diff at frame 48 = 0, at 47 > 1e-3 | test | Pass |
| A · outfit/order independence | same | shirt/hat change and actor order never change motion | 0 diff | test | Pass |
| A · corrupted frame | same | comparator rejects +2e-5 and NaN | rejected | test | Pass |
| A · supplied smoke | `npm run verify` → `fixtures/verify.mjs out/audit.json portrait.mp4 landscape.mp4` | pass | pass (audit + both MP4: 336 frames, 14 s, 24 fps) | `out/audit.json`, `out/video/` | Pass |
| A · adapter isolation (key test) | `test/isolation.test.ts` (fresh Node process, grandpa modules blocked by a resolve hook) and `node tools/evidence.ts key` (browser bundle with every grandpa module replaced by a throwing module) | stickman walks, waves, reacts | Node: walk 0.4+ m, right wrist raised, surprise face; browser: **no grandpa module in bundle**, pixels identical to the swapped build; disabling grandpa while casting grandpa fails loudly | `out/evidence/key-stickman-no-grandpa.png`, `evidence.json` | Pass |
| A · cast swap | `node tools/evidence.ts three` | same performance + camera on 3 actors, shot source untouched | sha256 of `examples/cup-scene.ts` identical before/after; 0 page errors | `out/evidence/three-way.png` | Pass |
| B · travel | `npm test` (test/contacts.test.ts) | end within 1 cm at frame 144 | 0.000 m (all actors) | `out/evidence/gateB.json` | Pass |
| B · stance | same | ≥2 alternating stance windows per foot; slide ≤1% leg; penetration ≤0.5% leg; heel/toe separately | 4 (L) / 3 (R) windows; slide max ≤1.6e-16 m; penetration max ≤3e-16 m (p95 same order) | gateB.json | Pass (by construction: planted feet are held exactly) |
| B · rigid chains | same | ≤0.001 relative | ≤3.9e-15 | gateB.json | Pass |
| B · grip | same | socket–handle ≤1% height during 208–267; no snap at 207–209, 267–269 | ≤1.7e-16 m; attach jump 0; release jump 8.1e-5 m; relative hand/prop drift 0; lift 0.1200 m | gateB.json | Pass |
| B · fixed world target [-0.28,1.50,0.36] | same | reach or diagnose, never slide | all three: `UNREACHABLE_TARGET` + `GRIP_MISS` with remedy (grandpa: "0.44 m above highest grip point 1.06 m"); cup never moves | gateB.json | Pass (diagnosed) |
| B · failure cases | same | `[8,4,8]` → UNREACHABLE_TARGET; remove `grip.right` → UNSUPPORTED_CAPABILITY | both, with actor, frame, target, observed, suggestion | gateB.json | Pass |
| B · side labels | same | right hand waves | band.R raised and on −X | test | Pass (legacy PoC waved the left hand) |
| B · painted surfaces | `node tools/landmarks.ts`, `node tools/pixelgrip.ts` | screen landmark error ≤2% projected height at handle and soles | adapter landmarks 0.000% (by construction: card features are projected along the camera ray). **Pixel check** (skin pixels of the painted hand within 2% height of the handle): 10/10 grip frames in 3 views; negative control (same point at frame 300) 1 / 36 / 248 px | `out/evidence/landmarks.json`, `pixelgrip.json` | Pass, with caveat (see Limits) |
| C · artistic | `out/evidence/orbit-*.png`, `three-way.png`, `out/stills/expressions*`, `out/video/*.mp4`, `legacy-vs-new.mp4` | human review at full and ¼ speed | rendered; **no human reviewer yet** | — | **Unreviewed** |
| D · performance | `node tools/profile.ts` (1920×1080, 30 warm-up + 240 frames, SwiftShader) | p50/p95; 1 vs 3 actors; 20 build/dispose cycles | see table below | `out/evidence/profile.json` | Measured |
| D · author | clean clone + README + example + one prompt, run by a fresh agent | 1 binding change, 1 preview command, 1 render command, 0 core edits | see "Author test" | — | Self-test only |

## Performance (software rendering; not a device measurement)

| Shot | startup | sample p50/p95 | apply p50/p95 | render (synced) p50/p95 | draw calls | triangles | resources after 20 cycles |
|---|---|---|---|---|---|---|---|
| 1 actor, grandpa | 605 ms | 0.2 / 0.4 ms | 0.4 / 0.8 ms | 135 / 157 ms | 179 | 184 550 | 179 geo, 5 tex, 4 programs (stable) |
| 1 actor, stickman | 466 ms | 0.1 / 0.5 ms | 0.1 / 0.2 ms | 112 / 124 ms | 73 | 26 822 | 41 / 4 / 5 (stable) |
| 3 actors (trio) | 625 ms | 0.2 / 0.5 ms | 0.7 / 1.2 ms | 151 / 159 ms | 235 | 211 878 | 202 / 8 / 7 (stable) |

The evaluator costs well under 1 ms per frame for three actors; time is dominated by software rasterisation.
`gl.finish()` alone did not wait for the GPU process (it reported 0.7 ms); timings use a 1-pixel readback.
Export (capture + PNG + x264) in 3 parallel out-of-order chunks: portrait 1080×1920 ≈ 39–46 s and landscape
≈ 39 s for 336 frames; first frame ready ≈ 1.1 s. 30 fps real-time is a profiling goal only until hardware is specified.

## Export proof (VIDEO.md M4)

Same evaluator for preview (`npm run preview`), stills and export; each frame is `seek(i)` at t = i/24, captured after a
GPU-synchronising readback. Chunks are rendered **out of order** (last chunk first, in parallel) and joined in order.

| File (`out/video/`) | What | Frames | Export time |
|---|---|---|---|
| `cup-scene-1080x1920.mp4` | grandpa, shop camera, portrait | 336 | 38.6 s (3 chunks) |
| `cup-scene-1920x1080.mp4` | grandpa, recomposed landscape | 336 | 39.3 s |
| `cup-scene-stickman-1080x1920.mp4` | same shot, `--cast lead=stickman` | 336 | 37.5 s |
| `cup-scene-beanVendor-1080x1920.mp4` | same shot, bean card | 336 | 51.7 s |
| `cup-scene-beanVendor-fixedcam-1920x1080.mp4` | locked camera showing feet and travel | 336 | 42.2 s |
| `trio-1920x1080.mp4` | three actors, one scene, same score | 336 | 47.0 s |
| `radio-scene-1080x1920.mp4` | fourth actor (extension) | 336 | 33.5 s |
| `hesitate-scene-1080x1080.mp4` | new gesture + one-sided beret | 96 | 12.3 s |
| `legacy-vs-new.mp4` | legacy PoC recording (top) vs new framework re-creation of its timeline (bottom) | 336 | — |

Supplied checker: `fixtures/verify.mjs out/audit.json cup-scene-1080x1920.mp4 cup-scene-1920x1080.mp4` → pose smoke pass,
media smoke pass (336 frames, 14 s, 24 fps, 336 unique samples each).
Decoded MP4 vs raw capture PSNR at frames 0, 48, 143, 207, 208, 209, 236, 267, 268, 269, 335:
portrait 37.8–38.8 dB, landscape 38.8–39.5 dB (x264 CRF 17, yuv420p). Uniform values at every inspected index:
no dropped or repeated frames. A missing WebGL context or a module that fails to load stops the export with the error
(tested by disabling an adapter), it does not write black frames.

## Extension test (fourth actor after the freeze)

Freeze commit `a9e6ff1` (evaluator + three adapters). Then, only under `examples/extensions/`:
`radio.ts` (recipe with no arm capabilities, adapter via `registerAdapter`, fallback verb `antennaWave`, new gesture
`hesitatePoint`), `radio-scene.ts` (the unchanged cup score), `hesitate-scene.ts` (new gesture + one-sided beret for one
scene via `withStyle`). `git diff --stat a9e6ff1 -- src/core src/actors/*/three.ts` was **empty** at that point.
On the radio, `wave` falls back to `antennaWave` (`CAPABILITY_FALLBACK`); `reach`/`grip`/`release` report
`UNSUPPORTED_CAPABILITY`; walk and react play from the same score.
After the extension test two adapter bugs found by later checks were fixed (recorded, not hidden):
bean card arm depth layers (pixel check failed 3/10 frames from a 300° elevated view) and grandpa pupil depth
(pupils sank behind the eye white when small).

## Author test

Run by a **fresh agent** (not a human; this is a self-test until independently reproduced) in a clean clone, given only
README.md, `examples/` and one prompt: *change the lead to the radio mascot, shorten the intro, add a close-up at the
surprise, and export portrait.* Result (`out/evidence/author-test/`):

| Target | Measured |
|---|---|
| Cast swap = one binding change | yes: `cast: { lead: radio() }` + `modules: ['examples/extensions/radio.ts']` |
| Shorten intro | wave 0–24 instead of 0–48 via `cupScene('lead', { edit })`, later tracks shifted −24, 312 frames |
| Close-up at surprise | `shopCamera({ closeUps: [{ from: 126, to: 176 }] })` |
| Commands | `npm install`, `npm run typecheck`, `npm run still …` (preview stills), `npm run render …` (one command) |
| Elapsed / attempts / failures | 132 s start → MP4, 1 attempt, 0 errors (render 87 s, single chunk) |
| Core edits / src reads | 0 / 0 |

Findings the agent reported, and what was done:
1. **Plan diagnostics were invisible.** The radio cannot grip, yet the render printed no `UNSUPPORTED_CAPABILITY` (they
   lived only in the plan). Fixed: `still`/`render` now print plan diagnostics to the terminal and the summary JSON.
2. Docs lacked the cup timeline, where diagnostics are, and that `verify` only audits the fixture actors. README updated.
3. Artistic: the radio's surprise reads at its onset but looks relaxed by mid close-up (its adapter maps the surprise
   "small pupils" channel to smaller screen eyes), and the push-in is modest because the radio's head is its body.
   Left open for review (adapter interpretation, not evaluator).

## Limits and unsupported features (honest list)

- Integration with Mosio/HyperFrames is unverified; the ffmpeg exporter is a temporary harness bridge.
- Silent export only; no audio cue test (the harness has no audio path).
- Software rendering only (no GPU in this session). Pixel comparisons are valid only for this browser/backend.
- Stance and grip metrics pass "by construction" (planted feet and grips are exact in the plan). They prove the
  plan is consistent, not that the motion looks good. Painted-surface landmarks are adapter-reported; the pixel
  check is the only image-based contact evidence and it uses a colour threshold.
- Bean card: still flat layers. Hand/prop depth is solved for reaching forearms only (second card at the hand depth);
  a prop passing *through* the body silhouette or an arm wrapping around the torso is not supported.
- Face: talk is a placeholder mouth flap, **not lip sync** (no visemes). Expressions are channel presets.
- Gestures assume bilateral humanoids. No quadruped/snake locomotion, no imported asset retargeting, no cloth simulation
  (the sarong is a deterministic deformation toward the feet).
- Approach steps make the reach root path differ per anatomy after frame 176 (contract change #7).
- Collision is not solved: the grandpa's belly can come close to the cup during the approach.
- Artistic quality and acting clarity have **not** been judged by a human (gate C pending).

## Next smallest fixes

1. Connect to the real Mosio checkout: map `seek(frame)` onto the host clock, run one composition through the host renderer, compare frames with this harness.
2. Human review (gate C) of `out/video/*` at 1× and 0.25×; capture the three worst moments and revise.
3. Audio: add a local cue at frame 48 once the host audio path is known.
