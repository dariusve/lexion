---
"@lexion-rte/angular": patch
"@lexion-rte/astro": patch
"@lexion-rte/next": patch
"@lexion-rte/nuxt": patch
"@lexion-rte/solid": patch
"@lexion-rte/svelte": patch
"@lexion-rte/api": patch
"@lexion-rte/docs": patch
"@lexion-rte/playground": patch
---

Add missing documentation and fix outdated docs and wiki references:

- Add inline JSDoc comments for public APIs in `@lexion-rte/angular`, `@lexion-rte/astro`, `@lexion-rte/next`, `@lexion-rte/nuxt`, `@lexion-rte/solid`, and `@lexion-rte/svelte`.
- Add missing `README.md` files for `apps/api`, `apps/docs`, and `apps/playground`.
- Update `docs/PACKAGE_APIS.md`, `docs/LEXION_OVERVIEW.md`, and `docs/LICENSING_MODEL.md` to cover all 16 community packages.
- Register `docs/START_FROM_HTML.md` in the docs site navigation (`apps/docs/src/content.ts`) and update `scripts/prepare-wiki.mjs` so the generated GitHub Wiki Home page lists `Start from HTML` and all framework adapters.
