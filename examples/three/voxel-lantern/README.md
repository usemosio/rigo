# Lentera: a voxel-world night in plain Three.js

Rigo poses a real 3D block character: the `blocky` foundation with a cube head, plus two custom parts made with
`definePart` (square eyes that blink, two hair sprouts). The app owns everything else: a world built from cubes, moonlight,
a lantern carrying its own point light (it follows `actor.socket('grip.R')`), fog, fireflies, soft shadows and bloom.
Every frame is a pure function of time.

```bash
npx esbuild examples/three/voxel-lantern/main.ts --bundle --format=iife --conditions=source --loader:.json=json --outfile=examples/three/voxel-lantern/app.js
node examples/three/voxel-lantern/render.mjs          # frames/ (or: node render.mjs 2,6.8 for stills)
ffmpeg -framerate 30 -i frames/f%04d.png -c:v libx264 -pix_fmt yuv420p lentera.mp4
```
