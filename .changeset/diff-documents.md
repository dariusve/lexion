---
"@lexion-rte/tools": minor
---

`diffDocuments(a, b)` in the new `@lexion-rte/tools/diff` entry: lists what changed between two documents of the same schema (`insert`, `delete`, `replace`, `format` and `block` changes) with ranges and text in both documents. Blocks are matched first, then changed blocks are compared word by word (CJK character by character). Works without a DOM.
