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
| 8 Performance | Re-measured, bottleneck profiled | `docs/v55/PERFORMANCE.md` |
| 9 Skill | Updated for handover, space and alignment | |
| 10 Production short | Done: Kopi Terakhir (v1 and the revision render) | `examples/mosio/kopi-terakhir`, `docs/v55/evidence/*` |
| 11 Consumer and fresh agent | Vanilla PASS; fresh agent succeeded, 11 doc findings fixed | `evidence/vanilla-clean.json`, `evidence/fresh-agent-report.md` |
| Creative freedom (addendum) | Three levels; overrides with precedence; custom character (Lumo) | `docs/API.md`, `tools/three-custom.ts` |
| Acting direction (motion-engine) | FACS catalog, beats, head gestures, listen; dialogue video | `src/adopted/facs`, `out/v53/dialog-ekspresi.mp4` |

## Regression record

| Date | Check | Result |
|---|---|---|
| 2026-12-17 | `npm test` (before the handover tests) | 160/160 |
| 2026-12-17 | Default path vs `main` (`compare.sh`) | 17/17 stills byte-identical |
| 2026-12-17 | `node tools/three-native.ts` | PASS |

## Known limitations

- No automatic path finding or steering around actors and obstacles (only diagnostics).
- A handover is between two hands only; the receiver's start is derived from the giver's timing.

## Regression (latest)

npm test 170/170; byte identity 17/17; three-native, player-lifecycle, three-custom, vanilla-clean, mosio-clean
(kopi-terakhir, warung), joni-clean, consumer-short and consumer-characters all PASS.

## Next concrete action

Run the integration test on the final commit, build the release bundle, then hand over for review (push, merge and publishing need approval).
