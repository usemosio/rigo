# NOTES — "Every Tuesday" (16 s, 1280x720, 30 fps)

Plain Three.js plus my own code: `src/scene.js` (characters, environment, animation, captions) and `src/render.js` (headless Chromium frame capture piped to ffmpeg). Story and look settings live in `configs/*.json`.
Rebuild and render: `npx esbuild src/scene.js --bundle --outfile=build/scene.js && node src/render.js configs/final.json out/final.mp4`
(use `configs/revised.json` and `out/revised.mp4` for the revised version).

## Story
Bob (tall, blue shirt) walks across a sunny hilltop park to Pip (short, orange jumper, yellow beanie), who is standing by a bench holding a closed umbrella.
1. BOB: "Lovely day! Mind if I borrow your umbrella?"
2. PIP: "Uh... sure? There isn't a cloud in the sky." (Pip shrugs, then hands the umbrella over.)
3. BOB: "Not over ME, anyway." (Bob opens the umbrella and looks smug.)
A grumpy little cloud drifts in, parks over Pip, turns grey and rains on him alone while Bob strolls off dry.
4. PIP: "...He does this every Tuesday." (Pip is soaked and deadpan, with a puddle at his feet.)

Shots: a wide opening shot with a slow pan, a medium two-shot, a closer shot on Pip, a medium shot for the handover, a wide shot for the cloud, and a close-up on the soaked Pip for the payoff, with Bob walking off in the background.

## Revision (configs/revised.json, made from final.json)
- Bob's shirt changed from blue #3d7bd9 to green #2f9e5b. His caption name colour follows it.
- Line 4 changed to "...Every. Single. Tuesday."

## Timestamps (date +%s)
- Start: 1797563008
- First working preview frame: 1797563191 (+3m03s)
- First full render: 1797563314 (+5m06s). It was re-rendered at 1797563423 after a framing fix.
- Revised render: 1797563528 (+8m40s)

## Implementation failures: 2
There were no JS or runtime errors. Two renders came out visibly broken and had to be fixed:
1. First preview: Pip's head sat too low inside his torso, so the shirt hid his mouth. The close shot was framed too tight, cutting off heads.
2. First full render: the close shot on Pip still cut off both characters' heads (the camera target was too low). I raised it and re-rendered.

## Revision attempts: 1
The revised render was correct on the first try.

## Honest assessment
- Visuals: a clean, toy-like look built from primitives (capsules and spheres), with soft shadows, a gradient sky, distant hills, trees, a bench, a lamp post, flowers and a sign. It reads clearly and is pleasant, but it looks plain and "programmer art": there are no outlines, no textures, and the limbs are simple tubes without elbows or knees. The open umbrella canopy is a cone and looks a bit crude. The wide shots show a lot of empty foreground grass.
- Faces: the faces change visibly and work well for the story. Expressions are driven by parameters (eye openness and size, brow angle and height, mouth curve, mouth opening), with blinking and gaze. The sequence goes cheerful, puzzled, shocked looking up, then grumpy, plus a smug Bob with half-closed eyes. Lip movement is a generic open/close oscillation, not real lip-sync.
- Motion: the walk cycle is a basic sine swing of legs and arms with a body bob. There is no foot planting, so feet slide slightly. Turns, reaches, the shrug and the slump are smooth eased keyframes, but they feel stiff and puppet-like. The umbrella handover is a short blended move between the two hands, and it reads correctly. Rain, the cloud turning grey, the shirt darkening as it gets wet and the growing puddle all sell the payoff. Cuts are hard cuts with slight camera drift inside each shot, plus fades at the start and end.
- Comedy: the setup and payoff are clear (Bob knowingly takes the umbrella, and the cloud targets Pip). Timing is a little rushed at the handover.
- No audio.
