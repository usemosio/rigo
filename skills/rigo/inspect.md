# Inspect, verify, troubleshoot

1. `rigo verify core scene.ts`: fix every `error` and read every `warning` (each has a `suggestion`).
1b. `rigo inspect scene.ts`: visual problems before rendering. It catches expressions done with the back to the
   camera, actors out of frame during a beat, props hidden at the moment they matter, hands in tables, pose pops and a
   camera inside an actor. Open `out/inspect/<name>-issues.png` to see the frames. Fix warnings; `info` items are hints.
2. `rigo still scene.ts --frames …` at: first frame, each contact (grip/release/sit), each emotional peak, each camera
   cut, last frame. Read the PNGs. Check: faces visible and readable, hands touching props, feet on floor (no float
   or sink), nothing clipping through bodies/furniture, character inside frame in both aspect ratios.
3. `rigo render` then `rigo verify full scene.ts <mp4>` — must print PASS. Contact sheet for motion review:
   `ffmpeg -i out/video/x.mp4 -vf "select=not(mod(n\,12)),scale=360:-1,tile=6x4" -frames:v 1 sheet.png`.
4. Read `out/video/<name>.frames.json` for per-frame diagnostics (`GAZE_LIMIT`, `FOOT_UNREACHABLE`, `PROP_IN_BODY`).

| Symptom | Fix |
|---|---|
| `STALE_RENDER` / `SOURCE_CHANGED` / `CONFIG_CHANGED` / `ASSET_CHANGED` | the MP4 is older than your source: `rigo render` again, then `verify full` |
| `ARTIFACT_MISMATCH` | the MP4 was edited/replaced after rendering: re-render; never hand-edit outputs |
| `UNKNOWN_VERB` | typo, or custom verb not in `shot({ extensions })` |
| `UNKNOWN_TARGET` | add the name to `world`, or use a role name / `'camera'` / `[x,y,z]` |
| `REACH_SHORT` / `UNREACHABLE_TARGET` | walk closer first, or move the prop/point |
| `STRIDE_TOO_LONG` | give the walk more frames or a shorter distance |
| `CAPABILITY_FALLBACK` / `UNSUPPORTED_CAPABILITY` | body lacks arms/grip: add a fallback verb via `defineExtension` |
| `No adapter for "<id>"` | list the module that exports the adapter in `shot({ adapters: ['./x.ts'] })` |
| part not drawn, console "unknown part kind" | the part's `definePart` is not in the module's `figureAdapterWith([...])` |
| black/blank frames, `verify` blank | camera inside geometry or looking away; try `framing({ role, size: 'full' })` |
| doctor: chromium missing | `npx playwright install chromium` (or set `RIGO_CHROMIUM`) |
| doctor: ffmpeg missing | install ffmpeg or set `FFMPEG_PATH`/`FFPROBE_PATH` |
