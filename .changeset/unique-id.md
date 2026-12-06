---
"@lexion-rte/starter-kit": minor
---

`UniqueId` extension: a unique `id` attribute on the configured node types (default paragraphs and headings), for comments, block links and tables of contents. Ids are generated when content is loaded or created. When a block is split or a copy is pasted, the original keeps its id and the copy gets a new one. Ids are written and read as `data-id` in HTML. Options: `types`, `attributeName`, `generateId`. Also exports `findNodeById(doc, id)` and `assignUniqueIds(state, options)`.
