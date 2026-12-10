# @lexion-rte/starter-kit

## 0.8.0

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
  - @lexion-rte/image-tools@0.1.1

## 0.7.1

### Patch Changes

- c84ec01: `ImageResize`: dragging a corner handle now resizes the image as the pointer moves, and the figure stays selected afterwards.

  - The drag preview is a decoration. Before, it wrote the figure's `style` directly, which ProseMirror read back as an edit: the preview was reverted and the figure's node selection was lost.
  - The width is a percentage of the container's content box (without its padding), so the saved width matches the width on screen. Before, each release shrank the image slightly.
  - A click on a handle without dragging changes nothing, and the click that ends a drag no longer selects the text under it.
  - The handles also show when the figure's image is selected (the first click on an image), or the cursor is in the figure outside the caption.

  `setImageFigureAttribute`, `setImageStyle` and `setImageAttributes` keep a selected image figure (or its image) selected. With `Image.configure({ figure: true, upload })`, pasted, dropped and `uploadImage` files are inserted as image figures, so they can be captioned and resized.

## 0.7.0

### Minor Changes

- c356ad4: `BlurredSelection` extension: keeps the selection visible while the editor does not have focus, for example while a toolbar popover field has it. The selected text or table cells get the class `lexion-blurred-selection`, which the web stylesheet styles with `--lexion-blurred-selection-color`. The selection itself never changes.
- 7fd925b: `CommentMark` extension: anchors comment ids to text with a `comment` mark (`<span data-comment-id>`). Comments may overlap and are not extended by typing at their edges, and pasted content does not copy their ids. Commands `setComment(id)`, `unsetComment(id)` and `setActiveComment(id)`; `findComments(doc)` and `getCommentIdsAt(state)` read them, and `onSelectionComments` reports the ids at the cursor. The comments themselves stay in the app. The web stylesheet highlights commented text.
- 1f1f984: `Details` extension: collapsible `<details>` / `<summary>` sections with an `open` attribute (`details`, `details_summary` and `details_content` nodes). Commands `setDetails`, `unsetDetails` and `toggleDetails`; Enter in the summary moves to the content, and a button in the editor opens and closes the section. The web stylesheet draws the button and hides closed content.
- 10cac49: `Emoji` extension: `:name` emoji suggestions that insert the character itself (no node), and typed `:shortcode:` replacement. The emoji list can be loaded on first use: `@lexion-rte/starter-kit/emoji` is a new entry with nearly 400 common emoji and their shortcodes. `searchEmojis(list, query)` ranks matches. `createEmojiMenu()` in `@lexion-rte/ui` is the suggestion menu set up for emoji.
- 92be512: `FileHandler` extension: passes pasted and dropped files to `onPaste(editor, files, html)` and `onDrop(editor, files, pos)`, filtered by `allowedMimeTypes` (`type/*` wildcards). When the clipboard also has HTML, the HTML is pasted unless `pasteWithHTML` is set. Returning `false` leaves the event to the editor. With `Image`'s `upload`, images are still uploaded by `Image`. Also exports `isAllowedMimeType(file, allowed)`.
- 9e22847: Find and replace. The starter-kit `FindReplace` extension adds `find(query, { caseSensitive, wholeWord, regex })`, `findNext`, `findPrevious`, `replace`, `replaceAll` and `clearFind`, highlights matches, and exposes `getFindState(state)` and `findMatches(doc, query)`. `@lexion-rte/ui` adds `createFindReplaceToolbarItem()`, a search box opened with `Mod-f`, and `@lexion-rte/web` styles the match highlights.
- 96c652b: Add `HtmlKit`: `StarterKit` plus the text, block, list, table and image options that stored HTML usually needs (image figures, dimensions and base64 images; colors, font family and size in any unit, highlight, alignment, sub/superscript; indent and line height; list styles; table styles, `<thead>`, column widths and figures), with `trailingNode` off. Each part takes options merged over `htmlKitDefaults`, or `false`.

  Fix: `<ol start="abc">` was read as `order: NaN` and written back as `start="NaN"`. A `start` that is not an integer is now read as 1.

