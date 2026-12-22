# One voice, three actors

Run npm ci at the repository root. Install Chromium with npx playwright install chromium or set RIGO_CHROMIUM to its path. Run these commands in this directory.

```sh
node build.mjs
ffmpeg -framerate 30 -i frames/%03d.jpg -i voice.wav -c:v libx264 -pix_fmt yuv420p -crf 15 -c:a aac -movflags faststart Rigo-Voice.mp4
```

Open Rigo-Voice.html and press Putar + suara. The audio clock drives the canvas. For an external timeline open with ?host, call window.renderAt(seconds) and play voice.wav once on the host timeline.

All three actors use direct(character) from story.ts. The 1.3 second warm-up is applied once to all scene cues. Keep voice.ts and voice.wav paired. Phone intervals drive lip sync. Speech beats are absolute seconds in the scene and mark selected stressed words. Use cartoon acting with auto disabled for just these accents. A pointing hand stays assigned. The cameraReturn reaction assumes a near-profile look (about 63 degrees) and a front-facing torso. Side L means the actor's left, screen right here. Schedule a camera look during the reaction so the gaze holds after release.

## Optional new recording

The synthetic voice uses [Piper id_ID news_tts medium](https://huggingface.co/rhasspy/piper-voices/tree/main/id/id_ID/news_tts/medium). Download the ONNX file and adjacent .onnx.json. With piper-tts 1.9.2 installed, edit script in generate.py and run python generate.py /path/to/model.onnx. The last list per line selects zero-based word indices for emphasis. Synthesis varies between runs. Recheck accent times and staging after replacing the recording. The benchmark works offline without Python or the voice model.
