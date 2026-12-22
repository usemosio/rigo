# Rigo / one scene, three actors

The same script, prop, camera, seed and scale run three times. Only the character spec changes. Adi, Luna and Rio come from ../native-sprint/story.ts. All three use the Sticktoon rig family. No image sequences are used by the runtime.

From the Rigo repo root after npm ci (Node 24), run

```sh
node --conditions=source --test test/acting-benchmark.test.ts
node --conditions=source examples/acting-benchmark/audit.ts
cd examples/acting-benchmark
node build.mjs
ffmpeg -framerate 30 -i frames/%03d.jpg -c:v libx264 -crf 15 -pix_fmt yuv420p -movflags faststart Rigo-Acting-15s.mp4
```

Install Playwright Chromium first or supply RIGO_CHROMIUM. Use node build.mjs test for a small contact sheet selection. Open the generated HTML offline or append ?host and call window.renderAt(seconds) from an external timeline. WebGL2 required. The edit runs from 0 to 15 seconds after 1.3 seconds of simulation warm-up. Text drives the mouth, no audio synthesizer is included. The chart, shadows, time labels and camera live in demo.ts. No joint corrections or per-actor paths live there.

## Directing

Set motionStyle to 'cartoon' at scene or actor level to default both walkStyle and acting. Explicit controls win at the same level. This is the first profile. It reuses existing gestures, speech and expressions. The 'sprint' pace currently selects the same articulated sprint as 'cartoon-sprint'. The 'run' pace remains a jog. For strict segment starts use chain:false. A two-handed carry with holdToEnd:true needs end equal to scene duration and no place.

## Reading audit.ts

All frame indices are zero-based at 30 fps. Arrival is the first pelvis x above -5 cm. Turn is the first sample after 2s with absolute pelvis quaternion y below .13, a facing proxy for this scene. Exit is the pelvis past the right edge, not necessarily the full drawing. Air counts frames with both soles over 2 cm in the first two seconds.

Pairs are [p95, maximum]. Foot motion tracks horizontal displacement when successive sole heights are below 1 cm, including pivots. Lift covers 11.7 to 12.3 seconds, carry continues to the last frame. Gap is unsigned distance outside the oriented box, zero inside. It cannot detect penetration. Hand center estimates the renderer's wrist extension before projection. Target error is distance from each grip socket to its intended side contact. Pointing measures only the horizontal gap from the estimated hand center to the near chart edge between 6.5 and 7.75 seconds at 1200 × 720. Pointing need not touch the chart. The metric indicates inconsistent framing, not IK failure by itself.

## Limits

The actors turn at different speeds. A single depth layer can hide the near hand behind the prop. Shock uses expression and head cues, not a custom full-body reaction. Stop uses existing locomotion braking. Point direction, palm readability and grip penetration still require visual review. No motion blur is applied so these issues stay visible.

## Double take

Set actor.acting to the following object. Times are simulation seconds, so add the warm-up to edit time as in story.ts.

```ts
{ style: 'cartoon', reactions: [{kind:'doubleTake', side:'L', at:7.94+lead, duration:.92}] }
```

Start while looking at the subject. L means the actor's left (screen right for a front-facing character). The head glances away and returns. Shoulders and arms follow, yielding to assigned hands. Pair with an expression for the face. The preset does not move the feet or synthesize audio. Avoid overlapping reactions. Walking or directed head overrides may mask this upper-body layer.
