# Agent benchmark: raw Three.js vs Three.js + Rigo

**One run per side (n = 1). This shows the shape of the trade-off; it is not a statistical result.**

## Setup

- **Brief:** identical for both (`evidence/benchmark-BRIEF.md`). An original comedy short of 12–20 s at 1280×720 with:
  - two or more characters and an original environment;
  - walking, three or more lines with captions, and facial reactions;
  - a meaningful object interaction, two camera compositions and a payoff;
  - then one targeted revision: a clothing colour and a line.
- **Agents:**
  - two fresh subagents of the same model, launched at the same time on the same machine;
  - the same tools (Node, Playwright and Chromium, ffmpeg) and the same time budget (about 60 min);
  - separate folders; neither could read the other's folder or the Rigo repository.
- **A:** plain `three` and its own code, with no character library.
- **B:** `three` plus the Rigo tarball (this RC); it learned Rigo only from the installed package: SKILL.md, the docs
  and the types.
- **Measurements:**
  - timestamps from each agent's own `date +%s`;
  - tokens and wall time from the agent runner;
  - lines of code with `wc -l` over handwritten sources;
  - the stills reviewed by me.

## Results

| | A: raw Three.js | B: Three.js + Rigo |
|---|---|---|
| Short | "Every Tuesday": two characters, a park, umbrella handover, a rain cloud payoff | "Lost & Found": two characters, an office, lunchbox handover, wink and glare payoff |
| First working preview | +3 min 03 s | +1 min 58 s (Rigo's own preview); +3 min 36 s in its own Three.js world |
| First full render | +5 min 06 s | +7 min 22 s |
| Revised render | +8 min 40 s | +10 min 29 s |
| Runner wall time | 9.3 min | 11.5 min |
| Tokens (agent runner) | 115,818 | 151,283 |
| Handwritten code | 489 lines | 232 lines |
| Implementation failures | 2 (framing, a head inside a torso) | 5 (an unknown expression name; a flat box that could not be gripped and actors too far apart for the handover; an ESM import; generated extras it had not asked for; tight framing) |
| Revision attempts | 1, first try | 1, first try |
| Character construction | Capsules and spheres; no elbows or knees | Rigo cartoon foundation: outlines, articulated hands |
| Motion | Sine-wave walk with sliding feet; handover is a blend between the two hands | Planted walk; handover with real finger contact (nothing passes through); gaze between the actors |
| Faces | Parametric faces that change with the story; mouth opens and closes generically | Seven or more distinct expressions (skeptical, pleading, joy, surprise, sad, wink, glare); lip-sync from text |
| Weak points | Plain "programmer art", stiff puppet-like moves, a crude umbrella | Close framing (heads nearly touching in profile); long hair covering one side of the face; automatic acting gestures without purpose; anger reads as mild |
| Comedy readability | Very clear (a visual gag with the rain cloud) | Clear, but the "empty box" beat relies on the caption |

Stills: `evidence/benchmark-raw-sheet.jpg` and `evidence/benchmark-rigo-sheet.jpg`. Videos (not committed):
`out/rc/bench/`.

## Reading

- **Raw Three.js was faster and cheaper in this run.** A capable agent built a clear, charming short in under ten
  minutes with no library. For simple puppet-style animation that is a real alternative, and we do not claim
  otherwise.
- **Rigo halved the code and raised the character and motion quality:**
  - articulated hands that actually hold the object;
  - foot-planted walking;
  - expressive faces from a catalog;
  - lip-sync;
  - consistent character definitions saved as JSON.

  These are the things the raw attempt left out or faked.
- **Rigo's extra failures were mostly learning costs, and each was caught by a diagnostic:** an unknown name, an
  ungrippable object, and a handover out of reach. They also exposed documentation gaps. Those were fixed in this RC:
  - `null` overrides;
  - the small-object hint;
  - the handover safety margin;
  - the `quiet` acting windows;
  - the render-your-world recipe;
  - prop positions.

  A second run would show whether they close the time gap. It has not been run.
- **Revisions were equally easy for both** in this test, at one colour and one line. The raw attempt had built its
  own config file for that.

## Not measured

- More than one run.
- Longer pieces, where Rigo's handover, gaze and planning should matter more.
- A different model.
- A fixed-wall-clock competition.
