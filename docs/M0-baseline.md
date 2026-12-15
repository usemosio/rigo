# M0 · Baseline (15 Dec 2026)

## Environment
- Isolated harness: `/home/user/mosio-character`. **No Mosio checkout in this session** (no GitHub account linked), so every host-integration claim is unverified.
- Node 22.23.5 (brief asks for 24; native TS type stripping works on 22.18+). Chromium 158 headless via Playwright 1.x at `/opt/pw-browsers`, WebGL through SwiftShader (software). ffmpeg with libx264. 4 CPU, 15 GB RAM, no GPU used.

## Legacy PoC measurements (`tools/legacy/probe-legacy.cjs`)
| Measurement | Value |
|---|---|
| maxWeightDelta frame 160 after 160→240→160 | 0.3258537245059302 (matches checks/baseline.json, now on Chromium 158) |
| delta after sampling frame 160 twice in a row | 0.15131291122042667 |
| grandpa `sleevePose` calls per frame in stickman-only mode | 2 |
| `verify.mjs references/Motion-Duo.mp4` | pass: 864×540, 336 frames, 24 fps, 14.0 s |

## Dependency map of Motion-Duo.html (authored script, line 17 onward)
```
rAF loop (dt from performance.now) ──► t += dt ──► draw(dt)
  draw: direct() [demo timeline t%14, mutates UI selection]
        blend/em  ← exponential smoothing by dt      (history dependent)
        torso/head/eyes/mouth ← analytic in t, blend, em
        sleevePose(grandpa arm) ── writes sleeve vertices + a.pose
        feet (grandpa) ← analytic in t
        dist += dt*walk (floor dots)                  (history dependent)
        followPose ── stickman reads grandpa torso, head, a.pose, feet  (coupling)
        drawFace (stickman canvas)
        scissored render of both actors
```
## Independence test (first falsifiable test)
`sample(plan, 160)` must be bit-identical after seek orders 160→240→160 and after repeated calls, with no renderer. Legacy fails (0.326 / 0.151). New evaluator: see `test/determinism.test.ts`.

## Side convention finding
The legacy wave raises the `s>0` (+X) arm. With the actor facing +Z that is the anatomical **left** hand; fixtures ask for `hand: "right"` (−X). The new rig uses DESIGN.md's convention and a `band.L/R` socket test.
