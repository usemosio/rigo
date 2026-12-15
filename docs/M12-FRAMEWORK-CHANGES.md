# M12 · Framework changes after the freeze

Engine frozen at the commit in `docs/M12-FREEZE.txt` (acaa4cd) before the six diversity characters were written.
Each change made after the freeze is listed below with its reason. All changes are generic: none of them contains
character-specific conditions.

| # | Change | Found while building | Why it is generic |
|---|---|---|---|
| 1 | `hands: 'none'` removes grip capabilities only when they are not explicitly listed in `capabilities.add` | A · whiteboard stickman, which has no drawn hands but holds a glass | An explicit capability should win over a visual default |
| 2 | Stroke-style stick figures: the spine stroke ends below the head and the arms meet lower on the neck line | A · the rig's neck joint sits inside the head circle, so strokes crossed the face | A bug in the freeze's stroke style; it applies to any line-art character |
| 3 | `scene.background` follows `stage.background` (was a fixed colour; only the clear colour followed it) | A · the whiteboard set showed an orange background in side views | A runtime bug that affected every stage |
| 4 | Clay shading: stronger bump (fingerprints and lumps visible at close-up) | D · the clay surface read as smooth plastic | A quality fix to the shared technique |

## Motion defects found by the new visual diagnostics (`rigo inspect`, M13) while building the benchmark

These are generic sampler bugs. All six characters and the motion lab exposed them; none is specific to one character.

| # | Defect (measured) | Cause | Fix |
|---|---|---|---|
| 5 | Knee jumps 12–13 cm in one frame when a step lands | Swing height `sin(πu)` hits the floor at full vertical speed | Zero-speed lift and landing (`16u²(1−u)²`) |
| 6 | Feet shuffle and knees pop during quick `turnTo` (2.4-frame steps) | Turn step count ignored the available time | At least ~0.18 s per pivot step; fewer, larger pivots when time is short |
| 7 | Elbows pop ~16 cm at the start of `shrug`, `present`, `pointAt` and `wave` | easeOutBack attack starts at ~4.7× the mean speed | `attack()` curve: zero initial speed, soft overshoot |
| 8 | A calm custom reaction (`react serene`) performs the surprise flinch | Custom expression names fell back to `surprise` for body and arms | Custom expressions get face acting plus a small lift (`reactKind`) |
| 9 | Pelvis drops 4.4 cm in one frame on long strides | Hard per-frame leg-reach constraint | Weighted maximum over ±0.12 s (still analytic) |
| 10 | Arm snaps straight in an overshooting wave | Gesture target past full reach | Soft reach limit (tanh) before IK |
| 11 | Arms jitter while turning in place | Gait arm swing, twist and bob were driven by turn steps | Driven by walking/running only |
| 12 | Wrist jumps 0.4–0.5 m when a wave starts during another arm action | Gestures blended from the rest pose; the wave envelope-in was 0.05 s | `GestureCtx.prior` (current layered arm pose); verbs start from it; wave in 0.15 s |
| 13 | Elbow jumps at an instant-onset reaction | Hand orientation and pole applied at full weight immediately | Hand orientation and pole follow each verb's own progress |
