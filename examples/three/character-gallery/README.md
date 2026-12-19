# Character gallery: twelve original characters in one Three.js world

3D figures built from Rigo foundations and parts (voxel Kubo and Bata with custom `definePart` eyes, sprouts and a block
cap; Robo with an antenna and a screen face; Bu Tanah in clay shading; Rimba in low-poly; Nila in toon) stand next to
drawn 2D cards from `STICK_STYLES` (paper cut, rubber hose, noir hood, silhouette, caveman, meme) on one lit stage.
Each greets the camera with its own expression and pose as the camera dollies past. Walking is left as is.

```bash
npx esbuild examples/three/character-gallery/main.ts --bundle --format=iife --conditions=source --loader:.json=json --outfile=examples/three/character-gallery/app.js
node examples/three/character-gallery/render.mjs
ffmpeg -framerate 30 -i frames/f%04d.png -c:v libx264 -pix_fmt yuv420p gallery.mp4
```
