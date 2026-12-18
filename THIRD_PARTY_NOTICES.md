# Third-party notices

Rigo by Mosio includes or adapts the following third-party material. Each notice below must be kept with every copy
of the package (npm tarball, bundles that include Rigo's code, release archives).

## three-procedural-locomotion

- Source: https://github.com/PabloMesquida/three-procedural-locomotion, v0.11.1, commit 03e7c43.
- Use: source copied into `src/adopted/locomotion/` with the `debug/` folder omitted, and compiled into
  `dist/src/adopted/locomotion/`. It backs the opt-in walk of the stylized and cartoon foundations
  (`@usemosio/rigo/locomotion`).
- Origin and changes: `src/adopted/locomotion/ORIGIN.md`.

```
MIT License

Copyright (c) 2026 Pablo Mesquida

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## motion-engine (catalogs)

- Source: https://github.com/lhupyn/motion-engine, commit e564e10.
- Use: the FACS expression catalog and the head-gesture keys, as data in `src/adopted/facs/catalog.json` (copied to
  `dist/src/adopted/facs/catalog.json`). Ideas adapted without code: beat and mood envelopes, speech precedence,
  relaxation, listener reactions.
- Not included: the demo avatar, which is licensed CC BY-NC-SA 4.0 (non-commercial), and any code.
- Origin: `src/adopted/facs/ORIGIN.md`.

```
MIT License

Copyright (c) 2026 lhupyn

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Peer and optional dependencies (not included in the package)

| Package | License | How Rigo uses it |
|---|---|---|
| three (r170–r187) | MIT | Required peer dependency, installed by the user; Rigo's builds keep it external |
| esbuild | MIT | Optional peer: the CLI bundles preview and render pages |
| playwright / Chromium | Apache-2.0 / BSD-style and others | Optional peer: headless capture for `rigo still`, `rigo render` |
| ffmpeg (external binary) | LGPL/GPL | Called as a program for encoding; never linked or shipped |

## References without code

- procedural-arm-rig (apekshik): a behavioural reference for the articulated hand. No license was found and nothing
  was copied.
- FACS sources cited in `src/adopted/facs/catalog.json` (`_sources`): published research on Ekman and Friesen's
  EMFACS and on ARKit–FACS mappings, used as references.

## Assets

The package contains no fonts, images, 3D models or audio. All characters, props and sets are procedural code.
The example projects' audio (`examples/mosio/kopi-terakhir/tools/audio.mjs`) is generated from code. The
documentation images are renders of Rigo's own output.
