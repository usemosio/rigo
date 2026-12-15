# State review — paused at the owner's request (branch dev/m10-m15, commit b26c9dd)

Evidence in this folder was cropped from stills already rendered for the M12 benchmark. No new renders were made for
this review.
- `shoulders-front-34.png`: front and three-quarter views of characters B–F.
- `hands.png`: hands of F, B and D.
- `anatomy-measurements.md`: measured shoulder gaps and hand sizes.

## Why the arms look detached and the hands look tiny

**Measured.** All characters use the shared figure renderer. Their skeletons place the shoulder joint 3.6–18 cm
outside the drawn torso surface at shoulder height:

| Character | Height | Shoulder joint x | Torso surface x | Gap | Drawn hand | Hand / height |
|---|---|---|---|---|---|---|
| B Sekar (editorial) | 1.70 m | 22.0 cm | 10.3 cm | 11.6 cm | 5.8 cm | 0.034 |
| C Dodo (sitcom) | 1.36 m | 19.0 cm | 3.6 cm | 15.4 cm | 12.7 cm | 0.094 |
| D Momo (clay) | 1.08 m | 16.0 cm | 2.8 cm | 13.2 cm | 8.0 cm | 0.074 |
| E Unit-7 (robot, box torso) | 1.45 m | 24.5 cm | 21.0 cm | 3.6 cm | 5.8 cm | 0.040 |
| F Ratna (realistic) | 1.62 m | 20.8 cm | 10.2 cm | 10.6 cm | 5.8 cm | 0.036 |
| nenek (M6) | 1.48 m | 20.4 cm | 3.6 cm | 16.8 cm | 9.7 cm | 0.065 |

A real adult hand is about 0.108 × stature, so a 1.62 m adult has a hand of about 17.5 cm. Ratna's is 5.8 cm.

**Causes (in the code).**
1. **The skeleton and the silhouette are computed independently.**
   - `humanoidProportions()` places the shoulders from a torso radius estimate:
     `shoulderWidth = torsoR·(0.82+0.35·shoulders)`, computed in `src/author/character.ts`.
   - The renderer draws the torso as a lathe whose profile narrows toward the neck (`torsoProfile`, or the author's
     `torsoProfile`/`torsoDepth`), in `src/figure/three.ts`.
   - Nothing makes the shoulder joint lie on the drawn body. A shoulder-cap sphere (radius 1.18 × arm radius) hides
     the gap only when the arms are thick. Thin arms (editorial, realistic), rigid segments (robot) and custom torso
     profiles expose it.
2. **Limbs are separate tubes "plugged" into the body.** They have no shoulder or deltoid mass, no armpit and no
   blending into the torso. Each arm is a tube from shoulder to wrist plus a sphere, so the silhouette reads as a
   mannequin with attached sticks.
3. **Sizes scale with the head, not the body.**
   - `handSize = max(0.045, headRadius·0.3)`.
   - `arm radius = 0.24·torsoRadius`; the neck is a fixed fraction of the torso radius.
   - Eyes, brows and the mouth scale with the head radius.

   That suits big-headed cartoons, but every realistic or long-limbed proportion gets tiny hands and inconsistent
   limbs. The 4.5 cm floor is why B, E and F all have 5.8 cm hands.
4. **The proportion model has one cartoon calibration.** `humanoidProportions` was tuned for 0.24-head-ratio
   characters. At 0.13–0.15 head ratio, torso width, shoulder width, arm length and girth come from formulas that
   were never fitted to adult anthropometry, so they do not stay consistent across proportions.

## Architectural decisions that limit quality

| Decision | Effect |
|---|---|
| Rig measurements and render geometry come from separate code paths (`humanoidProportions` vs `createFigure`) | No guarantee that joints sit inside the body, or that limbs connect |
| Body = rotationally symmetric lathe torso + independent tubes + spheres | No shoulders, chest/hip shaping, armpits or skin continuity; garments are only materials on the same tubes |
| Rigid parenting per piece, no skinned mesh | Joints read as hinges; nothing deforms at the shoulders, hips, elbows or knees except a centre-line fillet |
| Head-relative sizing for hands, face features and parts | Proportions do not stay consistent when the head ratio changes |
| A small set of named presets plus escape hatches | Quality depends on the preset; anything outside it falls back to parts that must hand-place geometry relative to a body they cannot query |
| No anatomical validation | No test or diagnostic checks shoulder attachment, limb continuity or hand/foot ratios. `rigo inspect` checks motion and framing, not body construction |

## Proposed solution (not started; needs review)

**Phase A · One body model shared by the rig and the renderer.**
- `character()` produces a **BodyPlan**: skeleton joints plus a surface description per region (head, neck, chest,
  waist, hips, upper arm, forearm, hand, thigh, shin, foot). Each region has girth (width/depth), length and
  attachment.
- The rig is derived from it and the renderer consumes it. Shoulder joints are placed inside the chest/shoulder
  volume by construction.
- Proportions come from stature and head count. The anthropometric adult (7–7.5 heads) is interpolated toward
  cartoon ratios (2–4 heads) with explicit, separate stylisation controls. Hands ≈ 0.10–0.11 H for adults, with
  cartoon exaggeration as a parameter. Feet, limb girth and neck follow the body, not the head.

**Phase B · One continuous, skinned body surface.**
- Generate a single mesh per character from the BodyPlan. Candidates:
  - swept capsules blended with a smooth union (signed distance field polygonised once at build time);
  - lofted sections with explicit shoulder/hip caps.
- Skin it to the rig (`THREE.SkinnedMesh`, linear blend with corrective shoulder/elbow weights), so shoulders, armpits,
  elbows and knees deform continuously.
- Garments become offset shells of the same surface (sleeves, trousers, skirts follow the body), not separate tubes.
- Hands: a proper articulated hand (palm, five fingers with three phalanges, thumb opposition) sized from the
  BodyPlan, driven by the existing open/point/grip channels and finger curl. Cartoon/mitten become style variants of
  that hand, not separate tiny meshes.
- Line-art, flat, clay and low-poly stay as shading or post techniques on the same body. Rigid-segment robots and
  stick figures stay as explicit limb styles.

**Phase C · Anatomical validation, before any new video work.**
- Unit tests and an `inspect` category for construction:
  - shoulder/hip joints inside the body surface;
  - no gaps between limb and torso in rest and extreme poses;
  - hand/foot/limb ratios within the configured range;
  - no self-intersection in the M11 motion set.
- A proportion grid: head ratios 0.13 → 0.45 × builds slim → heavy, front/side/back + a T-pose and extreme poses, as
  stills. This is the acceptance artefact for the owner, rendered only after the review.

**Acceptance criteria to agree on.**
- Zero shoulder gap at rest and in extreme poses.
- Hands within the configured ratio.
- Continuous silhouettes at the shoulders and hips.
- Consistent look across the proportion grid.
- The six benchmark characters re-authored without per-character workarounds.
