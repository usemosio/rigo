# Contributing to Rigo

Thanks for helping. Rigo is a TypeScript library for character animation in Three.js, made for video production.

## Setup

Requirements:
- Node 22.18 or newer: development runs the TypeScript sources directly. The published package runs on Node 20.19
  or newer.
- ffmpeg, for rendering tests.
- Playwright's Chromium, for browser tests: `npx playwright install chromium`.

Install, then run the tests:

```bash
npm ci
```

```bash
npm test
```

```bash
npm run typecheck
```

Optional checks that need a browser:

```bash
npm run test:three
```

```bash
npm run test:player
```

```bash
npm run test:integration
```

## Ground rules

- **Determinism.** Every frame must be a pure function of time and the scene. No `Math.random`, no wall clock and no
  playback history. Add a test that samples frames in scrambled and reverse order.
- **Public API.** `@usemosio/rigo`, `@usemosio/rigo/scene`, `@usemosio/rigo/three`, `@usemosio/rigo/player` and the
  other `exports` follow contract v1 (`docs/API.md`). Add fields; do not change the meaning of existing ones. Breaking
  changes need a migration note in `CHANGELOG.md`.
- **Visual changes.** Attach before and after stills, including a three-quarter view. Change the shared figure
  system, not a single showcase character.
- **No character-specific logic in the engine.** Behaviour comes from the character's data (proportions, foundation,
  capabilities).
- **Tests stay honest.** Do not loosen a tolerance to make a failure pass; find the cause.
- **Third-party code.** Only add code whose license allows it. Record its origin and license under `src/adopted/`
  and in `THIRD_PARTY_NOTICES.md`.

## Pull requests

Keep them focused. Describe:
- what changed;
- how you verified it (tests, stills, a rendered clip);
- any visual or API impact.

Run `npm test` and `npm run typecheck` before you open one.
