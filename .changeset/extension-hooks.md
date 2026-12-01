---
"@lexion-rte/core": minor
"@lexion-rte/starter-kit": minor
---

Extension hooks and editor events (#8).

- core: new `LexionExtension` hooks `keyboardShortcuts`, `inputRules`, `pasteRules`, `nodeViews`, `onUpdate`, `onSelectionUpdate`, `onTransaction`, `onFocus`, `onBlur`, and the matching factory hooks (`addKeyboardShortcuts`, `addInputRules`, `addPasteRules`, `addNodeView`, `on*`). Node views reach every adapter's view through plugin props, with no adapter changes.
- core: `PasteRule`, `markPasteRule` and `createPasteRulesPlugin`; `InputRule`, `textblockTypeInputRule`, `wrappingInputRule`, `undoInputRule` are re-exported.
- core: `editor.on(event, handler)` / `off()` with `create`, `transaction`, `selectionUpdate`, `update`, `focus`, `blur`, `destroy`; `editor.view`, `editor.isFocused`, and a built-in `focus(position?)` command (works in chains).
- core: an internal plugin is now always first in `editor.state.plugins`; extension storage is created before the extension's plugins, so plugin hooks can read it. New dependencies: `prosemirror-inputrules`, `prosemirror-keymap`, `prosemirror-view`.
- starter-kit: extensions use the new hooks instead of building keymap and input rule plugins; `BaseKeymap` binds `Backspace` to undo the last input rule first. Within `History`, the key bindings plugin now precedes the history plugin. `prosemirror-keymap` is no longer a dependency.
