---
"@lexion-rte/tools": minor
---

Report content dropped when parsing HTML. `fromHTML`, `generateJSON`, `parseHTML` and `setHTML` take an `onContentLoss(report)` option, called when the schema dropped text, images, tables, styles or elements, each with a count and an example. `checkHTML(html, extensions)` from `@lexion-rte/tools/server` returns the report without an editor, and `findContentLoss(source, doc, document)` compares any parsed element with its document. Markup dropped on purpose for safety is not reported.
