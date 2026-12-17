# Scenes: field reference and recipes (`@usemosio/rigo/scene`, contract v1)

Units: seconds, metres, radians. Axes: x to the right (as seen by the default camera), y up, z towards the camera;
the floor is y = 0. Facing 0 means the character looks at the camera. Its LEFT hand (`'L'`) is on screen right.

| Field | Meaning |
|---|---|
| `duration`, `fps` (30), `size` ([1080, 1920]), `seed`, `name` | Clock, output size, variation, output name |
| `character` | A `character()` spec (see [character.md](character.md)). Hands are always articulated. Values: `hair.style` none, short, bun, bob, spiky, long; `top.kind` shirt, tshirt, tunic, kebaya, coat (`sleeves: 'long'` is what the scene path draws); `bottom.kind` pants, shorts, sarong, skirt, long-skirt; `top.pattern` plaid, check, stripes, dots, batik, floral, knit with `colors` = the pattern's colours; `headwear.kind` hijab, cap, beret, kopiah, helmet, bandana. To read as a woman, combine `hair.style: 'long'` or `'bun'` (or a `hijab`), a `skirt`/`long-skirt` or `kebaya`, a lip colour (`face.mouth.lip`) and narrower `proportions.shoulders`. `personality` is not used by scenes yet |
| `start: { at: [x, z], facing }` | Where it stands at 0 s |
| `walks: [{ to: [x, z] \| 'table', at, face? }]` | Walk, stop, face `face`. `'table'` = the spot every object is reachable from (first walk only) |
| `table: { center, size: [w, thickness, d], yaw?, color? }` | Objects rest on it. Top = `center[1] + thickness / 2` |
| `objects: [{ id, shape, at, yaw?, look?, color? }]` | Shapes `{kind:'cylinder', radius, height}`, `{kind:'sphere', radius}`, `{kind:'box', size:[x,y,z]}`. `at` = centre: y = table top + half height. `look`: bottle, cup, fruit, box, plain |
| `actions` | `{ object, hand, start, end, use: 'show' \| 'drink', present?, place? }`: take, present or drink, put back (or at `place` on the table), release. Multi-actor handover: the giver `{ object, hand, start, end, give: { actor, at? } }`, the receiver `{ object, hand, from: '<giver>', end, use?, place? }` (no start: derived); `{ gesture: 'wave' \| 'point' \| 'palm' \| 'fist', hand, start, end, target?, cycles? }` |
| `looks: [{ at, start, end }]` | `at`: `'camera'`, an object id, or a point. Eyes lead, the head follows |
| `expressions: [{ name, amount, start, end }]` | neutral, happy, joy, surprise, sad, angry, laugh; they fade in and out and add up |
| `blinks` | `'auto'` (default), a list of times, or `false` |
| `speech: [{ start, end, text \| phones }]` | Mouth shapes. `phones: [[start, end, 'a'], …]` from your TTS aligner gives exact sync |
| `camera: [{ at, aim, size, angle?, lift? }]` | Orthographic keys, eased (smootherstep) from each key to the next; to HOLD a framing, repeat the key at the time the move should start. `aim`: body, chest, head, table, [x, y, z], or hand (the object of the current take, including while it rests before the grasp and after it is put back, else the gesturing hand, else the left wrist; it follows them, so it moves during a take). `size` = metres across the frame's short side (portrait: the width; visible height = size × 16/9). `angle` = orbit around the aim (0 = front, + = from the character's left) |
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
- Framing: visible height = `size` × 16/9 in portrait 9:16, = `size` in landscape 16:9. Full body with margin
  needs a visible height of ≈ 1.35 × the character's height (portrait `size` ≈ 0.76 × height, landscape ≈ 1.35 ×);
  waist up ≈ 0.75 × height of visible height; a face ≈ 0.45 m; hands and an object ≈ 0.35 m.
- Characters of another height: scale the table (top ≈ 0.5 × height), then put each object at
  y = table top + half its height (a sphere: + radius; a box: + size[1] / 2).

## Quality checklist (look at the stills)

- Hands: fingers on the object, nothing poking through, the object back on its spot at the end.
- Face readable when speaking (camera `chest`/`head`, `angle` within ±0.6).
- No action starts before the character has arrived and turned.
- Text layers (HTML) do not cover the face or the hands at the moments that matter.
- `verify core` shows no `warning`; `CORRECTIVE_STEP` (info) is fine.
