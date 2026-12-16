# Rigo 0.1.0 fresh-agent usability test

## Result
- Final scene file: /tmp/claude-0/s/774656022454/scratchpad/fresh-agent/project/scene.ts
  (the first version, before the deliberate change, is saved as project/scene.v1.ts.bak)
- MP4: /tmp/claude-0/s/774656022454/scratchpad/fresh-agent/project/out/video/dewi-1080x1920.mp4
  (h264, 1080x1920, 30 fps, 330 frames = 11 s, no audio)
- Character "Dewi": 1.68 m, headRatio 0.25, armRatio 0.33, build 0.4, dark skin, black bob, striped t-shirt
  (mustard/cream, then teal/cream after the change), purple pants, white shoes, personality 'energetic'.
- Beats: walks to the table from 0.4 s; looks at the camera 3.2–5.6 s; waves (R) 3.4–5.4 s; says "Hi there, tea time!"
  3.7–5.2 s (text lip-sync); base `happy` 0.4 with `joy` while greeting and `surprise` after drinking; takes the mug
  and drinks (L) 6.2–10.8 s, puts it back; 6 camera keys (wide at a fixed point → chest → hand → chest).

## Commands (pass/fail)
| Command | Result |
|---|---|
| `npm init -y; npm i ../usemosio-rigo-0.1.0.tgz` | pass |
| `npm i three@0.172.0 esbuild playwright@1.63.0` | pass |
| `npx rigo doctor` | pass (all ok, found /opt/pw-browsers chromium and ffmpeg) |
| `npx rigo verify core scene.ts` (run after every edit, ~3 s) | PASS each time |
| `npx rigo inspect scene.ts` | not available for scene files ("inspect supports shot files; for a scene use verify core and review the stills") |
| `npx rigo still scene.ts --frames …` (6 rounds) | pass, ~4–5 s per batch; printed one `[info] APPROACH_MARGIN` |
| `npx rigo render scene.ts` (twice) | pass, ~88 s, `errors: []`, `frameDiagnostics: []` |
| `npx rigo verify full scene.ts out/video/dewi-1080x1920.mp4` (after each render) | PASS core / PASS mp4, ~23 s |

## What I fixed by looking at stills
1. Frame 0: aiming `body` framed only the character, so the table was cut off at the right edge → first key aims a fixed point `[-0.55, 0.9, 1.2]`.
2. ~5.2 s: the camera was blending from `chest` toward `aim: 'hand'`. Before the mug is picked up, `hand` follows the *waving* hand, so the frame slid sideways and cut off half the character → held `chest` until 6.0/6.4 s and moved the `hand` key later.
3. `chest, size 1.5` (the recipe from the docs) showed almost the whole body with a lot of empty space above, in portrait → used size 1.0.
4. `hand, size 0.8` cut off the head once the mug was back on the table (the aim drops to table height) → added a pull-back key to `chest`.
5. After the timing change, the head was cut off at the top around 7.2–7.8 s, while the camera moved toward the hand → hand key moved to 8.2 s with size 0.95. Checked again in frames pulled from the MP4.

## Deliberate modification
Shirt `#e0a526` (mustard) → `#1f7a8c` (teal), stripes kept; drink moved from 5.9–10.7 to 6.2–10.8 s, with the matching look-at-mug window and camera keys moved too. Checked again in stills and in the MP4; that check turned up fix 5.

## Docs read
skills/rigo/SKILL.md, skills/rigo/scenes.md, skills/rigo/character.md, examples/characters/nenek.ts (+ nenek.scene.ts), the CLI's `--help`, and package.json (for the exports). I did NOT read docs/SDK.md, acting.md, objects.md, scene.md, inspect.md, mosio.md, or any dist JS.

## .d.ts files
Not needed. Everything worked from the markdown docs plus the nenek example.

