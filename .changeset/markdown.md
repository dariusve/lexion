---
"@lexion-rte/tools": minor
---

Markdown (#20): `@lexion-rte/tools/markdown` with `toMarkdown` / `fromMarkdown` (and schema-level `serializeMarkdown` / `parseMarkdown`) for CommonMark plus GFM tables, task lists and strikethrough. Nodes and marks declare Markdown support with a `markdown` field in their spec (`serialize`, `parse`, `setup` for markdown-it plugins), or through `options.nodes` / `options.marks`. Raw HTML stays text; unsupported formatting keeps its text.