- 4a6cbe8: `InvisibleCharacters` extension: shows spaces, non-breaking spaces, hard breaks and paragraph ends as marks drawn by CSS (`--lexion-invisible-characters-color` in the web stylesheet), never part of the document or its HTML. Commands `toggleInvisibleCharacters`, `showInvisibleCharacters` and `hideInvisibleCharacters`; `areInvisibleCharactersVisible(state)`. `createInvisibleCharactersToolbarItem()` in `@lexion-rte/ui` is the toggle button.
- aff5bb5: `Mathematics` in the new `@lexion-rte/starter-kit/mathematics` entry: inline and block formulas stored as LaTeX (`inline_math`, `block_math`). The app passes the renderer (for example KaTeX); Lexion depends on no math library and shows the source without one. Formulas are edited in place (double-click or Enter), with `insertInlineMath`, `insertBlockMath` and `updateMath` commands and `$…$` / `$$ ` input rules. The web stylesheet styles formulas and render errors.
- 14313ad: `Video` and `Audio` in the new `@lexion-rte/starter-kit/media` entry. `Video` embeds YouTube and Vimeo videos from page or embed URLs: hosts outside the allowlist (`providers`) are refused, every `src` is rewritten to the provider's embed URL, and embeds are privacy-enhanced by default (no-cookie YouTube, Vimeo `dnt=1`). `Audio` is an `<audio controls>` player with a relative or `http(s):` `src`. Commands `setVideo` and `setAudio`; `getVideoEmbedUrl(src)` checks and converts a URL. The web stylesheet sizes videos to the editor width.
- 0f33f89: `PasteCleanup` cleans tables copied from desktop and web spreadsheets. Cell formatting from `<style>` classes is inlined, and a cell's text formatting moves into a span, so bold cells, colors, backgrounds and borders survive. Zero widths, `table-layout`, `mso-*` styles, number and formula attributes (`x:num`, `x:fmla`) and `data-sheets-*` attributes are dropped (option `spreadsheet`, default `true`). New options for app rules: `styles` (a `sanitizeStyle` allowlist applied to every pasted inline style) and `sanitize(root, { source, html })` (a DOM hook that runs before it). `HtmlKit` sets `styles` to `htmlKitPasteStyles`, exactly the styles it keeps. Also exports `detectPasteSource`, `readClassStyles` and `cleanSpreadsheetHTML`.
- f290b45: `Ruby` extension: ruby annotations (`<ruby>漢<rt>かん</rt>字<rt>じ</rt></ruby>`) as an inline node holding base / annotation pairs, so per-character annotations round-trip. `setRuby(text)` annotates the selected text or replaces a selected ruby's annotation, and `unsetRuby()` turns a ruby back into text. `parentheses: true` writes `<rp>` fallbacks.
- 9299809: `TableOfContents` extension: the document's headings in `editor.storage.tableOfContents.headings` (level, text, position, index, `UniqueId` id when present, and whether the cursor is in the section), `onUpdate` when the list changes, and a `scrollToHeading(idOrIndex)` command. `getTableOfContents(doc)` builds the list from any document. `createTableOfContents()` in `@lexion-rte/ui` renders it as a sidebar.
- 3575ffa: `UniqueId` extension: a unique `id` attribute on the configured node types (default paragraphs and headings), for comments, block links and tables of contents. Ids are generated when content is loaded or created. When a block is split or a copy is pasted, the original keeps its id and the copy gets a new one. Ids are written and read as `data-id` in HTML. Options: `types`, `attributeName`, `generateId`. Also exports `findNodeById(doc, id)` and `assignUniqueIds(state, options)`.

### Patch Changes

