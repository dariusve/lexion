---
"@lexion-rte/core": minor
"@lexion-rte/starter-kit": patch
"@lexion-rte/ui": patch
---

Chainable commands, `isActive()` and `getAttributes()` (#7).

- `editor.chain().toggleHeading(2).toggleBold().run()`: each step runs on the state the previous one produced and the chain is dispatched as one transaction (one update event, one undo step). `command(name, ...args)` adds any registered command.
- `editor.commands.toggleBold()`: typed command methods from `LexionCommands`.
- `editor.can()` without arguments: dry-run commands and chains (`can().toggleBold()`, `can().chain()…run()`). `can(name, ...args)` is unchanged.
- `editor.isActive(name, attrs?)` and `editor.getAttributes(name)` for nodes and marks, plus state-level `isActive`, `getAttributes`, `isMarkActive`, `isBlockActive`, `getSelectedTextblocks` and `findMarkRange` exports. `isMarkActive` now accepts attributes and `isBlockActive` counts a node selection.
- starter-kit: `isMarkActive`, `isBlockActive`, `findMarkRange` are now re-exported from core.
- ui: the toolbar's automatic active state uses core `isActive`.
