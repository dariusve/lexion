# @lexion-rte/tools

## 0.2.0

### Minor Changes

- c0aae6d: Markdown (#20): `@lexion-rte/tools/markdown` with `toMarkdown` / `fromMarkdown` (and schema-level `serializeMarkdown` / `parseMarkdown`) for CommonMark plus GFM tables, task lists and strikethrough. Nodes and marks declare Markdown support with a `markdown` field in their spec (`serialize`, `parse`, `setup` for markdown-it plugins), or through `options.nodes` / `options.marks`. Raw HTML stays text; unsupported formatting keeps its text.
- cb32177: DOM-free server HTML (#21): `renderHTML` / `generateHTML` render JSON to HTML from the schema's `toDOM` specs without a DOM (`toHTML` falls back to it when there is no `document`); `@lexion-rte/tools/server` adds `generateJSON`, `parseHTML`, `setHTML` and `createServerDocument` (linkedom, no jsdom). `fromHTML` / `toHTML` accept server documents without `document.implementation`. The API app gains `POST /documents/from-html` and `POST /documents/to-html`.
- 5d86882: Tiptap JSON interop (#25): `fromTiptapJSON` / `toTiptapJSON` map Tiptap's camelCase node names (`bulletList`, `codeBlock`, `hardBreak`, `taskItem`, `tableCell`…), `bold` / `italic` and `orderedList.start` to Lexion's names and back; with a schema, unknown attributes are dropped and names the schema already has are kept. `setTiptapJSON(editor, json)` / `getTiptapJSON(editor)` load and export through an editor. New guide: `docs/MIGRATING_FROM_TIPTAP.md`.

### Patch Changes

- a6d3557: Size, performance and accessibility checks (#26). `serializeMarkdown` / `toMarkdown` are now linear in the document size (9,000 blocks: ~410 ms → ~12 ms; same output, new `chunkSize` option). Task item checkboxes get an accessible name (`Task: <text>`, configurable with `TaskItem.configure({ checkboxLabel })`; `taskCheckboxLabel` is the default). The editable area is named "Rich text editor" (`DEFAULT_EDITOR_ARIA_LABEL`) when neither `ariaLabel` nor `ariaLabelledBy` is given.
- Updated dependencies [1931628]
- Updated dependencies [adb6826]
- Updated dependencies [2c2d7cf]
- Updated dependencies [42b4e09]
- Updated dependencies [e20819f]
- Updated dependencies [238fd47]
- Updated dependencies [d736241]
- Updated dependencies [c615236]
- Updated dependencies [1b0791f]
  - @lexion-rte/core@0.4.0

## 0.1.7

### Patch Changes

- 52e08ff: Relicense the community packages from GPL-3.0-or-later to MIT, so they can be used in proprietary applications. Each package now ships its own `LICENSE` file. Earlier releases keep their GPL license. Premium packages and services remain available under separate commercial terms.
- 4ecf830: Security: inert HTML parsing and a link URL allowlist.

  **`@lexion-rte/tools`**

  - `fromHTML` now parses into an inert document (`document.implementation.createHTMLDocument()`) instead of setting `innerHTML` on an element of the live document. In browsers the old code ran `<img src=x onerror=...>` handlers even on a detached element. `toHTML` also serializes through an inert document.

  **`@lexion-rte/starter-kit`**

  - New `isSafeLinkHref(href, allowedProtocols?)` (plus `defaultAllowedLinkProtocols` and `linkMarkSpec`). Allowed by default: `http:`, `https:`, `mailto:`, `tel:`, relative URLs and `#fragment` links. The protocol check ignores case, whitespace and control characters.
  - **Behavior change:** the `link` mark uses the allowlist. Parsed/pasted links with an unsafe `href` (`javascript:`, `data:`, `vbscript:`, ...) are dropped and their text is kept, and `toDOM` never writes an unsafe `href` (the `<a>` is rendered without it), including for documents loaded with `setJSON()`.
  - **Behavior change:** `setLink` returns `false` and does not dispatch for an unsafe `href`.

- 350bf23: Internal dependencies are published as compatible ranges (`workspace:^` → `^x.y.z`) instead of exact versions, so e.g. `@lexion-rte/vue2` no longer pins an older `@lexion-rte/web` than the latest compatible release.
- Updated dependencies [4ecf830]
- Updated dependencies [52e08ff]
- Updated dependencies [584ab35]
- Updated dependencies [350bf23]
  - @lexion-rte/core@0.3.0

## 0.1.6

### Patch Changes

- 785eb57: Rename ProseMirror-branded public names to neutral ones.

  - `LexionExtension.prosemirrorPlugins` → `editorPlugins`. The old field still works but is deprecated; `editorPlugins` wins when both are set.
  - `PROSEMIRROR_REQUIRED_STYLE_ATTRIBUTE` → `EDITOR_REQUIRED_STYLE_ATTRIBUTE`. The old export remains as a deprecated alias.

- Updated dependencies [785eb57]
- Updated dependencies [785eb57]
- Updated dependencies [785eb57]
  - @lexion-rte/core@0.2.0

## 0.1.5

### Patch Changes

- 1d74f2e: Introduce the open-core package split for Lexion.

  Community editing features now ship in `@lexion-rte/starter-kit`, while commercial-only capabilities move behind private package boundaries. Public documentation and package metadata now describe the dual-license/open-core model consistently.

  Migration note:

  - replace imports from `@lexion-rte/extensions` with `@lexion-rte/starter-kit` for starter-kit commands and extensions
  - use the new package/docs structure for community versus commercial features going forward

- Updated dependencies [1d74f2e]
  - @lexion-rte/core@0.1.5

## 0.1.4

### Patch Changes

- Add a shared Lexion framework overview and logo at the top of each package README.
- Updated dependencies
  - @lexion-rte/core@0.1.4

## 0.1.3

### Patch Changes

- Release `0.1.3` with framework-native adapter samples and documentation alignment.

  - Add runnable sample apps for each adapter package in `apps/*-sample`.
  - Ensure adapter and extension docs use real framework code style (React JSX, Vue SFC, Vue 2 Options API, Angular component lifecycle, Svelte action/component usage, Solid JSX).
  - Update guides and task tracking to reflect the full adapter sample matrix and framework-accurate examples.

- Updated dependencies
  - @lexion-rte/core@0.1.3

## 0.1.2

### Patch Changes

- Refresh package metadata links and expand package-level README documentation.
- Updated dependencies
  - @lexion-rte/core@0.1.2

## 0.1.1

### Patch Changes

- Update package metadata and documentation for the `@lexion-rte` package set.

  - Align repository/homepage/bugs metadata with the current GitHub repository owner.
  - Add package-level README files with package purpose and usage examples.

- Updated dependencies
  - @lexion-rte/core@0.1.1
