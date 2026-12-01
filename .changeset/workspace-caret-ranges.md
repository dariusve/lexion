---
"@lexion-rte/core": patch
"@lexion-rte/starter-kit": patch
"@lexion-rte/tools": patch
"@lexion-rte/web": patch
"@lexion-rte/ui": patch
"@lexion-rte/react": patch
"@lexion-rte/vue": patch
"@lexion-rte/vue2": patch
"@lexion-rte/angular": patch
"@lexion-rte/svelte": patch
"@lexion-rte/solid": patch
"@lexion-rte/astro": patch
"@lexion-rte/next": patch
"@lexion-rte/nuxt": patch
---

Internal dependencies are published as compatible ranges (`workspace:^` → `^x.y.z`) instead of exact versions, so e.g. `@lexion-rte/vue2` no longer pins an older `@lexion-rte/web` than the latest compatible release.
