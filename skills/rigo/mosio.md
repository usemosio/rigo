# Embedding in Mosio

**Which way?**
- **Native, one world.** Your scene has a Three.js world (`mosio-three`) and the characters should stand in it with
  shared depth, light and camera cuts. Use [production.md](production.md): `createCast` in `setup()` and
  `cast.evaluate(t)` in `update()`. This is the default for stories.
- **Layer.** The characters sit over or under HTML, CSS or SVG with no 3D world: `mountMosio` on a transparent canvas
  (this page). It can follow a host 3D camera with `camera:`, but two renderers then draw separately (no shared depth).

# The layer way (`@usemosio/rigo/player`)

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
// main.ts → esbuild main.ts --bundle --format=iife --outfile=shared/rigo-scene.js
import { mountMosio } from '@usemosio/rigo/player'
import tea from './scene.ts'
const canvas = document.getElementById('rigo') as HTMLCanvasElement
mountMosio(canvas, tea, { width: canvas.width, height: canvas.height, background: 'transparent' })
// { offset: 2 } if the character starts 2 s into the host scene
```

- `mountMosio` joins Mosio's frame-ready barrier (`__mosio.delayFrame('rigo:setup')`): no frame is captured before
  the character is drawn. A setup error becomes `__mosio.fail('E_RIGO_SETUP', message)`, not an empty layer.
- List the bundle under `"shared"` in `mosio.json`. It carries its own three.js, so it does not clash with the
  version Mosio pins for `mosio-three`.
- Seeking is pure, so `"seek": "direct"` is safe (out-of-order frames are pixel-identical to a replay).

## A 3D background with one shared camera

Write the camera once, as a pure function of scene seconds in world metres (y up), and give it to both layers:

```js
// shared/camera.js
export function cameraAt(t) { return { position: [-1.3 + 0.2 * t, 1.6, 8.6 - 0.3 * t], target: [-0.7, 1.0, 0], fov: 32 } }
```

```ts
mountMosio(canvas, joni, { background: 'transparent', camera: cameraAt })   // Rigo layer (Experimental option)
// and the 3D layer (mosio-three) sets its PerspectiveCamera from cameraAt(t) in its onSeek
```

The character then stands in the 3D world's coordinates: place it with `start`/`walks` in those metres. The complete
working project is `examples/mosio/joni-taman` in the Rigo repository (github.com/usemosio/rigo); it is not in the npm package.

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

Status: `examples/mosio/joni-taman` was checked, stilled and rendered with the real Mosio CLI from a clean
install of the packed library (`node tools/joni-clean.ts` with `MOSIO_BIN`). A render on Mosio's hosted renderer
has not been verified yet.
