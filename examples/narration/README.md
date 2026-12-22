# Timed narration with three actors

This example uses one synthetic Indonesian recording, one speech track and one set of Rigo cues. Only the character changes. The moving labels show the phrase's selected pose, including during the return to idle. No language model is required at playback.

## Authoring

Give the host agent a transcript with phrase times and scene context. Ask it to add an optional intent per phrase. A greeting can be written as a question. Use the intent to override the simple Indonesian fallback.

```ts
import {planNarration} from '@usemosio/rigo/scene'
const speech = [
  {text:'Apa kabar?',start:0.4,end:1.7,intent:'greet'},
  {text:'Aku nggak tahu.',start:2,end:3.5}
] as const
const {acting,plan} = planNarration(speech)
// Pass speech and acting to each actor. Inspect plan for pose and source.
```

Allowed hints are greet, search, unsure, explain, discover, warn and quiet. Use one phrase per non-overlapping interval, in seconds. The fallback uses lexical patterns. It can miss sarcasm, quoted speech and object references. A neutral statement defaults to present. It never invents spatial targets. Author pointing and gaze through the actor's actions and looks, and give task-specific movement space with quiet. Use phone timing from the actual recording for accurate lips.

## Reproduce

Install dependencies at the repository root with npm ci. Install Chromium with npx playwright install chromium or set RIGO_CHROMIUM to a Chromium executable. From examples/narration run

```sh
node build.mjs
ffmpeg -framerate 30 -i frames/%03d.jpg -i voice.wav -c:v libx264 -pix_fmt yuv420p -crf 15 -c:a aac -movflags faststart Rigo-Narasi.mp4
```

Open Rigo-Narasi.html and press Putar + suara. For external playback use ?host and call window.renderAt(seconds) with the host timeline. Play voice.wav once in the host. No frame sequence is required by the HTML.

The recording uses [Piper Indonesian news_tts medium](https://huggingface.co/rhasspy/piper-voices/tree/main/id/id_ID/news_tts/medium). To change the lines, edit generate.py, install piper-tts[alignment]==1.9.2 and run python generate.py /path/to/model.onnx with the adjacent .onnx.json file. Rebuild after regenerating both voice.ts and voice.wav. The script checks that each recording fits before the next line. The example is fixed at 15 seconds.
