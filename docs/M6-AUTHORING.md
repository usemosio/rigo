# M6 · Character authoring SDK — evidence

## Layers
| Level | API | Where |
|---|---|---|
| 1 | `character({ id, proportions, skin, face, hair, headwear, top, bottom, accessories, parts, personality, anatomy })` → serializable `Recipe` | `@usemosio/rigo` (`src/author/character.ts`) |
| 2 | `ellipsoid`, `roundedBox`, `lathe`, `loft`, `TaperedTube`, `torsoProfile`, `PROFILES`, `patternTexture` (plaid/check/stripes/dots/batik/floral/knit), `materialFrom`, `outlineMaterial`, `onEllipsoid`, `normalQuat`, `mirrored` | `@usemosio/rigo/model` |
| 3 | `definePart(name, build)` + `figureAdapterWith([...])`; `defineAdapter`; `defineVerb`/`defineExtension`; `defineAnatomy`; custom face channels pass through the evaluator | `@usemosio/rigo/figure`, `/render`, root |

Generic renderer: `rigo.figure@1` (`src/figure/three.ts`) builds head/face/torso/limbs/garments from the figure spec and the rig
measurements. Built-in parts: hair (short, bob, long, bun, spiky), hijab (face opening; drape short/cape/none; covers hair), glasses (round,
square), moustache, beard, apron, kopiah, cap, beret (one-sided), helmet, bandana, antenna, screen face, wheel, scarf.
Anatomy families: `humanoid` (biped) and `roller` (no legs; `walkTo` glides; wheels read `pose.travel`).

## Acceptance test (three unseen characters, public API only)
| Character | File | Code lines | Imports | Attempts (character file) | Core changes |
|---|---|---|---|---|---|
| Indonesian grandmother with hijab (`nenek`) | `examples/characters/nenek.ts` | 13 | 1 | 1 | none |
| Cartoon street-food vendor (`pakBudi`) | `examples/characters/vendor.ts` | 13 | 1 | 1 | none |
| Stylized robot, box head + screen face, long arms, stubby legs, claws (`bolt`) | `examples/characters/robot.ts` | 13 | 1 | 1 | none |
| Custom part (flower brooch, Level 3) | `examples/characters/parts.ts` | 18 | 1 | 2 (first placement was inside the hijab shell) | none |

The character files were written once; the renderer needed fixes found by visual inspection (inverted tube winding
showed the outline instead of sleeves; hijab drape normals; bandana radius; screen behind its bezel; drape shape).
No character-specific branch exists in `src/core` or `src/figure`. Core changes made for M6 are generic: personality
parameters, `pose.travel`, `locomotion.roll`, pass-through of custom face channels.

Time: the author is the framework developer, so time-to-author is not a meaningful AX measurement here
(the container clock reported ~2 min for writing the three files). The independent authoring test is in M9.

Head-size propagation: `examples/characters/head-sizes.scene.ts` renders the same spec with headRatio 0.20 / 0.28 / 0.38;
glasses, hijab and the custom brooch follow the head (they are specified relative to head measurements).
Tests: `test/character.test.ts` (serialization round-trip → identical plan key and pose, valid rigs and planted walks,
relative part sizes, roller anatomy, personality affects timing not rig, actionable errors, Node evaluation).

## Remaining friction (honest)
- The figure renderer is one style family (stylized 3D with outlines). A 2D/SVG renderer for the same spec is planned, not built.
- Garment shapes are parametric presets (lathe/tube). Arbitrary garments need a custom part.
- Hand poses are limited to curl/point channels; no per-finger authoring API yet.
- Rear/profile views are true 3D for figures; the hijab drape is a rigid shell on the chest (no cloth simulation).
