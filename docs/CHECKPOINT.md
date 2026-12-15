# Checkpoint

- **Repository:** `/home/user/mosio-character` (local git, never pushed). Isolated harness; Mosio host integration unverified.
- **Last passing gates:** A (evaluator + supplied verify.mjs + key adapter-removal test), B (math rig + adapter landmarks + pixel grip check),
  D measured (software). C rendered but **not human-reviewed**. M4 author test run as an agent self-test (see EVIDENCE.md).
- **Active failure:** none in automated tests (`npm test`: 40/40). Open items are review and host integration, not failing checks.
- **Changed paths:** everything under `src/`, `examples/`, `tools/`, `test/`, `docs/`, `fixtures/` (copied from the handoff; `verify.mjs`
  path adjusted to read `./fixtures.json`).
- **Exact next commands:**

```bash
cd /home/user/mosio-character
npm test
npm run verify
node tools/evidence.ts key three orbit
```

After a context reset: read `docs/EVIDENCE.md`, `docs/CONTRACT-CHANGES.md`, this file, then `git log --oneline`.
