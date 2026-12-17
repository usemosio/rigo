# Origin: motion-engine catalogs

- Source: https://github.com/lhupyn/motion-engine, commit `e564e10cb4d2f099cbfd69f161625c0d52d49fda` (2026-12-05).
- License: MIT, Copyright (c) 2026 lhupyn. The full text is in `LICENSE` beside this file.

## What `catalog.json` takes from the source

| Source file | Fields | Changes |
|---|---|---|
| `src/facs.json` | `expressions` (FACS Action Unit recipes, descriptions, `kind`, `envelope`, `offset`, `whileSpeaking`), `au_limits`, `_sources` (the FACS references) | Values unchanged |
| `src/gestures.json` | `head` (nod, nod_small, shake, tilt, bow: key durations and values) | Values unchanged |

## Not taken

- `au_map`, the ARKit blendshape mapping: Rigo maps Action Units to its own face channels in `src/acting/facs.ts`.
- `avoid`, the hand gestures and the bone poses.
- All code: the director, the classifier, the segmenter and the TalkingHead adapter. Rigo has no runtime
  classifier; the agent decides expressions and gestures while authoring.
- The demo avatar (`demo/public/female_1.glb`, CC BY-NC-SA 4.0, non-commercial).

## Ideas adapted (no code copied), re-implemented as deterministic, seekable timelines in `src/acting/facs.ts`

- **Beats and moods.** A beat is a short expression with an in/hold/out envelope; a mood is held.
- **Speech precedence.** While speaking, the mouth-opening and lip-corner parts of an expression give way to the
  lip-sync, at the source's `speechMouth` 0.3 and `speechSmile` 0.5.
- **Relaxation.** A long-held mood eases back a little over time.
- **Listening.** A listener answers the speaker with small nods and brow flashes rather than copying their
  emotion.
