# AX-REPORT — "Jamu Pagi" with @usemosio/rigo 0.1.0

## Timestamps (`date +%s`)

| Event | Epoch | Since start |
|---|---|---|
| Start | 1797340478 | 0 s |
| First passing `rigo verify core` | 1797340576 | 98 s |
| First successfully rendered MP4 | 1797340894 | 416 s |
| End (report written, final MP4 verified) | 1797341457 | 979 s |

I rendered the MP4 three times. The first render passed `verify full`. I then fixed staging problems and changed the
spoken line from Javanese to Indonesian. The final render (8.5 s, 204 frames, 1080x1920, 24 fps) passes too.

## Deliverables

- `src/sari.ts`: the character, Mbok Jamu Sari (`character()`).
- `src/bakul.ts`: the custom part `bakul`. It is a woven basket on her back with four jamu bottles that wobble, held by
  a striped selendang tied round her waist with a front knot and two tails. Written with `definePart` +
  `figureAdapterWith`.
- `src/jamu-pagi.ts`: the scene.
- `src/turnaround.ts`: a check shot for the character (front, side, back, 3/4 and close-up).
- `tsconfig.json`: so that `npx tsc -p .` can type-check the sources (strict).
- MP4: `out/video/jamu-pagi-1080x1920.mp4`.
- `npx rigo verify core src/jamu-pagi.ts` prints `PASS core` and exits 0.
- `npx rigo verify full src/jamu-pagi.ts out/video/jamu-pagi-1080x1920.mp4` prints `PASS core` then
  `PASS jamu-pagi-1080x1920.mp4` and exits 0.

## Stills I looked at, and what I saw

I read every PNG below with the image viewer. I also looked at contact sheets of many earlier iterations and of the
MP4 itself.

| File | Frame/content | Assessment |
|---|---|---|
| `out/stills/jamu-pagi-1080x1920-f000.png` | Wide shot, empty morning street; she is half off the left edge | OK. The street reads as a shop street. "Morning" comes only from the warm cream sky; there is no sun or time-of-day control. |
| `out/stills/jamu-pagi-1080x1920-f040.png` | Wide shot, walking in, side/back view | The basket and bottles read clearly on her back. Her face is not visible during the walk. |
| `out/stills/jamu-pagi-1080x1920-f090.png` | Full shot (3/4 from her left), waving at the camera | Good: the greeting reads, the glass is visible on the table, feet are on the floor. |
| `out/stills/jamu-pagi-1080x1920-f116.png` | Grip frame of `take` | The hand reaches the table without passing through it. **But the glass is hidden behind her forearm during the grip (about 0.5 s).** About 0.3 s of near-frozen motion here (frames 114–120 have motion < 0.5 px). |
| `out/stills/jamu-pagi-1080x1920-f150.png` | Knees-up offer shot while speaking, right palm open to the viewer | Readable: the glass is in her left hand at belly height and the right hand gestures toward the viewer. The glass is not really pushed toward the camera; it stays close to the body. |
| `out/stills/jamu-pagi-1080x1920-f190.png` | Close shot, laughing (eyes closed, open smile) | Good expression. The glass is visible at the bottom edge. |
| `out/stills/sari-turnaround-1080x1920-f000.png` … `f003.png` | Front, side, back, 3/4 | The bakul sits on her back, and the sash wraps round her and through the basket area. No floating parts. |
| `out/stills/sari-turnaround-1080x1920-f004.png` | `framing` close-up at azimuth 20 | The face is off-centre and cut off on the left. There is a dark ring/seam at the hijab–head boundary, and some pattern dots are clipped in half. |

**What looks right:** the character reads as a woman in a batik kebaya and sarong with a kerudung, and the woven
basket with jamu bottles on her back. The beats are in the right order and readable: walk in, stop/turn, wave with a
smile, glance and take the glass, offer it while speaking (the mouth moves), laugh. There are four distinct framings:
wide, full 3/4, knees-up and close. Contacts are clean: feet on the floor, the hand on the table edge, the glass in
the hand.

**What still looks wrong or weak:**

1. The built-in hijab has a large, thick shoulder cape. Together with the column/pear torso it gives a
   "matryoshka/buoy" silhouette rather than a sturdy woman. The upper arms disappear under the cape and the forearms
   look like tubes poking out from under it.
