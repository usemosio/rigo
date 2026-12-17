# Rigo in an existing Three.js project: "Lemonade at Sunset" (first-time user report)

## Outputs
- `host/out/video.mp4`: first version, 14 s, 1280x720, 30 fps, 420 frames, rendered by the host's own `render.mjs` / WebGLRenderer.
- `host/out/video-rev.mp4`: the revision (Sari's tunic changed from yellow to green, Budi's line "Thank you!" changed to "Thanks, Sari!").
- `stills/`: key frames from both videos (`v1-t*.png`, `rev-t*.png`), contact sheets (`contact-sheet-v1.png`, `contact-sheet-rev.png`), a side-by-side v1/rev comparison (`compare-v1-rev.png`), and one still from Rigo's own orthographic preview (`rigo-ortho-preview-f258.png`).

## What I built (all in `host/`)
| File | Role |
|---|---|
| `make-characters.mjs` | Generates 3 original characters with `generateCharacter` (foundation + seed + overrides), saves them with `saveCharacter`, loads them back with `loadCharacter`, checks that the round trip matches, prints `capabilities()` |
| `characters/sari.character.json` | Sari, the seller (foundation `stylized`): bandana, bun, striped tunic, long skirt |
| `characters/budi.character.json` | Budi, the customer (foundation `cartoon`): spiky hair, teal t-shirt |
| `characters/kiko.character.json` | Kiko, the passer-by (foundation `blocky`, so the basic motion path with no object handling: it only walks, looks, waves and makes expressions) |
| `story.js` | The performance: `scene({ actors })`, 14 s. Budi walks up to the cart. Sari waves, they exchange lines, Sari hands the cup over (`give` / `from`), Budi drinks and puts the cup down. Kiko crosses behind the fountain, stops, looks at them (surprise, then happy), waves, then walks on. `LINES` drives both the lip-sync and the captions. `acting: {style:'cartoon', timing:'smooth'}` on Sari and Budi |
| `shots.js` | Host camera as a pure function of t, with 3 framings: the host's wide push-in (0–6.2 s), a closer two-shot of the handover with Kiko in the background (6.2–10.4 s), and a medium over Sari's shoulder on Budi drinking, aimed at Budi's `head.center` socket (10.4–14 s) |
| `world.js` | The host world, extended (original kept as `world.orig.js`): a lemonade cart built by the host at the scene table's centre and size (`furniture: { table: false }`), an umbrella, a pitcher and a sign. `createCast(story, { castShadow: true, blobShadows: false })` is added directly to the host's `THREE.Scene`. Captions are drawn by the host: a 2D canvas texture rendered as an orthographic HUD pass into the same WebGL canvas. The host still owns the renderer, lights, camera and `window.renderAt(t)` |
| `render.mjs` | Host renderer: default duration 12 → 14, plus an `OUT` env var for the revision file. Nothing else changed |
| `stills.mjs` | Renders chosen times with exactly the same bundle and renderer as `render.mjs`, to check frames quickly |
| `diagnostics.mjs` | `evaluateWorld(story)`: prints all diagnostics, a timeline of who owns the cup, and where the cup is at a few times |
| `snapshot.mjs`, `perfdiff.cjs` | Dump the whole evaluated performance (every actor and prop, all 420 frames) to JSON, and diff two dumps. Used to check that the revision left unrelated motion alone |

