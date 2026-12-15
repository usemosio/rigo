# Character design (`character()`)

1. Start from silhouette: `proportions.height` (m), `headRatio` (0.13 realistic, 0.24 default cartoon, 0.35–0.5 chibi),
   `build`, `belly`, `shoulders`, `legRatio`, `armRatio`, `headShape`, `torsoShape`, `headWidth`.
2. Identity: `skin`, `hair {style, color}`, `facialHair`, `face {eyes, brows, nose, mouth, cheeks, ears}`.
3. Clothes: `top {kind, color, pattern, colors, sleeves}`, `bottom {kind, …}`, `shoes`. Patterns: plaid, check,
   stripes, dots, batik, floral, knit. Indonesian staples: `kebaya`, `sarong`, `long-skirt`, `kopiah`, `hijab`, batik.
4. Accessories/parts: `headwear`, `accessories: [{kind:'glasses'}, {kind:'apron'}]`, `parts: [{kind:'scarf'}, …]`.
   Built-in part kinds: hair, hijab, glasses, moustache, beard, apron, kopiah, cap, beret, helmet, bandana, antenna,
   screen (face display), wheel, scarf. `hijab` hides ears and all hair (a `bun` becomes a covered bump);
   `headwear.drape: 'short'` (default collar) | `'cape'` (over shoulders/chest, hides upper arms) | `'none'`.
   `bandana` is a thin forehead band, not a headscarf; `kopiah` = black peci; `beret` tilts to `side`.
   Face booleans: `cheeks.blush: true|false`, `ears: true|false`.
5. Personality drives HOW verbs move: `'elderly' | 'nervous' | 'energetic' | 'lazy' | 'confident' | 'angry' |
   'exhausted' | 'playful' | 'neutral'` or `{ energy, tension, confidence, age, expressiveness }` 0–1.

```ts
export const pakDarto = character({
  id: 'darto', proportions: { height: 1.66, headRatio: 0.26, build: 0.6, belly: 0.6 },
  skin: '#b87a50', hair: { style: 'short', color: '#222' }, facialHair: { moustache: '#222' },
  top: { kind: 'shirt', pattern: 'batik', colors: ['#6b3e26', '#e2b77a'] }, bottom: { kind: 'sarong', pattern: 'check' },
  headwear: { kind: 'kopiah', color: '#1d1d1d' }, personality: 'confident',
})
```

6. Visual language (not just colours): `look: { shading: 'flat'|'toon'|'clay'|'lowpoly'|'standard', detail }`,
   `limbs: { arms/legs: 'stroke'|'segments'|'tube'|'none' }`, `proportions.torsoProfile` (custom silhouette),
   `outline: false|{width}`, `motion: { steps: 2 }` (stop-motion) or `{ snap: 0.9 }` (mechanical). Anything the options
   cannot express → a custom part (modeling.md) or a whole adapter.

Check it: render a turnaround still set with `orbitCamera({ role: 'lead', azimuth: 0|90|180 })` or `framing` with
different `azimuth`, plus a close-up (`size: 'closeup'`). Look for floating/clipping parts and unreadable faces.
Built-in illustrated alternatives: `grandpa()`, `stickman()`, `beanVendor()` (2D bean-head card).
