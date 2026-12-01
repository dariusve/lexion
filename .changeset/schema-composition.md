---
"@lexion-rte/core": minor
---

Compose the editor schema from multiple extensions (#4).

- New `LexionExtension.nodes` / `marks`: node and mark specs an extension adds to the editor schema. Any number of extensions can contribute; core appends them to the base schema (the `schema` option, the single full-`schema` extension, or the core schema). Defining an existing node or mark name throws instead of silently replacing it.
- New `LexionExtension.priority` (default `100`, `DEFAULT_EXTENSION_PRIORITY`): higher priorities add their specs first and run their editor plugins first. Equal priorities keep registration order, so existing setups are unchanged.
- New exports `composeSchema(extensions, explicitSchema?)` and `sortExtensionsByPriority(extensions)`.
- `editor.use()` now also rejects extensions that set `nodes` or `marks` (the schema is fixed at construction).
