# V5.5 performance

Measured on 2026-12-17:
- this cloud container: 4 vCPU and a software GPU (SwiftShader in headless Chromium);
- Node 22.

These are the numbers on this machine and are not targets. A real GPU renders much faster; evaluation is CPU work
and is affected less.

## Evaluation (Node, `node tools/perf-world.ts`)

| Scene | Preparation (once) | Sampling per frame |
|---|---|---|
| Kopi Siapa, 1 actor | 0.65 s (median of 3) | 1.27 ms |
| Kopi Siapa, 2 actors | 1.7 s (median of 3) | 1.24 ms |
| Kopi Siapa, 4 actors | 1.8 s | 1.18 ms (1.11 ms in scrambled order) |
| Kopi Terakhir, 4 actors and 2 handovers | 8.2–9.9 s (four runs over two sessions) | 3.9–4.6 ms |
| 8 actors walking and looking (no objects) | 0.63 s | 0.37 ms |
| 16 actors walking and looking (no objects) | 1.1 s | 0.60 ms |

Re-evaluation:
- A colour change re-plans the motion in about 1.7 s, and the poses come out identical.
- A camera or light change costs nothing: the evaluation is not touched.

The raw output of the second run is in `evidence/perf-world.json`; run-to-run spread on this shared machine is about
±15 %.

## Browser (`node tools/three-native.ts`)

The same four-actor world, rendered by the host.

| Actors | Prepare | Build meshes | First frame | `evaluate` per frame | Render per frame | Draw calls | Triangles |
|---|---|---|---|---|---|---|---|
| 1 | 232 ms | 16 ms | 104 ms | 3.8 ms | 12.7 ms | 87 | 88 k |
| 2 | 732 ms | 33 ms | 115 ms | 7.7 ms | 22.3 ms | 216 | 215 k |
| 4 | 1013 ms | 67 ms | 142 ms | 8.2 ms | 27.2 ms | 286 | 296 k |

## Full productions on this machine

| Run | Time |
|---|---|
| Mosio render of Kopi Terakhir (780 frames, 1280×720, real shadows, 3 workers) | 4.6 min |
| Same, in a clean folder (`mosio-clean`) | 4.6 min |
| Vanilla consumer (780 frames, own renderer, frame capture as PNG) | 183 s, 234 ms per frame including PNG encoding |

## Package

- npm tarball 944 kB; unpacked 4.1 MB, 568 files including examples and docs.
- Kopi Terakhir's Rigo bundle, with three external: 0.92 MB, 251 kB gzipped.

## Bottleneck (profiled)

Preparing scenes with object handling takes time. In Kopi Terakhir, a `--cpu-prof` profile shows that most of it
goes to the handling planner's search:
- signed-distance tests of hand and sleeve points against the objects (grasp.ts, about 20 %);
- `poseHandlingWith` and candidate scoring (about 15 %);
- the garbage collector (about 12 %).

The hand-to-hand avoidance added for handovers takes about 1 %.

Preparation runs once per scene: in Mosio it happens in `setup()` under the `delayFrame` barrier, in every worker.
Per-frame cost is unaffected. Caching plans across workers, or making the search coarser, is possible future work;
it was not done here so that the results stay exactly as they are.

## What is not repeated per frame

- The renderer, canvas and scene are the host's, one of each.
- Geometry is built once per actor.
- Locomotion is baked once.
- Camera-only edits never touch the evaluation.
- Actors without targets on other actors are evaluated once (the motion pass is reused).
