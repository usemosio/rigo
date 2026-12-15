# M8 · Benchmark scenes

The four scenes are new. None of them uses `cupScene`. Each one is written only against the public authoring API
(Benchmark D adds its own anatomy, verbs and body part in its own module). Every number below was **measured** on
the development container (4 vCPU, Node 22.23.5, Chromium with SwiftShader software rendering, `--chunks 3`)
on 2026-12-15. Nothing here was run on a GPU.

```bash
node src/cli/main.ts render examples/benchmarks/a-newspaper.ts --size 1920x1080 --chunks 3
node src/cli/main.ts render examples/benchmarks/a-newspaper.ts --size 1080x1920 --chunks 3
node src/cli/main.ts verify full examples/benchmarks/a-newspaper.ts out/video/a-newspaper-1920x1080.mp4
node src/cli/main.ts preview examples/benchmarks/c-street-food.ts      # interactive
```

The same commands work for `b-inflation.ts` (1080x1920 and 1920x1080), `c-street-food.ts` (1920x1080) and
`d-mascot.ts` (1080x1080). Outputs go to `out/video/<name>-<W>x<H>.mp4`, `.expect.json`, `.frames.json` and
`-raw/` reference frames. Contact sheets and stills are in [docs/benchmarks/](benchmarks/).

## Results

| Scene | Size | Frames | Render wall time | Render fps | Capture p50 / p95 | Pose sample p50 / p95 | Draw calls | `verify full` |
|---|---|---|---|---|---|---|---|---|
| A Grandpa & Newspaper | 1920x1080 | 336 (14 s) | 64.4 s | 5.2 | 511 / 657 ms | 0.0 / 0.3 ms | 215 | PASS (refs PSNR 36.5–38.9 dB) |
| A Grandpa & Newspaper | 1080x1920 | 336 | 66.8 s | 5.0 | 535 / 668 ms | 0.0 / 0.3 ms | 187 | PASS (35.8–38.6 dB) |
| B Stickman Explains Inflation | 1080x1920 | 360 (15 s) | 40.6 s | 8.9 | 309 / 370 ms | 0.1 / 0.4 ms | 64 | PASS (40.5–44.1 dB) |
| B Stickman Explains Inflation | 1920x1080 | 360 | 40.5 s | 8.9 | 304 / 384 ms | 0.1 / 0.4 ms | 84 | PASS (39.7–42.0 dB) |
| C Street-Food Vendor (2 actors) | 1920x1080 | 384 (16 s) | 88.1 s | 4.4 | 632 / 753 ms | 0.2 / 1.4 ms | 94 | PASS (38.1–40.6 dB) |
| D Rice-Cooker Mascot | 1080x1080 | 264 (11 s) | 25.8 s | 10.2 | 248 / 320 ms | 0.0 / 0.3 ms | 41 | PASS (39.4–42.3 dB) |

- *Render wall time* covers bundling, browser start-up, capture and x264 encode. *Capture* is the time per frame
  inside one page: seek + render + PNG readback in software GL. Pose evaluation (`sample`) is well below 1% of the
  frame time. Rendering cost is dominated by SwiftShader fill rate: GPU time p50 ranges from 110 ms (D) to 403 ms (C).
- `verify full` = core (compile, determinism, finite values) + media (file, decode, resolution, frame count, rate,
  duration, blank, frozen) + 8 reference frames per video, compared with the encoded MP4 by PSNR and alignment.
- Plan diagnostics: `PROCEDURAL_MOUTH` (info) for every `speak` without visemes, and in D, `CAPABILITY_FALLBACK`
  (info: `wave` → `lidFlap`, `pointAt` → `nudge`). Per-frame `GAZE_LIMIT` (gaze clamped to the neck/eye range):
  A 86 frames (looking out of the window), B 100 (glancing back at the chart while facing camera), D 35.
  No `PROP_IN_BODY`, `FOOT_UNREACHABLE` or `GRIP_MISS` in any scene.

## What each scene exercises

