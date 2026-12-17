# vanilla-kopi: Kopi Terakhir in a plain Three.js app

The story file and the character files are the Mosio project's, unchanged
(`examples/mosio/kopi-terakhir/src/story.ts` and its `characters/`). `story/story.ts` re-exports that story in the
repository.

## Setting it up outside the repository

1. Copy `main.ts`.
2. Copy `kopi-terakhir/src/story.ts` to `story/story.ts`.
3. Copy `kopi-terakhir/characters/` next to `story/`.
4. Install the dependencies:

```bash
npm install @usemosio/rigo three@0.187.0 esbuild
```

5. Bundle:

```bash
npx esbuild main.ts --bundle --format=iife --loader:.json=json --outfile=app.js
```

6. Open a page that has a 1280×720 `<canvas>` and loads `app.js`.
7. Call `window.app.renderAt(t)` for each frame.

In the repository, `node tools/vanilla-clean.ts` runs all of these steps in a clean folder and encodes the MP4.
