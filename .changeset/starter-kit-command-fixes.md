---
"@lexion-rte/starter-kit": minor
---

Command fixes, typed commands, state helpers and an undo-safe trailing paragraph.

- **Behavior change:** `toggleHeading(level)` now toggles. If every selected textblock is already a heading of that level, they become paragraphs; otherwise they all become that heading (before, running it on an H2 did nothing and returned `false`). `toggleCodeBlock` uses the same rule, so a selection starting in a code block and ending in a paragraph becomes code instead of paragraphs.
- **Behavior change:** `unsetLink` with an empty selection removes the whole link around the cursor (before it returned `true` and removed nothing). It returns `false` and does not dispatch when there is no link to remove, also for a non-empty selection without links.
- **Behavior change:** the trailing paragraph is never an undo step (`addToHistory: false`), and it is applied right after construction, `setJSON()` and extension changes through core's `LEXION_INIT_META` transaction. The `onCreate` hook that dispatched it was removed. As a consequence, undoing an edit no longer removes a trailing paragraph that the edit caused.
- All commands work with `editor.can()`: `setLink`, `unsetLink`, `insertHorizontalRule` and `insertHardBreak` no longer call `dispatch` when it is undefined.
- **Typed commands (TypeScript):** the starter-kit commands are declared in core's `LexionCommands`, so `execute()` / `can()` check their arguments (`editor.execute("toggleHeading", "2")` no longer compiles). Code that passes the wrong argument types on purpose must use a `string`-typed command name.
- New helpers: `isMarkActive(state, markType)`, `isBlockActive(state, nodeType, attrs?)` and `findMarkRange($pos, markType)`.