## Documentation problems (wrong, missing, confusing)
1. **`verify core` stays silent on warnings. The docs say otherwise.** SKILL.md says verify core "validates and evaluates, prints diagnostics", and the scenes.md checklist says "`verify core` shows no `warning`". In practice it prints only `PASS core`. I tested an object 1.6 m out of reach: `verify core` still said `PASS core` (exit 0), and the `[warning] UNREACHABLE_TARGET` appeared only when running `rigo still`. The `[info] APPROACH_MARGIN` likewise shows only in `still`. An agent that trusts verify core will miss real problems. (I did not test whether `verify full` catches that warning.)
2. **The `inspect` step does not work for scenes.** SKILL.md's loop (shot section, and the doctor/inspect command block) tells you to run `rigo inspect scene.ts`; for a `scene()` file it refuses. The scene-path loop at the top leaves inspect out, but the two loops in the same file disagree, and the file name `scene.ts` is used for both.
3. **Camera `size` in portrait is confusing, and the recipe is misleading.** scenes.md says "`size` = visible height in m (in portrait the width decides)". What this means numerically is never explained (it seems visible width ≈ size, so visible height ≈ size × 16/9). The recipe "Portrait close shots: `aim: 'chest', size: 1.5`" gives a near full-body shot with lots of headroom, not a close shot. I needed 1.0 for a medium shot of a 1.68 m character.
4. **`aim: 'hand'` before anything is in hand.** It says "the object in hand or the gesturing hand", but not that blending toward a later `hand` key follows whatever hand is active *now* (for example the waving hand), or that after the object is put back the aim drops to the table and the head leaves the frame. Advice like "hold the previous key until the object is lifted, and pull back after" would save iterations.
5. **Keys blend into each other, which causes framing surprises.** There is no note that between two keys the camera eases the whole way, so you need a "hold" key (same values repeated) to keep a framing. I worked it out from the stills.
6. **Character option values are not listed.** character.md names fields (`hair {style}`, `top {kind}`, `bottom {kind}`, `shoes`, `pattern`, `colors`) but gives no full list of valid hair styles, top/bottom kinds or face options. I got `bob` and `tshirt` only from the shot example in SKILL.md. What `colors` means for `stripes` (which entry is the base, which the stripe) is not stated. It is also unclear whether `personality` has any effect in the scene path (scenes.md only says "A `character()` spec").
7. **Male vs female look is not covered.** Nothing tells you how to make a character read as a woman. My "young woman" with `bob` hair reads as a boy with a bowl cut, and there is no documented eyelash or face option for it.
8. **Positioning recipe for other heights.** "A taller character → a taller table (top ≈ 0.5 × height)" worked (top 0.84 m for 1.68 m). But the recipe still says objects go at `y = table top + half height`, and the object positions in the main example use Arif's table, so you have to recompute every object y by hand. Fine, but easy to get wrong.
9. **`RIGO_OUT` outside the project breaks still/render.** `--help` says "Outputs go to ./out (override with RIGO_OUT)". With `RIGO_OUT` set to a directory outside the project, `still` fails: "Cannot find package '@usemosio/rigo' imported from …/.cache/shot-….mjs". The bundle cache is written into the out dir, and the package is then resolved from there. This is undocumented.
10. **Install line.** SKILL.md installs `playwright` with no version, but the browser bundled on the machine has to match it. Worth saying "use the playwright version that matches your installed Chromium, or run `npx playwright install chromium`". (Not an issue here, because I pinned 1.63.0 as told.)
11. **package.json `scripts`** refer to `src/…` and `tools/…`, which are not in the tarball (for example `npm run verify` inside the package would fail). Harmless for users, but confusing if an agent looks at it.
12. **Small things:** a short `surprise` (0.5 for 1.2 s) during a camera move barely shows, and the docs only warn about expressions under 0.6 s. Just after the drink, the released L hand drifts back to rest next to the mug at the table edge (the table top is at wrist height); it looks like a re-touch at the end (~10.9 s), and nothing in the docs mentions arm rest vs table height. The SKILL.md example's `start.at` is `[x, z]` while `table.center` is `[x, y, z]`; the docs do say so, but it is easy to mix up.

## Overall
Usable from the packaged docs alone: about 20 minutes to a verified MP4, with no `.d.ts` or source reading. The main risks for an agent: `verify core` hides warnings (only `still` shows them), and the camera `size`/`aim` semantics in portrait need several look-and-fix rounds.
