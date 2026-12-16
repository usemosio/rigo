# Scenes: field reference and recipes (`@usemosio/rigo/scene`, contract v1)

Units: seconds, metres, radians. Axes: x to the right (as seen by the default camera), y up, z towards the camera;
the floor is y = 0. Facing 0 means the character looks at the camera. Its LEFT hand (`'L'`) is on screen right.

| Field | Meaning |
|---|---|
| `duration`, `fps` (30), `size` ([1080, 1920]), `seed`, `name` | Clock, output size, variation, output name |
| `character` | A `character()` spec (see [character.md](character.md)). Hands are always articulated |
| `start: { at: [x, z], facing }` | Where it stands at 0 s |
| `walks: [{ to: [x, z] \| 'table', at, face? }]` | Walk, stop, face `face`. `'table'` = the spot every object is reachable from (first walk only) |
| `table: { center, size: [w, thickness, d], yaw?, color? }` | Objects rest on it. Top = `center[1] + thickness / 2` |
| `objects: [{ id, shape, at, yaw?, look?, color? }]` | Shapes `{kind:'cylinder', radius, height}`, `{kind:'sphere', radius}`, `{kind:'box', size:[x,y,z]}`. `at` = centre: y = table top + half height. `look`: bottle, cup, fruit, box, plain |
| `actions` | `{ object, hand, start, end, use: 'show' \| 'drink', present? }`: take, present or drink, put back, release; `{ gesture: 'wave' \| 'point' \| 'palm' \| 'fist', hand, start, end, target?, cycles? }` |
| `looks: [{ at, start, end }]` | `at`: `'camera'`, an object id, or a point. Eyes lead, the head follows |
| `expressions: [{ name, amount, start, end }]` | neutral, happy, joy, surprise, sad, angry, laugh; they fade in and out and add up |
| `blinks` | `'auto'` (default), a list of times, or `false` |
| `speech: [{ start, end, text \| phones }]` | Mouth shapes. `phones: [[start, end, 'a'], …]` from your TTS aligner gives exact sync |
| `camera: [{ at, aim, size, angle?, lift? }]` | Orthographic keys, eased between. `aim`: body, chest, head, hand (the object in hand or the gesturing hand), table, [x, y, z]. `size` = visible height in m (in portrait the width decides). `angle` = orbit around the aim (0 = front, + = from the character's left) |
| `stage: { background, floor, floorRadius, floorCenter }` | `background: 'transparent'` for compositing; `floor: false` or a colour; a round floor of `floorRadius` m |

## Timing rules (from the V5.1 measurements)

- A take–show–return reads naturally in **4–5 s**; at least 2.5 s. A drink takes ~5 s.
- Back-to-back actions of the same hand may touch: `end` of one is the `start` of the next.
- Start a gesture or a take ≥ 0.5 s after a walk ends; a walk of 1.5 m takes ~2.3 s.
- Gestures: 1.5–2.5 s (a wave with 3 cycles ≈ 2 s). A point needs a `target`.
- Expressions shorter than 0.6 s barely register; blend a light `happy` (0.3–0.5) under the whole scene for warmth.

## Positioning recipes

- Table in front of the character: `table.center = [0.15, 0.735, 1.9]`, `size = [0.89, 0.046, 0.32]` (top at
  0.758 m for a 1.5 m character); objects at z = 1.83–1.95, 0.15–0.25 m apart along x, the left-hand ones at +x.
- A taller character → a taller table (top ≈ 0.5 × height). Supported, measured with Pak Arif's proportions:
  height 1.25–1.9 m, headRatio 0.18–0.42, armRatio 0.24–0.40 (outside: reported, objects not moved).
- Portrait close shots: `aim: 'chest', size: 1.5`; detail on the hands: `aim: 'hand', size: 0.8–1.0`.

## Quality checklist (look at the stills)

- Hands: fingers on the object, nothing poking through, the object back on its spot at the end.
- Face readable when speaking (camera `chest`/`head`, `angle` within ±0.6).
- No action starts before the character has arrived and turned.
- Text layers (HTML) do not cover the face or the hands at the moments that matter.
- `verify core` shows no `warning`; `CORRECTIVE_STEP` (info) is fine.
