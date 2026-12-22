# WhatsApp automation in 20 seconds

Dani is a Sticktoon illustration projected from the Rigo rig in a Three.js scene. A rounded phone follows the right hand. The chat is a scripted example, with no live WhatsApp connection. GSAP controls the HTML graphics and the actor on the same paused timeline.

```js
import {addToTimeline} from '@usemosio/rigo/three'
import {gsap} from 'gsap'
const tl = gsap.timeline({paused:true})
addToTimeline(tl, actor, {duration:20})
tl.time(15.5, true)
```

Use an actor or cast. Optional at, from and to values are in seconds. GSAP is a development dependency for the example. The adapter evaluates the rig even during seeks with callbacks suppressed. See demo.ts for the transforms and socket updates required before drawing. Open Wazapin.html locally for playback or append ?host and call window.renderAt(seconds) for silent frame capture. Mux mix.wav once.

From the repository root with Node 22.18+ and FFmpeg installed, run

```sh
npm ci
npx playwright install chromium
cd examples/automation
node build.mjs --html-only
node check.mjs
node build.mjs
ffmpeg -y -framerate 24 -i frames/%03d.jpg -i mix.wav -c:v libx264 -pix_fmt yuv420p -crf 15 -c:a aac -b:a 128k -movflags faststart Wazapin.mp4
```

Set RIGO_CHROMIUM to use an existing Chromium binary. Edit story.ts for acting and demo.ts for transitions. The included audio and timed phonemes are ready to use. Optional regeneration uses piper-tts 1.9.2 with alignment and NumPy. Download the [Indonesian news_tts medium voice and matching JSON](https://huggingface.co/rhasspy/piper-voices/tree/main/id/id_ID/news_tts/medium). Check the model card before distribution. Run python generate.py /path/to/model.onnx then python sound.py and rebuild. Check phrase lengths after changing the narration. The sound script synthesizes the beat and effects. DM Sans is bundled under the accompanying OFL.

## Retiming and props

In story.ts, speechBeat(line, 0.5, -0.1) schedules a cue 100 ms before the midpoint of a spoken line. Regenerate the timed lines when changing the voice. Look targets and graphic cuts still use the director's timing. The fraction refers to elapsed speech time, not a specific word.

In demo.ts, pinProp returns a function to call after changing the actor transform and phone rotation or scale. The anchor is a point in phone-local units. Leave worldZ unset for full 3D depth. This example places the phone in front of the illustrated card. Rotation stays under GSAP control.
