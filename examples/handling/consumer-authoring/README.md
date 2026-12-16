# Pak Arif — consumer authoring example (experimental, `exp/pak-arif-v5`)

A clean consumer of the **packed** `@usemosio/rigo` library. Nothing here imports from the repository's
`src/`; the package is resolved from `node_modules` after `npm install <tarball>`.

An agent edits **only a character JSON file**. The engine, the solver, the scene and the test fixture are not
touched. `validate.ts` checks the hand gate through the public API, and `render.ts` draws the same moments from
four views plus a review MP4.

```
character.json           control (the frozen Pak Arif identity)
character.agent-a.json   edit A: 1.63 m, small head, narrow shoulders, long arms, round belly, navy check shirt
character.agent-b.json   edit B: 1.36 m, big head, broad shoulders, short arms, slim, olive striped shirt
scene.json               fixed: table, bottle, orange, box, three take-show-return actions (never edited)
validate.ts              public API only → JSON report, exit 1 if the hand gate fails
render.ts / page.ts      esbuild bundle of the installed package → PNG (front/side/three-quarter/close), sheet, MP4
```

## Run it

From the repository root, `node tools/consumer-run.ts out/v51/consumer-run` packs the library and installs the
tarball into a fresh folder. It then runs `validate.ts` and `render.ts` for each of the three files and writes
`consumer-results.json`.

By hand, in a copy of this folder:

```bash
npm install ../path/to/usemosio-rigo-<version>.tgz three@0.172.0 esbuild@0.24 playwright@1.63.0
```

```bash
node validate.ts character.agent-a.json out/agent-a.validate.json
```

```bash
node render.ts character.agent-a.json out/agent-a
```

## What an agent may change

Everything in the character spec: `proportions` (see the ranges below), skin, hair, face, glasses, headwear,
shirt colour, pattern, collar and buttons, trousers and shoes.

The identity cues (beret, round glasses, grey hair, long-sleeved buttoned shirt) are just values in the same
file. Keep them to keep Pak Arif recognisable.

`hands: "articulated"` is required for the handling path. It draws the long sleeve, the cuff and the
five-finger hand, and the per-finger contact is measured on that hand.

## Measured ranges (one parameter at a time from the control, same scene)

These come from `tools/dev/ranges.ts` and its output in `out/v51/ranges.json`. They are the proven ranges for
**this scene** (table top 0.78 m, objects 0.30–0.45 m apart). They are not a general guarantee.

The definitive table, with numbers, is in `docs/v51/REPORT.md` §5.

| Parameter | Supported (hand gate passes, all three objects lifted) | Outside the range (reported, nothing faked) |
|---|---|---|
| `height` | 1.25–1.9 m | 1.2 m: the bottle is out of reach by 3 mm (not lifted). ≤ 1.1 m: the table top is at shoulder height (`SUPPORT_TOO_HIGH`, no reach). 2.0 m: no clean path to the orange (`BLOCKED_APPROACH`, not lifted). |
| `headRatio` | 0.18–0.42 | 0.45: no clean path to the box (`BLOCKED_APPROACH`). 0.5: the big head lowers the shoulders to the table top (`SUPPORT_TOO_HIGH`). |
| `armRatio` | 0.24–0.40 | 0.22: the box is out of reach even after a step (`UNREACHABLE_TARGET`). |
| `shoulders` | 0–1 | — |
| `belly` | 0–0.8 | — |
| `build` | 0–1 | — |
| `legRatio` | 0.30–0.55 | — |

Across all 37 sweep points, the drawn hand never enters an object or the table (minimum ≥ 0.1 mm), including
the ones outside the range. The sleeve can touch by a few millimetres; this is reported separately.

When something is outside the range, it is reported, never faked:
- `UNREACHABLE_TARGET`: out of reach even after a corrective step. The hand reaches towards the object only as
  far as it stays clear of everything, with a relaxed wrist, then withdraws; the object stays where it is.
- `BLOCKED_APPROACH`: every path puts the hand into a neighbour or the table. Same fallback; nothing is lifted.
- `SUPPORT_TOO_HIGH`: the support's top is at shoulder height. No reach; the actor only looks at the object.
- `APPROACH_CLEARANCE`: the hand is clear, but the sleeve comes closer than the 5 mm preference or touches.
- `CORRECTIVE_STEP`: an info diagnostic. The actor side-steps or walks before the reach. The objects and the
  timing do not change; the reach waits for the arrival.

## Not supported

- Rigs without articulated hands (simple mitten hands, stick figures). They render and animate with the
  default path, but there is no per-finger contact and no handling gate. A five-finger hand is never forced
  onto them.
- Short sleeves or bare arms on the articulated path (it always draws a long sleeve).
- Non-humanoid rigs, characters other than Pak Arif's archetype, two-handed grasps, objects heavier than a
  one-hand carry, and objects that are not a box, cylinder or sphere.
