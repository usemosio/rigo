# Catatan Naya — Kunci motor di mana?

A 15-second Indonesian short built with one Rigo Sticktoon, Three.js, HTML and GSAP. The animated gold key is a graphic reveal, not a hand pickup. The turn is an authored rotation of the actor group. It tests camera-relative drawing, not planted-foot turning. The narration and absolute phonemes come from ../narration. The original beat and effects use Python's standard library. DM Sans and its license are in ../automation.

Run from the repository root with Node 22.18+, Python 3 and FFmpeg.

```sh
npm ci
npx playwright install chromium
cd examples/pocket
python3 sound.py
node build.mjs --html-only
node check.mjs
node build.mjs
ffmpeg -y -framerate 24 -i frames/%03d.jpg -i mix.wav -c:v libx264 -crf 15 -pix_fmt yuv420p -c:a aac -b:a 128k -movflags faststart Pocket.mp4
```

Set RIGO_CHROMIUM to use an existing Chromium binary. Open Pocket.html offline or call window.draw(seconds) before capture. Mix the audio once. window.inspect(seconds) checks the last drawn frame. The build prints warnings with frame number, time, element ID, pixel count and fraction of the visible rectangle covered.

## Reusing the APIs

```ts
import {importAlignment, visualDiagnostics} from '@usemosio/rigo/scene'

const speech = importAlignment([{
  start: 0, end: 750, text: 'Hai Naya',
  words: [{word:'Hai',start:0,end:230},{word:'Naya',start:350,end:750}]
}], {unit:'ms', offset:0.4})

const inspect = visualDiagnostics(renderer.domElement)
// After rendering a transparent layer, before clearing it
const hits = inspect(seconds, Array.from(document.querySelectorAll('[data-safe]')))
```

Pass speech directly to scene. Use absolute timestamps from the same recording, in seconds by default. Offset is always seconds. Choose either words or phones per line. Each phone is [start,end,label]. Phone timing is retained. Word timing estimates mouth movement within each word and keeps the gaps. The importer does not transcribe audio.

Use a transparent canvas containing only the parts you want to check. This example includes both Naya and the key. Diagnostics compare visible layer alpha with CSS bounding rectangles, including whitespace. Protect individual lines and props for tighter checks. This cannot infer z-order, diagnose collisions inside the same layer or automatically move text. Readback costs make this best suited to offline checks. The lower-level auditAlpha accepts top-left RGBA buffers and rectangles in backing pixels.

The turnaround at 3.55–5.45 seconds exercises hair, face and garment transitions. The DOM points at the table and the closing headline use the frontal orthographic view.
