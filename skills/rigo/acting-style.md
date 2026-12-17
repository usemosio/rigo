# Cartoon acting (`acting`, Experimental)

Motion alone reads stiff in an animated video: characters stand still between actions and everything moves at a
human pace. `acting` adds a performance layer:
- a pose on every phrase of speech;
- pose-to-pose timing (anticipation, a fast move, overshoot, then a hold that keeps breathing);
- nods and brow pops on stressed words;
- squash and stretch;
- expressive faces and fingers;
- overlapping action (default on):
  - the shoulder leads and the elbow follows about 0.05 s later;
  - the hand follows later still, and the fingers close one after another;
  - the arm that moves less starts slightly after the other one;
  - the hand travels on an outward arc.

  Set `overlap: false` to move every joint together.

Legs, walking and object handling stay with the motion system. A hand that is busy with a scripted action is left
alone.

```ts
scene({ duration: 12, character: arif, speech: LINES, acting: 'cartoon' })          // automatic, from the speech
actors: { joni: { character: joni, speech, acting: 'cartoon' }, … }                   // per actor
```

## Directing it

```ts
acting: {
  style: 'cartoon',
  energy: 1.2,                                   // 0–1.5: size and speed of the acting (default 1)
  auto: true,                                    // poses from the speech (default); false = only your cues
  cues: [{ pose: 'shrug', at: 3.1 }, { pose: 'idea', at: 8.7, hold: 1.2 }],   // explicit poses win over automatic ones
  poses: { salute: { L: { abd: 0.13, flex: 0.12, elbow: 0.32 }, R: { abd: 0.9, flex: 1.9, elbow: 2.2, twist: 0.4, hand: 'open' }, nod: -0.05, face: { smile: 0.4 } } },
  keywords: [{ words: ['siap', 'komandan'], pose: 'salute' }],                  // checked before the built-in words
  talk: ['explain', 'present', 'count'],         // what plain phrases cycle through
}
```

- **Built-in poses** (`ACTING_POSE_NAMES` from `@usemosio/rigo/scene`): idle, present, presentBoth, idea, shrug,
  explain, emphasis, think, leanIn, surprise, sleepy, proud, wave, count.
- **Built-in keywords** (Indonesian and English):
  - ide / idea / genius → idea
  - tidur / sleep → sleepy
  - aneh / tiba / wow / lho → surprise
  - kenapa / why / mungkin → think
  - rahasia / secret → leanIn
  - pertama / satu / first → count
  - halo / hai → wave
  - harus / penting / jangan → emphasis
  - a `?` → shrug
  - a `!` → emphasis
- **Validation.** `scene()` refuses unknown pose names (with "did you mean"), out-of-range angles, cue times outside
  the scene, and keywords that point at no pose.
- **`hold`** returns to idle after that many seconds. Without it, a pose lasts until the next cue. Phrases that hit
  the same keyword keep the pose.

## Calm acting and holding an object

`timing: 'smooth'` replaces the snappy cartoon moves with slow eased ones (about 0.6 s, no anticipation or
overshoot). Use it for calm characters, and whenever a hand holds something. To just *hold* an object:

```ts
actions: [{ object: 'kopi', hand: 'L', use: 'show', start: 0.4, end: 9.6, present: { offset: [-0.1, -0.1, -0.1] } }],
acting: { style: 'cartoon', timing: 'smooth', auto: false, cues: [{ pose: 'present', at: 1.9 }, { pose: 'shrug', at: 3.0 }, { pose: 'count', at: 4.1 }] },
```

- An action longer than 6 s keeps a natural reach, lift, lowering and return, and spends the rest holding.
- `present.offset` (metres, actor's frame: x to the actor's left, y up, z forward) moves the held object; a
  small negative x and z bring it in front of the chest.
- The free hand acts with the cues. The holding hand is left to the grip, and the object follows the hand when the
  body leans.
- Pick poses whose path does not cross the face or the table: present, shrug, count and proud work well
  one-handed behind a counter.
- Put the table top at about half the character's height. Start the character at the spot the engine picks (one run
  with `walks: [{ to: 'table', at: 0 }]` tells you where), so no step is needed.

## Making a pose (plain JSON, radians)

| Field | Meaning (the actor faces the camera at yaw 0) |
|---|---|
| `L`, `R` | Each arm: `abd` out to the side (0 hanging, 1.57 horizontal), `flex` forward/up (0 hanging, 1.57 pointing forward, 2.5 up), `elbow` bend (0 straight, 2.3 hand to chin), `twist` upper-arm rotation (+ outward: palms and forearms turn out; − inward: forearm across the body), `hand`: relaxed / open / spread / point / fist |
| `lean` | Forward (+) / back (−), about ±0.25 |
| `tilt`, `turn` | Body side tilt and turn (+ towards the actor's left) |
| `nod`, `headTilt`, `headTurn` | Head down (+) / up (−), tilt and turn (+ towards the actor's left) |
| `face` | Channels added on top: `brow.L`, `brow.R` (−1…1), `browAngle` (+ angry, − worried), `smile`, `eye.x`, `eye.y`, `lid.L`, `lid.R`, `mouth.open`, `mouth.round` |
| `stretch` | Body stretch (+) / squash (−), about ±0.08 |

Some proven combinations:
- **Hand to chin:** `{ abd: 0.12, flex: 1.25, elbow: 2.35, hand: 'point' }`.
- **Hands on hips:** `{ abd: 0.8, flex: -0.15, elbow: 1.95, twist: -1.35, hand: 'fist' }` on both arms.
- **Wave:** `{ abd: 1.3, flex: 0.15, elbow: 1.5, twist: 1.45, hand: 'open' }`.
- **Palms-up shrug:** `{ abd: 0.6, flex: 0.25, elbow: 1.45, twist: 1.0, hand: 'open' }`.

Keep the hands off the head and belly: about `abd` ≥ 0.2 when the arm crosses the body, and more on round
characters.

**Always check new poses visually.** Hold each pose for a second with `auto: false` and
`cues: names.map((pose, i) => ({ pose, at: i }))`, then take stills a little after each second.
