---
"@lexion-rte/starter-kit": minor
"@lexion-rte/core": minor
---

Split the starter kit into individual, configurable extensions (#6).

- `@lexion-rte/starter-kit`: new `StarterKit` bundle (`starterKitExtension` is now the same object) built from 22 extensions that can be used on their own: `History`, `ListKeymap`, `Paragraph`, `Blockquote`, `HorizontalRule`, `Heading`, `CodeBlock`, `Image`, `OrderedList`, `BulletList`, `ListItem`, `Link`, `Italic`, `Bold`, `Code`, `Strike`, `Underline`, `HardBreak`, `BaseKeymap`, `Gapcursor`, `Dropcursor`, `TrailingNode`.
- `StarterKit.configure({ … })` disables parts (`strike: false`) or configures them: `heading.levels`, `HTMLAttributes` on every node and mark, `link.protocols`, `history.depth` / `newGroupDelay`, drop cursor `color` / `width` / `class`.
- **Behavior change:** `starterKitExtension` no longer sets `schema`; it contributes node and mark specs on top of the core schema. Commands, shortcuts, input rules, JSON (including mark order) are unchanged. `starterKitSchema` / `createStarterKitSchema()` / `createStarterKitCommands()` still work; node order inside the schema differs (core nodes first). Passing `schema: starterKitSchema` with `StarterKit` keeps working.
- New `createLinkMarkSpec(protocols)`.
- `@lexion-rte/core`: new `LexionExtension.extensions` (nested extensions, registered depth first; `removeExtension()` on the parent removes the children; `use()` rolls the whole group back on failure), the `addExtensions` factory hook, `flattenExtensions()`, and `mergeDOMOutputAttributes()`. `composeSchema` skips a contributed spec that is the very spec already in the base schema.
