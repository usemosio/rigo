# Rigo by Mosio

[Pocket short](examples/pocket) combines timed speech import, a rotating mascot and frame-by-frame overlap checks.

**Procedural character animation for programmatic video.** Original characters that walk, talk, react, look at each
other and hand things over, inside your own Three.js scene. Every frame is deterministic, so any frame renders the
same in any order.

![Kopi Terakhir: four Rigo characters in one Three.js world, rendered with Mosio](docs/media/kopi-terakhir.gif)

*"Kopi Terakhir": four characters, two handovers, close-ups and dialogue. 26 s, rendered with
[Mosio](https://mosio.ai) ([MP4](docs/media/kopi-terakhir.mp4), [source](examples/mosio/kopi-terakhir)).*

[WhatsApp automation explainer](examples/automation) uses one Rigo actor, a Three.js phone and GSAP typography with lip-synced Indonesian narration.

Rigo does for character animation what GSAP does for tweening in JavaScript. It handles the hard parts:
- walking and foot planting;
- reaching, grasping and handing objects between characters;
- gaze, expressions, lip-sync and acting.

You keep the renderer, camera, lights, materials and timeline. Rigo adds ordinary `THREE.Group`s and poses them when
you ask.

## A minute to first frame

```ts
import * as THREE from 'three'
import { createCast } from '@usemosio/rigo/three'
import { scene } from '@usemosio/rigo/scene'
import { generateCharacter } from '@usemosio/rigo'

const a = generateCharacter({ foundation: 'cartoon', seed: 'vite-a' }).spec
const b = generateCharacter({ foundation: 'blocky', seed: 'vite-b' }).spec
const story = scene({ duration: 4, actors: {
  a: { character: a, start: { at: [-0.6, 0], facing: 1.2 }, speech: [{ start: 0.5, end: 2, text: 'Halo dari Vite!' }],
       expressions: [{ name: 'happy', start: 0, end: 4 }], looks: [{ at: { actor: 'b' }, start: 0, end: 4 }] },
  b: { character: b, start: { at: [0.6, 0], facing: -1.2 }, listen: true, actions: [{ gesture: 'wave', start: 2.2, end: 3.6 }] },
} })

const cast = createCast(story)   // plans the motion once
yourScene.add(cast.object)       // an ordinary THREE.Group in your scene

cast.evaluate(t)                 // pose everyone for time t (seconds), in any order
renderer.render(yourScene, yourCamera)
```

This is the exact app that `tools/vite-clean.ts` builds with Vite from a clean folder and renders on every release
check. Its output:

![The minimal example rendered by a Vite production build](docs/rc/evidence/vite-frame.jpg)

## Install

```bash
npm install @usemosio/rigo three
```

- `three` is a peer dependency (r170–r187, tested with r172 and r187), so your app and Rigo share one copy.
- The package is ESM with TypeScript types. The library runs in browsers. The `rigo` CLI (preview, still, render,
  verify) needs Node ≥ 20.19, ffmpeg and Playwright's Chromium.

> **Alpha.** The package is not on npm yet. Until it is, install the tarball from a release or from `npm pack` in this
> repository.

## With an AI coding agent

Rigo ships a skill for coding agents such as Claude Code and Codex: `node_modules/@usemosio/rigo/skills/rigo/SKILL.md`.
Point your agent at it. It explains how to:
- generate or design characters;
- put them into an existing Three.js scene;
- direct dialogue, expressions and objects;
- render, look at stills and revise.

Diagnostics name the field to fix, for example "shoulders 1.08 m apart; bring them within 0.88 m".

## Four foundations, endless characters

![Twelve original characters, three per foundation](docs/media/characters.jpg)

| Foundation | Look | Motion |
|---|---|---|
| `stylized` | Soft-shaded rounded 3D | Full: articulated hands, object handling and handovers |
| `cartoon` | Flat colour, ink outline, big eyes | Full |
| `stickman` | Ink lines; bean-head variant | Gestures, walking, expressions; holds objects on the hand socket |
| `blocky` | Modular boxes with box hair | Gestures, walking, expressions; holds objects on the hand socket |
| `flat2d` | Drawn 2D: ink-line limbs, bean body, on a card facing the camera | Full (same rig and motion as cartoon) |
| `sticktoon` | Sticktoon Classic: round head, dot eyes, costume presets (detective, scientist, chef…) | Full |

**36 built-in characters** (twelve families × three variations), ready to use: `builtinCharacter('kubo')`, `'robo-medis'`,
`'nila-merah'`, `'selang-topi'`, `'malam-bara'`… 3D voxel, robot, clay, low-poly and toon figures, and drawn paper-cut,
rubber-hose, noir, silhouette, caveman and meme cards. See `docs/API.md` (Built-in characters).

Use [mascot and cartoon personality](examples/six/README.md) to give six actors the same speech and gestures. Set `acting.usePersonality` to vary posture, arm timing and gesture size.

A character is versioned plain JSON. Generate one from a seed or set any field yourself:

```ts
import { generateCharacter, fromFoundation, saveCharacter, capabilities } from '@usemosio/rigo'
const kid = generateCharacter({ foundation: 'stylized', seed: 42 }).spec
const ratna = fromFoundation('stylized', { id: 'bu-ratna', personality: 'elderly', hair: { style: 'bun', color: '#b8b2aa' },
  top: { kind: 'kebaya', pattern: 'batik', color: '#8a5a2b' }, bottom: { kind: 'long-skirt' } })
saveCharacter(ratna)                         // stable JSON to keep across episodes
capabilities(ratna).actions.drink.support    // 'full' | 'simplified' | 'unsupported'
```

The generator (v3) works from design archetypes: kid, young adult, professional, elder, traditional, creative and
sporty. Each gives a coherent outfit, a natural hair colour and age cues; the same seed always gives the same
character. The twelve above are in [examples/gallery](examples/gallery/characters.ts).

## Multi-character storytelling

```ts
actors: {
  joni: { character: joni, actions: [{ object: 'kopi', hand: 'R', start: 5.6, end: 10.6, give: { actor: 'rina' } }] },
  rina: { character: rina, listen: true, actions: [{ object: 'kopi', hand: 'R', from: 'joni', end: 13.8 }],
          expressions: [{ name: 'curious', start: 2, end: 4 }, { name: 'wink', start: 12 }],
          head: [{ gesture: 'nod', at: 11 }], speech: [{ start: 4.8, end: 5.8, text: 'Satu, Mas!' }] },
}
```

Characters share one world. They can:
- look at, point at and walk towards each other;
- hand objects over (the receiver's start is worked out for you, and ownership changes exactly once);
- listen while someone else speaks (gaze, nods, brow flashes);
- act with 40 FACS expressions, head gestures and a cartoon acting layer.

When a scene cannot work, the diagnostics say so and name the fix: actors passing through each other, a body inside
the table, or a handover out of reach.

## Creative freedom

Three levels of control, mixed freely:

1. **Semantic.** Walks, gestures, object actions, expressions, speech and `listen`.
2. **Creative direction.**
   - Acting: `energy`, `timing`, `overlap`, custom poses and keyword rules.
   - Expressions: `amount`, or your own Action Unit mixes.
   - Personality, proportions and every field of the character schema.
3. **Custom control.** `faceKeys` and `poseKeys` key any face channel or joint. They win over procedural motion, then
   blend back, and include squash and stretch through `body.stretch`.

You can also use Rigo's skeleton evaluation, IK, hand solver and expression channels with your own geometry and
shaders. [examples/three/custom-character.ts](examples/three/custom-character.ts) builds "Lumo", a desk-lamp robot
with no Rigo look at all. Precedence and supported extension points: [docs/API.md](docs/API.md#levels-of-control-and-extension-points-v55).

## Mosio

[Mosio](https://mosio.ai) is the production environment Rigo is made for. A Mosio scene adds Rigo's cast to its
`mosio-three` world, and Mosio's timeline drives `cast.evaluate(t)`. Captions, music and voice stay in Mosio. Complete
projects:
- [examples/mosio/kopi-terakhir](examples/mosio/kopi-terakhir);
- [examples/mosio/warung-kopi](examples/mosio/warung-kopi).

Rigo does not depend on Mosio: the same story runs in a plain Three.js app
([examples/three/vanilla-kopi](examples/three/vanilla-kopi)).

## Documentation

| | |
|---|---|
| [docs/API.md](docs/API.md) | Public API, contract v1, precedence, extension points |
| [skills/rigo/SKILL.md](skills/rigo/SKILL.md) | The agent skill (also useful for humans) |
| [docs/CHARACTER-SCHEMA.md](docs/CHARACTER-SCHEMA.md) | Every character field, range and rule |
| [docs/INSTALL.md](docs/INSTALL.md) | Requirements and the CLI |
| [docs/SDK.md](docs/SDK.md) | The lower-level shot API |

## Examples

| Example | Shows |
|---|---|
| [examples/mosio/kopi-terakhir](examples/mosio/kopi-terakhir) | Four characters, handovers, close-ups, captions, generated audio (Mosio) |
| [examples/three/vanilla-kopi](examples/three/vanilla-kopi) | The same story in a plain Three.js app |
| [examples/three/custom-character.ts](examples/three/custom-character.ts) | An original character with your own geometry and shader |
| [examples/acting/dialog.scene.ts](examples/acting/dialog.scene.ts) | Expressive dialogue: FACS expressions, head gestures, listening |
| [examples/gallery](examples/gallery) | Twelve characters from the customization API |
| [examples/three/shop.ts](examples/three/shop.ts) | A minimal Three.js shop scene |

## Performance and limitations

Measured on a 4-vCPU cloud machine with a software GPU ([details](docs/v55/PERFORMANCE.md)):
- Evaluating four characters costs about 1.2 ms per frame.
- Rendering costs whatever your scene costs.
- Planning runs once per scene: about 1–2 s, or 8–10 s with object handovers.

Current limits:
- Characters do not steer around each other or obstacles; only diagnostics.
- One table per scene.
- Handovers between two hands only.
- No retargeting of imported glTF rigs.
- Lip-sync is exact with phoneme timing (`phonesFromAlignment` for ElevenLabs timestamps) and approximate from text.
- Acting is Experimental.
- Mosio's cloud renderer is not verified yet; local Mosio rendering is.

## Roadmap

- Steering and obstacle avoidance.
- Faster interaction planning.
- More actions: sit-to-stand, run, jump.
- Phoneme sets for more languages.
- glTF character import.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Security reports: [SECURITY.md](SECURITY.md). Changes:
[CHANGELOG.md](CHANGELOG.md).

## License and acknowledgements

**License: [MIT](LICENSE)** (Copyright (c) 2026 Mosio).

Rigo adapts MIT-licensed work:
- [three-procedural-locomotion](https://github.com/PabloMesquida/three-procedural-locomotion) by Pablo Mesquida
  (the walk);
- [motion-engine](https://github.com/lhupyn/motion-engine) by lhupyn (the FACS expression catalog and head gestures).

Notices: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Built on [three.js](https://threejs.org).
