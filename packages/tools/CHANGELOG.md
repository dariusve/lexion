# @lexion-rte/tools

## 0.5.0

### Minor Changes

- 4d8eb40: Performance, bundle-size, and debloat optimizations across the monorepo:

  - **Breaking (`@lexion-rte/core`):** Removed deprecated status-bar rendering helpers and stylesheet (`packages/core/src/status-bar.ts`); import them from `@lexion-rte/web`. Added `editor.setDocument(docNode)`.
  - **Breaking (`@lexion-rte/web` and framework adapters):** Decoupled `@lexion-rte/web` from `@lexion-rte/starter-kit`. Omitting `editor` now creates a minimal core editor (`doc`, `paragraph`, `text`, `hard_break`); pass `new LexionEditor({ extensions: [StarterKit] })` for rich-text features.
  - **Breaking (`@lexion-rte/tools`):** Moved `linkedom`, `markdown-it`, and `prosemirror-markdown` to optional `peerDependencies` so browser-only installs stay lean.
  - **Tree-shaking & subpath exports:** Added `"sideEffects": false` to all pure packages, clean `dist/` builds, and subpath exports for `@lexion-rte/starter-kit` (`/table`, `/find-replace`, `/code-highlight`, `/html-support`, `/text-formatting`) and `@lexion-rte/ui` (`/toolbar`, `/drag-handle`, `/floating-menus`, `/suggestion-menu`, `/table-of-contents`). Compacted inline CSS and rounded SVG icon coordinates (`-22%` gzip on `@lexion-rte/ui/svg-icons`).
  - **Runtime performance:** Cached sorted extension hooks and command proxies in `LexionEditor`; short-circuited selection state helpers; added in-place DOM patching to `LexionToolbar` and status-bar diffing to `LexionWebEditor`; optimized `Placeholder`, `CharacterCount`, `TableOfContents`, `CodeBlockHighlight`, `FindReplace`, `Focus`, `DragHandle`, `FloatingMenu`, and `renderHTML`.

### Patch Changes

- Updated dependencies [4d8eb40]
  - @lexion-rte/core@0.7.0

## 0.4.0

### Minor Changes

- 19fa6d4: `diffDocuments(a, b)` in the new `@lexion-rte/tools/diff` entry: lists what changed between two documents of the same schema (`insert`, `delete`, `replace`, `format` and `block` changes) with ranges and text in both documents. Blocks are matched first, then changed blocks are compared word by word (CJK character by character). Works without a DOM.
- 28b5984: `editor.getHTML()` and `editor.setContent(html, options?)` on `LexionEditor`, with the editor's own schema and extensions. The core takes a pluggable converter (`html` option, `setHTMLConverter()`); without one both methods throw a clear error. `@lexion-rte/web` (and so every framework adapter) sets a browser converter on the editors it mounts, and `@lexion-rte/tools/server` exports `serverHTMLConverter` for servers. `createHTMLConverter()` from `@lexion-rte/tools` writes the same HTML as `toHTML`, and both converters honor `onContentLoss`. `setContent()` with an object sets JSON.
- 79024da: Report content dropped when parsing HTML. `fromHTML`, `generateJSON`, `parseHTML` and `setHTML` take an `onContentLoss(report)` option, called when the schema dropped text, images, tables, styles or elements, each with a count and an example. `checkHTML(html, extensions)` from `@lexion-rte/tools/server` returns the report without an editor, and `findContentLoss(source, doc, document)` compares any parsed element with its document. Markup dropped on purpose for safety is not reported.

### Patch Changes

- Updated dependencies [28b5984]
  - @lexion-rte/core@0.6.0

## 0.3.0

### Minor Changes

- b42d20e: The JSON converters for camelCase ProseMirror JSON (`bulletList`, `codeBlock`, `bold`…) have neutral names: `fromCamelCaseJSON`, `toCamelCaseJSON`, `setCamelCaseJSON`, `getCamelCaseJSON`, `camelCaseNodeNames`, `camelCaseMarkNames`, `camelCaseAttributeNames` and `CamelCaseJSONOptions`. The previous names still work as deprecated aliases and will be removed before 1.0. The migration guide is now `docs/MIGRATING.md`.
- 14d417c: List properties and bare list items, as rich text editors commonly write them, off by default:

  - `ListStyles` (opt-in, not in `StarterKit`):
    - Keeps `list-style-type` on `<ul>` / `<ol>` as `listStyleType`. Legacy `type` attributes are read too. Only the common styles are kept by default; the lists are configurable.
    - Keeps `reversed` on `<ol>`. The start number stays the `order` attribute.
    - Commands: `setListStyleType(value | null)`, `toggleListReversed()`, `setListStart(n)`.
  - `ListItem` option `bareParagraphs` (`StarterKit.configure({ listItem: { bareParagraphs: true } })`): an item holding one plain paragraph, optionally followed by nested lists, is written as `<li>text</li>` / `<li>text<ul>…</ul></li>`. This changes HTML output only.
  - Tools: new `lexionHTML` hint `paragraphFollowers`, the node types allowed after a paragraph that `unwrapSingleParagraph` unwraps. All HTML writers honor it.

- cdd7374: New `@lexion-rte/tools/compare` entry for round-trip tests: `compareHTML(expected, actual, options?)` reports whether two HTML strings are equivalent, and where they differ, ignoring attribute, class and style declaration order, whitespace that does not render and comments. Style shorthands (`margin`, `padding`, `border`, `border-top`…, `border-width|style|color`, a color-only `background`) are expanded to longhands and values normalized, so `border: 1px solid red` equals its longhands. Also `normalizeHTML` (one canonical spelling, for diffs and snapshots), `expandStyle` and `formatHTMLDifferences`. Options: `ignoreAttributes`, `whitespace`, `mergeNestedSpans`, `maxDifferences`. Parsing uses linkedom, so browsers and servers give the same result.
- a92ab46: Table styles and HTML options, all off by default (without them the schema and output are unchanged). `TableKit` adds `Table`, `TableRow`, `TableHeader` and `TableCell` with one set of options; the same options can be set on each node.

  - `styles`: tables keep `backgroundColor`, `borderColor`, `borderStyle`, `borderWidth`, `width` and `height`; cells also `padding`, `textAlign` and `verticalAlign`. Borders and padding are one value or a value per side. Read from the `style` attribute text (the same in browsers and on servers), written back as inline styles (`border` shorthand when all sides match). Every value passes `isSafeCssValue` and a per-property rule when read and when written. The editing view shows table styles.
  - `scope`: keeps `scope` on cells.
  - `headerRowsInThead`: header rows are written in `<thead>`.
  - `bareCellParagraphs`: a cell with one plain paragraph is written as `<td>text</td>`.
  - New exports: `TableKit`, `createTableNodeSpecs(options)`, `readTableStyles`, `writeTableStyles` and their types.

  `@lexion-rte/tools`: `toHTML`, `renderHTML` and `generateHTML` follow `lexionHTML` output hints in node specs (`unwrapSingleParagraph`, `headerRowsInThead`; type `LexionHTMLHints`). `compareHTML` now compares hex, `rgb()` and `hsl()` colors as `rgb()`, the way browsers serialize them, since `toHTML` in a browser writes styles through the CSSOM.

### Patch Changes

- Updated dependencies [70bbcd2]
- Updated dependencies [e0b92c6]
- Updated dependencies [81e3c49]
- Updated dependencies [db26cdf]
  - @lexion-rte/core@0.5.0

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
