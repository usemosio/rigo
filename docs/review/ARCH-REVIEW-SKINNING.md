# Why the skinned PoC distorted the body, and what to do instead

Status: analysis only. The PoC is preserved on branch `experiment/skinned-sdf-poc` (b40669b) and is not integrated.

## 1. Why the torso changes so much when the arms rise

| Mechanism | What happens in the PoC | Where |
|---|---|---|
| **Weight bleed** | Proximity weights (σ = 3 cm, exponential) followed by 8 Laplacian passes give the upper-arm bone influence over the upper chest, trapezius, neck base and side ribs. When the arm rotates ~130° from the bind, those vertices orbit the shoulder joint: the neck is swallowed and the shoulder line inflates | `examples/poc/arm/skinned.three.ts`: weight section and smoothing loop |
| **Linear blend skinning** | A vertex shared between chest and upper arm moves to the weighted average of two rigid transforms. At large angles that average falls on the chord: the skin collapses on the inside and stretches into a membrane on the outside (armpit) | three.js `SkinnedMesh` is linear blend only |
| **No shoulder girdle** | Rigo's rig has one shoulder joint rigidly attached to the chest (`core/rig.ts`, `shoulder.*` child of `chest`). In a real body ~⅓ of overhead elevation comes from clavicle elevation and scapular rotation. Without those bones the whole 130° is forced into the skin around one pivot | `buildRig()` |
| **Pivot position** | The shoulder joint sits on the chest's centre line (z = 0) at `shoulderWidth`. The anatomical pivot is higher and more posterior inside the deltoid, and rotating about the wrong pivot sweeps far more volume | `buildRig()`, `humanoidProportions()` |
| **Bind pose distance** | Bound in an A-pose (40°); overhead is ~170°, so a 130° deviation. A T-pose bind halves the worst case; production rigs add correctives for the rest | PoC `APOSE` |
| **Wrist** | The hand mesh's forearm stub is weighted to `elbow` (no twist), while the body's forearm uses the twist bones, so they part. Rigo's evaluator also keeps the hand "fingers down" when the arm is raised (~90° wrist flexion). Linear blend skinning at 90° flexion plus twist collapses the wrist | PoC hand weights; `sample.ts` default hand orientation |

## 2. Cause by symptom

| Symptom | Topology | Skin weights | Rest pose | Skeleton | Surface generation |
|---|---|---|---|---|---|
| Neck disappears | · | ●● (arm weights reach the neck) | · | ● (no clavicle) | ●● (chest ellipsoid + blend radius swallow the neck, already at rest) |
| Shoulders inflate | ● | ●● | ● | ●● (single pivot, wrong position) | ● (deltoid + bridge union adds volume) |
| Chest deforms | · | ●● | ● | ● | · |
| Armpit membrane | ●● (isotropic surface-nets triangles, no edge loops to hold a fold) | ●● | ●● | ●● (no scapula) | · |
| Hips balloon | · | · | · | · | ●● (pelvis/spine/thigh unions: smooth-min adds up to k/4 at every junction; visible at rest) |
| Wrist collapses | ● | ●● (hand vs body mismatch) | ● | ● (evaluator wrist pose) | ● (two meshes meet at the wrist) |

● contributes · ●● dominant. **It is a combination.** Neck loss and the hips are wrong *before any deformation*,
because of surface generation. The raised-arm distortions come from weights, linear blend skinning, the missing
shoulder girdle and the bind distance. The topology (surface nets) cannot hold creases, whatever the weights.

## 3. Why fixing the shoulder changed the torso, hips, neck and silhouette

The PoC did not fix the shoulder. It **replaced the whole body generator** (lathe torso + tubes + garments) with
a new sculpt of primitives whose sizes I estimated. Three effects follow:
- **Different authority:** the silhouette no longer comes from the character spec's profile (`torsoProfile`,
  `torsoDepth`, garments). It comes from primitive radii and blend radii.
- **Global coupling:** a smooth union blends every overlapping primitive. Raising one blend radius thickens every
  neighbour, and a single skinned mesh couples every region through its weights.
- **No fidelity objective:** nothing measured how far the new surface was from the original.

Methodologically, two variables were changed at once (the geometry generator and the deformation model), so the
experiment could not isolate the shoulder.

