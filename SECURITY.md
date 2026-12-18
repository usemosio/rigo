# Security policy

Rigo is a client-side animation library and a local command-line tool. It makes no network requests at runtime and
needs no credentials.

## Reporting a vulnerability

Please do not open a public issue for a security problem. Report it privately through GitHub's "Report a
vulnerability" (Security → Advisories) on github.com/usemosio/rigo. We aim to reply within 7 days.

## Scope

In scope:
- The published package: library code, the `rigo` CLI, and the preview server (`rigo preview`, which serves local
  files on localhost).

Out of scope:
- Vulnerabilities in peer dependencies (three, esbuild, Playwright, Chromium, ffmpeg); report those upstream.
- Scene or character files you choose to run: they are code, like any module you import.

## Supported versions

During the alpha, only the latest published version gets fixes.
