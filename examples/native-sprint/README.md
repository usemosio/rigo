# Native Cartoon Sprint

Use the scene API with an articulated biped such as Sticktoon Classic. Inspect
`capabilities(hero).walkPaces.includes('cartoon-sprint')` first. One reusable directive drives all three characters.

```ts
const sprint = { at: 0, to: [12, 0], pace: 'cartoon-sprint' } as const
const story = scene({
  duration: 13, fps: 30,
  actors: { runner: { character: hero, start: { at: [-9, 0], facing: Math.PI/2 }, walks: [sprint] } }
})
const cast = createCast(story)
world.add(cast.object)
cast.evaluate(2.1 + seconds)
```

The preset uses Rigo's own motion path, leg lengths, distance phase, two-bone IK and free-arm weights.
It blends in above 2.1 leg lengths per second and reaches full strength at 3.7.
A short path may finish before reaching full sprint. The demo samples six seconds starting at 2.1 seconds,
after acceleration. The three side-on tracking panels share one camera scale and timeline. Runners have
different speeds and stride periods. No actor-specific timing, pose corrections, sprites or external animation data.
Sticktoon draws the evaluated skeleton on a camera-facing card. This experiment tests sustained running
on three Sticktoon bodies. Sharp turns, loads, other foundations and start/stop polish need separate evaluation.

From the repo root with Node 24 and installed dependencies:

```sh
node --conditions=source --test test/native-sprint.test.ts
node --conditions=source examples/native-sprint/check.ts
cd examples/native-sprint
node build.mjs
ffmpeg -framerate 30 -i frames/%03d.jpg -pix_fmt yuv420p -c:v libx264 -crf 15 demo.mp4
```

Use Playwright Chromium or set RIGO_CHROMIUM to a WebGL2-capable Chromium executable.
The HTML preview is bundled locally with esbuild and needs WebGL2. Add ?host to disable autoplay
and call window.renderAt(seconds, samples) within the six-second window. Use one sample for interactive
playback or six for the motion-blurred render. The script exports four seconds (120 frames).
The test build writes JPEG stills in the same folder. Run the full build again before encoding.
