# Licensing readiness

**Status: no license has been chosen.**
- The repository has no LICENSE file.
- `package.json` has no `license` field and is marked `private: true`.
- Until the owner decides, all rights are reserved by default. Others cannot legally reuse the code, even though the
  repository can be read.
- Choosing a license (for example MIT, Apache-2.0, or a proprietary EULA) is the owner's decision. It has not been made
  on their behalf.

## Before publishing

1. The owner chooses a license.
2. Add `LICENSE`, set `"license"` in package.json and remove `"private": true`.
3. Make sure every contributor agrees to the chosen terms. Commits so far use the placeholder author `dev <dev@local>`,
   and the work was produced in Claude Code sessions for the owner.
4. Keep the third-party notices below in the README or in a `THIRD_PARTY_NOTICES` file if the project is distributed
   bundled with dependencies.

## Third-party software

| Component | How Rigo uses it | License | Distributed by Rigo? |
|---|---|---|---|
| three.js 0.172 | peer dependency; bundled into the preview/render page that `rigo` builds on the user's machine | MIT | No, installed by the user. Pages and MP4s built by users contain three.js code or its output. MIT requires the notice to be kept in copies of the software; video output is not a copy |
| esbuild 0.24 | optional peer; bundles shot files | MIT | No |
| Playwright 1.63 / Chromium | optional peer; headless capture | Apache-2.0 (Playwright), BSD-style + others (Chromium) | No |
| ffmpeg / ffprobe (libx264) | external executables called for encoding and probing | LGPL/GPL (x264 is GPL) | No, the user installs them. Rigo only spawns the binaries; it does not link or ship them. The encoded videos are not covered by the GPL |
| TypeScript, @types/* | development only | Apache-2.0 / MIT | No |
| Node.js | runtime | MIT | No |
| three-procedural-locomotion v0.11.1 (Pablo Mesquida © 2026) | copied source in `src/adopted/locomotion/` (commit 03e7c43, unchanged, `debug/` omitted), used only by the opt-in `@usemosio/rigo/locomotion` entry | MIT, full text in `src/adopted/locomotion/LICENSE`; origin and change log in `ORIGIN.md` | **Yes**, it is compiled into `dist/`. Keep its LICENSE with every copy |

Technique references without code reuse: the articulated hand follows the idea of apekshik/procedural-arm-rig
(no licence, nothing copied); the clothed arm, grasp timing and finger contact rule are adapted from the internal
Pak Arif V5 reference package (built on Rigo ca0063b).

Demo-only assets (not in the npm package): `examples/handling/pak-arif/assets/dialog.wav`, `examples/handling/pak-arif/assets/speech.wav`
(copied from the V5.1 reference package) and `examples/handling/pak-arif-benchmark/assets/benchmark.wav` (clips of
`speech.wav` placed on the benchmark timeline) are a synthetic Piper voice. They are **not in this public repository** (ignored by `.gitignore`): the demo pages and export tools expect them locally, and only the voice is missing without them. They
(id_ID-news_tts-medium, pitch lowered). Its training data, INDspeech_NEWS_TTS (ATR Japan, Sakti et al.), is licensed
CC BY-NC-SA 4.0: **non-commercial**. Do not ship that voice, the Piper model or the Pak Arif demo in a commercial
product; use a recorded or licensed voice instead.

Rigo ships no fonts, images, models or audio. Built-in characters, parts, props and sets are procedural code in this
repository. The canvas text in sets uses the browser's default `sans-serif` font at render time.

## Reference material

The original handoff contained a `references/` folder (screenshots and links used as visual evidence during the study
phase). It is not part of the repository or the package. No reference image, character or design was copied into
Rigo. Benchmark characters (grandpa, stickman, bean vendor, Nasi, the M12 diversity cast) are original designs.