2. At strongly bent elbows (reach, carry) there are small black triangle artifacts at the elbow crease.
3. The glass is occluded by her forearm during the grip. The take also has a 0.3 s near-freeze around the grip.
4. The "offer" never reaches toward the camera. A chest-space target further forward clipped into the hijab cape, so
   I kept the glass low in front of the belly.
5. Her face cannot be seen during the 2.6 s walk-in (side/back view).
6. Mouth movement is procedural (`PROCEDURAL_MOUTH` info), not lip-sync.
7. There is no real "morning" cue (no sun, shadows or sky control). Shop signs are cropped behind her head in the closer
   shots.
8. The bun (`hair.style: 'bun'`) had to be removed because it pokes through the hijab. The brief's "hair in a bun under
   the scarf" is therefore only implied.

## Errors and wrong results (14)

| # | Kind | What happened | Cause | Fix |
|---|---|---|---|---|
| 1 | tsc error | `TS2322: Type 'number' is not assignable to type 'boolean'` at `face.cheeks.blush` | I passed `blush: 0.5`. SDK.md lists `cheeks {blush, color}` without a type. | `blush: true` |
| 2 | verify core FAIL | `PLAN_LOCOMOTION_OVERLAP: Track 001:turn overlaps another locomotion track; it was skipped` | My `turn` started at 2.5 s while `enter` ended at 2.6 s (acting.md does warn about this). | Start the turn at 2.6 s. |
| 3 | wrong look | `headwear: bandana` rendered as a thin sweatband on the forehead, with the bun showing | My expectation (a headscarf). No doc describes what each headwear looks like. | Switched to `hijab`. |
| 4 | wrong look (clipping) | `hair: bun` + `hijab`: the dark bun pokes through the top/back of the hijab | The library's hijab does not hide the bun, although character.md says "Hijab hides ears/hair automatically". | `hair: { style: 'none' }` |
| 5 | wrong look | My first bakul sling (diagonal over the shoulder) was completely hidden under the hijab's shoulder cape | The hijab cape is large and undocumented. | Redesigned the support as a waist sash with a front knot. |
| 6 | wrong look (my bug) | The sash sat far too low | I used `band.scale.set(1, 1.6, 1)`, which also scaled the Y position. | Removed the scale. |
| 7 | wrong look | My first basket position was partly inside the back. I had used `rig.dims.torsoDepth*0.5` as the half-depth, and the front of the sash was buried in the torso. | Not documented: how `torsoDepth` and `figure.torso.{radius,depth}` relate to the visible torso surface. | Printed the recipe JSON in Node and used `figure.torso.radius` and `radius*depth`, plus a 1.12 margin. |
| 8 | wrong result | Left-hand grip on the glass landed on the far side of the glass | I guessed `handle: [-0.035, …]`. There are no docs on built-in prop sizes or on which side the handle should be for each hand. | `handle: [0.035, 0.05, 0]` |
| 9 | wrong framing | `framing size:'medium'` gave a head-and-chest shot that cropped the glass. `closeup` cut off the top of her head. | Shot sizes are not defined in the docs; with headRatio 0.28 they come out much tighter than film conventions. | Used `establishing` with an explicit distance for the offer shot, and `medium` for the laugh. |
| 10 | wrong result | `carry at:'offer'` and my first chest-space point put the glass inside the hijab cape | Offer/present poses are not described, and the chest-space origin is undefined. | `at: [0.08, -0.2, 0.42]` (below the cape) |
| 11 | wrong edit (my bug) | Jump cut from a full shot to a full shot at 5.2 s | My shot list | Restructured the shot list. |
| 12 | wrong result (clipping) | During `take` the hand rose up through the side-table top. I tried this with the table at two positions beside her. | `take` reaches from the hanging-arm pose straight to the grip. There is no approach control and nothing in the docs about it. | Moved the table behind-left of her, so the hand comes up in front of the tabletop. |
| 13 | wrong framing | `framing` with azimuth +24, −25 and +35 all showed her from her right side, hiding the table and glass | The azimuth sign convention is undocumented. `framing` and `establishing` seem to behave differently (possibly because of the undocumented occlusion "search"). | Used a world-fixed `establishing({ azimuth: 30 })`, which looks from her left. |
| 14 | wrong staging | With the table behind her, the glass near the table edge was hidden behind her body. The first 12 frames had zero motion (empty street), and the take had a 0.4 s freeze. | Prop and entry placement (mine) | Moved the glass toward the table centre, moved the entry start to x = −1.85, and shortened the take to 0.8 s. A 0.3 s near-freeze remains. |

