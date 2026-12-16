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

| Parameter | Supported (hand gate passes, all three objects lifted) | Outside |
|---|---|---|
| `height` | 1.25–1.9 m | ≤ 1.2 m: the bottle is reported out of reach. ≤ 1.1 m: the table is at shoulder height, not supported. 2.0 m: the orange is blocked (not lifted). |
| `headRatio` | 0.18–0.42 | ≥ 0.45: the box is blocked (the head and torso leave no clean path); not lifted, the hand stays clear |
| `armRatio` | 0.24–0.40 | 0.22: the box is out of reach even after a step; reported, not lifted |
| `shoulders`, `belly`, `build` | 0–1, 0–0.8, 0–1 | — |
| `legRatio` | 0.30–0.55 | — |

When something is outside the range, it is reported, never faked:
- `UNREACHABLE_TARGET`: out of reach even after a corrective step. The hand reaches towards the object, stops
  short with a relaxed wrist and withdraws; the object stays where it is.
- `BLOCKED_APPROACH`: every path puts the hand into a neighbour or the table. The actor reaches only as far as
  the hand stays clear, then withdraws; nothing is lifted.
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