- 8be4dbf: `Details`: Enter in a summary on Android Chrome now moves to the content, as on other browsers. Before, the browser split the summary itself and the section ended up nested inside itself.
- Updated dependencies [28b5984]
  - @lexion-rte/core@0.6.0

## 0.6.0

### Minor Changes

- 88782a8: Block images and image sizes, off by default:

  - `Image` option `figure`: `<figure class="image">` becomes an `image_figure` node holding its image (`image_figure_image`) and an optional editable `<figcaption>` (`image_caption`), with the resized figure `width` (written with `image_resized`) and an `imageStyle` (`side`, `alignLeft`, `alignRight`, `alignCenter`, `blockLeft`, `blockRight`, as `image-style-*` classes; other classes are dropped). Images outside a figure stay inline images. New commands `insertImageFigure(attributes)`, `toggleImageCaption()` and `setImageFigureAttribute(name, value)`. Also exported as `ImageFigure`, `ImageFigureImage` and `ImageCaption`.
  - `Image` option `dimensions`: keeps `<img>` `width` / `height` attributes, CSS `aspect-ratio`, and a resized CSS `width` / `height` (written with `image_resized`). Values are validated when read and when written.
  - `src` keeps the `isSafeImageSrc` check (base64 only with `allowBase64`) everywhere.

- db9d7eb: `BlockStyles` (opt-in, not in `StarterKit`): block styles on paragraphs, headings, blockquotes and list items, as rich text editors commonly write them.

  - `margin-left` (block indent) as the `indent` attribute and `line-height` as `lineHeight`. Each can be turned off (`indent: false`, `lineHeight: false`).
  - `classes`: an allowlist of classes kept as `blockClass`. It is empty by default, so classes are still dropped.
  - Values must be safe, non-negative CSS lengths or line heights. They are checked when read and when written.
  - Commands: `setBlockIndent(value | null)`, `setLineHeight(value | null)` and `toggleBlockClass(name)`.

- e0b92c6: `HtmlSupport` (opt-in, not in `StarterKit`) keeps extra attributes, classes and styles on known elements. They are stored as `htmlAttributes` (`{ attributes, classes, styles }`).

  - Nothing is kept until `allow` rules say so, and `disallow` always wins. A rule has `name`, `attributes`, `classes` and `styles`, each `true` or a list of names / patterns.
  - Some things are always dropped: event handlers, URL-loading attributes (`href`, `src`…) and attributes that change editing.
  - Styles must pass `isSafeCssValue` and `styleAllowlist` (default `defaultHtmlStyleAllowlist`). Values are checked again when written.
  - What the node or another extension writes is not stored twice and always wins, so clearing it later does not bring back a stale copy.
  - `span` (default `true`): an `htmlSpan` mark for `<span>` with extra HTML. It leaves text styles to `TextStyle` and the other mark extensions.
  - `div` (default `false`): keeps `<div>` as an `html_div` block.

  Core:

  - Global attributes take `keepExisting` (render without replacing existing values) and `prune(value, rendered)`, which drops what the type renders anyway after parsing.
  - `mergeDOMOutputAttributes` no longer repeats a class or a style property; a style property set twice takes the new value. It takes `{ keepExisting }`.

- 122e9eb: Image commands for the image toolbar, registered by `Image`:

  - `setImageStyle(placement)`: `"inline"`, an `ImageStyle` or `null` (centered block). It converts an inline image into an image figure (splitting its paragraph) and back (dropping the caption), and keeps the image selected.
  - `setImageAttributes({ alt?, title? })` sets the selected image's text alternative or title.
  - `getImagePlacement(state)` and `getSelectedImage(state)` read the selected image for menus.

- 37a7ad1: `BlockStyles` commands `indent()` and `outdent()`:

  - In a list item they nest or un-nest it (`listItemTypes`, default `list_item` and `task_item`).
  - Elsewhere they move the selected blocks' `margin-left` by `indentStep` (default `"40px"`). A value in another unit becomes one step on indent and is removed on outdent.
  - Both return `false` when nothing moves.

  `nextBlockIndent(current, step, direction)` exposes the step rule.

