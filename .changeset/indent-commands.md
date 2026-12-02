---
"@lexion-rte/starter-kit": minor
---

`BlockStyles` commands `indent()` and `outdent()`:

- In a list item they nest or un-nest it (`listItemTypes`, default `list_item` and `task_item`).
- Elsewhere they move the selected blocks' `margin-left` by `indentStep` (default `"40px"`), as CKEditor 5's block indent does. A value in another unit becomes one step on indent and is removed on outdent.
- Both return `false` when nothing moves.

`nextBlockIndent(current, step, direction)` exposes the step rule.
