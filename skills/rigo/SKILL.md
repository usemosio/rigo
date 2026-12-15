---
name: rigo
description: Create original animated characters and short character videos in code with Rigo (@usemosio/rigo) — design a character, direct its acting with semantic verbs, frame cameras, preview, inspect stills, render MP4 and verify. Use when asked to make a character animation, mascot video, explainer with a character, or to extend Rigo with new parts, anatomies or verbs.
---

# Rigo — characters for agents

Work loop (always): **write shot file → `rigo verify core` → `rigo inspect` → `rigo still` key frames → look at them → fix → `rigo render` → `rigo verify full`**.
Never claim a video is good without looking at stills (Read the PNGs) and a passing `verify full`.

```bash
npx rigo doctor                                  # once: node, three, esbuild, playwright, chromium, ffmpeg
npx rigo verify core scene.ts                    # compile + diagnostics (fast, no browser)
npx rigo inspect scene.ts                        # visual problems + contact sheet of the frames
npx rigo still scene.ts --frames 0,40,80,120     # → out/stills/<name>-<W>x<H>-f000.png, …-f040.png, …
npx rigo render scene.ts [--size 1920x1080]      # → out/video/<name>-<W>x<H>.mp4
npx rigo verify full scene.ts out/video/<name>-<W>x<H>.mp4
npx rigo preview scene.ts                        # interactive page for a human
```

Minimal shot:

```ts
import { shot, performance, character, framing } from '@usemosio/rigo'
const ana = character({ id: 'ana', hair: { style: 'bob', color: '#3a2418' }, top: { kind: 'tshirt', color: '#2a9d8f' } })
export default shot({
  fps: 24, frames: 96, size: [1080, 1920], seed: 1, cast: { lead: ana },
  performance: performance('lead', [['wave', 0, 48, { hand: 'right', gaze: 'camera' }], ['react', 48, 96, { emotion: 'joy' }]], { frames: 96 }),
  camera: framing({ role: 'lead', size: 'full' }), stage: { kind: 'studio' },
})
```

Read only the guide you need:

| Task | Guide |
|---|---|
| Design a character (body, face, clothes, personality) | [character.md](character.md) |
| Unusual bodies, custom geometry/accessories, new anatomy | [modeling.md](modeling.md) |
| Acting: walk, sit, gestures, faces, speech, timing | [acting.md](acting.md) |
| Props: take, carry, place, hand over, multi-actor | [objects.md](objects.md) |
| Stage, sets, cameras, shot lists, portrait/landscape | [scene.md](scene.md) |
| Inspecting output, verify failures, common errors | [inspect.md](inspect.md) |

Full API: `node_modules/@usemosio/rigo/docs/SDK.md`. Working examples: `node_modules/@usemosio/rigo/examples/`
(they import repo sources: in your project use `@usemosio/rigo`, `@usemosio/rigo/figure`, `@usemosio/rigo/model`,
`@usemosio/rigo/render` instead of `../../src/...`).

Rules: units are meters/frames; actor faces +Z (camera side) at yaw 0; anatomical right is −X; camera azimuths are
world degrees (0 = from +Z, positive = from +X, i.e. the actor's left).
Keep motion deterministic (use `ctx.t`, never `Math.random`/`Date`). Do not edit the library; extend it via
`extensions` (verbs) and `adapters` (parts, sets, prop models) in your own files.