## Commands run
```bash
cd host
npm install ../usemosio-rigo-0.1.0.tgz            # three 0.187 + esbuild were already there; playwright is preinstalled globally
npx rigo doctor                                   # all ok
node make-characters.mjs                          # writes + reloads characters/*.character.json
npx rigo verify core story.js                     # run after every story edit
node stills.mjs 0 3 5 7 8.2 9.5 11 13             # host-rendered stills (looked at each PNG), repeated after every fix
npm run render                                    # → out/video.mp4
ffmpeg -i out/video.mp4 -vf "select=not(mod(n\,15)),scale=320:-1,tile=7x4" -frames:v 1 out/sheet.png
node diagnostics.mjs
npx rigo inspect story.js                         # refused: shot files only
RIGO_OUT=out/rigo npx rigo still story.js --frames 0,258,330
RIGO_OUT=out/rigo npx rigo render story.js && RIGO_OUT=out/rigo npx rigo verify full story.js out/rigo/video/lemonade-1280x720.mp4   # PASS
RIGO_OUT=out/rigo npx rigo verify full story.js out/video.mp4                                                                       # fails (expected, see below)
node snapshot.mjs out/perf-v1.json                # before the revision
# revision: tunic colour edited in characters/sari.character.json (load → change → saveCharacter); line edited in story.js
node snapshot.mjs out/perf-rev.json && node perfdiff.cjs out/perf-v1.json out/perf-rev.json
OUT=out/video-rev.mp4 npm run render
ffmpeg -i out/video.mp4 -i out/video-rev.mp4 -lavfi psnr -f null -
```

## Docs used
- `README.md` (the native Three.js section and the characters section)
- `skills/rigo/SKILL.md` (the work loop, install, character JSON, troubleshooting)
- `skills/rigo/production.md`: the main guide. Multi-actor story, handover with `give`/`from`, `createCast`, sockets, shots as functions of t, revising.
- `skills/rigo/characters.md`, `docs/CHARACTER-SCHEMA.md`
- `skills/rigo/scenes.md`, `skills/rigo/inspect.md`, `skills/rigo/objects.md`, `skills/rigo/acting-style.md`, `docs/INSTALL.md`
- Examples: `examples/three/vanilla-kopi/main.ts`, `examples/mosio/kopi-terakhir/src/story.ts` and `shared/shots.js`
- Types: `dist/src/three/index.d.ts`, `dist/src/scene/index.d.ts`, `dist/src/scene/world.d.ts`, `dist/src/core/types.d.ts` (to get the shape of `Diagnostic`)

