# Performance (V5.4)

Measured on the development container: an x86 CPU and a **software GPU** (SwiftShader). Read the numbers as orders of
magnitude. A real GPU makes rendering much cheaper; evaluation is CPU work and does not change.

Sources:
- `node tools/perf-world.ts` → `evidence/perf-world.json`;
- `node tools/three-native.ts` → `evidence/perf-browser.json`;
- Mosio CLI renders of `examples/mosio/warung-kopi`.

The characters are those of "Kopi Siapa?": arif (stylized, handling path), joni (cartoon, handling path), ujang
(stickman, basic path) and blok (blocky, basic path).

## Evaluation (Node, no rendering)

| Actors | Preparation, once (median of 3) | Sample one frame of the whole world |
|---|---|---|
| 1 (arif) | 317 ms | 0.96 ms |
| 2 (arif, joni: they look at each other) | 1139 ms | 0.91 ms |
| 4 (all) | 1218 ms | 0.99 ms |

- **Preparation** covers planning, locomotion simulation, and targets on other actors. An actor that looks or
  gestures at another actor is evaluated twice (motion first, then with the targets), which is why two actors cost
  more than two times one.
- **Sampling** is dominated by the handling path (arif). The basic-path actors and an idle actor add little.
  Sampling is order-independent: scrambled seeks cost the same as sequential ones (0.89 vs 0.99 ms).
- **Memory:** the heap goes from 38 MB to 42 MB for 1 → 4 actors (600 frames).

## In the browser (native Three.js, host renderer, 480×270, SwiftShader)

| Actors | Prepare | Build meshes | First frame (shader compile) | evaluate(t) per frame | render + readback per frame | Geometries / draw calls / triangles |
|---|---|---|---|---|---|---|
| 1 | 200 ms | 23 ms | 102 ms | 3.4 ms | 11.7 ms | 89 / 87 / 88 k |
| 2 | 693 ms | 31 ms | 92 ms | 6.3 ms | 18.7 ms | 168 / 216 / 215 k |
| 4 | 675 ms | 39 ms | 122 ms | 7.8 ms | 25.1 ms | 225 / 286 / 296 k |

- `evaluate(t)` covers sampling plus applying the pose to the meshes. Applying costs more than sampling: the tube
  limbs, sleeves, skirts and the face are rebuilt per frame.
- The cartoon character's ink outline roughly doubles its triangles.

## Video render (Mosio CLI, 1280×720, 600 frames, three workers)

| Project | Wall time | Per frame |
|---|---|---|
| "Kopi Siapa?" (4 characters, shadows, 7 shots) | 2 min 32 s – 2 min 36 s | ≈ 0.26 s |

Each worker opens the scene, runs `setup()` (evaluation ≈ 1–2 s) and seeks its own frames. Their frames match a
sequential replay (`mosio frames` direct vs replayed: identical hashes).

## What a change costs

| Change | Re-evaluated | Cost |
|---|---|---|
| Camera, cut list, lights, set, typography | nothing | 0 (host only) |
| A colour or clothing change | the whole story is evaluated again; the meshes are rebuilt | ≈ 1.1 s; poses identical (checked for every 5th frame) |
| One actor's timing or lines | the whole story (actors that track the changed actor follow it) | ≈ 1.1 s |

The evaluation is not cached across changes. At about 1 s against a 2.5 min render, a cache keyed on motion-relevant
inputs would save under 1% of a revision. That does not justify the added complexity now. It would matter for
interactive editing with many actors; see the recommendations.

## Remaining bottlenecks

1. **Rendering on a software GPU** (≈ 25 ms per frame for four characters at 480×270, more at 720p with shadows).
   This dominates video time. On cloud renderers with a GPU it drops sharply.
2. **Per-frame mesh rebuilding** in `apply()` (tube limbs, sleeves, skirts): 2–4 ms per character. It could be
   moved to skinned or GPU deformation (V6: seamless hand geometry and joint deformation).
3. **Double evaluation** for actors that target others. Evaluating only the root and head trajectory in the first
   pass would halve preparation for dialogue-heavy scenes.
