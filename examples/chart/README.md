# HTML chart benchmark

Three Sticktoon characters use one direction function in story.ts, one Indonesian audio track and one set of phone intervals. The example sales numbers are fictional. The visual guide extends the wrist direction to the selected bar. Reaching a distant bar is a pointing task, not a physical grasp.

## Use from another HTML timeline

Open Rigo-Chart.html?host, call window.renderAt(seconds) for each frame and play voice.wav once on the host clock. GSAP can tween a plain object from 0 to 15 with linear ease and call renderAt from onUpdate. No frame atlas is required.

For another composition import screenTarget from @usemosio/rigo/scene. After layout, pass the target and panel bounding rectangles, logical width and height, the projected scene origin in panel pixels, pixelsPerUnit and an optional normalized anchor. Use [0.5,0] for the top center. Pass the resulting point into acting.screenPoints and author looks separately. Use the arm on the same side as the target. An actor facing the viewer points screen right with L. Set acting.protectFace to true for the projected forearm check and safer idea and emphasis poses.

The current adapter assumes a front orthographic view. It measures the final bar geometry once before scale animations. Recompute after structural layout changes. It does not track freely moving HTML nodes or solve arbitrary camera angles. The guide uses the projected wrist after approach scaling. The arm aims at the final chart coordinates. During approach the perspective effect can shift the wrist relative to the guide. Explicit joint overrides, posture and two-hand tasks run later and can change the result.

## Rebuild

Run npm ci at the repository root with Node 24. Install Chromium with npx playwright install chromium or set RIGO_CHROMIUM. From this folder run

```sh
node build.mjs --html-only
node check.mjs
node build.mjs
ffmpeg -framerate 30 -i final-frames/%03d.jpg -i voice.wav -c:v libx264 -pix_fmt yuv420p -crf 15 -c:a aac -movflags faststart Rigo-Chart.mp4
```

The included audio is synthetic [Piper Indonesian news_tts medium](https://huggingface.co/rhasspy/piper-voices/tree/main/id/id_ID/news_tts/medium). For a different recording, install piper-tts[alignment]==1.9.2, edit generate.py and run python generate.py /path/to/model.onnx with the .onnx.json config alongside it. Keep voice.ts and voice.wav together. Retiming requires updating cue intervals in story.ts and chart reveal times in demo.ts.

Run node --conditions=source --test test/chart.test.ts from the repository root. The tests measure projected forearm distance and wrist travel in rig coordinates before canvas scaling. They also replay the earlier narration's idea pose.