## Where the docs were missing, wrong, confusing or contradicted behaviour
1. **The supported three.js version is stated three different ways.** `docs/INSTALL.md` says "three (peer range 0.170–0.179; tested with 0.172)". `package.json` declares a peer of `>=0.170 <0.188`, SKILL.md says "three r170–r187", and `THREE_TESTED` in the types is 170–187. The host uses 0.187. Going by INSTALL.md, that would be unsupported. In practice it worked.
2. **Can scene files do handovers? The pages disagree.** `skills/rigo/objects.md` opens with: "Scene files (`scene()`, `actors`) take objects with `actions: [{ object, hand, use }]` only". `production.md` and the types document `give`, `from` and `place` on scene actions, and they work. The `actions` row of the field table in `scenes.md` also leaves out `give`, `from` and `place`. A newcomer who reads objects.md first would conclude that scene files can't do handovers.
3. **Diagnostic codes have different names depending on where you read them.** The docs say `UNREACHABLE_TARGET` and `HANDOVER_INCOMPLETE`. `rigo verify core` printed `PLAN_UNREACHABLE_TARGET`, `PLAN_HANDOVER_INCOMPLETE` and `PLAN_APPROACH_MARGIN`. `evaluateWorld().diagnostics` returns `APPROACH_MARGIN` with no prefix. If you grep the docs for the printed code, you find nothing.
4. **The shape of a diagnostic object is not documented.** SKILL.md shows `validateCharacter` diagnostics as `{ code, severity, path, message, fix? }`. The scene/world diagnostics are `{ code, actor, frame, target, observed, unit, severity, suggestion }`: no `message`, and `frame` instead of seconds. My first diagnostics script printed `undefined` until I read `core/types.d.ts`.
5. **One suggestion text is confusing.** `APPROACH_MARGIN` (info) says "hand 8 mm from other objects…", but the scene has only one object. It presumably means the other actor's hand during the handover. It doesn't say so.
6. **There is no verification path for a host-rendered MP4.** SKILL.md's loop ends with "Render, then verify", and inspect.md says `verify full` "must print PASS". For the native Three.js workflow (production.md §2), the host renders the video, so `verify full story.js out/video.mp4` can only fail: it reports PROVENANCE_MISSING, REFERENCE_MISSING, and STALE_RENDER at about 8–10 dB PSNR, because it compares against Rigo's own orthographic stage. No page says that `verify full` only applies to `rigo render` output, or what to check instead when the host renders (I used `verify core` plus `evaluateWorld` diagnostics plus my own stills). `rigo inspect` also refuses scene files ("inspect supports shot files"). So in the host workflow, the only automated visual check (back-to-camera, hands in tables, camera inside an actor) is unavailable.
7. **Changing a line's text changed other motion.** production.md §5 says a line goes in story.ts, and that "changing one actor's timing can change how another actor's gaze follows them". I changed only the text of one line, not its timing. With `acting: 'cartoon'`, this changed Budi's phrase pose, which is expected. It also changed **Sari's handover arm and the cup path from 7.43 s, about 1.8 s before the line starts**: up to 1.8 mm at Sari's grip and 4.2 mm on the cup. It also changed Kiko's gaze angles (his head position did not change). The ownership timeline did not change. acting-style.md says "object handling stays with the motion system. A hand that is busy with a scripted action is left alone", yet the busy hands moved a little. The effect is visually negligible, but it is not "untouched", and none of this is documented. Changing only a colour gave a **bit-identical** performance across all 420 frames, which confirms "changing a colour never changes motion".
8. **"Round-trips" means the saved text, not the object.** The README says `loadCharacter(json).spec` round-trips. `JSON.stringify(loadCharacter(saveCharacter(spec)).spec) !== JSON.stringify(spec)`, because key order differs. `saveCharacter(loaded) === saveCharacter(spec)` holds. So it round-trips as saved text, not as an object. This is minor, but my first check printed `roundtrip false`.
9. **Look problems with no documentation:**
   - The `cartoon` foundation's `headwear: { kind: 'cap' }` brim is drawn as a thin detached line sticking out of the head in profile. When the head tilts down toward the camera (looking at the cup), it becomes a flat dark disc that cuts across the face and eye (first-render stills). I removed the cap.
   - characters.md mentions only that "big cartoon eyes stick out past the head outline in profile". The `stylized` Sari's far eye also pokes past her head outline in three-quarter view (e.g. `v1-t13.9.png`).
10. **Examples depend on files in the repository.** `examples/three/vanilla-kopi/story/story.ts` re-exports `../../../mosio/kopi-terakhir/src/story.ts`, and its package.json mentions `tools/vanilla-clean.ts`, which is not shipped. The README points to `examples/mosio/joni-taman` "in the repository", which the package doesn't have either. In the tarball the needed files do exist, so I could follow along, but the plain-Three.js example is not self-contained.
11. **Scene-file coordinates and actor facing are explained clearly enough.** I didn't need to guess beyond production.md's orientation note. One thing that would have helped: a note that with two actors facing each other across a table, a third camera-side framing shows both in profile. The docs only cover the "counter facing away" case.
12. **Setup time is slower than stated.** SKILL.md says evaluating the story "takes about 0.5–2 s per scene", and production.md says 0.6–1.7 s for four characters. For my three characters, `evaluateWorld` took about 3.3 s in Node.

## Errors hit and how I resolved them
- `PLAN_UNREACHABLE_TARGET: sari … "drink" is 6 mm beyond the R hand` and `PLAN_HANDOVER_INCOMPLETE … shoulders 1.08 m apart … about 0.90 m or less`. I moved both actors to x = ±0.44 (0.88 m apart) and the cup 3 cm towards Sari. These messages were precise and useful.
- First-render visual problems, found by looking at stills:
  - The awning posts cut through the middle of the close shots. I replaced them with one umbrella pole at the back corner.
  - The two-shot was far too tight. I pulled the camera back.
  - Kiko was hidden behind Sari in the two-shot. I reversed his crossing (right to left) and stopped him at x = 1.9, so he is visible between Budi and the frame edge when he reacts.
  - Budi's cap brim was broken (see 9). I removed it and gave him spiky hair.
  - The over-the-shoulder shot was blocked by Sari's head. I raised the camera and moved it to the side.
