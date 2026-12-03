---
"@lexion-rte/starter-kit": minor
---

`BlockStyles` (opt-in, not in `StarterKit`): block styles on paragraphs, headings, blockquotes and list items, as rich text editors commonly write them.

- `margin-left` (block indent) as the `indent` attribute and `line-height` as `lineHeight`. Each can be turned off (`indent: false`, `lineHeight: false`).
- `classes`: an allowlist of classes kept as `blockClass`. It is empty by default, so classes are still dropped.
- Values must be safe, non-negative CSS lengths or line heights. They are checked when read and when written.
- Commands: `setBlockIndent(value | null)`, `setLineHeight(value | null)` and `toggleBlockClass(name)`.
