# @lexion-rte/starter-kit

## 0.4.0

### Minor Changes

- 4ecf830: Security: inert HTML parsing and a link URL allowlist.

  **`@lexion-rte/tools`**

  - `fromHTML` now parses into an inert document (`document.implementation.createHTMLDocument()`) instead of setting `innerHTML` on an element of the live document. In browsers the old code ran `<img src=x onerror=...>` handlers even on a detached element. `toHTML` also serializes through an inert document.

  **`@lexion-rte/starter-kit`**

  - New `isSafeLinkHref(href, allowedProtocols?)` (plus `defaultAllowedLinkProtocols` and `linkMarkSpec`). Allowed by default: `http:`, `https:`, `mailto:`, `tel:`, relative URLs and `#fragment` links. The protocol check ignores case, whitespace and control characters.
  - **Behavior change:** the `link` mark uses the allowlist. Parsed/pasted links with an unsafe `href` (`javascript:`, `data:`, `vbscript:`, ...) are dropped and their text is kept, and `toDOM` never writes an unsafe `href` (the `<a>` is rendered without it), including for documents loaded with `setJSON()`.
  - **Behavior change:** `setLink` returns `false` and does not dispatch for an unsafe `href`.

- 4ecf830: Command fixes, typed commands, state helpers and an undo-safe trailing paragraph.

  - **Behavior change:** `toggleHeading(level)` now toggles. If every selected textblock is already a heading of that level, they become paragraphs; otherwise they all become that heading (before, running it on an H2 did nothing and returned `false`). `toggleCodeBlock` uses the same rule, so a selection starting in a code block and ending in a paragraph becomes code instead of paragraphs.
  - **Behavior change:** `unsetLink` with an empty selection removes the whole link around the cursor (before it returned `true` and removed nothing). It returns `false` and does not dispatch when there is no link to remove, also for a non-empty selection without links.
  - **Behavior change:** the trailing paragraph is never an undo step (`addToHistory: false`), and it is applied right after construction, `setJSON()` and extension changes through core's `LEXION_INIT_META` transaction. The `onCreate` hook that dispatched it was removed. As a consequence, undoing an edit no longer removes a trailing paragraph that the edit caused.
  - All commands work with `editor.can()`: `setLink`, `unsetLink`, `insertHorizontalRule` and `insertHardBreak` no longer call `dispatch` when it is undefined.
  - **Typed commands (TypeScript):** the starter-kit commands are declared in core's `LexionCommands`, so `execute()` / `can()` check their arguments (`editor.execute("toggleHeading", "2")` no longer compiles). Code that passes the wrong argument types on purpose must use a `string`-typed command name.
  - New helpers: `isMarkActive(state, markType)`, `isBlockActive(state, nodeType, attrs?)` and `findMarkRange($pos, markType)`.

### Patch Changes

- 52e08ff: Relicense the community packages from GPL-3.0-or-later to MIT, so they can be used in proprietary applications. Each package now ships its own `LICENSE` file. Earlier releases keep their GPL license. Premium packages and services remain available under separate commercial terms.
- 350bf23: Internal dependencies are published as compatible ranges (`workspace:^` → `^x.y.z`) instead of exact versions, so e.g. `@lexion-rte/vue2` no longer pins an older `@lexion-rte/web` than the latest compatible release.
- Updated dependencies [4ecf830]
- Updated dependencies [52e08ff]
- Updated dependencies [584ab35]
- Updated dependencies [350bf23]
  - @lexion-rte/core@0.3.0

## 0.3.0

### Minor Changes

- 785eb57: Add keyboard shortcuts and Markdown input rules.

  - Shortcuts: `Mod-z` / `Shift-Mod-z` / `Mod-y` undo and redo (they were not bound before), `Mod-b` / `Mod-i` / `Mod-u` / `Mod-e` / `Shift-Mod-s` marks, `Mod-Alt-0..6` paragraph and headings, `Mod-Alt-c` code block, `Shift-Mod-b` blockquote, `Shift-Mod-8` / `Shift-Mod-7` lists, `Shift-Enter` / `Mod-Enter` hard break.
  - Input rules: `# ` … `###### ` headings, `> ` blockquote, `- ` / `* ` / `+ ` bullet list, `1. ` ordered list, ` ``` ` code block, `---` horizontal rule.

### Patch Changes

- 785eb57: Rename ProseMirror-branded public names to neutral ones.

  - `LexionExtension.prosemirrorPlugins` → `editorPlugins`. The old field still works but is deprecated; `editorPlugins` wins when both are set.
  - `PROSEMIRROR_REQUIRED_STYLE_ATTRIBUTE` → `EDITOR_REQUIRED_STYLE_ATTRIBUTE`. The old export remains as a deprecated alias.

- Updated dependencies [785eb57]
- Updated dependencies [785eb57]
- Updated dependencies [785eb57]
  - @lexion-rte/core@0.2.0

## 0.2.2

### Patch Changes

- Expand `@lexion-rte/starter-kit` with more built-in editing commands and default editor behavior. This release adds inline code, strike, underline, blockquote, code block, horizontal rule, and hard break commands, plus list keybindings, gap/drop cursor support, and automatic trailing paragraph handling.

## 0.2.1

### Patch Changes

- 7679d1f: Improve the `@lexion-rte/starter-kit` package documentation with clearer command coverage, usage examples, migration notes, and related reference links.

## 0.2.0

### Minor Changes

- 1d74f2e: Introduce the open-core package split for Lexion.

  Community editing features now ship in `@lexion-rte/starter-kit`, while commercial-only capabilities move behind private package boundaries. Public documentation and package metadata now describe the dual-license/open-core model consistently.

  Migration note:

  - replace imports from `@lexion-rte/extensions` with `@lexion-rte/starter-kit` for starter-kit commands and extensions
  - use the new package/docs structure for community versus commercial features going forward

### Patch Changes

- Updated dependencies [1d74f2e]
  - @lexion-rte/core@0.1.5

## 0.1.0

- Split the community starter-kit out of the former `@lexion-rte/extensions` package.
