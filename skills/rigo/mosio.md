# Embedding in Mosio (`@usemosio/rigo/player`)

Mosio owns the timeline, the composition and the final render; Rigo draws one character layer into a canvas.
The integration follows the scene-file contract from Mosio's composition guide:
- the page is the size of the video;
- text and shapes move on a paused GSAP timeline, registered with `window.__mosio.timeline(tl)`;
- other libraries draw from `window.__mosio.onSeek((t) => …)`;
- no `requestAnimationFrame`, timers, `Date` or `Math.random`.

```html
<body data-duration="13" data-width="1080" data-height="1920">
  <div id="wall"></div>                                   <!-- HTML/CSS/SVG layers behind -->
  <canvas id="rigo" width="1080" height="1920" style="position:absolute;inset:0"></canvas>
  <h1 id="title">Teh pagi</h1>                             <!-- layers in front -->
  <script src="/_lib/gsap@3.15.1/gsap.min.js"></script>
  <script>
    const tl = gsap.timeline({ paused: true })
    tl.fromTo('#title', { opacity: 0 }, { opacity: 1, duration: 0.6 }, 0.2)
    window.__mosio.timeline(tl)
  </script>
  <script src="/assets/rigo-scene.js"></script>            <!-- your esbuild bundle of the code below -->
</body>
```

```ts
// main.ts → esbuild main.ts --bundle --format=iife --outfile=rigo-scene.js
import { createPlayer, connectMosio } from '@usemosio/rigo/player'
import tea from './scene.ts'
const canvas = document.getElementById('rigo') as HTMLCanvasElement
createPlayer(canvas, tea, { width: canvas.width, height: canvas.height, background: 'transparent' })
  .then(p => connectMosio(p))     // { offset: 2 } if the character starts 2 s into the host scene
```

- `background: 'transparent'` gives a premultiplied-alpha canvas: HTML behind it shows wherever Rigo draws nothing.
  Keep a `floor` colour (with `floorRadius`) when the character should stand on something.
- `player.seek(t)` is pure: any order, any rate, the same pixels. It never runs on its own.
- Several players can live on one page (each has its own canvas). Call `player.dispose()` when a layer is removed.
- Scene time = host time − `offset`, clamped to the scene (the last frame holds after `duration`).

## Without Mosio (local preview and MP4)

`examples/consumers/pak-arif-short/` in the Rigo repository is a complete, tested setup:
- `host/mosio-contract-host.js` is a stand-in for `window.__mosio`. It does nothing when a real host is present;
  `?ui` adds scrub, play and orbit.
- `render.mjs` seeks every frame with Playwright, screenshots the whole page and pipes it to ffmpeg.
- `check.mjs` verifies seeking, transparency, instances and cleanup.

Status: this host is a local stand-in. A render on Mosio's own servers has not been verified yet, because the
bundle is not published to a CDN.
