# Rigo fresh-user test: "The First Tomato"

## What I built

The film is 16 s long, 1280x720 at 30 fps, H.264, 480 frames. It is one Mosio project rendered with mosio-three. Project folder: `<work>/short`.

**Story.** At dusk on a city rooftop, Mira walks to her potting bench. Her neighbour Tobi runs in and points: *"Mira! Is that the first one?"* Mira picks up her first ripe tomato and shows it: *"Six weeks of waiting. Look!"* Bolt, the robot from the flat next door, walks over and gestures at it: *"Analysis: very red. Very round."* Mira laughs and opens her hand to Tobi: *"Then we share it!"* Tobi waves, Bolt waves, and the film ends on a wide shot.

**Characters.** All three were made with `generateCharacter` plus overrides by `make-characters.mjs`. Each was saved with `saveCharacter` to `characters/*.character.json`, reloaded with `loadCharacter`, and checked with `validateCharacter` and `capabilities`. `story.ts` then imports the JSON and runs it through `loadCharacter(...).spec`.
- **Mira** uses the `stylized` foundation. She has a bun, a green batik coat and a long skirt. Her motion path is `handling`, so she is the one who handles the object.
- **Tobi** uses the `cartoon` foundation. He has spiky ginger hair, a cap, a striped t-shirt, shorts and the `energetic` personality.
- **Bolt** uses the `blocky` foundation, with a shell top and the `confident` personality. His motion path is `basic`, so he gets gestures and a walk but no object handling. `capabilities()` confirmed `show: unsupported` for him.

**Performance.** All of it is in `src/story.ts`, one `scene({ actors })` call:
- Mira and Bolt walk (Mira to `'table'`). Tobi walks to a point and turns to a set facing.
- Gazes follow other actors (`{ actor }`) and the tomato.
- Tobi points at the tomato, Bolt opens his palm at it, Mira opens her palm to Tobi, and Tobi and Bolt wave.
- Mira does `use: 'show'` on a sphere object with `look: 'fruit'`.
- Expressions change through the film, and lip-sync comes from `speech[].text`. The four lines are kept in one `LINES` array.

**Set.** I built it myself in Three.js in `scenes/01-roof.html`:
- A vertex-coloured dusk sky sphere and a tiled roof deck.
- Brick parapets at the front and back, and two procedurally generated skylines with lit windows.
- A water tank on legs, raised planters full of leaves with green tomatoes.
- String lights sagging between two poles, with a point light.
- A potting bench whose top uses the same centre and size as the scene's `table`, with pots on it.

**Cameras.** The cut list is in `shared/shots.js`, a pure function of `t` that aims at Rigo sockets. It has six shots and five cuts:
1. Wide push-in (0 s)
2. Over Mira's shoulder onto Tobi (4.7 s)
3. Reverse across the bench onto Mira and the tomato (6.7 s)
4. Over Mira's shoulder onto Bolt (10.0 s)
5. Across the bench, two-shot of Mira and Tobi (12.8 s)
6. Wide payoff from behind the bench (14.6 s)

**Text.** The title and kicker, and the colour-coded subtitles with speaker names, are HTML moving on a paused GSAP timeline (`__mosio.timeline`). They are timed to the `speech` lines.

**Revision.** I changed two things, and touched only the three files that own them:
- **Bolt's look:** skin `#9fb3c8` changed to `#f4a259` and the shell `#5c7a99` to `#c8553d`, both in `characters/bolt.character.json`.
- **Bolt's line:** now "Analysis: ninety-nine percent delicious.", changed in `src/story.ts` and in the subtitle in `scenes/01-roof.html`.

After that I rebuilt the bundle, ran `verify core`, took stills and rendered again. Motion and timing did not change.

**Deliverables**
- Final: `<work>/short/out/final.mp4` (identical copy at `out/video.mp4`)
- Revised: `<work>/short/out/revised.mp4`
- Contact sheet of the final video (ffmpeg, 1 fps, 4x4 tile): `<work>/short/out/final-contact.png`
- Contact sheet of the revised video: `<work>/short/out/revised-contact.png`

## Commands that failed, and why

