# Acting

Track = `[verb, startFrame, endFrame, opts]`. Use `const s = (sec) => Math.round(sec * 24)` for readable timing.

Beat recipe: **intent → anticipation → action → reaction → settle**. Overlap tracks slightly (6–12 frames) so the
next beat begins while the previous one fades; keep eyes leading (glance/lookAt 4–8 frames before the body acts).

| Want | Tracks |
|---|---|
| move | `walkTo {target}`, `runTo`, `enter {to, from:'left'}`, `exit {to:'right'}`, `turn {face:'+Z'}`, `turnTo {target}` |
| sit/stand | `sit {seat}` (world point ON the seat surface, e.g. `[0,0.44,-0.4]`), later `stand {}` |
| attention | `lookAt {target}`, `glanceAt {target}`, `listen {target}`, `nod {count}`, `shakeHead {count}` |
| gesture | `wave {hand, gaze}`, `pointAt {hand, target}`, `present {hand}`, `shrug`, `think`, `lean {direction, amount}` |
| emotion | `react {emotion, weight}` (beat), `express {emotion}` (held). happy, surprise, sad, angry, laugh, joy, neutral |
| speech | `speak {text}` (procedural mouth + small gestures); `visemes: [{t, v}]` for timed mouth shapes |
| fine control | `pose {keys:[{at:0, face:{...}}, {at:1, ...}]}`, `opts.mask: ['face','gaze']`, `in`/`out`/`priority` |

- Only one locomotion verb at a time (`LOCOMOTION_OVERLAP`). Leave ~0.5 s per metre walking (more for elderly).
- Gestures layer over walking/sitting automatically; use `mask` to keep a gesture off the arms or face.
- Reusable beats: `const surprised = clip([...])` then spread `...surprised(at)` into the track list.
- Custom verbs: `defineVerb({ id:'me.x@1', verb:'x', arms|body|face|gaze: c => ... })` in your file, then
  `shot({ extensions: [defineExtension({ id:'me', verbs:[x] })] })`. Use `c.local`/`c.u` for timing, `c.rest[side]`
  as the arm base pose, `c.target(id)` + `c.toChest(p)` for aiming.
- Free behaviour you do NOT need to author: the gaze leads walks and turns, anticipation and settle around steps,
  aperiodic idle, wrist and finger follow-through, and brows leading the mouth. Use `['hold', a, b, {}]` for deliberate
  stillness (a beat before a reaction reads better than constant motion).
- Personality modulates everything; don't hand-tune timing per character before trying a preset.
