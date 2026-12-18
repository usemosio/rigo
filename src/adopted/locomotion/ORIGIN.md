# Adopted: three-procedural-locomotion

| | |
|---|---|
| Project | three-procedural-locomotion |
| Author | Pablo Mesquida © 2026 |
| Licence | MIT (full text in `LICENSE` next to this file, unchanged) |
| Version | 0.11.1 |
| Commit | `03e7c430c670c887c2910800521d2879ece32617` ("Release 0.11.1") |
| Origin | https://github.com/PabloMesquida/three-procedural-locomotion |

## What is copied

`src/` of the commit above, file for file, without the `src/debug/` folder (visual debug helpers that
Rigo does not use). Nothing is installed from npm or a CDN: the copy imports `three` and therefore
uses the one Three.js instance of the host project (Rigo's peer dependency).

## Change log

| Date | Change |
|---|---|
| 2026-12-15 | Initial copy of 0.11.1. No source edits. `src/debug/` omitted. |
| 2026-12-18 | Rigo patch in `src/locomotion/LocomotionController.ts` (marked `Rigo patch`): starting to walk from idle, the trailing foot's heel rises from flat over 0.16 s (`liftRamp`). Before, the phase resumed inside that foot's LIFT window and the heel appeared half raised in one frame (a 6 cm ankle pop at walk start). No other change. |

The copy is checked against the upstream commit with
`diff -r -w -B <upstream>/src src/adopted/locomotion/src -x debug`: the only differences are the lines marked
`Rigo patch` (change log below). Before that patch it was identical to the copy in the Pak Arif V5 reference
package.

## How Rigo uses it

Only `src/locomotion/` (Rigo's opt-in `@usemosio/rigo/locomotion` entry) imports it. It drives a
skeleton built from a Rigo rig at a fixed 120 Hz, records every tick once, and serves random-access
samples from that cache. See `src/locomotion/index.ts`.
