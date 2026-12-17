# Props and interactions (shot API)

> This page is the multi-actor `shot()` API (carry, place, hand over…). Scene files (`scene()`, `actors`) have their
> own object actions: `{ object, hand, start, end, use?, present?, place? }`, a handover with `give: { actor, at? }`
> on the giver and `{ object, hand, from, end }` on the receiver. See [scenes.md](scenes.md) and
> [production.md](production.md).

```ts
import { anchor, type PropDef } from '@usemosio/rigo'
const bowl: PropDef = { id: 'bowl', model: 'bowl', handle: [-0.07, 0.03, 0],
  sockets: { left: [-0.08, 0.03, 0], right: [0.08, 0.03, 0] },   // two-hand grip points (prop space)
  rest: anchor([0.4, 0.78, -1.0]) }                               // where it sits (world, y = surface height)
```

Models: cup, newspaper, bowl, plate, glass (Ø0.07 × 0.12), money, box, phone, or `definePropModel(...)` — sizes in
docs/SDK.md §5. Prop space: origin at the bottom centre, axes = world axes at rest. The left hand (+X) grips a handle
at +X, the right hand at −X (e.g. glass: left `[0.035, 0.05, 0]`, right `[-0.035, 0.05, 0]`).

| Want | Tracks |
|---|---|
| pick up | `['take', a, b, { prop:'bowl', hand:'right' }]` or `hands:'both'` (actor must be within reach — walk there first) |
| hold while acting | `['carry', b, c, { prop, hands:'both', at:'tray' }]`; poses: read (in front of face), chest, tray (level, two hands), lap (seated), present (raised to the viewer), offer (arm extended forward — handing), side (by the hip), or `[x,y,z]` chest space: meters from the chest joint, +X actor's left, +Y up, +Z forward |
| already holding at start | `carry` with `attached: true` from frame 0 |
| put down | `['place', c, d, { prop, hand, target:'table' }]` (world point on the surface) |
| hand over A→B | A: `place {target:'handoff'}` ends at frame R; B: `take` spanning R (grip lands ~0.4 s before R). Give both actors the PropDef; B's rest = the handoff point |

`take` reaches on an arc from above, looks at the prop and steps closer if it is out of reach (`REACH_APPROACH`).
Walks curve around stage pieces with footprints (tables, chairs, stools, carts). Arms are not collided with scenery:
do not park an actor so close to a table that a hanging arm passes through its top, and check the grip frames.

Check `PROP_IN_BODY`, `REACH_SHORT`, `CARRY_WITHOUT_TAKE`, `ALREADY_HELD` diagnostics with `rigo verify core`.
Then look at stills at the grip frame and the release frame: the hand must touch the prop, the prop must not float.
Multi-actor: write a `Performance` with `roles` and per-role `build` (see examples/benchmarks/c-street-food.ts).