1. **`mosio check .`** in the project folder exited 1 with `E_ASSET_MISSING: file not found: shared/rigo-warung.js`. My own project passed (0 errors). The cause is that `mosio check` scans "every mosio.json below each path", and that includes the example project shipped at `node_modules/@usemosio/rigo/examples/mosio/warung-kopi/mosio.json`. That example has no built bundle. The docs (production.md §4) tell you to put `mosio.json` in the same folder as your npm project and run `mosio check .`, so following them literally always fails. I did not restructure the project; I read the per-project report instead. `mosio stills .` and `mosio render .` take a single project and were not affected.
2. **The first `mosio stills`** failed with `E_SCENE_SCRIPT_ERROR: Identifier 'top' has already been declared`. This was my bug: I used the same name twice in the set code. Mosio's error gave the file and line, which made it a quick fix.
3. **Not a failure, but noise:** every Mosio command printed `W_NO_SANDBOX` because I ran as root. Setting `MOSIO_SANDBOX=0` silenced it. The Rigo docs do not mention this; the warning text explains it.
4. **Not a failure, but a warning:** `mosio render` warned `W_FONT_FALLBACK` because "Georgia" is not available, so the title was drawn in DejaVu Serif, which I had listed as the fallback. The Rigo docs never say which fonts Mosio pins. Only the warning told me: Inter, DejaVu Sans and Noto Color Emoji.

There were no other failures. `npm install`, `rigo doctor`, `rigo verify core` (always PASS, with one info `PLAN_APPROACH_MARGIN`), the esbuild bundle and both renders all worked first time.

## Documentation problems (missing, wrong, unclear or misleading)

1. **The install command differs between files.**
   - SKILL.md says `npm install ./usemosio-rigo-<version>.tgz three esbuild playwright@1.63.0` followed by `npx playwright install chromium`.
   - README says `npm install @usemosio/rigo three` plus `--save-dev esbuild playwright @types/three typescript`.
   - The task told me `npm install <tarball> esbuild`.

   In practice npm auto-installed the peer `three@0.187.0`, and `rigo doctor` found a Playwright and Chromium that were already installed. So the shorter command was enough here, but none of the docs says that.

2. **The production guide points to an example that cannot be run as described.** production.md §4 says: "Complete project: `node_modules/@usemosio/rigo/examples/mosio/warung-kopi` (copy it, `npm install`, `node build.mjs`)." The shipped example has no `package.json`, so `npm install` in a copy installs nothing. It is also not built, which is exactly what breaks `mosio check .` (see the failures section). I used it only as a reference.

3. **Referenced examples are missing from the package.**
   - mosio.md and the README say "The complete working project is `examples/mosio/joni-taman`" and "Working example: `examples/mosio/joni-taman`". It is not in the package; the `files` list in package.json does not include it.
   - mosio.md also points to `examples/consumers/pak-arif-short/` and `tools/joni-clean.ts`. The text does say these are "in the Rigo repository", but a package-only user cannot reach them.
   - The README benchmark section's `npm ci && npm test` and `node src/cli/main.ts ...` commands, and `docs/EVIDENCE.md` and `docs/M8-BENCHMARKS.md`, are repository-only too. The README does flag this.

4. **The docs never warn about putting the Mosio project in the same folder as `node_modules`.** This is the first item under failures. The fix is either to keep `mosio.json` in a sub-folder separate from `node_modules`, or to run `mosio check` on a path that has no other `mosio.json` below it. Neither is mentioned.

5. **Two different ways to embed in Mosio, and it is unclear which to use.**
   - SKILL.md §4 and mosio.md teach `mountMosio(canvas, scene, { camera })`: a separate Rigo canvas over a mosio-three layer, with the camera option marked "Experimental". mosio.md says to bundle it as an IIFE with three bundled in ("It carries its own three.js").
   - production.md and the warung example use `createCast` inside `createStage`: one renderer, with three external through the import map.

   Both are presented as the way to do a 3D background. For a multi-character film in one world, production.md is the right path. mosio.md's "A 3D background with one shared camera" section reads like it competes with it. I followed production.md.

6. **Facing yaw convention.** `Walk.face` is documented as "world yaw, radians; 0 = towards the default camera", but the sign is not given. I had to infer from the example (`facing: Math.PI / 2` for walking to the right) that yaw θ faces (sin θ, cos θ). SKILL.md's rules line gives camera azimuth signs for the shot API ("positive = from +X"), which is a different API.

7. **Docs mix the two scene APIs.** `scenes.md` describes the scene file's orthographic `camera` and `stage` fields, which are ignored when you use `createCast` in your own Three.js world. The docs do say "Perspective cameras and cuts are yours", but a new user reads several sections that turn out not to apply. `rigo still`, `rigo render` and `verify full` on a multi-actor story file are also not explained: are they supported, and with what camera? I only used `verify core` on the story and did the stills and renders with Mosio.

