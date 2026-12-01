---
"@lexion-rte/tools": patch
"@lexion-rte/starter-kit": minor
"@lexion-rte/web": minor
---

Size, performance and accessibility checks (#26). `serializeMarkdown` / `toMarkdown` are now linear in the document size (9,000 blocks: ~410 ms → ~12 ms; same output, new `chunkSize` option). Task item checkboxes get an accessible name (`Task: <text>`, configurable with `TaskItem.configure({ checkboxLabel })`; `taskCheckboxLabel` is the default). The editable area is named "Rich text editor" (`DEFAULT_EDITOR_ARIA_LABEL`) when neither `ariaLabel` nor `ariaLabelledBy` is given.
