# Installing Rigo

## Requirements

| Use | Needs |
|---|---|
| Core only (`compile`, `sample`, authoring, verification of plans) | Node >= 18.18. No runtime dependencies. |
| Rendering in your own page (`@usemosio/rigo/render`) | a browser with WebGL + `three` (peer, 0.170–0.179) |
| CLI preview / still / render | `esbuild` and `playwright` (optional peers) + Chromium |
| MP4 export and media verification | `ffmpeg` and `ffprobe` on PATH (or `FFMPEG_PATH` / `FFPROBE_PATH`) |
| Developing Rigo itself (tests run `.ts` directly) | Node >= 22.18 |

Platforms: Linux, macOS and Windows. Nothing in the code depends on a machine path; CI runs the unit suite on all three
and the full render/verify integration on Linux.

## In your project

```bash
npm install @usemosio/rigo three
npm install --save-dev esbuild playwright @types/three typescript
npx playwright install chromium        # once per machine (or set RIGO_CHROMIUM=/path/to/chrome)
npx rigo doctor                        # checks node, three, esbuild, playwright, chromium, ffmpeg
```

ffmpeg: `sudo apt-get install ffmpeg` (Debian/Ubuntu) · `brew install ffmpeg` (macOS) · `winget install ffmpeg` or
`choco install ffmpeg` (Windows).

## Developing Rigo

```bash
git clone https://github.com/usemosio/rigo && cd rigo
npm ci
npm run doctor
npm run typecheck && npm test           # unit + regression (verification tests skip without ffmpeg)
npm run test:integration                # clean copy → npm ci → build → pack → fresh consumer → render → verify
```

## Environment variables

| Variable | Effect |
|---|---|
| `RIGO_OUT` | output directory (default `./out`) |
| `RIGO_CHROMIUM` | Chromium/Chrome executable for Playwright |
| `FFMPEG_PATH`, `FFPROBE_PATH` | ffmpeg binaries |

Rendering uses software WebGL (SwiftShader) by default for reproducible output; `--gpu` uses the GPU.
