# V5.5 production-readiness checklist (persistent)

Branch `dev/v5.3`. All commits are local: nothing pushed, merged or published.

## Status per phase

| Phase | Status | Evidence / notes |
|---|---|---|
| 1 Stabilisation (portability, lifecycle, docs) | Done in V5.2.1 and re-verified | `docs/v53/REPORT.md`; the joni-clean and consumer runs |
| 1 CI | Cause found and workflow fixed; remote not run | Runs 49820199781 and 49560591453 failed only because a macOS runner was never acquired, so integration was skipped. Integration now runs on its own, and unit jobs time out after 30 min. Needs a push to verify |
| 2 Native Three.js | Done (V5.4) + new checks | `npm run test:three`: orthographic camera, nested groups, host transform and visibility kept, remount stable |
| 3 Multi-actor | Done (V5.4) + **handover** + **space diagnostics** | `test/world.test.ts` (handover errors, timing, ownership, still object, 0 mm hand-in-hand and hand-in-cup, determinism; ACTORS_OVERLAP and ACTOR_IN_TABLE) |
| 4 Character system | Done (V5.3, generator v2 in V5.4) | `docs/v53`, `docs/v54` |
| 5 Video fundamentals | Done; external phonemes via `phonesFromAlignment` | test |
| 6 Mosio | Verified with the real CLI (V5.4) | cloud renderer outstanding |
| 7 V6 quality | Overlapping action done (commit 63b737e); hand-in-hand avoidance done | `out/v53/gerak-tangan-overlap.mp4` |
| 8 Performance | V5.4 numbers | re-measure with handover |
| 9 Skill | Updated for handover, space and alignment | |
| 10 Production short | Done: Kopi Terakhir (v1 and the revision render) | `examples/mosio/kopi-terakhir`, `docs/v55/evidence/*` |
| 11 Consumer and fresh agent | Vanilla clean-folder consumer PASS; fresh-agent test running | `docs/v55/evidence/vanilla-clean.json` |

## Regression record

| Date | Check | Result |
|---|---|---|
| 2026-12-17 | `npm test` (before the handover tests) | 160/160 |
| 2026-12-17 | Default path vs `main` (`compare.sh`) | 17/17 stills byte-identical |
| 2026-12-17 | `node tools/three-native.ts` | PASS |

## Known limitations

- No automatic path finding or steering around actors and obstacles (only diagnostics).
- A handover is between two hands only; the receiver's start is derived from the giver's timing.

## Next concrete action

Finish the render of the revision, then measure performance, run the regression, the Mosio clean runs and the integration test, read the fresh agent's report and fix the documentation, then the release bundle and the report.
