# Character body and rigging: reference study and proof of concept

The four repositories were read at these commits: procedural-arm-rig 32f8ce7, threejs-procedural-animals c95ae49,
humanoid-kit 1227d4a, three-procedural-locomotion 3441e59. Line numbers refer to those commits.

## Licences

| Repository | Licence | What we may do |
|---|---|---|
| apekshik/procedural-arm-rig | **None** (no LICENSE file; all rights reserved) | Study ideas only. **No code was copied.** The PoC is an independent implementation |
| majidmanzarpour/threejs-procedural-animals | MIT | Reuse with the copyright notice. Nothing copied so far |
| jbcom/humanoid-kit | MIT code; CC0 data packs (MakeHuman-derived) | Reuse with notice; data is public domain. Nothing copied |
| PabloMesquida/three-procedural-locomotion | MIT | Reuse with notice. Nothing copied |

## What each one does (from the source)

**procedural-arm-rig** (one file, `index.html`)
- **Skeleton (L103–111):** shoulder, upper arm, an `elbowHalf` helper, forearm, then the forearm twist spread over
  `twist1..3` (L107–109), then the hand. Each finger joint also has a half-angle helper (L133–135).
- **Arm geometry (L196–223):** one continuous tube.
  - Superelliptic cross-section, with radii keyed along the arm (`HY`, `HZ`, exponent `NN`).
  - Anatomical landmarks are Gaussian bumps by position and angle (`BUMPS`: deltoid, biceps, triceps, olecranon,
    brachioradialis, flexor mass, ulna head, thenar, hypothenar).
- **Skin weights are painted analytically (L224–240).** The elbow blend is narrow on the inner crease and wide on
  the outside (L227–232). The twist chain blends along the forearm (L234–239).
- **Volume:** the half-angle elbow bone, plus a mitre correction `scale.z = 1 + 0.5(1/cos(flex/2) − 1)` (L787–790).
  Morph targets swell the biceps and forearm (L241–251, L817–818).
- **Hand (L252–332):** distance fields for the palm and five fingers, combined with polynomial smooth-min (`smin`,
  L263), meshed with surface nets (L295–331). Weights are mixed by proximity to each part (L314–319).
- **Motion:** analytic two-bone IK with a pole (L762–779) and forearm roll within anatomical limits (L780–784).
  Every channel is a **damped spring integrated per frame** (L478–486), which is stateful.
- **Not solved:** the torso is a separate mannequin capsule (L391), so the shoulder never connects to a body.
  Dimensions are fixed in metres (L92).

**threejs-procedural-animals** (MIT)
- **Body:** a signed distance field of bone-attached primitives with a per-primitive smooth union and carvers
  (`src/core/sdf/sdf.js` L1–14, L194–197).
- **Meshing:** narrow-band surface nets. A coarse pass finds the cells, then vertices are refined with Newton
  projection and analytic normals (`src/core/sdf/mesher.js` L1–4).
- **Weights (`src/core/build/weights.js` L1–12):**
  - axial chain weights with a soft arc-length coordinate (`chainWeights`, L84);
  - limb share as a **harmonic field** between the limb core and the body, so the whole shoulder or hip blends;
  - inside a limb, bones blend by SDF distance to their primitives;
  - every distance scales with `rig.unit`, which makes it proportion independent.
- **Shoulder:** the limb chain starts with a **scapula** bone (`src/core/rig/quadruped.js` L4, L26–27).
- **Skinning:** dual-quaternion skinning in a custom shader to keep volume at the shoulders and hips
  (`src/core/render/dqs.js` L1–12).

**humanoid-kit** (MIT/CC0)
- **Body:** one MakeHuman base mesh (19,158 vertices) with age and shape targets, Catmull-Clark subdivision in a
  worker, and a 163-bone skeleton with precomputed weights.
- **Joints come from the body:** `restBones` places each joint at the centroid of landmark control vertices
  (`src/rig/pose.ts` L79–95), so the joints stay inside the body for every shape.
- **Skinning and correctives:** CPU linear blend skinning (`pose.ts` L297–339). Flexion signals drive crease layers
  (`src/rig/flexion.ts` L1–22).
- **Fit for Rigo:** realistic proportions only, and data-heavy.

**three-procedural-locomotion** (MIT)
- Drives existing rigs (Mixamo, Rigify); it does not generate bodies.
- **Twist distribution (`src/body/TwistController.ts` L5–36):** the upper-arm twist undoes half of the segment's
  roll; the forearm twist takes half of the hand's roll.
- **Proportion independence:** gait scales from the measured leg length (`src/rig/HumanRig.ts` L130–133).

**three.js native** (used in the PoC): `Bone`, `Skeleton`, `SkinnedMesh.bind()`, and the `skinIndex`/`skinWeight`
attributes (four influences). Skinning is linear blend only; DQS needs a custom shader.

## Comparison with Rigo today

