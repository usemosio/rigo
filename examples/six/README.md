# Six performers, one voice

Use the root package to build a serializable Sticktoon character. Turn on personality in cartoon acting for each actor that should interpret the common performance.

```ts
import { mascot } from '@usemosio/rigo'
import { scene, planNarration } from '@usemosio/rigo/scene'

const character = mascot({
  id: 'Nina', body: 'short', hair: 'bun', glasses: true,
  outfit: 'hoodie', color: '#be6589', personality: 'shy'
})
const speech = [{start: 0.4, end: 2.1, text: 'Apa kabar?', intent: 'greet'}] as const
const { acting } = planNarration(speech)
const shot = scene({
  duration: 3, character, speech,
  acting: {...acting, usePersonality: true, protectFace: true, timing: 'smooth'}
})
```

The compact API supports short, regular and tall bodies. Use sticktoonCharacter for full costume details. The six examples use confident, shy, energetic, lazy, serious and clumsy. You can also supply traits in the range 0 to 1. Energy changes response time, confidence affects posture and reach, tension affects arm folding, and expressiveness affects amplitude. Low confidence and high expressiveness add a decaying tilt. Existing scenes keep their previous acting unless usePersonality is enabled. Explicit acting energy overrides the derived transition speed. Speech and phoneme times stay fixed. The six performers are scripted to stand, greet, think, explain, find an idea and emphasize a warning.

## Test the difference

Open Rigo-Six.html in a WebGL2 browser and press Putar + suara. Choose Uji gerak to reload the same scene with identical appearances and no personality labels. Actor order stays fixed. The comparison isolates motion differences. It does not measure human recognition of personality labels.

This example imports the same phrase plan and Indonesian phoneme track as the earlier narration example. The included voice.wav is the same synthetic [Piper news_tts medium recording](https://huggingface.co/rhasspy/piper-voices/tree/main/id/id_ID/news_tts/medium). If you change the recording, regenerate the paired timings in examples/narration and copy the new WAV here. Use one audio track for the entire scene.

## Build

Run npm ci at the root and install Chromium via npx playwright install chromium or set RIGO_CHROMIUM. From examples/six run

```sh
node build.mjs --html-only
node check.mjs
node build.mjs
ffmpeg -framerate 24 -i finished/%03d.jpg -i voice.wav -c:v libx264 -pix_fmt yuv420p -crf 15 -c:a aac -movflags faststart Rigo-Six.mp4
```

For embedding use ?host and drive window.renderAt(seconds) from the host timeline. The MP4 export uses 24 fps. The automated test samples at 30 fps. Run node --conditions=source --test test/six.test.ts at the repository root.