8. **Mosio-specific gaps (things only Mosio's own guide would explain).**
   - The `mosio.json` schema. I copied every field from the example. Nothing explains `requires`, `transitions`, `assets`, `audio`, or what `frames` per scene must equal.
   - Which `/_lib/...` library versions exist.
   - That stills write a `contact-sheet.png` automatically. This was useful.
   - Where the output goes (`-o` worked).
   - Render time: about 3.3 min for 16 s on this machine. No figure is given anywhere.
   - How to add audio or voice. The docs say several times "the audio belongs to the host" but never show how to put an audio track in `mosio.json`.
   - Whether `data-mosio-id` attributes are required. The example has them on every element and the docs say nothing.

9. **The object vocabulary is limited and only implied.** A tomato works (`sphere` + `look: 'fruit'`), but there are only box, cylinder and sphere shapes, with looks bottle, cup, fruit, box and plain. Handling is take, then show or drink, then put back. There is no way to keep holding an object or set it down elsewhere in the scene API, so Mira has to put the tomato back on its spot. Sharing it at the end, as the story wants, cannot be acted out. objects.md documents `carry` and `place` with `target`, but those are shot-API verbs that do not exist in `scene()`. That is confusing when you arrive at objects.md from SKILL.md's "Props: take, carry, place, hand over" table.

10. **Small inconsistencies.**
    - SKILL.md §1 pins `playwright@1.63.0`, while the README pins no version.
    - SKILL.md says three "r170–r187"; API.md says `>=0.170 <0.188`. These are consistent, but npm installed r187, which equals the version Mosio pins. Good.
    - production.md's `mosio.json` bullet lists libraries in a different order from the example. This is harmless.

## What I could not do

- **No audio or voice.** No TTS was available, and the docs do not show how to attach audio in Mosio. Lip-sync is therefore driven from `text` only, which the docs describe as "approximate", rougher for English.
- **No handover or sharing of the tomato.** Handovers are not supported. Mira shows the tomato and puts it back; the "sharing" is only spoken and gestured.
- **I did not run `rigo verify full`** on the Mosio MP4. It is documented for scene files rendered by `rigo render`, not for Mosio renders of a multi-actor story.
- **Bolt is partly hidden in the 2 s wide shot after the revision.** The orange robot blends against a planter and Mira. This is minor; I left it.
- **A few small framing compromises remain.** Bolt's raised waving hand is cut by the right edge in shot 5. The over-the-shoulder shots have a large foreground head. The reverse shots across the bench flip screen direction, which is a deliberate 180° reverse.

## Problems found in stills and fixed before rendering

- **First round:**
  - The watering can I had placed on the bench hid the tomato in the insert shot. I moved it under the bench.
  - The over-the-shoulder shots were too tight, with a huge foreground head. I pulled them back and widened them.
  - Shot 5 put Tobi's cap over the lens and hid Mira's face. I replaced it with a two-shot across the bench.
  - The payoff wide showed everyone from behind. I moved it behind the bench and added a front parapet and skyline so the reverse angle has a background.
  - The kicker text had low contrast. I brightened it and added a shadow.
- **Second round:**
  - The over-the-shoulder shot onto Bolt had the camera inside Tobi's head. I switched it to the other side.
  - Bolt faced away in the reverse shots. I changed his `face` from 1.2 to 1.6.

## Time and steps per phase

Wall clock from `date`, 01:16 to about 01:32 UTC. Read the clock with caution, because the two renders alone took about 6.5 min.

| Phase | Steps (tool calls) | Approx. time |
|---|---|---|
| Install + doctor | 2 | ~1 min |
| Reading docs (SKILL, production, mosio, characters, scenes, objects, README, API, schema, example, d.ts) | 7 | ~3 min |
| Characters (generate, save, reload, validate) | 2 | ~1 min |
| Story + `verify core` | 1 | <1 min (PASS first time) |
| Mosio project (bundle, shots, set HTML, mosio.json) + check | 3 | ~2 min |
| Stills, looking, fixes (3 rounds) | 7 | ~3 min (each stills run about 18 s) |
| Final render + contact sheet | 2 | ~3.5 min (render 3 min 24 s) |
| Revision (2 files plus subtitle, stills, render) | 4 | ~4 min (render 3 min 13 s) |
| Report | 1 | ~3 min |

Overall the package docs were enough to make a three-character Mosio film without reading any implementation. The biggest real obstacles were the Mosio-side gaps (the `mosio.json` schema, audio, fonts) and the example and project-layout problem that makes `mosio check .` fail.
