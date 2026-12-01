---
"@lexion-rte/core": minor
---

`can()`, typed commands, document validation, and state that survives extension changes.

- **Breaking (types):** `EditorCommandContext.dispatch` is now optional. It is `undefined` when a command runs through the new `editor.can()`. Command handlers must call `dispatch?.(tr)` (or check `if (dispatch)`) and return whether they could run. ProseMirror commands (`toggleMark`, `setBlockType`, ...) already handle this.
- New `editor.can(command, ...args)`: runs the handler without `dispatch`, so it never changes state. Returns `false` for unknown commands instead of throwing. Also added to the `LexionEditor` interface.
- New `LexionCommands` interface and `LexionCommandArgs` type. Extensions declare `name → argument tuple` with declaration merging and `execute()` / `can()` are type-checked against it; names that are not declared (or typed as `string`) keep accepting any arguments.
- **Behavior change:** documents are validated. The `doc` option and `setJSON()` throw `Invalid document: <reason>` for JSON the schema does not allow (before, `Node.fromJSON` accepted e.g. text directly in `doc`). A rejected `setJSON()` leaves the state and listeners untouched. New `parseJSONDocument(schema, json)` exposes the same check.
- **Behavior change:** `use()` and `removeExtension()` reconfigure the state instead of recreating it, so undo history, selection, stored marks and the state of the other plugins are kept. Each extension's plugins are created once and reused. If an extension's `onCreate` throws in `use()`, its `onDestroy` is called before rolling back.
- New `LEXION_INIT_META` (`"lexion:init"`): after construction, `setJSON()` and extension changes, core applies one transaction with this meta (and `addToHistory: false`) so plugins can normalize the document immediately. `setJSON` / `extensions` update events report `docChanged` against the normalized document.
