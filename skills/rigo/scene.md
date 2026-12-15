# Stage and cameras

Stage: `{ kind: 'studio', background }` (clean), `{ kind: 'set', set: 'livingRoom' | 'streetBackdrop', pieces: [...] }`,
or `'shop'` (counter). Pieces: armchair, sideTable, window, lamp, plant, rug, wallArt, chart, priceTag, cart, stool.
Pieces are visual only — put matching world points (`seat`, `table`, `handoff`) at their real heights yourself:
armchair seat 0.42 (`seatHeight`), sideTable top 0.5 (`height`, radius 0.24), stool 0.44, cart counter 0.78
(`counterHeight`). `streetBackdrop {signs: string[]}` sets the shop-sign texts. No time-of-day/sky control yet.
Animated pieces: `chart {values, labels, at:[t0,t1]}` grows bars; `priceTag {prices, at:[t0,t1]}` steps prices;
`window {birdAt}`.

Cameras — **world-space degrees**: azimuth 0 = from +Z (front of an actor at yaw 0), +90 = from +X (that actor's
left), 180 = from behind; add the actor's yaw if it has turned. Elevation = degrees above.

```ts
camera: sequence([
  { from: 0,       camera: establishing({ center: [0, 0.9, -0.5], distance: 4.2, height: 0.4 }) },
  { from: s(2.5),  camera: framing({ role: 'lead', size: 'full', azimuth: 15, elevation: 5 }), blend: s(0.8) },
  { from: s(6),    camera: overShoulder({ from: 'customer', to: 'vendor', side: 'right' }) },   // cut
  { from: s(9),    camera: dollyIn(framing({ role: 'lead', size: 'medium' }), { from: s(9), to: s(11), amount: 0.15 }) },
])
```

- Sizes measured from the body: wide = 3.2 × height, full = whole body, medium = waist-up, closeup = head
  (1.55 × head), extremeCloseup. Big heads make `medium` chest-up; for knees-up use `establishing` with a distance.
- `framing` rotates up to ±90° to dodge *actors* in front (`avoid: false` keeps your angle); scenery is not checked —
  look for poles/furniture in front of faces in stills.
- Sizes: wide, full, medium, closeup, extremeCloseup. Use full for walking/sitting, medium for gestures with props,
  closeup for reactions. Blend for continuous moves, cut on action for energy; hold each shot ≥ 1.5 s.
- Portrait (`[1080,1920]`) and landscape (`[1920,1080]`) share code: `rigo render scene.ts --size 1920x1080`.
  Check both — portrait crops side props; widen `establishing` distance or pick `size: 'full'`.
- Custom scenery: `defineSet('name', c => ({ object, update?(t, frame) }))` in an adapters module.
