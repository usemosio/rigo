# Changelog

All notable changes are listed here. The project follows semantic versioning once it reaches 1.0. During the alpha,
minor versions may add features, and the scene contract stays at `version: 1`.

## 0.1.0-alpha.1 (release candidate, unpublished)

First public alpha candidate. MIT license.

### Characters and look
- Six foundations: stylized, cartoon, stickman, blocky, flat2d and sticktoon.
- Sticktoon Classic (`sticktoonCharacter`, `look.card.style: 'classic'`): a clean vector stick-cartoon drawn from the
  rig, eight costume presets on one rig, the 16-expression set, magnifier prop look. Card points follow the camera ray
  (painted hands land on 3D grips) and the card stands at the body part nearest the camera.
- Acting `timing: 'elastic'`: rubber-hose acting (a deep wind-up, a whip into the pose with about twice the overshoot,
  a squash on impact, springy decaying bounces) with strong squash and stretch.
- `level: true` on an object action keeps the held object upright (a full cup, a lantern).
- Fixed: the wrist could jump for a frame after putting an object back on a support beside the resting hand.
- Pixel-art faces are drawn on the pixel grid (no grey blur).
- Built-in characters (`builtinCharacter(id)`, `BUILTIN_FAMILIES`, `BUILTIN_CHARACTER_IDS`): 36 ready-made characters,
  twelve families with three variations each. 3D: Kubo and Bata (voxel), Robo (robot), Bu Tanah (clay), Rimba
  (low-poly), Nila (toon). Drawn cards: Kertas (paper cut), Selang (rubber hose), Malam (noir hood), Bayang
  (silhouette), Ugh (caveman), Gaya (meme). New built-in parts for block heads: `voxel-eyes`, `sprouts`, `block-cap`.
- Stick-figure styles (`STICK_STYLES`, 17 recipes on one rig: hollow-head line figures dark and light, dot head,
  beanie and tee, caveman, cozy storybook, noir hood, rubber hose, voxel, paper cut-out, pen sketch, raincoat, meme,
  pixel art, white silhouette, bold explainer, period tunic). Card figures gain body kinds (stick, solid, block), head
  kinds (dot, cube), faces (pie eyes, big eyes, blank mask, none), hose limbs, gloves, mitts, shoes, line boil, paper
  drop shadow and pixel-art rendering.
- `postures`: crouch and sit as timed cues with planted feet.
- Running (`walks[].pace: 'run'`), two-handed carrying (`carries`) and pulling a rope hand over hand (`pulls`).
- Object contact shadows follow an object put down somewhere else.
- Characters may carry their own expression recipes (`expressions`); built-in names gain smile, suspicious, thinking,
  scared, shocked, worried and tired. A built-in expression without an end now lasts 1.2 s (it was silently ignored).
- `flat2d` and `look.render: 'card'`: the character is drawn as flat 2D ink art on a card that faces the camera
  (soft superellipse head with heavier lower-right ink, bean torso, thin ink-line or coloured limbs, dot hands, a face
  whose features turn with the head, hair, hijab, kopiah, cap, beret, moustache, beard, glasses, apron). Same rig,
  motion and full object handling (handovers too); any foundation can opt in with `look.render: 'card'`.
- Generator v3: design archetypes (kid, young adult, professional, elder, traditional, creative, sporty) with
  coherent outfits, natural hair colours, and age and personality cues. `version: 2` reproduces earlier output.
- Eyes follow the curve of round heads, so the far eye stays inside the outline in three-quarter views.
- Box heads get modular hair (short, bob, long, spiky, bun) and a box cap.
- Blocky joints match the sleeve, and blocky shoulder caps are flatter.
- Outlines stay closed at seams and keep their width under non-uniform scale (outline normals averaged over
  coincident vertices, extruded in view space); no internal strokes on box hair, box caps or mittens (one surface each).
- Blocky limbs are capsule chains (no ring or step at the elbow and knee), kept outside a box torso; real mitten hands.
- Stroke limbs end in round caps.

### Animation
- The same timestamp gives the same pose at 24, 30 and 60 fps on the basic path too (stickman, blocky).
- No pop when a walk starts or stops; no hand jump mid-wave.
- Walk style (`walkStyle`): a cartoon walk by default for cartoon, stickman and blocky characters (knee bend and body
  drop at each landing, squash and stretch, hip drop, big arm arcs), `'natural'` for stylized ones, plus `'proud'`,
  `'tired'`, `'none'`; turns led by the head, then the chest, then the hips; banking.
- Back-to-back walks are walked as one curved path instead of stop, pivot, go.
- Multi-actor scenes in one shared world:
  - gaze, pointing and walking towards other actors;
  - object ownership and handovers between two actors (`give` / `from`);
  - `place`, and objects stay where they were left;
  - space diagnostics.
- Stickman and blocky hold objects on the hand socket (take, show or drink, put back; no handovers).
- Acting:
  - the cartoon acting layer with overlapping action;
  - 40 FACS expressions and head gestures (adopted from motion-engine, MIT);
  - listening;
  - speech precedence.
- Low-level overrides `faceKeys` and `poseKeys`, with explicit precedence.
- `phonesFromAlignment` reads TTS character timestamps for exact lip-sync.

### Integration
- `@usemosio/rigo/three`: actors as ordinary `THREE.Group`s in the host's scene, with the host owning the renderer,
  camera, lights and clock.
- The standalone player is built on the same evaluation.
- Mosio example projects, a plain Three.js consumer and a custom-character example.

### Known limitations
See `README.md` (Limitations) and `docs/rc/RELEASE-CHECKLIST.md`.