**A · Grandpa & Newspaper** (`a-newspaper.ts`, 1920x1080 and 1080x1920)
- Starts seated (`sit` from frame 0), reading a newspaper held with two hands (`carry at:'read'`, sockets ±0.24 m).
- A bird lands at the window (`window {birdAt}`), he glances over and lowers the paper to his lap.
- Surprise beat, then he places the paper on the side table (`place`) and stands up (anticipation lean).
- He walks to the window, leans toward it, turns to camera and is delighted.
- Five-shot `sequence` with blends and cuts. Living-room set: armchair, side table, lamp, rug, plant, wall art, window.

**B · Stickman Explains Inflation** (`b-inflation.ts`, 1080x1920 and 1920x1080)
- `enter` from just off frame, then waves and presents a banknote (`carry at:'present'`) while speaking.
- Points at the low and then the high end of an animated bar chart (bars grow over 6.6–9.4 s).
- Glances at a price tag that steps up, reacts with surprise and sadness, shrugs, holds the money to his chest, nods.
- Camera: establishing → full → wide on the chart → dolly-in medium → full.

**C · Indonesian Street-Food Vendor** (`c-street-food.ts`, 1920x1080)
- Two illustrated bean-head card actors in a 3D street (shophouses, tarp, string lights, cart, stools).
- The customer enters and points at the sign; the vendor welcomes, listens and nods.
- The vendor takes a bowl from the cart, carries it with both hands (`at:'tray'`) and hands it over: the customer's
  `take` grip lands while the vendor's `place` releases.
- The customer pays (`carry at:'offer'` → `place`), the vendor takes the money, laughs and waves; the customer exits.
- Camera: establishing → over-shoulder → three-quarter view of the cart → wide → close-up → wide.

**D · Product mascot "Nasi"** (`d-mascot.ts` + `d-mascot/`, 1080x1080)
- Custom `appliance` anatomy with no arms (the body is the head) and a custom `cooker` part: lathe body, hinged lid,
  curved display face drawn on a canvas, cord with secondary motion, steam.
- `wave` and `pointAt` resolve to declared fallbacks (`lidFlap`, `nudge`). Personality: `playful`.
- Also: `speak` opens the lid with the mouth channel, an animated price tag, and a dolly-in.

## Visual review (contact sheets, all frames at 1/14–1/19 sampling, plus stills)

Fixed during M8 after inspecting renders:
- Framing too tight for big heads → body-aware spans.
- Close-ups occluded by the other actor → occluder search.
- Price tag falling to the floor.
- Customer hat `null` ignored.
- Cooker body floating, and a flat screen sinking into the round body.
- Empty opening frames in B and D (actors entered from 3.4 m off frame, about 1.6 s of static frame) → enter from
  just outside frame.
- In C, the cart's canopy pole covered the vendor's face during the bowl pick-up (frames 130–190) → camera angle
  computed from the pole position (now 24°, between the customer at 0° and the pole at about 42°).

Known visual limitations (still present):
- C over-shoulder shots (frames ~70–125): the customer's bean card seen from behind is a large blank disc covering
  about a third of the frame. Readable, but heavy. A back-of-head drawing for the card would help.
- A's final turn to camera ends in three-quarter profile, not frontal; the turn could start earlier.
- B: the pointing arm aims at the chart point in 3D, but in the wide portrait shot the chart is small, so the point
  reads as a general gesture rather than a precise one. Pointing accuracy was not measured in pixels.
- D: when the lid opens, its inside is a flat dark brown with no inner detail.
- Software rendering only: soft shadows and anti-aliasing are limited; there is no motion blur.
- No audio track. Mouths are procedural (not lip sync); visemes are an input hook only.

## Verifier change found by the benchmarks

The first `verify full` run failed A, B and D with `FROZEN`. The cause was not a broken capture.
- The expected motion was measured in pose space, so a walk while the actor is off screen, or 0.3 mm of seated
  breathing, demanded a visibly changed frame.
- Fix: `expect.json` now stores **on-screen motion in pixels**: projected joints, props, face channels scaled by
  head size, and fixed world points for camera moves. `verify` requires a changed frame only where at least 3 px
  should move.
- Negative tests still catch frozen captures in both formats (`test/verify.test.ts`, 15 cases).
- Contract change #18 in CONTRACT-CHANGES.md.