- e0518d5: Link commands for the link popover:

  - `setLink` with an empty selection inside a link now changes the whole link (it returned `false` before). With a cursor outside a link it still returns `false`.
  - New `insertLink({ href, title?, text? })` replaces the selection with linked text (default: the `href`), keeping the formatting at the cursor. Typing after it does not extend the link.

- 14d417c: List properties and bare list items, as rich text editors commonly write them, off by default:

  - `ListStyles` (opt-in, not in `StarterKit`):
    - Keeps `list-style-type` on `<ul>` / `<ol>` as `listStyleType`. Legacy `type` attributes are read too. Only the common styles are kept by default; the lists are configurable.
    - Keeps `reversed` on `<ol>`. The start number stays the `order` attribute.
    - Commands: `setListStyleType(value | null)`, `toggleListReversed()`, `setListStart(n)`.
  - `ListItem` option `bareParagraphs` (`StarterKit.configure({ listItem: { bareParagraphs: true } })`): an item holding one plain paragraph, optionally followed by nested lists, is written as `<li>text</li>` / `<li>text<ul>…</ul></li>`. This changes HTML output only.
  - Tools: new `lexionHTML` hint `paragraphFollowers`, the node types allowed after a paragraph that `unwrapSingleParagraph` unwraps. All HTML writers honor it.

- 494f8eb: `SpecialCharacters` (opt-in, from the new `@lexion-rte/starter-kit/special-characters` entry so other editors do not load its tables): data and a command for a special-character picker.

  - Built-in categories:
    - `medical`: units and symbols reports use (°, ±, ×, µ, ², ≤…)
    - `text`, `mathematical`, `currency`, `arrows` and `latin`, the common sets.
  - Options: `categories` (which built-in ones, in order) and `extraCategories` (your own).
  - `editor.storage.specialCharacters` has the `categories` and `search(query)`. The search matches every word of the name, ignoring case and accents, or the character itself.
  - `insertSpecialCharacter(character)` inserts at the selection with the marks there. It refuses control and bidi characters and anything over 8 characters.

  The picker UI comes in `@lexion-rte/ui` separately.

- bf30e31: `setTableAttributes(attributes)` and `setCellAttributes(attributes)` set several table or cell style attributes in one undo step, on the table at the selection or on every selected cell (`null` removes one). They need `styles: true`, and refuse unknown names or values the style writer would not write.
- b9074ee: Table figures, captions and column widths, off by default:

  - `TableFigure` and `TableCaption` (or `TableKit.configure({ figure: true })`): `<figure class="table">` becomes a `table_figure` node with the table, an optional editable `<figcaption>` (`table_caption`), and `width`, `height` and `alignment` (`left`, `right`, `center`, `blockLeft`, `blockRight`, written as `table-style-align-*` / `table-style-block-align-*` classes; legacy `float` is read too). Tables without a figure stay without one. With figures in the schema, `insertTable` inserts tables in a figure and `deleteTable` removes the figure. New commands `toggleTableCaption()` and `setTableFigureAttribute(name, value)`.
  - `columnWidths` option (`TableKit`, `Table`): `<colgroup>` widths are kept as the table's `columnWidths` attribute and written back with the `ck-table-resized` class (`resizedTableClass`); the editing view applies them.

