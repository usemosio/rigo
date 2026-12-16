# Joni di Taman: 3D background, 2D-styled character (Mosio + Rigo)

A Mosio project (9 s, 1280×720) rendered by the Mosio engine with three layers:
- **3D world:** three.js through Mosio's `mosio-three` adapter. Low-poly hills, swaying trees, a turning windmill,
  drifting clouds and a slow camera push. Toon shading.
- **Character:** Rigo draws Joni into a transparent canvas, using `mountMosio` from `@usemosio/rigo/player`.
  - Joni is an original character, made to look 2D: flat shading, an ink outline (on the body, the sleeves and the
    hands) and a locked-off orthographic camera.
  - He walks to the table, waves, says "Hai! Aku Joni!", picks up his soda, says "Segar!" and puts it back.
  - **One camera for both layers:** `shared/camera.js` (`cameraAt(t)`) is used by the 3D layer and passed to Rigo as
    `mountMosio(..., { camera: cameraAt })`. Joni therefore stands in the park's world coordinates with the same
    perspective and camera move.
- **Text:** title, episode tag and speech bubbles as HTML on a paused GSAP timeline.

Rigo joins Mosio's frame-ready barrier (`__mosio.delayFrame`) and draws from `__mosio.onSeek`, so stills and renders
seek straight to any frame (`"seek": "direct"`).

## Build and render

1. Install the dependencies. In the Rigo repository, `@usemosio/rigo` links to the repository root, so build the
   library there first:

   ```bash
   (cd ../../.. && npm run build:lib)
   npm install
   ```

   Outside the repository, copy this folder and install the packed library instead:

   ```bash
   npm install ./usemosio-rigo-0.1.0.tgz
   ```

   `node tools/joni-clean.ts` in the repository does exactly this in a clean temporary folder (and, with `MOSIO_BIN`
   set to a Mosio CLI, runs check, frames, stills and render).

2. Bundle the Rigo layer into `shared/rigo-joni.js`:

   ```bash
   node build.mjs
   ```

3. Check the project:

   ```bash
   mosio check .
   ```

4. Take stills:

   ```bash
   mosio stills . --at 0.5s,4.6s,7.7s -o out/stills
   ```

5. Render:

   ```bash
   mosio render . -o out/joni-di-taman.mp4
   ```

The Rigo bundle carries its own three.js (0.172), separate from the 3D layer's pinned three 0.187.
