# Sticktoon Classic examples

Clean vector stick-cartoon characters drawn from Rigo's rig: one rig, one motion timeline, costumes as data.

| File | What it shows |
|---|---|
| `short.scene.ts` | 12 s vertical short: walk in, notice a clue, crouch, inspect with a magnifier, a line, point; three others react in turn |
| `three-host.ts` | The same story inside your own Three.js renderer, camera and clock (`createCast`) |
| `turnaround8.scene.ts`, `views4.scene.ts` | Eight and four views of the detective |
| `expressions.scene.ts` | The 16 expressions |
| `poses.scene.ts`, `gestures.scene.ts` | Poses (crouch, sit, reach, shrug…) and gestures with props (cup, magnifier) |
| `cast.scene.ts` | The eight presets plus a new profession made only from configuration |
| `walkstudy.scene.ts` | Lateral travel with the face to camera and in profile, turn in place, uneven strides, sitting on a seat |

```bash
node src/cli/main.ts render examples/sticktoon/short.scene.ts --out out/sticktoon-short.mp4
node src/cli/main.ts still examples/sticktoon/cast.scene.ts --frame 0 --out out/sticktoon-cast.png
node --conditions=source tools/sticktoon/walk-study.ts > out/walk-study.json
```

A character: `sticktoonCharacter('ani', 'scientist', { costume: { coat: { color: '#264653' } } })`, or a costume of your own
(`{ skin, costume: { coat, hat, hair, bottom, glasses, moustache, hijab } }`). Postures: `postures: [{ kind: 'crouch' | 'sit', start, end }]`.
