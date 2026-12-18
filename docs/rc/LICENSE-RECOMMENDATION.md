# Root license: recommendation

**Decided (2026-12-18): MIT.** The owner chose MIT; `LICENSE` ("Copyright (c) 2026 Mosio") and `"license": "MIT"` are
in place. This page keeps the reasoning that was presented before the decision.

## Recommendation: MIT

- **Compatibility.** The adopted code, three-procedural-locomotion and the motion-engine catalogs, is MIT, and so is
  three.js. MIT keeps the whole package under one simple set of terms.
- **Adoption.** Most of the Three.js ecosystem uses MIT, and companies and agents can use it without legal review.
- **Ecosystem.** Rigo is meant as a building block, the way GSAP or three.js are used inside larger products.
  Permissive terms help that.

## Alternatives

| License | When it fits | Trade-off |
|---|---|---|
| Apache-2.0 | You want an explicit patent grant and a NOTICE file mechanism | Longer; still compatible with the MIT parts |
| MPL-2.0 | Changes to Rigo's own files must stay open, while products using it can be closed | File-level copyleft; some companies avoid it |
| Source-available or commercial (BSL, custom EULA) | Rigo should be monetised directly | Not "open source"; reduces adoption; the MIT notices of the adopted parts still apply |

## Steps once chosen (done, except removing `private`, which waits for the publication)

1. Add `LICENSE` with the chosen text and the copyright holder (for example "Copyright (c) 2026 Mosio").
2. In `package.json`, set `"license"` and remove `"private": true`, which currently blocks accidental publication.
3. Keep `THIRD_PARTY_NOTICES.md` and the files under `src/adopted/*/` in the package; they are in `files` already.
4. Confirm the contributor terms. Commits so far use the placeholder author `dev <dev@local>` and were produced in
   Claude Code sessions for the owner.