There were no runtime crashes, render errors or verify failures other than #2.

## Documentation / skill gaps

1. **`docs/SDK.md` §2 table, `face.cheeks {blush, color}`**: the type of `blush` is not given (it is `boolean`, which I
   found only through the tsc error and `author/figure.d.ts`).
2. **`skills/rigo/character.md` step 4**: "Hijab hides ears/hair automatically". It does not hide `hair.style: 'bun'`,
   which pokes through. Nothing documents what each headwear looks like or offers options for it:
   - the hijab's large shoulder cape;
   - the bandana is a thin forehead band, not a headscarf;
   - the `headwear.side` field in `CharacterSpec` (`author/character.d.ts`) is undocumented.
3. **Camera azimuth convention** (`skills/rigo/scene.md`, `docs/SDK.md` §6): the docs say "degrees relative to the
   actor's facing" but do not say which side positive azimuth means. In my tests, positive `establishing` azimuth looked
   from the actor's left (+X), while `framing` at ±25–35 gave nearly the same right-side view both times. Two things are
   not explained:
   - "searches azimuth to avoid occluding actors";
   - the `avoid` option (how to switch the search off).
4. **Shot sizes** (`scene.md`, SDK §6): there is no definition of what `wide/full/medium/closeup` include. For a
   big-headed character, `medium` is chest-up and `closeup` crops the head. `framing` close-ups at an azimuth are
   off-centre (the face is cut at the frame edge in `sari-turnaround-…-f004.png`).
5. **Props** (`skills/rigo/objects.md`, SDK §5):
   - No dimensions for built-in models (`glass` height/radius).
   - No guidance on where to put `handle` for a left-hand versus a right-hand grip.
   - No description of where the `carry at` presets (`offer`, `present`, `chest`, …) put the prop.
   - The origin and axes of the "chest-space" `[x,y,z]` are not defined.
6. **`take`**: there is no documentation or option for the approach path, so the hand passes through furniture whose
   top is above the hanging hand. objects.md only says "actor must be within reach".
7. **Set pieces** (SDK §5 table):
   - `sideTable` top radius and `stool` height are not given. scene.md says "put matching world points at their real
     heights yourself", but the heights and radii are unknown.
   - The format of the `streetBackdrop` `signs` param is undocumented. I guessed a string array, which worked, but the
     mapping of array order to buildings is unclear.
   - There is no sky or time-of-day parameter for a "morning" street.
8. **PartContext** (SDK §3, `modeling.md`):
   - The meaning of `c.figure.torso.radius` and `.depth` is not documented (`depth` is a ratio, not meters).
   - `rig.dims.torsoDepth` is easy to misread as the full depth.
   - Where the `chest` anchor sits on the torso (top or bottom of the chest segment) is not documented, so placing a
     back-mounted part takes trial and error.
9. **Broken references**:
   - SDK.md §3 "See `src/actors/stickman/three.ts`" points at a file that is not shipped (only `dist/` is).
   - README links to `docs/EVIDENCE.md` and `docs/CHECKPOINT.md`, which are not in the package.
   - README's "Benchmarks (in this repository)" commands (`npm test`, `node src/cli/main.ts …`) don't apply to an
     installed package.
10. **`rigo still`**: the docs don't say that stills of a shot are named `<name>-<W>x<H>-fNNN.png` (I found out from
    the CLI output). That is fine, just undocumented in SKILL.md, which shows `<name>-f000.png`.
11. **Minor**: the skills give no advice on doing a turnaround with `orbitCamera` inside a `sequence` (it worked fine).

## Library source

I did **not** read any library source other than docs, skills, examples and `.d.ts` files. Once, I ran Node to
`import()` my own `src/sari.ts` and print the resulting recipe JSON, to learn the derived torso dimensions. That is
runtime output of the public API, not library source. I did not modify `node_modules`.

## Lines of code written

| File | Lines |
|---|---|
| `src/sari.ts` | 20 |
| `src/bakul.ts` | 62 |
| `src/jamu-pagi.ts` | 52 |
| `src/turnaround.ts` | 17 |
| `tsconfig.json` | 13 |
| **Total** | **164** |
