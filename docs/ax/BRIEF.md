# Authoring task (Rigo independent authoring test)

You are a developer who just installed the `@usemosio/rigo` package into this project. Make a short animated
character video using ONLY the installed package, its documentation and its skills:

- `node_modules/@usemosio/rigo/skills/rigo/SKILL.md` (start here) and the guides next to it
- `node_modules/@usemosio/rigo/docs/SDK.md`, `README.md`, examples under `node_modules/@usemosio/rigo/examples/`
- type declarations under `node_modules/@usemosio/rigo/dist/**/*.d.ts`

## Brief

**Character — "Mbok Jamu Sari"**: an Indonesian *jamu gendong* seller (traditional herbal-drink vendor), a woman in
her fifties, short and sturdy, in a batik *kebaya* and *sarong*, hair in a bun covered by a *selendang*/headscarf of
your choice, warm and lively personality. Give her ONE accessory that is not a built-in part kind — for example a
woven basket (*bakul*) on her back or a sash — made as a custom part.

**Scene — "Jamu Pagi"** (portrait 1080x1920, 6–9 seconds, 24 fps): a street at morning. She walks in, stops, greets
the camera, picks up a small glass of jamu from a stool or table, presents/offers it to the viewer while saying one
short line in Indonesian, then reacts happily (or laughs). Use at least two camera framings (e.g. a wide shot and a
closer shot).

## Deliverables (in this directory)

1. Source files for the character, custom part and scene.
2. `rigo verify core` passing, a rendered MP4 under `out/video/`, and `rigo verify full` passing for it.
3. At least 4 stills you have looked at (name the files) and an honest description of what looks right and wrong.
4. A file `AX-REPORT.md` with:
   - timestamps (run `date +%s` at the start, at the first passing `verify core`, at the first successfully
     rendered MP4, and at the end);
   - every error or wrong result you hit, what caused it and how you fixed it (count them);
   - every place the docs/skills were missing, unclear or wrong (be specific: file + what you expected);
   - whether you had to read any library source other than docs, skills, examples and `.d.ts` files (you should not);
   - lines of code you wrote per file.

## Rules

- Do NOT modify anything inside `node_modules/` and do not look at any directory outside this project directory
  (no other repositories, no /home/user). The framework is frozen: if something cannot be done, report it.
- No network services other than npm (already installed). Work autonomously; do not ask questions.
- Be truthful: report failures and limitations as they are.
