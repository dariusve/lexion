---
"@lexion-rte/starter-kit": minor
"@lexion-rte/ui": minor
---

`TableOfContents` extension: the document's headings in `editor.storage.tableOfContents.headings` (level, text, position, index, `UniqueId` id when present, and whether the cursor is in the section), `onUpdate` when the list changes, and a `scrollToHeading(idOrIndex)` command. `getTableOfContents(doc)` builds the list from any document. `createTableOfContents()` in `@lexion-rte/ui` renders it as a sidebar.