- a92ab46: Table styles and HTML options, all off by default (without them the schema and output are unchanged). `TableKit` adds `Table`, `TableRow`, `TableHeader` and `TableCell` with one set of options; the same options can be set on each node.

  - `styles`: tables keep `backgroundColor`, `borderColor`, `borderStyle`, `borderWidth`, `width` and `height`; cells also `padding`, `textAlign` and `verticalAlign`. Borders and padding are one value or a value per side. Read from the `style` attribute text (the same in browsers and on servers), written back as inline styles (`border` shorthand when all sides match). Every value passes `isSafeCssValue` and a per-property rule when read and when written. The editing view shows table styles.
  - `scope`: keeps `scope` on cells.
  - `headerRowsInThead`: header rows are written in `<thead>`.
  - `bareCellParagraphs`: a cell with one plain paragraph is written as `<td>text</td>`.
  - New exports: `TableKit`, `createTableNodeSpecs(options)`, `readTableStyles`, `writeTableStyles` and their types.

  `@lexion-rte/tools`: `toHTML`, `renderHTML` and `generateHTML` follow `lexionHTML` output hints in node specs (`unwrapSingleParagraph`, `headerRowsInThead`; type `LexionHTMLHints`). `compareHTML` now compares hex, `rgb()` and `hsl()` colors as `rgb()`, the way browsers serialize them, since `toHTML` in a browser writes styles through the CSSOM.

- c5d4d0a: Text styles as rich text editors commonly write them. New behavior is off by default unless noted.

  - `BackgroundColor` and `TextTransform`: `backgroundColor` (colors only) and `textTransform` (`uppercase`, `lowercase`, `capitalize`, `none`) on `textStyle`, with set/unset commands. Add `background-color` / `text-transform` to `TextStyle`'s `styleProperties` so those spans are read.
  - `TextStyle` options:
    - `classes`: classes that also make a span a `textStyle`.
    - `fontTag`: reads legacy `<font color size face>`, writing it back as `<span style>`.
  - `FontSize` option `namedSizes`: keeps the named `text-tiny`/`-small`/`-big`/`-huge` classes (exported as `namedFontSizes`).
  - `Highlight` options:
    - `classes`: highlight classes to keep, stored as `className`, with their colors. `markerHighlightClasses` has the common markers and pens.
    - `classStyles`: also writes those colors inline. `setHighlight` and `toggleHighlight` accept `{ className }`.
  - `Italic` option `tag: "i"` writes `<i>` instead of `<em>`. Both are read, and JSON is unchanged.
  - Fix: a styled span nested in another styled span keeps the outer span's text styles (color, font, size…) it does not set itself, as the browser shows them. Before, they were lost.

- db26cdf: Word paste:

  - Word desktop images: `Image` gets a `beforePaste` hook that takes the pictures from the clipboard's `text/rtf` and gives them to Word's `<img src="file:///…">` tags, in order. They are uploaded with `upload`, or become `data:` URLs with `allowBase64`. New options `wordImages` (default `true`) and `maxWordImageBytes` (5 MB). `replaceWordImages(html, rtf, options)` and `hasLocalImages(html)` are exported. Starter-kit now depends on `@lexion-rte/image-tools`.
  - A Word paragraph's or heading's `font-size` moves into a span around its text, so it becomes a `textStyle` font size.
  - Fix: with `upload` set, a paste with HTML no longer uploads the clipboard's files. Word and Excel add a picture of the copied content, which used to replace the pasted text.

### Patch Changes

- 70bbcd2: Safe inline CSS in core: `isSafeCssValue`, `parseStyle`, `sanitizeStyle(style, allowlist)`, `serializeStyle`, `isSafeCssDeclaration`, `splitCssTokens` and ready-made value rules (`cssValueRules.color`, `length`, `lengths`, `border`, `borderStyle`, `borderWidth`, `colors`, `lineHeight`, `keywords(...)`) for per-property allowlists. Pure string functions, so browsers and servers (linkedom) give the same result.

  `isSafeCssValue` now lives in `@lexion-rte/core`; `@lexion-rte/starter-kit` re-exports it, so existing imports keep working. It is stricter: besides `;`, braces, escapes, `url()`, `expression()`, `javascript:` and `@import`, it now rejects `var()`, `env()`, `attr()`, `image()`, `image-set()`, `cross-fade()`, `element()`, `paint()`, `data:`/`vbscript:` schemes, comments, `!important`, control characters, unbalanced quotes or brackets, and keywords split by whitespace (`java script:`, `u r l(`). Values that were rejected before are still rejected.

