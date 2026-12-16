# V5.3 acceptance consumer: characters as JSON, in Mosio

Public imports only (`@usemosio/rigo`, `@usemosio/rigo/scene`, `@usemosio/rigo/player`).

1. `node characters.ts` runs the character workflow:
   - discover the foundations and the schema;
   - generate Bu Sri from the `stylized` foundation, then customize her (hijab, kebaya, batik skirt, elderly
     personality);
   - save her and reload her (`characters/*.character.json`);
   - read the capabilities, and check that a stickman is refused object handling with a clear message;
   - seek in scrambled order and check the result is deterministic.
2. `scene.ts`: Bu Sri walks to the counter, waves, says "Mari, ngeteh dulu!" and drinks. Render and verify it with
   `npx rigo verify core scene.ts`, `npx rigo still scene.ts --frames 0,120,270`, `npx rigo render scene.ts` and
   `npx rigo verify full scene.ts out/video/bu-sri-720x1280.mp4`.
3. Mosio project (`mosio.json`, `scenes/01-warung.html`): an HTML/CSS warung, with Bu Sri on a transparent canvas
   through `mountMosio`. `node build.mjs` bundles `shared/rigo-busri.js`. Then run `mosio check .`,
   `mosio stills . --at 0.5s,3.8s,7.5s` and `mosio render .`.

From the repository, `node tools/consumer-characters.ts <dir>` runs all of this in a clean folder against the
packed tarball. Set `MOSIO_BIN` to a Mosio CLI to include the Mosio steps; these also compare direct
(scrambled-order) frames with replayed frames.
