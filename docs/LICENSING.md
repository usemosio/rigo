# Licensing

**Rigo is MIT-licensed** (`LICENSE`, "Copyright (c) 2026 Mosio"; `"license": "MIT"` in package.json). The owner chose
MIT on 2026-12-18.

- `LICENSE` is in the package `files` (npm would include it anyway).
- The adopted MIT components keep their own copyright and full license text (table below, `THIRD_PARTY_NOTICES.md`,
  `src/adopted/*/LICENSE`). MIT asks that those notices travel with every copy; the package does that.
- `package.json` keeps `"private": true` on purpose until the owner decides to publish: it makes an accidental
  `npm publish` fail. Remove it as the first step of the publication (see `docs/rc/RELEASE-CHECKLIST.md`).

## Before publishing

1. Remove `"private": true` from package.json (the only remaining publication guard).
2. Make sure every contributor agrees to the MIT terms. Commits so far use the placeholder author `dev <dev@local>`,
   and the work was produced in Claude Code sessions for the owner.
3. Keep `THIRD_PARTY_NOTICES.md` and `src/adopted/*/{LICENSE,ORIGIN.md}` in the package (they are in `files`).

## Third-party software

| Component | How Rigo uses it | License | Distributed by Rigo? |
|---|---|---|---|
| three.js r170–r187 (peer `>=0.170 <0.188`; tested with 0.172 in the repository, 0.187 in Mosio projects and the vanilla consumer) | required peer dependency; Rigo's bundles keep `three` external so the host's copy is used; bundled into the preview/render page that `rigo` builds on the user's machine | MIT | No, installed by the user. Pages and MP4s built by users contain three.js code or its output. MIT requires the notice to be kept in copies of the software; video output is not a copy |
| esbuild 0.24 | optional peer; bundles shot files | MIT | No |
| Playwright 1.63 / Chromium | optional peer; headless capture | Apache-2.0 (Playwright), BSD-style + others (Chromium) | No |
| ffmpeg / ffprobe (libx264) | external executables called for encoding and probing | LGPL/GPL (x264 is GPL) | No, the user installs them. Rigo only spawns the binaries; it does not link or ship them. The encoded videos are not covered by the GPL |
| TypeScript, @types/* | development only | Apache-2.0 / MIT | No |
| Node.js | runtime | MIT | No |
| three-procedural-locomotion v0.11.1 (Pablo Mesquida © 2026) | copied source in `src/adopted/locomotion/` (commit 03e7c43, `debug/` omitted, one small patch marked `Rigo patch` and logged in `ORIGIN.md`), used only by the opt-in `@usemosio/rigo/locomotion` entry | MIT, full text in `src/adopted/locomotion/LICENSE`; origin and change log in `ORIGIN.md` | **Yes**, it is compiled into `dist/`. Keep its LICENSE with every copy |

Technique references without code reuse: the articulated hand follows the idea of apekshik/procedural-arm-rig
(no licence, nothing copied); the clothed arm, grasp timing and finger contact rule are adapted from the internal
Pak Arif V5 reference package (built on Rigo ca0063b).

Demo-only assets (not in the npm package): `examples/handling/pak-arif/assets/dialog.wav`, `examples/handling/pak-arif/assets/speech.wav`
(copied from the V5.1 reference package) and `examples/handling/pak-arif-benchmark/assets/benchmark.wav` (clips of
`speech.wav` placed on the benchmark timeline) are a synthetic Piper voice. They are **not in this public repository** (ignored by `.gitignore`): the demo pages and export tools expect them locally, and only the voice is missing without them. They
(id_ID-news_tts-medium, pitch lowered). Its training data, INDspeech_NEWS_TTS (ATR Japan, Sakti et al.), is licensed
CC BY-NC-SA 4.0: **non-commercial**. Do not ship that voice, the Piper model or the Pak Arif demo in a commercial
product; use a recorded or licensed voice instead.

Audio of the example videos: `examples/mosio/kopi-terakhir/tools/audio.mjs` makes the voice, the effects and the
music from code (oscillators, noise and plucked strings). It uses no recordings, samples or third-party sounds, and
the WAV files are generated, not committed. The voice of `out/shorts/kopi-mosio` (local only, not in the repository) is
the user's own ElevenLabs output; its use follows the user's ElevenLabs plan.

Style references studied for the shorts (a Ricks Clips style kit, TypeMotion videos): no characters, designs, text,
code or assets from them are in the repository or the package. The kit's projects stayed in the ignored `out/`
folder, and its rulebook was not copied into the skill.

Mosio (the host used for the example productions) is a separate, private product. Rigo neither depends on it nor
distributes it. The example projects only reference Mosio's pinned libraries (gsap, mosio-three, three) by name in
`mosio.json`.

Rigo ships no fonts, images, models or audio. Built-in characters, parts, props and sets are procedural code in this
repository. The canvas text in sets uses the browser's default `sans-serif` font at render time.

## Reference material

The original handoff contained a `references/` folder (screenshots and links used as visual evidence during the study
phase). It is not part of the repository or the package. No reference image, character or design was copied into
Rigo. Benchmark characters (grandpa, stickman, bean vendor, Nasi, the M12 diversity cast) are original designs.