- cd3e208: `insertTable` now returns `true` (and `can().insertTable()` reports `true`) when the cursor has marks such as bold or a font size. The table was inserted as a copy carrying those marks, so the command could not find it, returned `false` and inserted nothing, which also kept a toolbar's "Insert table" item disabled. The table no longer inherits the cursor's marks and is found by position.
- Updated dependencies [70bbcd2]
- Updated dependencies [e0b92c6]
- Updated dependencies [700e9d2]
- Updated dependencies [81e3c49]
- Updated dependencies [db26cdf]
  - @lexion-rte/core@0.5.0
  - @lexion-rte/image-tools@0.1.0

## 0.5.0

### Minor Changes

- 24192ad: Code blocks (#15): `CodeBlock` gets a `language` attribute (`<pre><code class="language-x">`, validated by `normalizeCodeLanguage`), `toggleCodeBlock({ language })`, `setCodeBlockLanguage`, `Tab` / `Shift-Tab` line indentation (`tabSize`), and exits on triple Enter and on ArrowDown at the end of the document. New opt-in `CodeBlockHighlight` highlights code blocks through decorations with any highlighter (`createLowlightHighlighter` for lowlight; async highlighters such as Shiki via `refreshCodeHighlighting`). Code block JSON now includes `attrs: { language }`; documents without it still load.
- 2c2d7cf: Extension hooks and editor events (#8).

  - core: new `LexionExtension` hooks `keyboardShortcuts`, `inputRules`, `pasteRules`, `nodeViews`, `onUpdate`, `onSelectionUpdate`, `onTransaction`, `onFocus`, `onBlur`, and the matching factory hooks (`addKeyboardShortcuts`, `addInputRules`, `addPasteRules`, `addNodeView`, `on*`). Node views reach every adapter's view through plugin props, with no adapter changes.
  - core: `PasteRule`, `markPasteRule` and `createPasteRulesPlugin`; `InputRule`, `textblockTypeInputRule`, `wrappingInputRule`, `undoInputRule` are re-exported.
  - core: `editor.on(event, handler)` / `off()` with `create`, `transaction`, `selectionUpdate`, `update`, `focus`, `blur`, `destroy`; `editor.view`, `editor.isFocused`, and a built-in `focus(position?)` command (works in chains).
  - core: an internal plugin is now always first in `editor.state.plugins`; extension storage is created before the extension's plugins, so plugin hooks can read it. New dependencies: `prosemirror-inputrules`, `prosemirror-keymap`, `prosemirror-view`.
  - starter-kit: extensions use the new hooks instead of building keymap and input rule plugins; `BaseKeymap` binds `Backspace` to undo the last input rule first. Within `History`, the key bindings plugin now precedes the history plugin. `prosemirror-keymap` is no longer a dependency.

- 3150fbb: Images (#13): the starter-kit `Image` node gains `setImage({ src, alt, title })` and `uploadImage(file)`, safe `src` validation (`isSafeImageSrc`; unsafe sources are dropped on parse and never rendered), `inline` / `allowBase64` options, and paste/drop of image files through an `upload(file) => Promise<url>` option with an upload placeholder, `allowedMimeTypes` and `onUploadError`. The document JSON is unchanged. The default web stylesheet styles images and the upload placeholder.
- 42b4e09: Link autolink, paste-to-link, open on click, and Markdown mark syntax (#16).

  - core: `markInputRule({ find, type, getAttributes? })`, the typing counterpart of `markPasteRule`.
  - starter-kit: typing `**bold**` / `__bold__`, `*italic*` / `_italic_`, `` `code` `` and `~~strike~~` applies the mark (at a word start, never in code; `Backspace` right after restores the text). Pasted text with the same syntax is converted. Patterns are exported as `markdownMarkPatterns`.
  - starter-kit `Link` options: `autolink` (link a URL when a space is typed after it), `linkOnPaste` (paste a URL over selected text to link it; URLs in pasted text become links), `openOnClick` (`true`, `false` or the default `"whenNotEditable"`), `defaultProtocol` for `www.` URLs. All use the `protocols` allowlist.
  - starter-kit: `matchUrl`, `urlToHref` and `urlPattern` helpers.

- e20819f: Paste cleanup and content validation (#22). core: `invalidContent: "recover"` repairs invalid `doc` / `setJSON()` content instead of throwing (`repairJSONDocument`: unknown nodes unwrapped, unknown marks and attributes dropped, stray text wrapped, required content filled), reported through `onContentError` and the `contentError` event; `isValidJSONDocument`. starter-kit: `PasteCleanup` (in `StarterKit`) turns Word list paragraphs into real lists, drops Office styles, Google Docs' bold wrapper, comments, `<style>` and `<script>` from pasted HTML; `cleanPastedHTML` for standalone use.
- 238fd47: Placeholder extension (#10).

  - starter-kit: new `Placeholder` extension (not in `StarterKit`): hint text in empty nodes via a `data-placeholder` decoration. Options: `placeholder` (text or per-node function receiving `{ editor, node, pos, hasAnchor }`), `showOnlyCurrent`, `showOnlyWhenEditable`, `includeChildren`, `emptyNodeClass`, `emptyEditorClass`.
  - web: the default stylesheet renders `[data-placeholder]` with `::before` (color via `--lexion-placeholder-color`) and hides editable-only placeholders in read-only views.
  - core: `editorPlugins` / `addEditorPlugins` now also receive `editor` (and, for factory extensions, `storage`), like the other hooks. Existing implementations keep working.

- a6d3557: Size, performance and accessibility checks (#26). `serializeMarkdown` / `toMarkdown` are now linear in the document size (9,000 blocks: ~410 ms → ~12 ms; same output, new `chunkSize` option). Task item checkboxes get an accessible name (`Task: <text>`, configurable with `TaskItem.configure({ checkboxLabel })`; `taskCheckboxLabel` is the default). The editable area is named "Rich text editor" (`DEFAULT_EDITOR_ARIA_LABEL`) when neither `ariaLabel` nor `ariaLabelledBy` is given.
- c615236: Split the starter kit into individual, configurable extensions (#6).

  - `@lexion-rte/starter-kit`: new `StarterKit` bundle (`starterKitExtension` is now the same object) built from 22 extensions that can be used on their own: `History`, `ListKeymap`, `Paragraph`, `Blockquote`, `HorizontalRule`, `Heading`, `CodeBlock`, `Image`, `OrderedList`, `BulletList`, `ListItem`, `Link`, `Italic`, `Bold`, `Code`, `Strike`, `Underline`, `HardBreak`, `BaseKeymap`, `Gapcursor`, `Dropcursor`, `TrailingNode`.
  - `StarterKit.configure({ … })` disables parts (`strike: false`) or configures them: `heading.levels`, `HTMLAttributes` on every node and mark, `link.protocols`, `history.depth` / `newGroupDelay`, drop cursor `color` / `width` / `class`.
  - **Behavior change:** `starterKitExtension` no longer sets `schema`; it contributes node and mark specs on top of the core schema. Commands, shortcuts, input rules, JSON (including mark order) are unchanged. `starterKitSchema` / `createStarterKitSchema()` / `createStarterKitCommands()` still work; node order inside the schema differs (core nodes first). Passing `schema: starterKitSchema` with `StarterKit` keeps working.
  - New `createLinkMarkSpec(protocols)`.
  - `@lexion-rte/core`: new `LexionExtension.extensions` (nested extensions, registered depth first; `removeExtension()` on the parent removes the children; `use()` rolls the whole group back on failure), the `addExtensions` factory hook, `flattenExtensions()`, and `mergeDOMOutputAttributes()`. `composeSchema` skips a contributed spec that is the very spec already in the base schema.

- 1b0791f: Suggestions, mentions and slash commands (#17).

  - starter-kit: `createSuggestionPlugin` (trigger character, query, decoration, async items with stale-result dropping, Escape to dismiss, renderer hooks `onStart` / `onUpdate` / `onExit` / `onKeyDown`, `allowSpaces`, `allowedPrefixes`, `startOfLine`, `allow`) and `findSuggestionMatch`.
  - starter-kit: `Mention` node (`id`, `label`; `@label` text; parses `span[data-mention]`) and `SlashCommands` extension with `defaultSlashCommandItems` (Text, Headings 1–3, lists, Quote, Code block, Divider) and `filterSlashCommandItems`. Neither is part of `StarterKit`.
  - ui: `createSuggestionMenu`, a framework-agnostic popup renderer (keyboard navigation, click, `listbox` semantics, CSS variables).
  - core: built-in `deleteRange({ from, to })` command.
  - starter-kit is now compiled with the DOM lib.

- 850f6c5: Tables (#14): `Table`, `TableRow`, `TableHeader` and `TableCell` on `prosemirror-tables` with `insertTable`, row/column add and delete, merge/split, header toggles, `setCellAttribute`, cell navigation (`Tab` adds a row at the end), deleting a fully selected table, cell selection (`CellSelection`) and column resizing. The web stylesheet styles tables; `@lexion-rte/ui` adds `createTableToolbarItems()`.
- e6aa389: Task lists (#12): `TaskList` and `TaskItem` (`checked`) with `toggleTaskList` / `toggleTaskChecked`, `[ ]` / `[x]` input rules, `Enter` / `Tab` / `Shift-Tab` handling, `Shift-Mod-9`, and a plain-DOM checkbox node view that works in every adapter (read-only toggling via `onReadOnlyChecked`). The default web stylesheet lays out task items.
- d664c12: Text formatting extensions (#11): `TextStyle`, `Color`, `FontFamily`, `FontSize`, `Highlight` (optional `multicolor`, `==text==` syntax), `TextAlign` and `Subscript` / `Superscript`, with typed commands (`setColor`, `setFontSize`, `setTextAlign`, `toggleHighlight`, `toggleSubscript`…). Style values are validated with the new `isSafeCssValue` in commands, JSON, parsing and rendering. None are part of `StarterKit`.
- 05049e9: Utility extensions (#19): `CharacterCount` (character and word counts in `editor.storage.characterCount`, optional `limit`, status bar item), `Typography` (dashes, ellipsis, smart quotes, arrows, ©/®/™, fractions, ±, ≠, ≤, ≥, «», ×; each configurable) and `Focus` (`has-focus` class on the nodes holding the selection) in starter-kit; `DragHandle` in ui (drag a top-level block by a handle beside it, `onNodeChange`, default styles).

### Patch Changes

- 1931628: Chainable commands, `isActive()` and `getAttributes()` (#7).

  - `editor.chain().toggleHeading(2).toggleBold().run()`: each step runs on the state the previous one produced and the chain is dispatched as one transaction (one update event, one undo step). `command(name, ...args)` adds any registered command.
  - `editor.commands.toggleBold()`: typed command methods from `LexionCommands`.
  - `editor.can()` without arguments: dry-run commands and chains (`can().toggleBold()`, `can().chain()…run()`). `can(name, ...args)` is unchanged.
  - `editor.isActive(name, attrs?)` and `editor.getAttributes(name)` for nodes and marks, plus state-level `isActive`, `getAttributes`, `isMarkActive`, `isBlockActive`, `getSelectedTextblocks` and `findMarkRange` exports. `isMarkActive` now accepts attributes and `isBlockActive` counts a node selection.
  - starter-kit: `isMarkActive`, `isBlockActive`, `findMarkRange` are now re-exported from core.
  - ui: the toolbar's automatic active state uses core `isActive`.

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