## 4. Can we keep the original geometry and improve only the shoulders and arms?

Yes. Ranked by risk:

- **a. Coupled joints + socketed arm (geometry only, no skinning). Lowest risk.**
  - Place the rig's shoulder joint from the *drawn* torso: inside the profile at shoulder height, slightly
    higher and posterior. Today it comes from a separate formula.
  - Start the arm tube from a ring on the torso surface (computed per frame, as the tubes already are), with
    tangent continuity into the arm. This replaces the cap sphere.
  - Add a deltoid volume as a part on the shoulder anchor.
  - Size hands from stature.
  - Torso, hips, neck and garments are untouched by construction.
- **b. Local skinned patch.** Keep the lathe torso rigid. Skin only a shoulder cap + upper arm patch to the chest
  and upper-arm bones, with a narrow band. Deformation stays confined to the patch.
- **c. Analytic shoulder girdle in the evaluator.** Clavicle and scapula elevation as a function of arm
  elevation, deterministic. It helps every renderer (a, b or a base mesh).

**Acceptance (render-free first):**
- The rest-pose torso, hip and neck profiles must be numerically identical to today.
- No joint may sit outside the drawn surface.
- Only then: stills of the same five arm poses.

## 5. Artist-authored parametric base meshes for humanoids?

**For:**
- Proven topology: edge loops around the shoulder, elbow and knee.
- Painted weights and corrective shapes.
- Facial blendshapes.
- Native GPU skinning in three.js.
- Deformation quality far above what Rigo can generate procedurally soon.

**Against:**
- Style lock-in: a base mesh covers a proportion family. It does not cover extreme cartoons (head ratio 0.4+),
  bean cards, stick figures or appliances.
- Data size: roughly 1–5 MB per family including morph targets.
- Proportion range limited to the morph space.
- Garments need fitting (shape transfer).
- Rigo's joints need mapping onto the base skeleton.
- Licence hygiene.
- Determinism is unaffected: poses still come from the evaluator.

**Recommended hybrid:**
- A **body backend** behind the existing adapter contract. Humanoid families (realistic adult, semi-stylised,
  chibi) use permissive base meshes plus morph targets, retargeted from Rigo's joint set.
- The procedural figure stays for stylised and non-human bodies, where its look is the feature (stick, robot,
  bean, clay, appliance), with option 4a fixed regardless.
- Decide with a small still test after review: one CC0 rigged base in the same five arm poses.

## 6. Open-source implementations and permissive base meshes

| Resource | Licence (checked 2026-12-15) | What it gives | Notes |
|---|---|---|---|
| Blender Studio **Human Base Meshes** | **CC0** (17 figures; Blender 3.6 bundle, updated in 4.0) | Quad topology, realistic and stylised bodies | Community reports indicate they ship unrigged, so they would need a rig and weights |
| Quaternius **Universal Base Characters** | **CC0** | Rigged humanoid rig, "animation-friendly topology", .blend sources | Compatible with the Universal Animation Library (CC0). Strongest candidate for a stylised base |
| **MakeHuman / MPFB** assets (hm08 base mesh, targets, skeletons, weights) | Assets **CC0** (some packs CC-BY); MPFB add-on GPL; MakeHuman application AGPL | Full parametric body (age, weight, muscle, proportions), 163-bone skeleton with weights | Use the assets only (not the code). Realistic family |
| **humanoid-kit** | MIT code, CC0 data packs | three.js loader for hm08 with targets, weights, subdivision worker | Posing not implemented yet. A reference for loading the MakeHuman data in three.js |
| threejs-procedural-animals (`dqs.js`) | MIT | Dual-quaternion skinning shader | Fixes linear blend skinning volume loss if needed |
| three-procedural-locomotion (`TwistController`) | MIT | Twist distribution on standard rigs | For base-mesh rigs with twist bones |
| **MB-Lab** | AGPL, which propagates to generated models | Parametric humans | **Not suitable** |
| SMPL / SMPL-X / STAR | Research/non-commercial licences (from prior knowledge, not re-checked today) | Statistical body models | Not suitable for a product |
| Mixamo characters | Adobe terms (not re-checked today) | Rigged characters | Not an open asset source |
| Kenney animated characters | CC0 (not re-checked today) | Low-poly rigged characters | Too simple as a base, fine as a reference |
