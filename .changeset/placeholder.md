---
"@lexion-rte/starter-kit": minor
"@lexion-rte/web": minor
"@lexion-rte/core": minor
---

Placeholder extension (#10).

- starter-kit: new `Placeholder` extension (not in `StarterKit`): hint text in empty nodes via a `data-placeholder` decoration. Options: `placeholder` (text or per-node function receiving `{ editor, node, pos, hasAnchor }`), `showOnlyCurrent`, `showOnlyWhenEditable`, `includeChildren`, `emptyNodeClass`, `emptyEditorClass`.
- web: the default stylesheet renders `[data-placeholder]` with `::before` (color via `--lexion-placeholder-color`) and hides editable-only placeholders in read-only views.
- core: `editorPlugins` / `addEditorPlugins` now also receive `editor` (and, for factory extensions, `storage`), like the other hooks. Existing implementations keep working.