| Topic | Rigo (`author/character.ts`, `figure/three.ts`, `core/rig.ts`) | Best reference | PoC |
|---|---|---|---|
| Shoulder-to-torso attachment | Joint x from a formula (`shoulderWidth = torsoR·(0.82+0.35·shoulders)`); sphere cap; gaps of 3.6–16.8 cm measured | animals: scapula bone + SDF union around bones + harmonic weights | Clavicle/trapezius bridge + deltoid volume in one SDF built around the same joints: **no gap by construction** |
| Anatomical landmarks | none | arm-rig: Gaussian muscle bumps; humanoid-kit: joints = landmark centroids | deltoid, trapezius/clavicle; muscle bumps not yet |
| Continuous arm geometry | Tube rebuilt per frame along the joint centre line (continuous along the arm, not into the torso) | arm-rig: one skinned tube; animals: one SDF mesh | One skinned mesh: torso, shoulders and arms |
| Topology | lathe + tubes + spheres | surface nets (arm-rig hand, animals body) | surface nets with Newton projection |
| Forearm twist | none (rigid tube) | arm-rig: three bones; locomotion: 0.5 share | two twist bones (swing–twist split, 1/3 and 2/3) |
| Elbow helper | centre-line fillet (geometry only) | arm-rig: half angle + mitre scale | half-angle bone (no mitre scale yet) |
| Volume preservation | none | animals: DQS; arm-rig: helper + mitre + morphs | helper only (linear blend) |
| Parametric hands | 3-finger/mitten sized from the head (5.8 cm on adults) | arm-rig: SDF 5-finger, 38 bones, contact | SDF 5-finger hand sized from stature (17.8 cm on 1.70 m); rigid, not articulated |
| Automatic skin weights | n/a (rigid parts) | animals: proximity + harmonic + chain | proximity + parametric arm chain (variable-width elbow) + Laplacian |
| SDF smooth union | none | animals: whole body | whole body + hands |
| Proportion-independent rigging | formulas calibrated for 0.24 head ratio | animals: `rig.unit`; humanoid-kit: landmark joints | sizes in stature units; primitives placed from the rig's joints |

## Adopt, re-implement, or skip

**Adopt as concepts, implemented ourselves** (small and clear; no code reuse needed):
- A body SDF of bone-tagged primitives with a per-primitive smooth union, built around the rig joints.
- A scapula/clavicle bridge and a deltoid volume.
- An A-pose bind.
- Narrow-band surface nets with projection.
- Proximity weights plus harmonic/Laplacian smoothing.
- A half-angle elbow and knee with the mitre scale.
- Distributed twist (swing–twist).
- Stature-based sizes for the hands and feet.

**Re-implement later, if the PoC issues require it:**
- Dual-quaternion skinning shader (MIT reference available) for overhead arm poses.
- Articulated finger bones driven by Rigo's existing `hand.*.open/point` channels.
- Corrective morphs, such as biceps swell.

**Unnecessary for stylised animation in Rigo:**
- Per-frame springs: stateful, and they would break random-access determinism. Rigo keeps analytic time functions.
- A finger contact solver, tendon coupling, nails.
- The MakeHuman base mesh and its targets: realistic only, heavy, and not stylisable.
- The subdivision worker pipeline.

## Proof of concept (`examples/poc/arm/`, isolated; framework untouched)

- **Setup:**
  - Same recipe, same rig and same evaluator poses for both actors. Five arm poses (rest, abducted 90°, forward
    with elbow 90°, overhead, hard elbow flexion), two views.
  - Left: the current figure renderer. Right: a skinned SDF body via a public `defineAdapter`.
  - Uniform mannequin colour and no outlines on both.
- **Evidence:** `docs/review/arm-poc-comparison.png`.
- **Measured:**
  - Shoulder joint at x = 22.3 cm sits inside the chest (22.4 cm) and the deltoid (outer edge 28.9 cm): **gap 0**,
    against 10–17 cm today.
  - Hand 17.8 cm, against 5.8 cm.
  - 31,494 vertices, 62,682 triangles, 23 bones.
  - Build time 6.8 s in Node for a full-grid evaluation with no culling. This needs narrow-band evaluation and
    caching before any integration.
- **Seen:**
  - Shoulders, trapezius and deltoids are continuous in every pose; there are no floating spheres or plugged tubes.
  - The hands read as hands.
  - Remaining defects:
    - armpit webbing in the overhead pose (linear blend skinning);
    - slight waviness along the forearm from the twist weights;
    - a lumpy waist from stacked ellipsoids;
    - thin, unarticulated fingers.

## Recommended architecture (only after review)

1. **BodyPlan (pure data):**
   - It contains the joints plus bone-tagged primitives with blend radii, derived from stature-based proportions
     and style parameters.
   - `buildRig` takes its joints from the BodyPlan, so the skeleton and the silhouette have one source.
2. **Build (render side, once per character, cached by recipe hash):**
   - Run SDF → narrow-band surface nets → weights → `SkinnedMesh`, with half-angle and twist helper bones.
   - Garments are offset SDF shells through the same pipeline.
3. **Runtime:**
   - Bones are set from the evaluator's world joints (deterministic).
   - Helper and twist bones are analytic per frame.
   - DQS only if the overhead test still webs.
4. **Styles stay:**
   - shading techniques;
   - stroke and segment limbs for line-art and robots;
   - faces and parts attach to the anchors.
5. **Validation first:**
   - construction diagnostics (joint inside the surface, hand/foot ratios);
   - a proportion grid of stills (head ratio 0.13–0.45 × slim–heavy) for owner review before any video work.
