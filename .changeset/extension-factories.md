---
"@lexion-rte/core": minor
---

Tiptap-style extension authoring (#5).

- New `Extension.create`, `Node.create` and `Mark.create` factories with `addOptions`, `addStorage`, `addGlobalAttributes`, `addCommands`, `addEditorPlugins`, `addStatusBarItems`, `onCreate`, `onDestroy` and (nodes/marks) `spec` hooks. They return a `LexionExtensionDefinition`, a regular `LexionExtension`.
- `definition.configure(options)` returns a copy with options deep-merged; `definition.extend(config)` returns a new definition whose hooks can call the original through `parent` and inherit the ones they do not define.
- New `LexionExtension.storage` factory and `editor.storage` (typed through the `LexionStorage` interface). Storage is created per editor, follows `use()` / `removeExtension()`, and `definition.storageOf(editor)` returns it typed.
- New `LexionExtension.globalAttributes`: add attributes (default, `parseDOM`, `renderDOM`) to node and mark types defined by other extensions, such as `textAlign` on paragraphs and headings. `editor.use()` rejects extensions that set it.