- `node make-characters.mjs` printed `roundtrip false` (see 8). I compared the saved text instead.
- My diagnostics script printed `undefined` messages (see 4). I switched to `suggestion` and `frame`.
- `rigo inspect story.js` was refused, and `verify full` on the host MP4 failed (see 6).
- `createCast` cannot run in plain Node (it needs `document`). I checked sockets in headless Chromium instead. `actor.socket()` returns the correct world position right after `cast.evaluate(t)`, including a moved `cast.object`, with no manual `updateMatrixWorld` needed. (I keep a harmless `updateMatrixWorld` call in world.js.)

## Diagnostics output
`npx rigo verify core story.js` (final, and identical after the revision):
```
PASS core
  [info] PLAN_APPROACH_MARGIN: budi: 7.50 s (drink): Clear of everything, but closer than the preferred margins (hand 8 mm from other objects, 5 mm from the support and for the sleeve).
```
`node diagnostics.mjs`:
```
evaluated sari, budi, kiko in 3327 ms; 420 frames
  [info] APPROACH_MARGIN budi @7.50s drink 3.5mm: Clear of everything, but closer than the preferred margins (...)
drink owner timeline: 0.00s→table  5.80s→sari  9.50s→budi  13.83s→table
t=0: drink at -0.130, 0.805, 0.320 | t=8.6: -0.005, 0.964, 0.357 (handover) | t=11.5: 0.164, 1.231, 0.185 (at Budi's mouth) | t=13.99: 0.112, 0.805, 0.316 (back on the cart)
```
`rigo render story.js` + `rigo verify full` on Rigo's own render: **PASS** (`errors: []`, `frameDiagnostics: []`).
`rigo verify full story.js out/video.mp4` (the host render): FAIL with PROVENANCE_MISSING, REFERENCE_MISSING and STALE_RENDER. This is expected, because it isn't a Rigo render (see doc issue 6).

Revision check (`perfdiff.cjs`, the whole evaluated performance):
- colour only vs v1: **no differences in any actor or prop, all 420 frames**.
- colour + line vs v1: differences only from 7.43 s on. Largest changes:
  - Budi's head: 30.5 mm at 9.67 s (his new phrase pose).
  - Cup: 4.2 mm.
  - Sari's grip: 1.8 mm.
  - Sari's head: 0.6 mm.
  - Kiko's head position: 0.0 mm (only his gaze angles changed).
  - Ownership and handover times: unchanged.
- Pixels (PSNR v1 vs rev): 0–6 s 42–45 dB, where the only change is the tunic colour. 9 s: 24 dB (the new caption, Budi's new pose and the tunic).

## Honest assessment of the final video
**Good:**
- The story reads clearly:
  - Budi walks in and stops at the cart.
  - Sari waves and greets him; he answers with an open-palm gesture.
  - Sari picks up the cup and holds it out; Budi takes it; the fingers visibly change hands.
  - Budi drinks and sets the cup down on the cart.
  - Kiko stops in the background, looks surprised, then happy, waves, and walks off.
- The lip-sync moves with the captions.
- The cut to the closer two-shot lands just before the handover.
- The host's lighting and shadow maps apply to the characters, and the colours fit the sunset world.
- Frames are deterministic, and the host renderer stayed in charge.

**Weaknesses:**
- In the wide shot both main characters are in profile and fairly small.
- The last shot, over the shoulder, still has a lot of the back of Sari's head in frame, and Budi's face turns toward Sari, partly away from the camera.
- Some look issues remain:
  - The far eye pokes past the head outline in three-quarter view.
  - The blocky passer-by reads as a brown box head.
  - Budi's cartoon ink outline shows a few stray dark marks on the shirt.
  - The cup is small in the wide shot.
- There is no audio (Rigo plays none, and the brief didn't require it).
- Captions are plain host-drawn boxes.
- Overall: a clean, readable 14 s animatic-quality short, not polished animation.
