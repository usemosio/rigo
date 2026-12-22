# The last parcel

A 15-second benchmark with six performers, one scene script, one Indonesian audio track and one phoneme track. The cast definitions are shared with examples/six. All actors walk to the same mark, react, sprint to a second mark, crouch, lift and hold the same size parcel. The scene evaluates each actor independently and tiles the results into a comparison.

## Playback

Open Rigo-Stride.html in a WebGL2 browser and press Putar + suara. Uji gerak reloads with the same appearance and proportions for all six actors. The positions are unchanged. Compare the top left and bottom middle characters for confident and serious. Add ?host to drive window.renderAt(seconds) from a host timeline, with the included WAV playing once.

## Motion

The character's personality is read when acting.usePersonality is true. Confidence and tension affect eyebrow angle, squint, posture and smile. The travel schedule stays fixed. Cadence changes print spacing, swing duration and sprint cycle length. Sprint reach scales inversely with cadence to keep the contact tangent. Energy and expressiveness scale arm drive. The two-hand layer eases the parcel between common grip and lift times according to energy, with a closer hold and a less pronounced crouch lean for personality-enabled actors. It solves the arms after computing the current parcel transform.

The presenter layout follows the pelvis. Ground ticks show travel in each panel. The near hand is composited from the wrist and elbow projection to keep it visible over the solid parcel. With protectFace enabled, the torso rises earlier, the head follows the body heading during the crouch and shorter actors hold the parcel a little lower. There is no general prop occlusion solver here.

## Build

Install dependencies with npm ci at the root using Node 24. Install Chromium with npx playwright install chromium or set RIGO_CHROMIUM. From this folder run

```sh
node build.mjs --html-only
node check.mjs
node build.mjs
ffmpeg -framerate 24 -i stride-frames/%03d.jpg -i voice.wav -c:v libx264 -pix_fmt yuv420p -crf 15 -c:a aac -movflags faststart Rigo-Stride.mp4
```

The synthetic recording uses [Piper Indonesian news_tts medium](https://huggingface.co/rhasspy/piper-voices/tree/main/id/id_ID/news_tts/medium). To synthesize a new track, install piper-tts[alignment]==1.9.2, place the matching .onnx.json beside the ONNX model and run python generate.py /path/to/model.onnx. The generated recording varies between runs. Keep voice.ts and voice.wav together.

From the repository root run node --conditions=source --test test/express.test.ts. This samples both modes at export timestamps, verifies matching visemes, checks motion and tests wrist distance from the two grip anchors during lifting and holding. Wrist centers are offset from the surface by design. These measurements are not a human recognition test.


Run `node --conditions=source audit.ts` and `node --conditions=source audit.ts blind` here. The audit measures vertical clearance from the estimated mouth center to the parcel top at 24 fps. It records ankle lift events with a 16 mm threshold and 8 mm reset. These are sampled motion signatures, not a count of all foot contacts. The test checks all six signatures are distinct in both walking and running. Clearance assumes the benchmark camera and parcel geometry.
