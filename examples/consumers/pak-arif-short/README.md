# "Teh pagi": Pak Arif short (13 s), compatibility fixture

An independent consumer of the packed `@usemosio/rigo`. It imports only public entries (`@usemosio/rigo/scene`,
`@usemosio/rigo/player`, and types from `@usemosio/rigo`).

Pak Arif walks to his table, greets the viewer ("Selamat pagi!"), points at the menu card, drinks his tea and puts
the cup back. Rigo draws the floor, table, cup and Pak Arif into a transparent canvas. The wall, window, sun,
title, menu card, subtitles and end card are HTML/CSS/SVG layers on a paused GSAP timeline.

**Keep this source unchanged.** Every engine upgrade must pass `node tools/consumer-short.ts` (from the repository
root) against it.

| File | What it is |
|---|---|
| `src/scene.ts` | The scene: character, walk, table, cup, gestures, drink, looks, expressions, lines, camera |
| `src/main.ts` | Browser entry: `createPlayer` on `#rigo`, then `connectMosio` |
| `composition.html` | A Mosio-style scene file: HTML layers + `window.__mosio.timeline(tl)` + the Rigo canvas |
| `host/mosio-contract-host.js` | Local stand-in for `window.__mosio`, for preview and render only. It is **not** Mosio and does nothing if a real host exists |
| `build.mjs` | esbuild bundle → `dist/rigo-scene.js`, plus a single-file preview `dist/teh-pagi-preview.html` |
| `render.mjs` | Seeks every frame through the host, screenshots the page → `dist/teh-pagi.mp4` |
| `check.mjs` | Seeking (direct, sequential, reverse, random, reload), transparency, two instances, 20× create/dispose, preview = export |

## Reproduce from a clean folder

All in one step, from the Rigo repository root:

```bash
node tools/consumer-short.ts out/consumer-short
```

By hand:

```bash
npm run build:lib
```

```bash
npm pack --pack-destination /tmp/rigo
```

```bash
cp -r examples/consumers/pak-arif-short /tmp/rigo/app
```

```bash
cd /tmp/rigo/app
```

```bash
npm install ../usemosio-rigo-0.1.0.tgz three@0.172.0 esbuild@0.24 playwright@1.63.0 gsap@3.15.1
```

```bash
node build.mjs
```

```bash
npx rigo verify core src/scene.ts
```

```bash
node render.mjs
```

```bash
node check.mjs
```

```bash
npx rigo render src/scene.ts --out out/teh-pagi-cli.mp4
```

```bash
npx rigo verify full src/scene.ts out/teh-pagi-cli.mp4
```

What each step does:
- `rigo verify core` evaluates the scene and checks it is deterministic;
- `render.mjs` produces `dist/teh-pagi.mp4`, the composition with its HTML layers;
- `check.mjs` writes `dist/check.json`;
- `rigo render` renders the character alone, with its own stage;
- `rigo verify full` checks provenance and re-renders frames to compare them with the MP4.

Interactive preview: open `dist/teh-pagi-preview.html` (single file, controls on), or serve the folder and open
`composition.html?ui`. The controls are scrub, play at 1×, ½× and ¼×, orbit, and 360°.

The MP4 is silent. The lines are lip-synced from their text, and the subtitles are HTML. In Mosio, a voice
recording is an `audio` entry of `mosio.json`.
