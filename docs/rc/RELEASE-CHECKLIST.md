# Public alpha release checklist (owner review)

Branch `dev/rc1` (from `main` 2bb84b0). Local commits only: nothing pushed, merged or published.

## Status

| Item | Status | Evidence |
|---|---|---|
| P0 issues | Resolved | `AUDIT.md` |
| Root license | **MIT** (owner's decision, 2026-12-18): `LICENSE`, `"license": "MIT"` | `LICENSE`, `docs/LICENSING.md` |
| Third-party notices in the package | Done | `THIRD_PARTY_NOTICES.md`, `src/adopted/*/LICENSE` in `files` |
| Visual quality of the foundations | Hardened: closed outlines, one-surface box hair and mittens, capsule blocky limbs, fps-independent basic motion, walk start/stop pops removed | `VISUAL-HARDENING.md`, `visual/` |
| Generator v3, v2 reproducible | Done | `evidence/generator-v3-*.jpg`, tests |
| Stickman and blocky hold objects | Done (simplified) | `evidence/basic-hold.jpg`, test |
| Consumers | Vanilla Three.js, Vite, Mosio, an existing Three.js project (agent benchmark), the player | `REPORT.md` §Consumers |
| Agent benchmark | Done (n = 1, reported fairly) | `BENCHMARK.md` |
| Flagship video | Done | `../media/kopi-terakhir.mp4`, `.gif` |
| README and community files | Done | `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`, `.github/` |
| Remote CI on the RC branch | **Not run** (needs a push) | V5.5 `main` was green (run 50207533596) |
| npm publication | **Not done** (by instruction) | — |

## Before publishing (owner)

1. License: done (MIT). Remove `"private": true` from `package.json` (kept until now as a guard against an accidental
   publish).
2. Review the visual hardening evidence (`docs/rc/VISUAL-HARDENING.md`).
3. Push `dev/rc1`, open a PR to `main`, and wait for CI to be green on all six unit jobs and on integration.
4. Decide the version. The proposal is `0.1.0-alpha.1` on the `alpha` dist-tag (`publishConfig.tag` is already
   `alpha`).
5. Optionally, check the Mosio cloud renderer with `examples/mosio/kopi-terakhir`.

## Proposed publication commands (do not run before the steps above)

```bash
git checkout main
```

```bash
git pull
```

```bash
npm ci
```

```bash
npm test
```

```bash
npm run test:integration
```

```bash
npm pack --dry-run
```

Check the list: no `.wav`, `.mp4`, `mosio.json` or `node_modules`; the files under `src/adopted/` and
`THIRD_PARTY_NOTICES.md` are present.

```bash
npm publish --tag alpha --access public
```

```bash
git tag v0.1.0-alpha.1
```

```bash
git push origin v0.1.0-alpha.1
```

## Safeguards in place

- `"private": true` in `package.json`: `npm publish` refuses until it is removed.
- `prepack` builds `dist/` from a clean `tsc` run, so a stale build cannot be published.
- `files` is an allowlist. The example `mosio.json` files and generated audio are excluded, so `mosio check` does
  not scan the package in a user's project.
