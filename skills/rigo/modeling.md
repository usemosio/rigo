# Custom bodies and parts

Order of preference: (1) `character()` options → (2) `parts` with built-in kinds → (3) your own `definePart` →
(4) a whole `defineAdapter`. Never patch library files.

## Custom part (Three.js, trusted code)

```ts
// my-parts.ts — list it in shot({ adapters: ['./my-parts.ts'] })
import { definePart, figureAdapterWith } from '@usemosio/rigo/figure'
import { lathe, roundedBox, ellipsoid, mirrored } from '@usemosio/rigo/model'
export const caping = definePart('caping', c => {                    // conical farmer hat
  const T = c.three, r = c.head.rx
  const hat = new T.Mesh(lathe([[0, 0], [r * 2.2, 0], [0, r * 0.9]], 48), c.material({ color: String(c.params.color ?? '#d9b26f'), pattern: { kind: 'knit' } }))
  hat.position.y = c.head.ry * 0.75; c.anchors.head.add(hat); c.outline(hat)
  return { hidesHairTop: true }
})
export default figureAdapterWith([caping])
// in the character: parts: [{ kind: 'caping', attach: 'head', params: { color: '#c9a35f' } }]
```

- Size everything from `c.head.{rx,ry,rz}` and `c.rig.dims` (proportions) so the part follows any body size.
- Anchors: root, pelvis, spine, chest, neck, head, head.top, face, wrist.L/R, hand.L/R, ankle.L/R. Anchor frames:
  +Z forward, +Y up, +X the character's left; `head` is at the head centre, `chest` at mid-torso (top of the spine).
- Torso surface: half-width `c.figure.torso.radius` (m), half-depth `radius * c.figure.torso.depth` (`depth` is a
  ratio). Put back-mounted things at `-(radius * depth) * 1.1` in z from the chest anchor.
- `scale` on a mesh also scales its children's positions; size geometry instead of scaling groups you position.
- `c.surf(u, v, d)` gives points on the face surface (u,v ∈ [−1,1]) for stickers, masks, freckles.
- Animate only in `update(pose, ctx)` from `ctx.t` and `pose.face[...]` channels.
- Only one module may define the figure adapter for a shot: put all your parts into one `figureAdapterWith([...])`.

## Non-human anatomy

Make an `Anatomy` object: `{ id, capabilities, proportions: spec => humanoidProportions({...}) }`. Drop `arm.*` and
`grip.*` for armless bodies; add custom capabilities (e.g. `'lid'`) that your verbs `requires`. Use
`proportions: { headShape: 'none', torsoShape: 'none' }` and one big custom part when the body is an object
(appliance, fruit, box). Map unavailable verbs with `defineExtension({ fallbacks: { wave: ['myWave'] } })`.
Reference: `examples/benchmarks/d-mascot/` (rice cooker). Rolling bodies: `anatomy: 'roller'` + `wheel` part.
