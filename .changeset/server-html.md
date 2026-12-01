---
"@lexion-rte/tools": minor
"@lexion-rte/api": minor
---

DOM-free server HTML (#21): `renderHTML` / `generateHTML` render JSON to HTML from the schema's `toDOM` specs without a DOM (`toHTML` falls back to it when there is no `document`); `@lexion-rte/tools/server` adds `generateJSON`, `parseHTML`, `setHTML` and `createServerDocument` (linkedom, no jsdom). `fromHTML` / `toHTML` accept server documents without `document.implementation`. The API app gains `POST /documents/from-html` and `POST /documents/to-html`.
