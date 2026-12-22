# Parcel sizes and camera angles

Run npm ci in the repository root. Install Chromium with npx playwright install chromium or set RIGO_CHROMIUM. In this folder run

```sh
node build.mjs
node matrix.mjs
node --conditions=source audit.ts
ffmpeg -framerate 24 -i frames/%03d.jpg -i voice.wav -c:v libx264 -pix_fmt yuv420p -crf 15 -c:a aac -movflags faststart Rigo-Orbit.mp4
ffmpeg -framerate 24 -i matrix/%03d.jpg -c:v libx264 -pix_fmt yuv420p -crf 15 -movflags faststart Rigo-Orbit-Matrix.mp4
```

The demo imports the cast, script and lip timings from examples/express. It reuses the same synthetic Indonesian Piper recording. Sizes in centimetres are 23 × 20 × 19, 35 × 30 × 28 and 49 × 40 × 36 (width × height × depth). Height sets the box center so the base rests on the floor.

Rigo-Orbit.html lets you lock the camera to the shot's reference heading and select a size across all performers. The heading changes with each scene phase. The camera uses orthographic projection at 0, 45, 90 and 180 degrees relative to the shot. A rear view can naturally conceal the parcel. Props beyond 2.1 metres from the pelvis are culled to keep distant parcels off the feet. Native Sticktoon drawing receives the 3D pose, camera vectors and projected parcel layers. The actor's near hand is drawn over the parcel when appropriate.

The silent matrix shows 11.5 to 14 seconds for each actor. The numeric audit reports size index, character, largest wrist-to-anchor distance, minimum visible mouth-center clearance over the box, frame of closest clearance and frame of largest wrist offset. Distances are in metres. Clearance uses the Sticktoon mouth center projected from the head and excludes hidden mouths. It is not a silhouette collision test. The sample validates this scene and the three tested sizes.
