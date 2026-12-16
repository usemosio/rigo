# The four foundations: benchmark

One script for every foundation (`bench.ts`), with the same stage, light and camera:

Idle → Walk → Stop → Look at camera → Wave → React → Speak → Show the cup (where supported) → Turn → Walk away

| File | What it is |
|---|---|
| `<foundation>.character.json` | The benchmark characters (`rigo.character/1`). Stylized and cartoon start from Pak Arif and Joni; stickman and blocky are generated with the seed `ujang` |
| `<foundation>.scene.ts` | The benchmark scene for that character (640×640, 16 s) |
| `<foundation>.views.scene.ts` | Front, three-quarter, side and rear views (one per second) |
| `CAPABILITIES.md` | Capability matrix, generated from `capabilities()` |

```bash
npx rigo still stickman.scene.ts --frames 15,145,220,410
npx rigo render cartoon.scene.ts
```

In the repository, `node tools/foundations-bench.ts` renders all four. It then builds the 2×2 comparison MP4, the
contact sheet of the beats and the four-view sheet (in `out/foundations`).
