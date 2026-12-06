# Extensions Reference

This document is the canonical API reference for the community extensions in `@lexion-rte/starter-kit`. Usage guides with examples for every extension are in the [starter-kit README](../packages/starter-kit/README.md); the core extension contract is in [Extension Development](EXTENSION_DEVELOPMENT.md).

Everything below is exported from `@lexion-rte/starter-kit`. Extensions marked "Not in `StarterKit`" are opt-in: add them next to `StarterKit` in the `LexionEditor` constructor.

## Community Package: `@lexion-rte/starter-kit`

| Export | Kind | Description |
| --- | --- | --- |
| `StarterKit` | `LexionExtensionDefinition` | The starter-kit bundle (same object as `starterKitExtension`); `configure()` disables or configures parts. |
| `History`, `ListKeymap`, `Paragraph`, `Blockquote`, `HorizontalRule`, `Heading`, `CodeBlock`, `Image`, `OrderedList`, `BulletList`, `ListItem`, `Link`, `Italic`, `Bold`, `Code`, `Strike`, `Underline`, `HardBreak`, `BaseKeymap`, `Gapcursor`, `Dropcursor`, `TrailingNode`, `PasteCleanup` | `LexionExtensionDefinition` | Individual starter-kit extensions, usable on their own. |
| `starterKitCommandNames` | `const` | Command name map for starter-kit feature commands. |
| `createStarterKitCommands` | `function` | Builds the starter-kit command map. |
| `createStarterKitSchema` | `function` | Builds the starter-kit ProseMirror schema. |
| `starterKitSchema` | `const` | Ready-to-use starter-kit schema instance. |
| `starterKitExtension` | `const` | Alias of `StarterKit`. |
| `isSafeImageSrc`, `imageNodeSpec`, `createImageNodeSpec` | `function` / `const` | Image `src` check (relative / `http(s):`, base64 raster `data:` only with `allowBase64`) and the image node spec. |
| `ImageOptions`, `ImageAttributes` | `type` | `Image` options (`inline`, `allowBase64`, `dimensions`, `figure`, `upload`, `allowedMimeTypes`, `onUploadError`, `wordImages`, `maxWordImageBytes`, `HTMLAttributes`) and `setImage` attributes. `dimensions` keeps `<img>` `width` / `height`, CSS `aspect-ratio` and a resized CSS `width` / `height` (written with `image_resized`); `figure` adds the block image nodes below. Both `false` by default. |
| `ImageFigure`, `ImageFigureImage`, `ImageCaption` | `LexionExtensionDefinition` | `<figure class="image">` (`image_figure`: an `image_figure_image` and an optional caption, with the resized `width` and `imageStyle`), its `<img>` (`src`, `alt`, `title`, `width`, `height`, `aspectRatio`) and its `<figcaption>` (`image_caption`, inline content). Added by `Image.configure({ figure: true })`. |
| `ImageStyle`, `ImageFigureAttributes`, `ImageFigureImageOptions`, `ImageDimensions` | `type` | Figure placement (`side`, `alignLeft`, `alignRight`, `alignCenter`, `blockLeft`, `blockRight`, written as `image-style-*` classes; other classes are dropped), figure attributes, figure image options, and the size attributes of `dimensions`. |
| `imageDimensionsOf`, `readImageDimensions`, `imageDimensionAttributes` | `function` | Validate size attributes, read them from an `<img>`, and turn them into HTML attributes. |
| `cleanPastedHTML`, `defaultPasteCleanupOptions`, `PasteCleanupOptions`, `PasteSanitizeContext` | `function` / `const` / `type` | Word / Google Docs / spreadsheet paste cleanup used by `PasteCleanup`. Word paragraph and heading `font-size` moves onto the text. Spreadsheet class formatting is inlined and zero widths, `mso-*`, `x:num` and `data-sheets-*` are dropped. Options `styles` (allowlist), `sanitize(root, { source, html })` and `transform(html)` are for app rules. |
| `detectPasteSource`, `readClassStyles`, `cleanSpreadsheetHTML`, `htmlKitPasteStyles` | `function` / `const` | The clipboard's source program, spreadsheet class rules and table cleanup on their own, and the paste style allowlist `HtmlKit` sets (exactly the styles it keeps). |
| `replaceWordImages`, `hasLocalImages`, `WordImagesOptions` | `function` / `type` | Word desktop images: give `<img src="file:///…">` their pictures from the clipboard's `text/rtf` (uploaded, or `data:` URLs). Used by `Image`'s `beforePaste` hook (`wordImages`). |
| `CharacterCount`, `Typography`, `Focus` | `LexionExtensionDefinition` | Character/word counts with an optional limit and status bar item (`editor.storage.characterCount`); typographic input rules; a class on the nodes holding the selection. Not in `StarterKit`. |
| `CharacterCountOptions`, `CharacterCountStorage`, `CharacterCountMode`, `TypographyOptions`, `FocusOptions` | `type` | Options and storage of those extensions. |
| `FindReplace` | `LexionExtensionDefinition` | Find and replace: `find`, `findNext`, `findPrevious`, `replace`, `replaceAll`, `clearFind` commands and match decorations. Not in `StarterKit`. |
| `getFindState`, `findMatches` | `function` | The current search and its matches; search any document. |
| `FindReplaceOptions`, `FindOptions`, `FindState`, `FindMatch` | `type` | Options, search options and state of `FindReplace`. |
| `CodeBlockHighlight` | `LexionExtensionDefinition` | Syntax highlighting of code blocks through decorations, with any `CodeHighlighter` (`(code, language) => CodeToken[] \| null`). Not in `StarterKit`. |
| `createLowlightHighlighter`, `codeBlockNodeSpec`, `createCodeBlockNodeSpec`, `normalizeCodeLanguage` | `function` / `const` | lowlight adapter (`autoDetect` option); code block spec with `language`; language-name check. |
| `CodeBlockOptions`, `CodeBlockHighlightOptions`, `CodeHighlighter`, `CodeToken`, `LowlightLike` | `type` | `CodeBlock` options (`languageClassPrefix`, `defaultLanguage`, `enableTabIndentation`, `tabSize`, `exitOnTripleEnter`, `exitOnArrowDown`, `HTMLAttributes`) and highlighting types. |
| `Table`, `TableRow`, `TableHeader`, `TableCell` | `LexionExtensionDefinition` | Table nodes (`table`, `table_row`, `table_header`, `table_cell`) on `prosemirror-tables`, with column resizing and cell selection. Not in `StarterKit`. |
| `HtmlKit` | `LexionExtensionDefinition` | `StarterKit` (image figures, dimensions and base64 images on; `trailingNode` off) plus `TextStyle`, `Color`, `BackgroundColor`, `FontFamily`, `FontSize`, `Highlight` (multicolor), `TextAlign`, `Subscript`, `Superscript`, `BlockStyles`, `ListStyles` and `TableKit` (styles, scope, `<thead>`, column widths, figures). Each part takes options merged over `htmlKitDefaults`, or `false`. |
| `HtmlKitOptions`, `htmlKitDefaults` | `type` / `const` | `HtmlKit` options (one key per part) and its defaults. |
| `BlurredSelection` | `LexionExtensionDefinition` | Keeps the selection visible while the editor does not have focus (toolbar popovers, form fields): class `lexion-blurred-selection` on the selected text or table cells. Option `className`. |
| `FileHandler` | `LexionExtensionDefinition` | Passes pasted and dropped files to `onPaste(editor, files, html)` / `onDrop(editor, files, pos)`. Options `allowedMimeTypes` (`null` = any, `type/*` wildcards), `pasteWithHTML` (`false`). Returning `false` leaves the event to the editor. |
| `InvisibleCharacters` | `LexionExtensionDefinition` | Shows spaces, non-breaking spaces, hard breaks and text block ends as CSS-drawn marks (never in the document or HTML). Commands `toggleInvisibleCharacters`, `showInvisibleCharacters`, `hideInvisibleCharacters`; `areInvisibleCharactersVisible(state)`. Options `visible`, `space`, `nonBreakingSpace`, `hardBreak`, `paragraph`. |
| `TableOfContents` | `LexionExtensionDefinition` | Heading list in `editor.storage.tableOfContents.headings` (`id` from `UniqueId`, `level`, `text`, `pos`, `index`, `active`); `onUpdate(headings, editor)` when it changes; command `scrollToHeading(idOrIndex)`. Options `types`, `idAttribute`, `onUpdate`. `createTableOfContents` in `@lexion-rte/ui` renders it. |
| `Details`, `DetailsSummary`, `DetailsContent` | `LexionExtensionDefinition` | Collapsible `<details>` / `<summary>` section with an `open` attribute; registers `DetailsSummary` and `DetailsContent`. Commands `setDetails`, `unsetDetails`, `toggleDetails`; Enter in the summary moves to the content, Backspace at its start unwraps. Options `toggleLabel`, `HTMLAttributes`. |
| `Emoji`, `searchEmojis` | `LexionExtensionDefinition` / `function` | `:name` emoji suggestions on `createSuggestionPlugin`; inserts the character (no node) and replaces a typed `:shortcode:`. Options `char`, `emojis` (list or loader, e.g. the `emojis` of `@lexion-rte/starter-kit/emoji` loaded on first use), `minQueryLength`, `limit`, `shortcodes`, `render`, `suggestion`. Storage `editor.storage.emoji` (`emojis`, `load()`). |
| `Mathematics`, `InlineMath`, `BlockMath` | `LexionExtensionDefinition` | From `@lexion-rte/starter-kit/mathematics`. Inline and block formulas stored as LaTeX (`latex` attribute); the app passes `render(latex, element, { displayMode })` (e.g. KaTeX), otherwise the source is shown. Edit with double-click or Enter; commands `insertInlineMath`, `insertBlockMath`, `updateMath`; `$…$` and `$$ ` input rules. Options `render`, `emptyLabel`, `inputRules`. |
| `Ruby` | `LexionExtensionDefinition` | Ruby annotations (`<ruby>`/`<rt>`) as an inline atom with base / annotation `pairs`; per-character annotations round-trip, `<rp>` is ignored. Commands `setRuby(text)`, `unsetRuby()`. Options `parentheses`, `HTMLAttributes`. |
| `CommentMark`, `findComments`, `getCommentIdsAt` | `LexionExtensionDefinition` / `function` | `comment` mark anchoring a comment `id` to text (`<span data-comment-id>`); overlapping, not inclusive, removed from pasted content unless `keepOnPaste`. Commands `setComment(id)`, `unsetComment(id)`, `setActiveComment(id \| null)`. Option `onSelectionComments(ids, editor)`. The comments themselves live in the app. |
| `Video`, `Audio`, `getVideoEmbedUrl` | `LexionExtensionDefinition` / `function` | From `@lexion-rte/starter-kit/media`. `Video` embeds YouTube and Vimeo (allowlist via `providers`; every `src` is rewritten to the provider's embed URL, privacy-enhanced by default); `Audio` is an `<audio controls>` player with a relative or `http(s):` `src`. Commands `setVideo({ src, title? })`, `setAudio({ src, title? })`. Options `providers`, `privacy`, `embedPastedLinks`. |
| `UniqueId` | `LexionExtensionDefinition` | Unique `id` attribute on the configured node types (default paragraphs and headings), generated on load and create, deduplicated on split and paste (the original keeps its id), `data-id` in HTML. Options `types`, `attributeName`, `generateId`. `findNodeById(doc, id)` finds a node. |
| `TableKit` | `LexionExtensionDefinition` | `Table`, `TableRow`, `TableHeader` and `TableCell` with one set of `TableContentOptions` (`styles`, `scope`, `headerRowsInThead`, `bareCellParagraphs`, `columnWidths`, all `false` by default), `figure` (adds `TableFigure` and `TableCaption`), plus `table`, `tableRow`, `tableHeader`, `tableCell` for each node's other options. |
| `TableFigure`, `TableCaption` | `LexionExtensionDefinition` | `<figure class="table">` (`table_figure`: the table and an optional caption, with `width`, `height`, `alignment`) and its `<figcaption>` (`table_caption`, inline content). |
| `TableAlignment`, `TableFigureAttributes`, `resizedTableClass` | `type` / `const` | Figure alignment values (`left`, `right`, `center`, `blockLeft`, `blockRight`), figure attributes, and the class written on tables with column widths (`ck-table-resized`). |
| `createTable`, `tableNodeSpecs`, `createTableNodeSpecs(options?)`, `CellSelection` | `function` / `const` / `class` | Build a table node; the default table node specs; the specs for `TableContentOptions` (the defaults without options); the cell selection class. |
| `readTableStyles(style, cell)`, `writeTableStyles(attrs)` | `function` | Table or cell style attributes from a `style` attribute, and back to an inline style; every value checked. |
| `TableContentOptions`, `TableKitOptions`, `TablePartOptions`, `TableStyleAttributes`, `TableCellStyleAttributes`, `BoxValue`, `BoxSide` | `type` | Table HTML options and style attribute shapes (a border part or padding is a string or `{ top, right, bottom, left }`). |
| `TableOptions`, `InsertTableOptions` | `type` | `Table` options (`resizable`, `handleWidth`, `cellMinWidth`, `lastColumnResizable`, `allowTableNodeSelection`, `HTMLAttributes`, and `TableContentOptions`) and `insertTable` arguments (`rows`, `cols`, `withHeaderRow`). |
| `Placeholder` | `LexionExtensionDefinition` | Hint text in empty nodes through a `data-placeholder` decoration (`placeholder` text or per-node function, `showOnlyCurrent`, `showOnlyWhenEditable`, `includeChildren`, `emptyNodeClass`, `emptyEditorClass`). Not in `StarterKit`. |
| `TextStyle`, `Color`, `FontFamily`, `FontSize`, `Highlight`, `TextAlign`, `Subscript`, `Superscript` | `LexionExtensionDefinition` | Text formatting: the `textStyle` mark with `color` / `fontFamily` / `fontSize`, the `highlight` mark (optional `multicolor`, `==text==`), the `textAlign` attribute on paragraphs and headings, `subscript` / `superscript` marks. Not in `StarterKit`. |
| `BackgroundColor`, `TextTransform` | `LexionExtensionDefinition` | `backgroundColor` (colors only) and `textTransform` (`uppercase`, `lowercase`, `capitalize`, `none`) on `textStyle`. Add `background-color` / `text-transform` to `TextStyle`'s `styleProperties` so such spans are read. |
| `TextStyleOptions`, `FontSizeOptions`, `namedFontSizes` | `type` / `const` | `TextStyle` options: `styleProperties`, `classes` (classes that also make a span a `textStyle`), and `fontTag` (read legacy `<font color size face>`; `false` by default). `FontSize`'s `namedSizes` keeps the named `text-tiny`/`-small`/`-big`/`-huge` classes (`namedFontSizes`). Nested spans take the styles of the spans they sit in, so outer styles are not lost. |
| `HighlightOptions`, `HighlightClassStyle`, `markerHighlightClasses` | `type` / `const` | `Highlight` options: `multicolor`, `classes` (highlight classes kept as `className`, with the colors they stand for; `markerHighlightClasses` has the common markers and pens), `classStyles` (also write those colors inline). |
| `BlockStyles` | `LexionExtensionDefinition` | Block styles on paragraphs, headings, blockquotes and list items (`types`): `margin-left` as `indent` (block indent), `line-height` as `lineHeight`, and allowlisted classes as `blockClass` (`classes`, empty by default). Values are validated when read and written. Not in `StarterKit`. |
| `ListStyles` | `LexionExtensionDefinition` | List properties as rich text editors commonly write them: `list-style-type` on `<ul>` / `<ol>` (`listStyleType`, legacy `type` read too; only `bulletStyleTypes` / `orderedStyleTypes` kept) and `reversed` on `<ol>`. The start number stays the `order` attribute. `createListPropertiesToolbarItem` in `@lexion-rte/ui` is the panel. Not in `StarterKit`. |
| `HtmlSupport` | `LexionExtensionDefinition` | Keeps extra attributes, classes and styles on known elements as `htmlAttributes` (`{ attributes, classes, styles }`). Nothing is kept until `allow` rules say so; `disallow` always wins. Event handlers and URL attributes are always dropped, styles must pass `isSafeCssValue` and `styleAllowlist` (default `defaultHtmlStyleAllowlist`), and values are checked again when written. What the node or another extension writes is not stored twice and wins. `span` (default `true`): an `htmlSpan` mark for `<span>`, leaving `spanStylesHandledElsewhere` / `spanClassesHandledElsewhere` to the text style extensions. `div` (default `false`): an `html_div` block. Not in `StarterKit`. |
| `HtmlSupportOptions`, `HtmlSupportRule`, `HtmlMatchPattern`, `HtmlAttributesValue`, `defaultHtmlStyleAllowlist`, `htmlSpanStylesHandledElsewhere` | `type` / `const` | Rule shape (`name`, `attributes`, `classes`, `styles`: `true` or names / patterns), the stored value, and the default style allowlist and span styles. |
| `SpecialCharacters` | `LexionExtensionDefinition` | From `@lexion-rte/starter-kit/special-characters`. Special characters for a picker: `editor.storage.specialCharacters` holds the configured `categories` and `search(query)`. Options `categories` (built-in ids, in order; default all) and `extraCategories` (your own). No UI of its own: `createSpecialCharactersToolbarItem` in `@lexion-rte/ui` is the picker. Not in `StarterKit`. |
| `specialCharacterCategories`, `searchSpecialCharacters`, `isInsertableCharacter`, `SpecialCharacter`, `SpecialCharacterCategory`, `SpecialCharactersOptions`, `SpecialCharactersStorage` | `const` / `function` / `type` | Built-in categories (`medical`, `text`, `mathematical`, `currency`, `arrows`, `latin`), search by every word of the name (case- and accent-insensitive, or the character itself), and the insert check (1–8 characters, no control or bidi characters). |
| `ListStylesOptions`, `ListItemOptions`, `bulletListStyleTypes`, `orderedListStyleTypes` | `type` / `const` | `ListStyles` options (`styleType`, `reversed`, allowed styles) and `ListItem`'s `bareParagraphs` (write `<li>text</li>` and `<li>text<ul>…</ul></li>` without the `<p>`; HTML output only, `false` by default). |
| `BlockStylesOptions`, `blockIndentOf`, `lineHeightOf`, `nextBlockIndent` | `type` / `function` | `BlockStyles` options (`types`, `indent`, `lineHeight`, `classes`, `indentStep`, `listItemTypes`) and the value checks (a safe non-negative length / line height, or `null`). |
| `isSafeCssValue` | `function` | The style value check used by the text formatting extensions in commands, JSON, parsing and rendering. |
| `TaskList`, `TaskItem`, `taskCheckboxLabel` | `LexionExtensionDefinition` / `function` | Task lists (`task_list`, `task_item` with `checked`), `[ ]` / `[x]` input rules and a checkbox node view that works in every adapter. `taskCheckboxLabel` is the default accessible name (`Task: <text>`). Not in `StarterKit`. |
| `Mention` | `LexionExtensionDefinition` | Inline `mention` node (`id`, `label`) with an `@` suggestion. Not in `StarterKit`. |
| `SlashCommands`, `defaultSlashCommandItems`, `filterSlashCommandItems` | `LexionExtensionDefinition` / `const` / `function` | `/` command menu with the default items (Text, Headings 1–3, lists, Quote, Code block, Divider). Not in `StarterKit`. |
| `createSuggestionPlugin`, `findSuggestionMatch` | `function` | The trigger-character suggestion plugin behind `Mention` and `SlashCommands`, for your own pickers. Pair it with `createSuggestionMenu` from `@lexion-rte/ui`. |
| `isSafeLinkHref`, `defaultAllowedLinkProtocols`, `linkMarkSpec`, `createLinkMarkSpec` | `function` / `const` | Link `href` allowlist check and the link mark spec. |
| `matchUrl`, `urlToHref`, `urlPattern` | `function` / `const` | URL detection used by `Link` autolink and paste-to-link (`www.` URLs get `defaultProtocol`). |
| `markdownMarkPatterns` | `const` | Patterns of the Markdown mark input and paste rules (`**bold**`, `*italic*`, `` `code` ``, `~~strike~~`). |
| `starterKitNodeSpecs`, `starterKitMarkSpecs` | `const` | The node and mark specs the starter kit contributes. |
| `isMarkActive`, `isBlockActive`, `findMarkRange` | `function` | Re-exported from `@lexion-rte/core` for compatibility. |
| `HeadingAttributes` | `type` | Heading command attribute type (`level: 1..6`). |
| `LinkAttributes` | `type` | Link command attribute type (`href`, `title?`). |

## Starter Kit

### `StarterKit` / `starterKitExtension`

| Property | Type | Value/Behavior |
| --- | --- | --- |
| `key` | `string` | `"starter-kit"` |
| `extensions` | `LexionExtension[]` | The enabled parts, in this order: history, list keymap, paragraph, blockquote, horizontal rule, heading, code block, image, ordered list, bullet list, list item, link, italic, bold, code, strike, underline, hard break, base keymap, gap cursor, drop cursor, trailing node, paste cleanup. Each contributes its own nodes/marks, commands, shortcuts and input rules. |

### Starter-Kit Commands

| Name (`starterKitCommandNames.*`) | Command ID | Args | Behavior |
| --- | --- | --- | --- |
| `setParagraph` | `"setParagraph"` | none | Sets block type to paragraph. |
| `toggleHeading` | `"toggleHeading"` | `level: number` (`1..6`) | Sets the selected textblocks to a heading of that level, or back to paragraphs when they all already are. |
| `toggleBold` | `"toggleBold"` | none | Toggles `strong` mark in selection. |
| `toggleItalic` | `"toggleItalic"` | none | Toggles `em` mark in selection. Written as `<em>`, or `<i>` with `Italic.configure({ tag: "i" })` (`StarterKit.configure({ italic: { tag: "i" } })`); both are read. |
| `toggleCode` | `"toggleCode"` | none | Toggles inline `code` mark in selection. |
| `toggleStrike` | `"toggleStrike"` | none | Toggles `strike` mark in selection. |
| `toggleUnderline` | `"toggleUnderline"` | none | Toggles `underline` mark in selection. |
| `toggleBlockquote` | `"toggleBlockquote"` | none | Wraps current block in blockquote, or lifts it out. |
| `toggleCodeBlock` | `"toggleCodeBlock"` | `{ language?: string \| null }` (optional) | Sets the selected textblocks to `code_block` (with that language, else `defaultLanguage`), or back to paragraphs when they all already are. |
| — (`CodeBlock`) | `"setCodeBlockLanguage"` | `language: string \| null` | Sets or clears the language of the selected code blocks. `false` for an invalid name or no code block. |
| — (`CodeBlockHighlight`) | `"refreshCodeHighlighting"` | none | Highlights every code block again (e.g. once an async highlighter is ready). |
| `wrapBulletList` | `"wrapBulletList"` | none | Wraps selection in bullet list. |
| `wrapOrderedList` | `"wrapOrderedList"` | none | Wraps selection in ordered list. |
| `liftListItem` | `"liftListItem"` | none | Lifts current list item one level. |
| `sinkListItem` | `"sinkListItem"` | none | Sinks current list item one level. |
| — (`ListStyles`) | `"setListStyleType"`, `"toggleListReversed"`, `"setListStart"` | style or `null` / none / `number` | Change the innermost list around the selection: its style (checked against the list type), `reversed`, or start number (ordered lists only). |
| `setLink` | `"setLink"` | `LinkAttributes` | Applies the link mark to the selection, or with an empty selection changes the whole link around the cursor. Returns `false` for an unsafe `href` (see `isSafeLinkHref`) or a cursor outside a link. |
| `setTableAttributes` | `"setTableAttributes"` | `Partial<TableStyleAttributes>` | Sets style attributes of the table at the selection in one step (`null` removes). Needs `styles: true`. Returns `false` for unknown names or invalid values. |
| `setCellAttributes` | `"setCellAttributes"` | `Partial<TableCellStyleAttributes>` | Same for the selected cells, or the cell at the cursor. |
| `setImageStyle` | `"setImageStyle"` | `ImagePlacement` (`"inline"`, `ImageStyle` or `null`) | Places the selected image, converting between an inline image and an image figure. Needs `figure: true` for block placements. |
| `setImageAttributes` | `"setImageAttributes"` | `{ alt?, title? }` | Sets the selected image's text alternative or title (`null` removes). |
| `insertLink` | `"insertLink"` | `InsertLinkAttributes` (`href`, `title?`, `text?`) | Replaces the selection with linked `text` (default: the `href`). Returns `false` for an unsafe `href` or where links are not allowed. |
| `unsetLink` | `"unsetLink"` | none | Removes the link around the cursor (empty selection) or the links in the selection. Returns `false` when there is none. |
| `insertHorizontalRule` | `"insertHorizontalRule"` | none | Inserts `horizontal_rule` node at selection. |
| `insertHardBreak` | `"insertHardBreak"` | none | Inserts `hard_break` node at selection. |
| — (`Image`) | `"setImage"` | `ImageAttributes` | Inserts an image at the selection. Returns `false` for an unsafe `src` (see `isSafeImageSrc`). |
| — (`ImageFigure`) | `"insertImageFigure"` | `ImageAttributes` | Inserts a block image figure at the selection; `false` for an unsafe `src`. |
| — (`ImageFigure`) | `"toggleImageCaption"` | none | Adds an empty caption to the selected image figure (cursor in it) or removes it. |
| — (`ImageFigure`) | `"setImageFigureAttribute"` | `name: "width" \| "imageStyle", value: string \| null` | Sets or clears the figure's width or style; `false` for invalid values. |
| — (`Image`) | `"uploadImage"` | `File \| File[]` | Uploads the files through the `upload` option with a placeholder at the selection, inserting each image when its upload resolves. `false` without `upload`, a mounted view or an allowed file. |
| — (`Table`) | `"insertTable"` | `InsertTableOptions?` | Inserts a table (default 3×3 with a header row) with the cursor in its first cell. `false` inside a table. |
| — (`Table`) | `"addRowBefore"`, `"addRowAfter"`, `"deleteRow"`, `"addColumnBefore"`, `"addColumnAfter"`, `"deleteColumn"`, `"deleteTable"` | none | Row, column and table editing at the selection. |
| — (`Table`) | `"mergeCells"`, `"splitCell"`, `"mergeOrSplit"`, `"toggleHeaderRow"`, `"toggleHeaderColumn"`, `"toggleHeaderCell"` | none | Merge a cell selection, split a merged cell, toggle header cells. |
| — (`Table`) | `"setCellAttribute"` | `name: string, value: unknown` | Sets an attribute on the selected cells. |
| — (`Table`) | `"goToNextCell"`, `"goToPreviousCell"`, `"fixTables"` | none | Cell navigation; repairs malformed tables. |
| — (`TableFigure`) | `"toggleTableCaption"` | none | Adds a caption to the table at the selection (wrapping it in a figure if needed) or removes it. |
| — (`TableFigure`) | `"setTableFigureAttribute"` | `name: "width" \| "height" \| "alignment", value: string \| null` | Sets a figure attribute (wrapping the table if needed); `false` for invalid values. |
| — (`TaskList`) | `"toggleTaskList"` | none | Wraps the selection in a task list, or unwraps it. |
| — (`TaskItem`) | `"toggleTaskChecked"` | none | Toggles `checked` on the selected task items. |
| — (`TextStyle`) | `"removeEmptyTextStyle"` | none | Removes `textStyle` marks that have no attributes left. |
| — (`Color`, `FontFamily`, `FontSize`) | `"setColor"`, `"setFontFamily"`, `"setFontSize"` | `value: string` | Sets the style on the selection. `false` for an unsafe value (see `isSafeCssValue`). |
| — (`Color`, `FontFamily`, `FontSize`) | `"unsetColor"`, `"unsetFontFamily"`, `"unsetFontSize"` | none | Removes the style from the selection. |
| — (`Highlight`) | `"setHighlight"`, `"toggleHighlight"` | `{ color?: string }` (optional) | Applies or toggles the highlight mark (`color` needs `multicolor`). |
| — (`Highlight`) | `"unsetHighlight"` | none | Removes the highlight. |
| — (`BackgroundColor`, `TextTransform`) | `"setBackgroundColor"`, `"unsetBackgroundColor"`, `"setTextTransform"`, `"unsetTextTransform"` | value / none | Set or clear the style on the selection; `false` for invalid values. |
| — (`TextAlign`) | `"setTextAlign"`, `"unsetTextAlign"` | `"left" \| "center" \| "right" \| "justify"` / none | Sets or resets the alignment of the selected blocks. |
| — (`SpecialCharacters`) | `"insertSpecialCharacter"` | `character: string` | Inserts the character at the selection, with the marks there. `false` for text `isInsertableCharacter` refuses. |
| — (`BlockStyles`) | `"indent"`, `"outdent"` | none | In a list item (`listItemTypes`): nest / un-nest it. Elsewhere: move the selected blocks by `indentStep` (default `40px`) (another unit becomes one step on indent, none on outdent). `false` when nothing moves. |
| — (`BlockStyles`) | `"setBlockIndent"`, `"setLineHeight"` | `string \| null` | Sets or clears `margin-left` / `line-height` on the selected blocks (or the closest allowed ancestor); `false` for invalid values. |
| — (`BlockStyles`) | `"toggleBlockClass"` | `name: string` | Adds an allowlisted class to the selected blocks, or removes it when all have it. |
| — (`Subscript`, `Superscript`) | `"toggleSubscript"`, `"toggleSuperscript"` | none | Toggles the mark (each removes the other). |
| `undo` | `"undo"` | none | Executes history undo. |
| `redo` | `"redo"` | none | Executes history redo. |

Core adds three built-in commands to every editor: `focus(position?)`, `deleteRange({ from, to })` and `insertContent(content, { format?, asPaste? })`. Extensions can also define a `beforePaste` hook (see the core README).

### Starter-Kit Types

| Type | Shape |
| --- | --- |
| `HeadingAttributes` | `{ level: 1 \| 2 \| 3 \| 4 \| 5 \| 6 }` |
| `LinkAttributes` | `{ href: string; title?: string \| null }` |
| `ImageAttributes` | `{ src: string; alt?: string \| null; title?: string \| null }` |

### Starter-Kit Example

```ts
import { LexionEditor } from "@lexion-rte/core";
import { Placeholder, StarterKit, Table, TaskItem, TaskList } from "@lexion-rte/starter-kit";

const editor = new LexionEditor({
  extensions: [
    StarterKit.configure({ heading: { levels: [1, 2, 3] }, strike: false }),
    Placeholder.configure({ placeholder: "Write something…" }),
    Table,
    TaskList,
    TaskItem
  ]
});

editor.commands.toggleHeading(3);
editor.chain().toggleBold().toggleItalic().run(); // one transaction, one undo step
editor.commands.insertTable({ rows: 2, cols: 2 });
editor.can().toggleTaskList(); // dry run, changes nothing
editor.commands.undo();
```

`editor.execute(starterKitCommandNames.toggleBold)` (string command names) works too.

## Commercial Extensions

Commercial extension implementations are intentionally not documented in this public repository.

The public extension API surface ends with the community starter kit. Commercial features are built privately against the same extension contracts.
