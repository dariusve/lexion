![Lexion Logo](../../assets/images/logo.png)

This package is part of the Lexion framework-agnostic rich text editor.

Lexion is an open-core, framework-agnostic, headless rich text editor platform built on ProseMirror.

# @lexion-rte/starter-kit

Community starter-kit extensions for Lexion.

## Overview

`@lexion-rte/starter-kit` ships:

- `StarterKit`, a bundle of 23 small extensions that gives a usable editor out of the box: schema, commands, history, keyboard shortcuts, Markdown input rules and paste cleanup
- `HtmlKit`: `StarterKit` plus the text, block, list, table and image options that stored HTML usually needs, in one extension (see [HTML Kit](#html-kit))
- opt-in extensions that are not in the bundle: `Placeholder`, text formatting (`TextStyle`, `Color`, `BackgroundColor`, `FontFamily`, `FontSize`, `TextTransform`, `Highlight`, `TextAlign`, `Subscript`, `Superscript`), block and list styles (`BlockStyles`, `ListStyles`), `HtmlSupport`, `CodeBlockHighlight`, tables (`TableKit`, with optional styles, figures and captions), task lists, `Mention`, `SlashCommands`, `SpecialCharacters`, `CharacterCount`, `Typography`, `Focus`, `BlurredSelection`, `FindReplace`, `UniqueId`, `FileHandler`, `InvisibleCharacters`, `TableOfContents`, `Details`, `Emoji`, `Ruby`, `CommentMark`, `Mathematics` (from `@lexion-rte/starter-kit/mathematics`), and `Video` and `Audio` (from `@lexion-rte/starter-kit/media`)
- block images with captions, sizes and placement (`Image.configure({ figure: true, dimensions: true })`), and Word desktop images on paste

Commercial features such as AI and collaboration live in separate premium packages.

Use this package when you want the baseline Lexion editing experience without adding commercial extensions.

## Install

```bash
pnpm add @lexion-rte/starter-kit @lexion-rte/core
```

### Subpath Exports

For smaller bundles when importing individual opt-in extensions, you can import directly from subpaths:

- `@lexion-rte/starter-kit/table`
- `@lexion-rte/starter-kit/find-replace`
- `@lexion-rte/starter-kit/code-highlight`
- `@lexion-rte/starter-kit/html-support`
- `@lexion-rte/starter-kit/text-formatting`
- `@lexion-rte/starter-kit/special-characters`
- `@lexion-rte/starter-kit/emoji`
- `@lexion-rte/starter-kit/mathematics`
- `@lexion-rte/starter-kit/media`

## What It Includes

The starter kit provides:

- paragraphs
- headings
- bold
- italic
- inline code
- strikethrough
- underline
- blockquotes
- code blocks
- links
- images (see [Images](#images))
- bullet lists
- ordered lists
- horizontal rules
- hard breaks
- list indent and outdent commands
- undo and redo
- keyboard shortcuts for history, marks, block types and lists (see [Keyboard Shortcuts](#keyboard-shortcuts))
- Markdown input rules such as `# `, `> `, `- `, `1. `, ```` ``` ```` and `---` (see [Markdown Input Rules](#markdown-input-rules))
- list keyboard shortcuts for split, indent, and outdent
- gap cursor navigation between block nodes
- drop cursor feedback during drag and drop
- automatic trailing paragraph after block content
- paste cleanup for Word and Google Docs HTML (see [Paste Cleanup](#paste-cleanup))

## Configuring and Picking Extensions

The starter kit is a bundle of independent extensions. `StarterKit` (also exported as `starterKitExtension`) registers all of them as one entry; `configure()` turns parts off (`false`) or passes them options:

```ts
import { LexionEditor } from "@lexion-rte/core";
import { StarterKit } from "@lexion-rte/starter-kit";

const editor = new LexionEditor({
  extensions: [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      strike: false,
      bold: { HTMLAttributes: { class: "font-bold" } },
      link: { protocols: ["https:", "mailto:"] },
      history: { depth: 50 }
    })
  ]
});
```

Or use only the parts you need:

```ts
import { BaseKeymap, Bold, History, Italic, Link } from "@lexion-rte/starter-kit";

const editor = new LexionEditor({ extensions: [History, Bold, Italic, Link, BaseKeymap] });
```

| `StarterKit` option | Extension (key) | Adds | Options |
| --- | --- | --- | --- |
| `history` | `History` (`history`) | `undo`, `redo`, `Mod-z`, `Shift-Mod-z`, `Mod-y` | `depth`, `newGroupDelay` |
| `listKeymap` | `ListKeymap` (`listKeymap`) | `Enter` / `Tab` / `Shift-Tab` in lists | — |
| `paragraph` | `Paragraph` (`paragraph`) | `setParagraph`, `Mod-Alt-0` (the node is in core) | — |
| `blockquote` | `Blockquote` (`blockquote`) | node, `toggleBlockquote`, `Shift-Mod-b`, `> ` | `HTMLAttributes` |
| `horizontalRule` | `HorizontalRule` (`horizontal_rule`) | node, `insertHorizontalRule`, `---` | `HTMLAttributes` |
| `heading` | `Heading` (`heading`) | node, `toggleHeading`, `Mod-Alt-1..6`, `# ` | `levels`, `HTMLAttributes` |
| `codeBlock` | `CodeBlock` (`code_block`) | node with `language`, `toggleCodeBlock`, `setCodeBlockLanguage`, `Mod-Alt-c`, ```` ``` ````, `Tab` indentation (see [Code Blocks](#code-blocks)) | `languageClassPrefix`, `defaultLanguage`, `enableTabIndentation`, `tabSize`, `exitOnTripleEnter`, `exitOnArrowDown`, `HTMLAttributes` |
| `image` | `Image` (`image`) | node only (kept so existing documents load) | `HTMLAttributes` |
| `orderedList` | `OrderedList` (`ordered_list`) | node, `wrapOrderedList`, `Shift-Mod-7`, `1. ` | `HTMLAttributes` |
| `bulletList` | `BulletList` (`bullet_list`) | node, `wrapBulletList`, `Shift-Mod-8`, `- ` | `HTMLAttributes` |
| `listItem` | `ListItem` (`list_item`) | node, `liftListItem`, `sinkListItem` | `HTMLAttributes` |
| `link` | `Link` (`link`) | mark, `setLink`, `unsetLink` | `protocols`, `HTMLAttributes` |
| `italic` / `bold` / `code` / `strike` / `underline` | `Italic` (`em`), `Bold` (`strong`), `Code` (`code`), `Strike` (`strike`), `Underline` (`underline`) | mark, toggle command, shortcut | `HTMLAttributes` |
| `hardBreak` | `HardBreak` (`hardBreak`) | `insertHardBreak`, `Mod-Enter`, `Shift-Enter` (the node is in core) | — |
| `baseKeymap` | `BaseKeymap` (`baseKeymap`) | ProseMirror `baseKeymap` | — |
| `gapcursor` | `Gapcursor` (`gapcursor`) | gap cursor | — |
| `dropcursor` | `Dropcursor` (`dropcursor`) | drop cursor | `color`, `width`, `class` |
| `trailingNode` | `TrailingNode` (`trailingNode`) | trailing paragraph | — |
| `pasteCleanup` | `PasteCleanup` (`pasteCleanup`) | Word / Google Docs / spreadsheet paste cleanup (see [Paste Cleanup](#paste-cleanup)) | `word`, `googleDocs`, `spreadsheet`, `removeEmptyParagraphs`, `styles`, `sanitize`, `transform` |

`BaseKeymap`, `Gapcursor`, `Dropcursor` and `TrailingNode` have priority `50` (`STARTER_KIT_FALLBACK_PRIORITY`), so key bindings from your own extensions (default priority `100`) run before `baseKeymap`. Lists need `ListItem`: disabling `listItem` while a list is enabled fails schema creation.

Each extension is built with `Node.create` / `Mark.create` / `Extension.create` from `@lexion-rte/core`, so it can also be changed with `.extend()`.

## HTML Kit

`HtmlKit` is one extension for apps that store HTML written by a typical rich-text editor. It adds `StarterKit` and turns on what that HTML carries, which is off by default elsewhere:

- `StarterKit` with `image: { figure: true, dimensions: true, allowBase64: true }` (`<figure class="image">`, `width`/`height`, `data:` images) and `trailingNode: false` (no extra empty paragraph after a final table or heading)
- `TextStyle` (`color`, `font-family`, `font-size`, `background-color`), `Color`, `BackgroundColor`, `FontFamily`, `FontSize` (any unit, `12pt` included), `Highlight` (multicolor), `TextAlign`, `Subscript`, `Superscript`
- `BlockStyles` (indent, `line-height`), `ListStyles` (`list-style-type`, `reversed`)
- `TableKit` with `styles`, `scope`, `headerRowsInThead`, `columnWidths` and `figure`

```ts
import { LexionEditor } from "@lexion-rte/core";
import { HtmlKit } from "@lexion-rte/starter-kit";
import { fromHTML, toHTML } from "@lexion-rte/tools";

const editor = new LexionEditor({ extensions: [HtmlKit] });
fromHTML(editor, savedHtml);
const html = toHTML(editor);
```

Each part takes options merged over the kit's defaults (`htmlKitDefaults`), or `false` to leave it out:

```ts
HtmlKit.configure({
  starterKit: { image: { allowBase64: false } },
  highlight: false,
  tableKit: { bareCellParagraphs: true }
});
```

Use the same `HtmlKit` configuration in every editor and server (`generateJSON(html, [HtmlKit])`) that reads the documents: content saved with these attributes does not load into a schema without them. `HtmlSupport` is not included; add it when unknown attributes and classes must survive.

## Placeholder

`Placeholder` shows hint text in empty nodes. It is not part of `StarterKit`; add it next to it:

```ts
import { Placeholder, StarterKit } from "@lexion-rte/starter-kit";

new LexionEditor({
  extensions: [
    StarterKit,
    Placeholder.configure({
      placeholder: ({ node }) => (node.type.name === "heading" ? "Title" : "Write something…")
    })
  ]
});
```

| Option | Default | |
| --- | --- | --- |
| `placeholder` | `"Write something…"` | Text, or `({ editor, node, pos, hasAnchor }) => string` (return `""` for none). |
| `showOnlyCurrent` | `true` | Only the empty node holding the cursor. |
| `showOnlyWhenEditable` | `true` | Hidden while the view is read-only. |
| `includeChildren` | `false` | Also empty nodes inside lists, quotes… |
| `emptyNodeClass` / `emptyEditorClass` | `"is-empty"` / `"is-editor-empty"` | Classes on the decorated node; the second only when the whole document is empty. |

The text is set as `data-placeholder` on the node (the document is not changed) and rendered by the default `@lexion-rte/web` stylesheet with `::before`. Change its color with the `--lexion-placeholder-color` CSS variable. Without the default stylesheet, add a rule such as:

```css
.ProseMirror [data-placeholder]::before {
  content: attr(data-placeholder);
  float: left;
  height: 0;
  pointer-events: none;
  color: #9ca3af;
}
.ProseMirror[contenteditable="false"] [data-placeholder-editable-only]::before {
  content: none;
}
```

## Text Formatting

Separate extensions (not in `StarterKit`):

```ts
import {
  BackgroundColor, Color, FontFamily, FontSize, Highlight, StarterKit, Subscript, Superscript, TextAlign,
  TextStyle, TextTransform
} from "@lexion-rte/starter-kit";

new LexionEditor({
  extensions: [StarterKit, TextStyle, Color, FontFamily, FontSize, Highlight, TextAlign, Subscript, Superscript]
});

editor.chain().setColor("#e11d48").setFontSize("18px").run();
editor.commands.setTextAlign("center");
editor.commands.toggleHighlight();
editor.isActive("textStyle", { color: "#e11d48" });
```

| Extension | Commands | Notes |
| --- | --- | --- |
| `TextStyle` | `removeEmptyTextStyle` | `<span style>` mark carrying the attributes below. Required by `Color`, `FontFamily`, `FontSize`. Only spans setting one of `styleProperties` (default `color`, `font-family`, `font-size`) are parsed as `textStyle`. |
| `Color` | `setColor(color)`, `unsetColor()` | |
| `FontFamily` | `setFontFamily(family)`, `unsetFontFamily()` | |
| `FontSize` | `setFontSize(size)`, `unsetFontSize()` | `namedSizes: true` keeps the `text-tiny` / `text-small` / `text-big` / `text-huge` classes (`namedFontSizes`) as named sizes. |
| `BackgroundColor` | `setBackgroundColor(color)`, `unsetBackgroundColor()` | Colors only. Add `background-color` to `TextStyle`'s `styleProperties`. |
| `TextTransform` | `setTextTransform(value)`, `unsetTextTransform()` | `uppercase`, `lowercase`, `capitalize`, `none`. Add `text-transform` to `TextStyle`'s `styleProperties`. |
| `Highlight` | `setHighlight({ color? })`, `toggleHighlight({ color? })`, `unsetHighlight()` | `<mark>`; `Mod-Shift-h`; `==text==` typed or pasted. `multicolor: true` stores a `color` per highlight. `classes` keeps highlight classes (`<mark class="marker-yellow">`) with their colors (`markerHighlightClasses` has the common markers and pens); `classStyles: true` also writes those colors inline, for renderers without the class CSS. |
| `TextAlign` | `setTextAlign("left" \| "center" \| "right" \| "justify")`, `unsetTextAlign()` | Paragraphs and headings (`types` option); `Mod-Shift-l` / `e` / `r` / `j`. |
| `Subscript` / `Superscript` | `toggleSubscript()` / `toggleSuperscript()` | `<sub>` / `<sup>`, exclude each other; `Mod-,` / `Mod-.`. |

`TextStyle` also has `classes` (classes that make a `<span>` a `textStyle`, such as the named font sizes) and `fontTag: true` (read legacy `<font color size face>`). Nested spans take the styles of the spans they sit in, so outer styles are not lost.

With a cursor, the style applies to the next typed text; unsetting the last style removes the span. Style values are checked with `isSafeCssValue` everywhere (commands, JSON, pasted HTML, rendering): values containing `;`, braces, escapes, comments, `url(`, `var(` or similar functions are rejected, so stored content cannot add other CSS declarations. `isSafeCssValue` comes from `@lexion-rte/core`, which also has `sanitizeStyle` and per-property allowlists.

## Paste Cleanup

`PasteCleanup` (in `StarterKit`) cleans pasted HTML before it is parsed:

- **Word / Outlook**: list paragraphs (`mso-list`) become real nested `<ul>` / `<ol>` (numbered when the marker is `1.`, `a)`…), their bullet glyphs are removed, `mso-*` styles and `Mso*` classes are dropped, and Word's empty spacer paragraphs removed. A paragraph's or heading's `font-size` (`<p style="font-size:14.0pt">`) moves into a span around its text, so it becomes a `textStyle` font size with `TextStyle` and `FontSize`; spans with their own size keep it.
- **Google Docs**: the `<b id="docs-internal-guid-…">` wrapper around the whole clipboard (which would otherwise risk bolding everything) is removed; Docs' inline styles stay and map to marks (bold, italic, color…).
- **Spreadsheets** (desktop and web): the cell formatting that desktop spreadsheets keep in `<style>` classes (`.xl65 { font-weight: 700; … }`) is inlined, and a cell's text formatting (color, font, weight, style, decoration) moves into a span inside it, so bold cells, text colors, backgrounds and borders survive with `HtmlKit`. Zero widths (`width: 0px`), `table-layout`, `overflow`, `mso-*` styles, spreadsheet classes, number and formula attributes (`x:num`, `x:fmla`) and `data-sheets-*` attributes are dropped, and the `<google-sheets-html-origin>` wrapper is unwrapped. `.5pt` becomes `0.5pt` and `windowtext` becomes `black`, so borders parse.
- **Any source**: comments (including Word's conditional comments), `<style>`, `<script>`, `<meta>`, `<title>` and Office XML tags (`<o:p>`) are removed; their text is kept where there is text.

Then, in this order:

1. **`sanitize(root, { source, html })`**: your own cleanup on the parsed content (an element in an inert document). `source` is `"word"`, `"googleDocs"`, `"excel"`, `"googleSheets"` or `"other"` (`detectPasteSource(html)`).
2. **`styles`**: an allowlist (`sanitizeStyle` rules from `@lexion-rte/core`). Every inline style keeps only the declarations it allows. `null` (default) leaves styles to the schema. `HtmlKit` sets `htmlKitPasteStyles`, exactly the styles it keeps, so pasted content brings in nothing that stored HTML could not have. This also limits `HtmlSupport`, which otherwise keeps any style it allows. Extend it with `HtmlKit.configure({ starterKit: { pasteCleanup: { styles: { "letter-spacing": true } } } })`.
3. **`transform(html)`**: a last step of your own, on the HTML string.

Options: `word`, `googleDocs`, `spreadsheet`, `removeEmptyParagraphs` (all `true`), `styles`, `sanitize`, `transform` (all `null`). `StarterKit.configure({ pasteCleanup: false })` turns it off. `cleanPastedHTML(html, document, options?)` runs the same cleanup on its own (parsing in an inert document), e.g. before `fromHTML`. For async work (uploads, server-side checks), use a `beforePaste` hook (see `@lexion-rte/core`).

### Word images

Word desktop pastes images as `<img src="file:///…/clip_image001.png">`, which the browser cannot read, and puts the pictures in the clipboard's `text/rtf`. `Image` (option `wordImages`, default `true`) takes them from there with a `beforePaste` hook:

```ts
StarterKit.configure({
  image: {
    allowBase64: true, // embed as data: URLs…
    upload: async (file) => (await api.upload(file)).url // …or upload them (wins over base64)
  }
});
```

- The PNG and JPEG pictures of the RTF (`extractRtfImages` from `@lexion-rte/image-tools`) replace the local images in document order. They are uploaded with `upload` (the paste waits for the uploads), or become `data:` URLs with `allowBase64`. Without either, they are dropped.
- When the RTF has a different number of pictures than the HTML has local images (WMF or EMF pictures, for example), no image is matched.
- Pictures over `maxWordImageBytes` (5 MB) are dropped. A failed upload calls `onUploadError` and drops that image.
- `replaceWordImages(html, rtf, options)` does the same on its own.
- When the clipboard has HTML, pasted files (the picture of the copied content that Word and Excel add) are not uploaded: the HTML is pasted.

## Block Styles, List Styles and HTML Support

Three opt-in extensions (not in `StarterKit`) keep formatting that documents from other editors carry. They are off unless added, and every value is validated when read and again when written.

```ts
import { BlockStyles, HtmlSupport, ListStyles, StarterKit } from "@lexion-rte/starter-kit";

new LexionEditor({
  extensions: [
    StarterKit.configure({ listItem: { bareParagraphs: true } }),
    BlockStyles.configure({ classes: ["note"], indentStep: "40px" }),
    ListStyles,
    HtmlSupport.configure({ allow: [{ name: /^(p|span|td)$/, classes: true, styles: ["color"] }] })
  ]
});

editor.commands.indent(); // nests a list item, or moves the block 40px
editor.commands.setLineHeight("1.5");
```

- **`BlockStyles`**: on paragraphs, headings, blockquotes and list items (`types`), keeps `margin-left` as `indent`, `line-height` as `lineHeight`, and allowlisted classes (`classes`, none by default) as `blockClass`. Commands `indent()` / `outdent()` (in a list item they nest or un-nest it, per `listItemTypes`; elsewhere they move the blocks by `indentStep`, default `"40px"`; a value in another unit becomes one step on indent and none on outdent), `setBlockIndent(value)`, `setLineHeight(value)` and `toggleBlockClass(name)`.
- **`ListStyles`**: keeps `list-style-type` on `<ul>` / `<ol>` as `listStyleType` (legacy `type` attributes are read too; only `bulletListStyleTypes` / `orderedListStyleTypes` are kept unless configured) and `reversed` on `<ol>`. The start number stays `order`. `ListItem`'s `bareParagraphs` (`StarterKit.configure({ listItem: { bareParagraphs: true } })`) writes `<li>text</li>` without the `<p>`. `createListPropertiesToolbarItem` in `@lexion-rte/ui` is the panel.
- **`HtmlSupport`**: keeps extra attributes, classes and styles on known elements as `htmlAttributes` (`{ attributes, classes, styles }`). Nothing is kept until `allow` rules say so, and `disallow` always wins. Event handlers and URL attributes are always dropped, styles must pass `isSafeCssValue` and `styleAllowlist` (default `defaultHtmlStyleAllowlist`), and what a node or another extension already writes is not stored twice. `span` (default `true`) adds an `htmlSpan` mark for `<span>`; `div` (default `false`) an `html_div` block.

The same extensions must be installed wherever the documents are read (editors and servers), or their attributes are dropped. See the [Extensions Reference](../../docs/EXTENSIONS_REFERENCE.md) for every option.

## Character Count, Typography and Focus

Three small extensions, not part of `StarterKit`:

```ts
import { CharacterCount, Focus, StarterKit, Typography, type CharacterCountStorage } from "@lexion-rte/starter-kit";

new LexionEditor({
  extensions: [StarterKit, CharacterCount.configure({ limit: 280 }), Typography, Focus]
});
const count = editor.storage.characterCount as CharacterCountStorage;
count.characters(); // 42
count.words();      // 7
```

- **`CharacterCount`**: `characters({ node?, mode? })` and `words({ node? })` on `editor.storage.characterCount` (the whole document by default). With `limit`, edits that would go over it are blocked (deleting always works, and an over-limit document can still shrink). A status bar item (`"42 / 280 characters · 7 words"`, class `lexion-character-count`) appears in the web adapters' status bar. Options: `limit` (`null`), `mode` (`"textSize"`: text plus one per leaf node such as an image; or `"nodeSize"`), `textCounter` (default `text.length`; pass a grapheme counter with `Intl.Segmenter` to count emoji as one), `wordCounter`, `statusBar` (`true`).
- **`Typography`**: replaces as you type: `--` → —, `...` → …, smart double and single quotes, `->` → →, `<-` → ←, `=>` → ⇒, `(c)` `(r)` `(tm)` → © ® ™, `1/2 ` `1/4 ` `3/4 ` → ½ ¼ ¾, `+/-` → ±, `!=` → ≠, `<=` → ≤, `>=` → ≥, `<<` → «, `>>` → », `2x3` → 2×3. Not in code blocks or inline code; `Backspace` right after a replacement undoes it. Every rule is an option: `false` turns it off, a string replaces it (`Typography.configure({ openDoubleQuote: "«", closeDoubleQuote: "»" })`). Option names: `emDash`, `ellipsis`, `openDoubleQuote`, `closeDoubleQuote`, `openSingleQuote`, `closeSingleQuote`, `leftArrow`, `rightArrow`, `doubleRightArrow`, `copyright`, `registeredTrademark`, `trademark`, `oneHalf`, `oneQuarter`, `threeQuarters`, `plusMinus`, `notEqual`, `lessThanOrEqual`, `greaterThanOrEqual`, `laquo`, `raquo`, `multiplication`.
- **`Focus`**: adds `has-focus` to the nodes holding the selection while the editor has focus (for a "focus mode", e.g. `.ProseMirror > :not(.has-focus) { opacity: 0.4 }`). Options: `className`, `mode` (`"all"`, `"shallowest"`: top-level blocks only, `"deepest"`: innermost only), `onlyWhenFocused` (`true`).

## Blurred Selection

`BlurredSelection` (not in `StarterKit`) keeps the selection visible while the editor does not have focus, for example while a toolbar popover or a form field has it. The selected text, or the selected table cells, get the class `lexion-blurred-selection`, which `@lexion-rte/web` styles with `--lexion-blurred-selection-color`. The selection itself never changes. A selected node (an image, a rule) keeps ProseMirror's own `ProseMirror-selectednode` class. Option: `className`.

```ts
new LexionEditor({ extensions: [StarterKit, BlurredSelection] });
```

## File Handler

`FileHandler` (not in `StarterKit`) passes pasted and dropped files to your code, for attachments, PDFs or your own image upload flow:

```ts
new LexionEditor({
  extensions: [
    StarterKit,
    FileHandler.configure({
      allowedMimeTypes: ["application/pdf", "text/*"],
      onPaste: (editor, files) => attachments.add(files),
      onDrop: (editor, files, pos) => attachments.add(files, { at: pos })
    })
  ]
});
```

- `onPaste(editor, files, html)` and `onDrop(editor, files, pos)` get only the files whose type matches `allowedMimeTypes` (`null`, the default, allows every type; `type/*` wildcards work). `pos` is the document position under the pointer, or the selection when there is none. With no matching file, or when a handler returns `false`, the paste or drop goes on as usual.
- When the clipboard also has HTML (Word and spreadsheets add a picture of the copied content), the HTML is pasted and `onPaste` is not called. `pasteWithHTML: true` calls it anyway, with the HTML as third argument.
- Content dragged inside the editor is moved as usual and never reaches `onDrop`.
- With `Image`'s `upload`, image files are uploaded by `Image` (registered first, in `StarterKit`) and `FileHandler` gets the other files. To handle images here too, leave `upload` unset or give the two different `allowedMimeTypes`. `isAllowedMimeType(file, allowed)` is the type matcher.

## Invisible Characters

`InvisibleCharacters` (not in `StarterKit`) shows spaces (`·`), non-breaking spaces (`°`), hard breaks (`↵`) and the end of each paragraph or heading (`¶`), as in a word processor's formatting marks. `@lexion-rte/web` draws the marks with CSS (`--lexion-invisible-characters-color`), so they are never part of the document, its HTML or copied text, and the cursor moves as usual.

```ts
new LexionEditor({ extensions: [StarterKit, InvisibleCharacters.configure({ visible: false })] });

editor.commands.toggleInvisibleCharacters(); // also showInvisibleCharacters(), hideInvisibleCharacters()
areInvisibleCharactersVisible(editor.state); // true
```

- **Options**: `visible` (`true`: shown from the start), and `space`, `nonBreakingSpace`, `hardBreak`, `paragraph` (all `true`) to choose the marks.
- Showing and hiding are not undo steps. After an edit, only the changed text blocks are marked again.
- The marks have the classes in `invisibleCharacterClassNames` (`lexion-invisible-space`, `-nbsp`, `-break`, `-paragraph`), to restyle them. `createInvisibleCharactersToolbarItem()` in `@lexion-rte/ui` is the toggle button.

## Details

`Details` (not in `StarterKit`) adds collapsible sections: `<details>` with a `<summary>`. It registers the `details_summary` (one line of text) and `details_content` (any blocks) nodes too.

```ts
new LexionEditor({ extensions: [StarterKit, Details] });

editor.commands.setDetails(); // wrap the selected blocks; the cursor goes to the summary
editor.commands.toggleDetails(); // open or close the details around the cursor
editor.commands.unsetDetails(); // back to a paragraph (the summary) and the blocks
```

- **HTML**: `<details open><summary>Title</summary><div data-type="detailsContent">…</div></details>`. `<details>` without the content `div`, or without a `<summary>`, is read too.
- **Open state**: the `open` attribute is part of the document. In the editor a button before the summary opens and closes it (`aria-expanded`, label `toggleLabel`, default `"Toggle details"`). While the editor is read-only, the button only changes what is shown.
- **Keys**: Enter in the summary opens the details and moves to its content. Backspace at the start of the summary removes the details and keeps its text and content.
- A cursor that gets into closed content (arrow keys, find, undo) opens it, and closing moves the cursor from the content to the summary.
- **Options**: `toggleLabel`, `HTMLAttributes` (also on `DetailsSummary` and `DetailsContent`). The `@lexion-rte/web` stylesheet draws the button and hides closed content.

## Table of Contents

`TableOfContents` (not in `StarterKit`) keeps a list of the document's headings for an outline or a sidebar:

```ts
new LexionEditor({
  extensions: [
    StarterKit,
    UniqueId.configure({ types: ["heading"] }), // optional: stable ids for links
    TableOfContents.configure({ onUpdate: (headings) => renderOutline(headings) })
  ]
});

editor.storage.tableOfContents.headings; // [{ id, level, text, pos, index, active }, …]
editor.commands.scrollToHeading("3f2a…"); // by id, or by index: scrollToHeading(2)
```

- Each heading has its `level`, `text`, `pos` (in the current document), `index` in the list, `id` (the `UniqueId` attribute, or `null`), and `active`: whether the cursor is in its section (the last heading at or before the cursor).
- `onUpdate(headings, editor)` runs when the editor is created and whenever the list changes: a heading's text, level or id, or the active heading. Edits elsewhere, which only move positions, do not call it.
- `scrollToHeading(idOrIndex)` puts the cursor at the start of the heading and scrolls it into view. It returns `false` for an unknown heading.
- **Options**: `types` (`["heading"]`), `idAttribute` (`"id"`, as in `UniqueId`), `onUpdate` (`null`). `getTableOfContents(doc, options?, cursor?)` builds the same list from any document, e.g. on a server.
- `createTableOfContents` in `@lexion-rte/ui` renders the list as a sidebar.

## Unique Ids

`UniqueId` (not in `StarterKit`) gives every node of the configured types a unique `id` attribute, so comments, links to a block or a table of contents can point at one node:

```ts
import { StarterKit, UniqueId, findNodeById } from "@lexion-rte/starter-kit";

const editor = new LexionEditor({
  extensions: [StarterKit, UniqueId.configure({ types: ["paragraph", "heading", "table"] })]
});
findNodeById(editor.doc, "3f2a…"); // { node, pos } or null
```

- Ids are added when content is loaded (`doc`, `setJSON()`, `setContent()`) and when nodes are created. Typing inside a block leaves ids alone.
- Duplicates get a new id. When splitting a block, the first part keeps the id. A pasted copy of a block that is still in the document gets a new id, and the original keeps its own.
- HTML: written and read as `data-id` (`data-<attributeName>`), in the editor and with `@lexion-rte/tools` on the server. `generateJSON` / `generateHTML` keep existing ids but add none; an editor adds them when the content is loaded.
- Options: `types` (default `["paragraph", "heading"]`; types the schema lacks are skipped), `attributeName` (default `"id"`), `generateId` (default `crypto.randomUUID()`, with a random fallback). If `generateId` returns an id that is already used, a random one is used instead.
- Adding ids is part of the change that caused it: one undo step removes both. Ids added on load are not an undo step.
- `assignUniqueIds(state, options)` returns the transaction that fixes a state's ids, or `null`.

## Find and Replace

`FindReplace` (not in `StarterKit`) searches the document and replaces matches:

```ts
import { FindReplace, StarterKit, getFindState } from "@lexion-rte/starter-kit";

const editor = new LexionEditor({ extensions: [StarterKit, FindReplace] });
editor.commands.find("colour", { wholeWord: true });
getFindState(editor.state); // { query, matches: [{ from, to }, ...], activeIndex, ... }
editor.commands.findNext();
editor.commands.replaceAll("color");
editor.commands.clearFind();
```

- `find(query, { caseSensitive?, wholeWord?, regex? })` highlights every match and makes the first one at or after the selection current. Matching is case-insensitive by default; `wholeWord` treats letters and digits of any script as word characters; with `regex` an invalid expression finds nothing. Matches never cross block boundaries; marks inside a match do not matter, and an image or hard break counts as one character.
- `findNext()` / `findPrevious()` select the next or previous match and scroll to it, wrapping around.
- `replace(text)` replaces the current match and moves to the next one; `replaceAll(text)` replaces every match in one undo step. Replaced text keeps the marks of the match. With `regex`, `$1`, `$&`… in `text` are expanded; otherwise `text` is literal.
- `clearFind()` ends the search. Searching never adds undo steps, and the matches follow edits while a search is active.
- `getFindState(state)` returns `{ query, caseSensitive, wholeWord, regex, matches, activeIndex }`; `findMatches(doc, query, options?)` searches any document.
- Matches get the class `lexion-find-match`, the current one also `lexion-find-match--active` (options `className`, `activeClassName`). `@lexion-rte/web` styles both (`--lexion-find-match-color`, `--lexion-find-active-match-color`).
- `@lexion-rte/ui` has a search box for it: `createFindReplaceToolbarItem()` (`Mod-f`).

The drop cursor (`Dropcursor` in `StarterKit`) is configured with `StarterKit.configure({ dropcursor: { color, width, class } })`. A drag handle for blocks is in `@lexion-rte/ui` (`DragHandle`).

## Code Blocks

`CodeBlock` (in `StarterKit`) renders `<pre><code class="language-ts">` and stores the language in a `language` attribute (`null` by default; JSON: `{ "type": "code_block", "attrs": { "language": "ts" } }`). Highlighting is a separate, opt-in extension:

```ts
import { common, createLowlight } from "lowlight";
import { CodeBlockHighlight, StarterKit, createLowlightHighlighter } from "@lexion-rte/starter-kit";
import "highlight.js/styles/github.css"; // any highlight.js theme

new LexionEditor({
  extensions: [
    StarterKit.configure({ codeBlock: { tabSize: 4 } }),
    CodeBlockHighlight.configure({ highlighter: createLowlightHighlighter(createLowlight(common)) })
  ]
});

editor.commands.toggleCodeBlock({ language: "ts" });
editor.commands.setCodeBlockLanguage("python"); // null clears it
```

- **Language**: read from a `language-*` class on `<code>` or `<pre>`, or `data-language`. Only names made of letters, digits and `_+#.-` (up to 40 characters) are kept (`normalizeCodeLanguage`); anything else becomes `null` and is never rendered.
- **Keys**: `Tab` / `Shift-Tab` indent and outdent the selected lines by `tabSize` spaces; with an empty selection `Tab` inserts them. `Enter` on two trailing empty lines leaves the block. `ArrowDown` at the end of a code block that ends the document adds a paragraph after it.
- **`CodeBlock` options**: `languageClassPrefix` (`"language-"`), `defaultLanguage` (`null`; used by `toggleCodeBlock()`, `Mod-Alt-c` and ```` ``` ````), `enableTabIndentation` (`true`), `tabSize` (`2`), `exitOnTripleEnter` (`true`), `exitOnArrowDown` (`true`), `HTMLAttributes`.
- **`CodeBlockHighlight`**: highlights through decorations (the document does not change). `highlighter` is any `(code, language) => CodeToken[] | null`, where a token is `{ from, to, className?, style? }` (text offsets); return `null` to leave a block plain. Blocks are only highlighted again when their text or language changes. `createLowlightHighlighter(lowlight, { autoDetect })` adapts [lowlight](https://github.com/wooorm/lowlight) (`lowlight` is not a dependency: bring your own and register the languages you need). `autoDetect` (default `false`) guesses the language of blocks without a registered one. Options: `highlighter`, `nodeName` (`"code_block"`).
- **Shiki** or another async highlighter: return `null` until it is loaded, then run `editor.commands.refreshCodeHighlighting()`. With Shiki's `codeToTokens`, turn each token into `{ from, to, style: \`color: ${token.color}\` }`.

## Images

`Image` is part of `StarterKit` (inline `<img>` with `src`, `alt`, `title`). It inserts images and, given an `upload` function, handles pasted and dropped image files:

```ts
new LexionEditor({
  extensions: [
    StarterKit.configure({
      image: {
        upload: async (file) => (await api.upload(file)).url,
        onUploadError: (error, file) => toast(`Could not upload ${file.name}`)
      }
    })
  ]
});

editor.commands.setImage({ src: "https://cdn.example.com/cat.png", alt: "A cat" });
editor.commands.uploadImage(fileInput.files[0]); // e.g. from an <input type="file">
```

- **Safe sources**: `src` must pass `isSafeImageSrc(src, { allowBase64 })`: a relative or `http(s):` URL, or with `allowBase64: true` a base64 `data:image/png|jpeg|gif|webp|avif|bmp` URL (never SVG). `setImage` refuses others, parsed or pasted `<img>`s with an unsafe `src` are dropped, and an unsafe `src` from JSON is never written to the DOM.
- **Uploads**: each pasted or dropped file whose type matches `allowedMimeTypes` (default `["image/*"]`) gets a placeholder (`<span class="lexion-image-uploading" data-uploading="name.png">`) at the paste or drop position. When `upload(file)` resolves, the image replaces it in one undo step; files dropped together keep their order. When it rejects or resolves to an unsafe URL, the placeholder is removed and `onUploadError(error, file)` is called. If the text around a placeholder is deleted meanwhile, the image is not inserted. With `figure: true` an uploaded file becomes a block image figure (as `insertImageFigure` inserts), so it can be captioned and resized. Without `upload`, files are left to the browser and `uploadImage` returns `false`; it also needs a mounted view.
- **Options**: `inline` (`true`; `false` makes images blocks), `allowBase64` (`false`), `upload` (`null`), `allowedMimeTypes`, `onUploadError`, `wordImages` (`true`, see [Word images](#word-images)), `maxWordImageBytes` (5 MB), `HTMLAttributes`. Use `StarterKit.configure({ image: false })` with `Image.configure(…)` to register it separately.
- **Sizes** (`dimensions: true`, off by default): keeps `<img>` `width` / `height`, CSS `aspect-ratio` and a resized CSS `width` / `height` (written with the `image_resized` class). Values are validated when read and written.
- **Block images** (`figure: true`, off by default): `<figure class="image">` becomes an `image_figure` node holding the image (`image_figure_image`) and an optional editable caption (`image_caption`, `<figcaption>`), with the figure's resized `width` and a placement (`imageStyle`: `side`, `alignLeft`, `alignRight`, `alignCenter`, `blockLeft`, `blockRight`, written as `image-style-*` classes). Commands: `insertImageFigure(attrs)`, `toggleImageCaption()`, `setImageFigureAttribute("width" | "imageStyle", value)`; a selected figure (or its selected image) stays selected.
- **Image toolbar commands**: `setImageStyle(placement)` (`"inline"`, an `ImageStyle`, or `null` for a centered block; it converts between inline images and figures and keeps the image selected) and `setImageAttributes({ alt?, title? })`. `getImagePlacement(state)` and `getSelectedImage(state)` read the selected image. `createImageToolbarItems()` and `ImageResize` in `@lexion-rte/ui` use them.
- The default `@lexion-rte/web` stylesheet keeps images within the editor width, outlines a selected image and animates the upload placeholder (`--lexion-image-uploading-color`).

## Tables

`Table`, `TableRow`, `TableHeader` and `TableCell` (not in `StarterKit`) add tables, built on [`prosemirror-tables`](https://github.com/ProseMirror/prosemirror-tables):

```ts
import { StarterKit, Table, TableCell, TableHeader, TableRow } from "@lexion-rte/starter-kit";

new LexionEditor({ extensions: [StarterKit, Table, TableRow, TableHeader, TableCell] });
editor.commands.insertTable({ rows: 3, cols: 3, withHeaderRow: true });
```

- **Commands**: `insertTable({ rows, cols, withHeaderRow })` (defaults `3`, `3`, `true`; puts the cursor in the first cell; `false` inside a table), `deleteTable`, `addRowBefore` / `addRowAfter` / `deleteRow`, `addColumnBefore` / `addColumnAfter` / `deleteColumn`, `mergeCells`, `splitCell`, `mergeOrSplit`, `toggleHeaderRow` / `toggleHeaderColumn` / `toggleHeaderCell`, `setCellAttribute(name, value)`, `goToNextCell` / `goToPreviousCell`, `fixTables`. All return `false` (and `editor.can()` says so) when the selection does not allow them, so toolbar buttons disable themselves.
- **Keys**: `Tab` / `Shift-Tab` move between cells; `Tab` in the last cell adds a row. `Backspace` / `Delete` with every cell selected deletes the table (with some cells selected it clears them). Outside tables these keys keep their other meanings (e.g. task item indent).
- **Selection**: dragging across cells makes a `CellSelection` (exported), shown with the `selectedCell` class. Copy/paste of cells works between tables.
- **Column resizing**: on by default; dragging a column border stores widths in the cells' `colwidth`. Options on `Table`: `resizable` (`true`), `handleWidth` (`5`), `cellMinWidth` (`25`), `lastColumnResizable` (`true`), `allowTableNodeSelection` (`false`), `HTMLAttributes`. With `resizable`, tables render inside `<div class="tableWrapper">` with a `<colgroup>`.
- **JSON / HTML**: nodes `table`, `table_row`, `table_header`, `table_cell`; cells hold blocks and have `colspan`, `rowspan`, `colwidth` (HTML `colspan`, `rowspan`, `data-colwidth`). `createTable(schema, options)` and `tableNodeSpecs` build them directly.
- **Styles and HTML options** (all off by default; without them the schema and output are unchanged). Set them once with `TableKit`, which adds all four nodes, or the same values on `Table`, `TableHeader` and `TableCell`:

  ```ts
  import { StarterKit, TableKit } from "@lexion-rte/starter-kit";

  new LexionEditor({
    extensions: [
      StarterKit,
      TableKit.configure({
        styles: true,
        scope: true,
        headerRowsInThead: true,
        bareCellParagraphs: true,
        columnWidths: true,
        figure: true,
        table: { resizable: false }
      })
    ]
  });
  editor.commands.setCellAttribute("backgroundColor", "#f2f2f2");
  ```

  - `styles`: tables get `backgroundColor`, `borderColor`, `borderStyle`, `borderWidth`, `width`, `height`; cells also `padding`, `textAlign`, `verticalAlign`. A border part or padding is one value, or a value per side (`{ top: "1px", bottom: "3px" }`). They are read from the `style` attribute text (no CSSOM, so servers read the same values) and written as inline styles: `border: 1px solid red` when all sides match, per side or per part otherwise. Every value passes `isSafeCssValue` and a rule for its property, when read and again when written, so values set by commands or loaded from JSON cannot inject CSS. `readTableStyles` / `writeTableStyles` do the conversion on their own.
  - `scope`: keeps `scope="row|col|rowgroup|colgroup"` on cells.
  - `headerRowsInThead`: leading rows made only of header cells are written in `<thead>`.
  - `bareCellParagraphs`: a cell holding one paragraph without attributes is written as `<td>text</td>` instead of `<td><p>text</p></td>`. Both are read.
  - `columnWidths`: `<colgroup>` widths (`<col style="width: 30%">`, px or %, `span` repeated) are kept as the table's `columnWidths` and written back with the `ck-table-resized` class (`resizedTableClass`), which common content stylesheets use for fixed column widths. The editing view applies them to columns that column resizing has not given a width.
  - `figure` (`TableKit` only, or add `TableFigure` and `TableCaption`): `<figure class="table">` becomes a `table_figure` node holding the table and an optional editable `table_caption` (`<figcaption>`), with `width`, `height` and `alignment` (`left` / `right` wrap text, `center`, `blockLeft` / `blockRight` do not; written as `table-style-align-*` / `table-style-block-align-*` classes, and read from legacy `float` too). Tables without a figure in the HTML stay without one. With figures in the schema, `insertTable` inserts tables in a figure and `deleteTable` (also `Backspace` with every cell selected) removes the figure and caption. Commands: `toggleTableCaption()` (wraps the table in a figure if needed, puts the cursor in the new caption) and `setTableFigureAttribute(name, value)` (`width`, `height`, `alignment`; `null` clears; works with the cursor in the table or caption, or the table or figure selected). A `<caption>` inside `<table>` is not read as a caption yet.
  - `setTableAttributes(attrs)` and `setCellAttributes(attrs)` (with `styles`) set several style attributes of the table at the selection, or of every selected cell, in one undo step (`null` removes one). They refuse unknown names and values the style writer would not write. `@lexion-rte/ui`'s table and cell properties panels use them.
  - The options must match in every editor and server that reads the same documents: style attributes in JSON are rejected by a schema without `styles`.
  - The HTML options are output hints (`lexionHTML` in the node specs) followed by `toHTML`, `renderHTML` and `generateHTML` from `@lexion-rte/tools`. With `styles` and `resizable`, the editing view shows table styles except `width` (column resizing sets it).
- The default `@lexion-rte/web` stylesheet draws borders, header cells, the selected-cell overlay and the resize handle (`--lexion-table-border-color`, `--lexion-table-header-background`, `--lexion-table-selected-cell-background`, `--lexion-table-resize-handle-color`). `@lexion-rte/ui` has a "Table" toolbar dropdown: `createTableToolbarItems()`.

## Task Lists

`TaskList` and `TaskItem` (not in `StarterKit`) add checklists:

```ts
import { StarterKit, TaskItem, TaskList } from "@lexion-rte/starter-kit";

new LexionEditor({ extensions: [StarterKit, TaskList, TaskItem] });
editor.commands.toggleTaskList();
editor.commands.toggleTaskChecked();
```

- Typing `[ ] `, `[] ` or `[x] ` at the start of a line starts a task list (checked for `x`). `Shift-Mod-9` wraps the selection.
- In a task: `Enter` adds an unchecked task, `Tab` / `Shift-Tab` indent and outdent.
- Checkboxes are real `<input type="checkbox">` elements in every adapter (a plain-DOM node view). In read-only views they cannot be toggled unless `TaskItem.configure({ onReadOnlyChecked: (node, checked) => true })` accepts it.
- HTML: `<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><label><input type="checkbox" checked disabled aria-label="Task: …"></label><div>…</div></li></ul>`, parsed back from the same markup. The default `@lexion-rte/web` stylesheet lays items out with the checkbox beside the text.
- Each checkbox is labelled for screen readers with its task (`aria-label="Task: Buy milk"`, also in HTML output). Change it with `TaskItem.configure({ checkboxLabel: (node) => … })`; the default is the exported `taskCheckboxLabel`.
- Options: `TaskItem.configure({ nested: false })` keeps items flat; `TaskList.configure({ itemTypeName })` for a renamed item node.

## Mentions and Slash Commands

`Mention` and `SlashCommands` are built on `createSuggestionPlugin`: while a trigger and query are typed (`@ad`, `/head`), they fetch items and hand them to a renderer. They are not part of `StarterKit`. `@lexion-rte/ui` has a ready-made popup (`createSuggestionMenu`); any framework component can be a renderer instead.

```ts
import { Mention, SlashCommands, StarterKit } from "@lexion-rte/starter-kit";
import { createSuggestionMenu } from "@lexion-rte/ui";

new LexionEditor({
  extensions: [
    StarterKit,
    Mention.configure({
      items: async ({ query }) => searchUsers(query), // [{ id, label }]
      render: createSuggestionMenu({ itemLabel: (user) => user.label })
    }),
    SlashCommands.configure({
      render: createSuggestionMenu({ itemLabel: (item) => item.title, itemDescription: (item) => item.description })
    })
  ]
});
```

- **`Mention`**: inline atom node `{ id, label }`, rendered as `<span class="mention" data-mention data-id data-label>@label</span>` (parsed back from that HTML). Options: `char` (`"@"`), `items`, `render`, `HTMLAttributes`, `suggestion` (behavior below). Picking inserts the node and a space.
- **`SlashCommands`**: options `char` (`"/"`), `items` (default `defaultSlashCommandItems`: Text, Heading 1–3, Bullet list, Numbered list, Quote, Code block, Divider), `filter` (default: title contains the query or a keyword starts with it), `render`, `suggestion`. Each item is `{ title, description?, keywords?, icon?, command({ editor, range }) }`; the defaults replace the `/query` in the same undo step (`editor.chain().focus().deleteRange(range)…`).
- **Behavior** (`suggestion` option, or `createSuggestionPlugin` directly): `allowSpaces` (`false`), `allowedPrefixes` (`[" "]`, so `name@example.com` does not trigger; `null` allows any), `startOfLine` (`false`), `decorationClass` (`"suggestion"`), `allow({ editor, state, range })`.
- **Renderer** (`SuggestionRenderer`): `onStart` / `onUpdate` / `onExit` receive `{ editor, range, query, text, items, command(item), decorationNode, clientRect() }`; `onKeyDown({ view, event, range })` returns `true` to consume a key. Escape is handled by the plugin: it closes the suggestion until the trigger moves. Async `items` are supported; results of outdated queries are dropped.

## Emoji

`Emoji` (not in `StarterKit`) offers emoji while `:name` is typed (`:thu` → 👍), on the same suggestion plugin. Picking one inserts the character itself, not a node, so the document and its HTML hold plain text. A complete `:shortcode:` is replaced as it is typed.

```ts
import { Emoji, StarterKit } from "@lexion-rte/starter-kit";
import { createEmojiMenu } from "@lexion-rte/ui";

new LexionEditor({
  extensions: [
    StarterKit,
    Emoji.configure({
      // Loaded on first use, in a chunk of its own.
      emojis: () => import("@lexion-rte/starter-kit/emoji").then((module) => module.emojis),
      render: createEmojiMenu()
    })
  ]
});
```

- `@lexion-rte/starter-kit/emoji` exports `emojis`: nearly 400 common emoji, each `{ emoji, name, shortcodes, tags }`. Use your own list in the same shape to offer others, or a smaller set.
- `emojis` is the list, or a function that loads it. It is called once, when the first `:` query is typed; `editor.storage.emoji` has the loaded list (`emojis`, `null` before) and `load()`. A `:shortcode:` typed before the list has loaded stays as text.
- Suggestions need `minQueryLength` (2) characters after the trigger and a space or the start of a line before it, so `10:30` and `Note:` do not trigger. `searchEmojis(list, query, limit?)` ranks shortcodes that start with the query first, then shortcodes and names that contain it, then search words.
- **Options**: `char` (`":"`), `emojis` (`[]`), `minQueryLength` (`2`), `limit` (`8`), `shortcodes` (`true`: replace typed `:shortcode:`), `render`, `suggestion` (as for `Mention`).

## Mathematics

`Mathematics` (from `@lexion-rte/starter-kit/mathematics`, not in `StarterKit`) adds inline and block formulas stored as LaTeX. Lexion does not render LaTeX itself and depends on no math library: pass a `render` function, for example with KaTeX.

```ts
import katex from "katex";
import "katex/dist/katex.min.css";
import { Mathematics } from "@lexion-rte/starter-kit/mathematics";

new LexionEditor({
  extensions: [
    StarterKit,
    Mathematics.configure({
      render: (latex, element, { displayMode }) =>
        katex.render(latex, element, { displayMode, throwOnError: true })
    })
  ]
});

editor.commands.insertInlineMath("e^{i\\pi} + 1 = 0");
editor.commands.insertBlockMath("\\sum_{k=1}^n k = \\frac{n(n+1)}{2}");
```

- **Nodes**: `inline_math` (`<span data-type="inline-math" data-latex="…">…</span>`) and `block_math` (`<div data-type="block-math" data-latex="…">…</div>`), atoms with a `latex` attribute. The LaTeX is also the element text, so the HTML reads as source without a renderer, and it is the node's text in plain-text output.
- **Rendering**: `render(latex, element, { displayMode })` draws into `element`. When it throws, the source is shown with the class `lexion-math--error` and the message as `title`. Without `render`, the source is shown. An empty formula shows `emptyLabel` (`"Empty formula"`).
- **Editing**: double-click a formula, or press Enter while it is selected, to edit its LaTeX in a field above the preview, which follows as you type. Enter saves (Mod-Enter in a block formula, where Enter is a new line), and so does leaving the field. Escape cancels. A read-only editor does not open the field.
- **Commands**: `insertInlineMath(latex)`, `insertBlockMath(latex)`, `updateMath(latex)` (the selected formula, e.g. from your own dialog).
- **Typing**: `$x^2$` becomes inline math (`$5 and $6` does not: the text inside must not start or end with a space), and `$$` plus a space in an empty paragraph makes a block formula (`inputRules: false` turns both off).
- **Options**: `render` (`null`), `emptyLabel`, `inputRules` (`true`). `InlineMath` and `BlockMath` can also be registered on their own, with `render`, `emptyLabel` and `HTMLAttributes`.
- The renderer receives LaTeX from documents and paste. Keep the renderer's own safety settings on (KaTeX's `trust` stays `false` by default).
- The `@lexion-rte/web` stylesheet styles the formulas, the field and errors (`--lexion-math-error-color`).

## Comments

`CommentMark` (not in `StarterKit`) anchors comments to text with a `comment` mark that holds an `id`. Lexion stores only the ids. The comments themselves (text, authors, replies, resolved state) live in your app, keyed by the same ids.

```ts
new LexionEditor({
  extensions: [
    StarterKit,
    CommentMark.configure({ onSelectionComments: (ids) => sidebar.highlight(ids) })
  ]
});

const id = crypto.randomUUID();
editor.commands.setComment(id); // the selected text
editor.commands.setActiveComment(id); // highlight it, e.g. while its card is focused
editor.commands.unsetComment(id); // remove every range of it

findComments(editor.doc); // Map { id => [{ from, to }, …] }
getCommentIdsAt(editor.state); // ids at the cursor
```

- **HTML**: `<span class="lexion-comment" data-comment-id="…">`. Comments may overlap, and text typed at the edge of a comment is not part of it.
- **Paste**: comment marks are removed from pasted and dropped content, so a copied range does not point a second place at the same comment. This includes text moved by drag and drop. `keepOnPaste: true` keeps them.
- **Options**: `activeClass` (`"lexion-comment--active"`), `keepOnPaste` (`false`), `onSelectionComments(ids, editor)` (called when the ids at the cursor change), `HTMLAttributes`. `setActiveComment` is not an undo step.
- The `@lexion-rte/web` stylesheet highlights comments (`--lexion-comment-color`, `--lexion-comment-border-color`, `--lexion-comment-active-color`).

## Ruby

`Ruby` (not in `StarterKit`) keeps ruby annotations, the small text over East Asian characters that gives their reading: `<ruby>漢<rt>かん</rt>字<rt>じ</rt></ruby>`.

```ts
new LexionEditor({ extensions: [StarterKit, Ruby] });

editor.commands.setRuby("とうきょう"); // annotate the selected text
editor.commands.unsetRuby(); // the selected ruby back to plain text
```

- **Node**: an inline atom with `pairs`, a list of `{ base, text }`, so per-character annotations survive a round trip. The base text keeps the marks around it (`<strong><ruby>…</ruby></strong>`). In plain-text output a ruby is its base text.
- **Parsing**: each run of base text with the `<rt>` after it becomes a pair. `<rp>` fallbacks are ignored, a base without `<rt>` gets an empty annotation, and a ruby without base text is dropped. Pairs from JSON are validated (`rubyPairsOf(value)`) and written as text.
- **Commands**: `setRuby(text)` turns the selected plain text (within one block) into a ruby with one pair, or replaces the annotation of a selected ruby. `unsetRuby()` replaces a selected ruby with its base text and selects it.
- **Options**: `parentheses` (`false`: `true` writes `<rp>(</rp>…<rp>)</rp>` around annotations for readers that do not show ruby), `HTMLAttributes`.

## Video and Audio

`Video` and `Audio` (from `@lexion-rte/starter-kit/media`, not in `StarterKit`) embed players as block nodes.

```ts
import { Audio, Video } from "@lexion-rte/starter-kit/media";

new LexionEditor({ extensions: [StarterKit, Video, Audio] });

editor.commands.setVideo({ src: "https://youtu.be/dQw4w9WgXcQ", title: "Demo" });
editor.commands.setAudio({ src: "/episodes/1.mp3" });
```

- **Allowlist**: `Video` embeds only videos of its `providers` (default `defaultVideoProviders`: YouTube and Vimeo). Every `src`, from a command, parsed HTML or JSON, goes through `getVideoEmbedUrl(src, { providers, privacy })`, which checks the host and video id and returns the provider's embed URL. Iframes from other hosts are dropped when HTML is parsed.
- **URLs**: YouTube `watch?v=`, `youtu.be/`, `/embed/`, `/shorts/` and `/live/` URLs (with `t` or `start` as the start time), and Vimeo `vimeo.com/<id>` (also unlisted `/<id>/<hash>`) and `player.vimeo.com/video/<id>`.
- **Privacy** (`privacy: true`, the default): YouTube embeds use `www.youtube-nocookie.com`, and Vimeo embeds add `dnt=1`. Iframes are written with `referrerpolicy="strict-origin-when-cross-origin"` and `loading="lazy"`.
- **HTML**: `<div data-type="video" class="lexion-video"><iframe src="…" title="…" allowfullscreen …></iframe></div>`. A bare `<iframe>` from an allowed host is read too.
- **Other hosts**: pass your own `VideoProvider`s (`{ name, embedUrl(url, { privacy }) }`, returning the embed URL or `null`). `youtubeProvider` and `vimeoProvider` are exported to combine with them.
- **Paste**: `embedPastedLinks: true` turns a pasted video link (the whole paste, as plain text) into an embed.
- **`Audio`**: `<audio controls preload="metadata" src="…">` with an optional `title`. `src` must be a relative or `http(s):` URL; an `<audio>` without `src` reads its first `<source>`.
- In the editor, the first click selects a video and the next ones reach the player. The `@lexion-rte/web` stylesheet sizes videos to the editor width (16:9).

## Exports

- `StarterKit` / `starterKitExtension`, and every part listed above
- `Placeholder`, `TextStyle`, `Color`, `BackgroundColor`, `FontFamily`, `FontSize`, `TextTransform`, `Highlight`, `TextAlign`, `Subscript`, `Superscript`, `namedFontSizes`, `markerHighlightClasses`, `isSafeCssValue(value)`
- `BlockStyles`, `blockIndentOf(value)`, `lineHeightOf(value)`, `nextBlockIndent(current, step, direction)`
- `ListStyles`, `bulletListStyleTypes`, `orderedListStyleTypes`
- `HtmlSupport`, `defaultHtmlStyleAllowlist`, `htmlSpanStylesHandledElsewhere`
- From `@lexion-rte/starter-kit/special-characters`: `SpecialCharacters`, `specialCharacterCategories`, `searchSpecialCharacters(categories, query)`, `isInsertableCharacter(text)`
- `TaskList`, `TaskItem`, `taskCheckboxLabel`
- From `@lexion-rte/starter-kit/media`: `Video`, `Audio`, `getVideoEmbedUrl(src, options?)`, `defaultVideoProviders`, `youtubeProvider`, `vimeoProvider`, `VideoProvider`, `VideoOptions`, `AudioOptions`
- From `@lexion-rte/starter-kit/mathematics`: `Mathematics`, `InlineMath`, `BlockMath`, `lexionMathClassNames`, `MathRenderer`, `MathNodeOptions`, `MathematicsOptions`
- `CommentMark`, `findComments(doc, markName?)`, `getCommentIdsAt(state, pos?, markName?)`, `CommentOptions`, `CommentRange`
- `Ruby`, `rubyPairsOf(value)`, `RubyOptions`, `RubyPair`
- `Emoji`, `searchEmojis(list, query, limit?)`, `EmojiItem`, `EmojiOptions`, `EmojiSource`, `EmojiStorage`; from `@lexion-rte/starter-kit/emoji`: `emojis`
- `Mention`, `SlashCommands`, `defaultSlashCommandItems`, `filterSlashCommandItems`, `createSuggestionPlugin(options)`, `findSuggestionMatch`
- `starterKitNodeSpecs`, `starterKitMarkSpecs`
- `starterKitSchema`
- `createStarterKitSchema()`
- `createStarterKitCommands()`
- `starterKitCommandNames`
- `CharacterCount`, `Typography`, `Focus`
- `FindReplace`, `getFindState(state)`, `findMatches(doc, query, options?)`
- `BlurredSelection`
- `FileHandler`, `isAllowedMimeType(file, allowed)`, `FileHandlerOptions`
- `InvisibleCharacters`, `areInvisibleCharactersVisible(state)`, `invisibleCharacterClassNames`, `InvisibleCharactersOptions`
- `Details`, `DetailsSummary`, `DetailsContent`, `DetailsOptions`
- `TableOfContents`, `getTableOfContents(doc, options?, cursor?)`, `TableOfContentsHeading`, `TableOfContentsOptions`, `TableOfContentsStorage`
- `UniqueId`, `findNodeById(doc, id, attributeName?)`, `assignUniqueIds(state, options, changedRanges?)`, `defaultGenerateId()`
- `PasteCleanup`, `cleanPastedHTML(html, document, options?)`, `defaultPasteCleanupOptions`, `PasteSanitizeContext`
- `detectPasteSource(html)`, `readClassStyles(html)`, `cleanSpreadsheetHTML(root, classStyles)`, `PasteSource`
- `htmlKitPasteStyles`
- `replaceWordImages(html, rtf, options?)`, `hasLocalImages(html)`, `WordImagesOptions`
- `CodeBlockHighlight`, `createLowlightHighlighter(lowlight, options?)`, `codeBlockNodeSpec`, `createCodeBlockNodeSpec({ languageClassPrefix })`, `normalizeCodeLanguage(value)`
- `Table`, `TableRow`, `TableHeader`, `TableCell`, `TableKit`, `TableFigure`, `TableCaption`, `CellSelection`, `createTable(schema, options?)`, `tableNodeSpecs`, `createTableNodeSpecs(options?)`, `readTableStyles(style, cell)`, `writeTableStyles(attrs)`, `resizedTableClass`
- `isSafeImageSrc(src, { allowBase64 }?)`, `imageNodeSpec`, `createImageNodeSpec({ inline, allowBase64 })`
- `ImageFigure`, `ImageFigureImage`, `ImageCaption`, `getImagePlacement(state)`, `getSelectedImage(state)`, `imageDimensionsOf(attrs)`, `readImageDimensions(img)`, `imageDimensionAttributes(attrs)`
- `isSafeLinkHref(href, allowedProtocols?)`, `defaultAllowedLinkProtocols`, `linkMarkSpec`, `createLinkMarkSpec(protocols?)`
- `matchUrl(text)` (the URL at the start of `text`, or `null`), `urlToHref(url, defaultProtocol?)` (adds the protocol to `www.` URLs), `urlPattern`: the URL detection used by autolink and paste
- `markdownMarkPatterns`: the Markdown mark syntax patterns by mark name (`strong`, `em`, `code`, `strike`), used by the input and paste rules
- `isMarkActive(state, markType, attrs?)`, `isBlockActive(state, nodeType, attrs?)`, `findMarkRange($pos, markType)`: re-exported from `@lexion-rte/core` for compatibility. Prefer `editor.isActive(name, attrs?)`.

## Command Notes

- `toggleHeading(level)` and `toggleCodeBlock()` really toggle: when every selected textblock already has that type (and level), they turn back into paragraphs; otherwise they all get it.
- `setLink({ href, title? })` links the selection; with an empty selection inside a link it changes the whole link, and with a cursor outside a link it returns `false`.
- `insertLink({ href, title?, text? })` replaces the selection with linked text (default: the `href`), keeping the formatting at the cursor; typing after it does not extend the link.
- `unsetLink()` with the cursor inside a link removes the whole link. It returns `false` when there is no link to remove.
- All commands work with `editor.can()` and are typed (`LexionCommands`), so `editor.execute("toggleHeading", "2")` is a type error.

## Link Safety

The link mark only accepts `http:`, `https:`, `mailto:` and `tel:` URLs, relative URLs and `#fragment` links. The check ignores case, whitespace and control characters, so `" JaVaScRiPt:alert(1)"` is rejected.

- `setLink({ href })` returns `false` for an unsafe `href`.
- Parsed and pasted HTML drops unsafe links but keeps their text.
- Rendering never writes an unsafe `href`, even for documents loaded through `setJSON()`.

```ts
import { isSafeLinkHref } from "@lexion-rte/starter-kit";

isSafeLinkHref("javascript:alert(1)"); // false
isSafeLinkHref("/docs"); // true
isSafeLinkHref("ftp://files.example.com", ["https:", "ftp:"]); // true
```

## Link Behavior

| `link` option | Default | Behavior |
| --- | --- | --- |
| `autolink` | `true` | Typing a space after `https://…`, `http://…` or `www.…` links the URL. Trailing punctuation (`.`, `,`, `)`, …) stays out of the link. |
| `linkOnPaste` | `true` | Pasting a URL over selected text links the text instead of replacing it; URLs inside pasted text become links. |
| `openOnClick` | `"whenNotEditable"` | Clicking a link opens it in a new tab (`noopener,noreferrer`): `true` always, `false` never, `"whenNotEditable"` only in read-only views. |
| `defaultProtocol` | `"https"` | Protocol added to `www.` URLs. |
| `protocols` | `http:`, `https:`, `mailto:`, `tel:` | Allowlist used everywhere (parsing, rendering, `setLink`, autolink, paste). |

```ts
StarterKit.configure({ link: { openOnClick: false, protocols: ["https:"] } });
```

None of these apply inside code blocks or code marks.

## Trailing Paragraph

An empty paragraph is kept at the end of the document. It is added right after construction, `setJSON()` and extension changes, and after edits. It is never an undo step, so the first `Mod-z` undoes the user's last change.

## Default Plugins

`StarterKit` does not build ProseMirror plugins by hand: each part declares its key bindings, input rules and plugins through the extension hooks, and core turns them into plugins. The bundle enables, in order: history (`History`), list keys (`ListKeymap`), the starter-kit nodes and marks with their shortcuts and input rules, the base keymap (`BaseKeymap`, which also undoes the last input rule on `Backspace`), `Gapcursor`, `Dropcursor`, `TrailingNode` and `PasteCleanup`. Disable any of them with `StarterKit.configure({ <name>: false })`.

## Keyboard Shortcuts

`Mod` is Cmd on macOS and Ctrl elsewhere.

| Shortcut | Action |
| --- | --- |
| `Mod-z` | Undo |
| `Shift-Mod-z`, `Mod-y` (not macOS) | Redo |
| `Mod-b` / `Mod-i` / `Mod-u` | Bold / italic / underline |
| `Mod-e` | Inline code |
| `Shift-Mod-s` | Strikethrough |
| `Mod-Alt-0` | Paragraph |
| `Mod-Alt-1` … `Mod-Alt-6` | Heading level 1–6 |
| `Mod-Alt-c` | Code block |
| `Shift-Mod-b` | Blockquote |
| `Shift-Mod-8` / `Shift-Mod-7` | Bullet / ordered list |
| `Shift-Enter`, `Mod-Enter` | Hard break |
| `Enter` / `Tab` / `Shift-Tab` in lists | Split / indent / outdent list item |

## Markdown Input Rules

Typed at the start of an empty or plain paragraph:

| Type | Result |
| --- | --- |
| `#` … `######` then space | Heading level 1–6 |
| `>` then space | Blockquote |
| `-`, `+` or `*` then space | Bullet list |
| `1.` then space | Ordered list (starting at that number) |
| ```` ``` ```` | Code block |
| `---`, `___` or `***` on an empty line | Horizontal rule |

Typed anywhere in text, at the start of a word (`markdownMarkPatterns`):

| Type | Result |
| --- | --- |
| `**text**` or `__text__` | **Bold** |
| `*text*` or `_text_` | *Italic* |
| `` `text` `` | `Code` |
| `~~text~~` | ~~Strike~~ |

The delimiters are removed and the mark does not continue into the next typed text. Rules only fire at a word start (`snake_case_name` and `a**b**` stay text) and never in code. `Backspace` right after a rule restores what was typed. Pasted text with the same syntax is converted too.

## Command Names

`starterKitCommandNames` includes:

- `setParagraph`
- `toggleHeading`
- `toggleBold`
- `toggleItalic`
- `toggleCode`
- `toggleStrike`
- `toggleUnderline`
- `toggleBlockquote`
- `toggleCodeBlock`
- `wrapBulletList`
- `wrapOrderedList`
- `liftListItem`
- `sinkListItem`
- `setLink`
- `unsetLink`
- `insertHorizontalRule`
- `insertHardBreak`
- `undo`
- `redo`

## Command Reference

| Command | Args | Description | Notes |
| --- | --- | --- | --- |
| `setParagraph` | none | Sets the current block to a paragraph. | Useful after headings, blockquotes, or code blocks. |
| `toggleHeading` | `level: 1..6` | Sets the current block to the requested heading level. | Use toolbar buttons such as `H1`, `H2`, or `H3` to pass the level. |
| `toggleBold` | none | Toggles bold formatting on the current selection. | Requires a text selection for visible effect. |
| `toggleItalic` | none | Toggles italic formatting on the current selection. | Requires a text selection for visible effect. |
| `toggleCode` | none | Toggles inline code formatting on the current selection. | Best used on short inline text spans. |
| `toggleStrike` | none | Toggles strikethrough formatting on the current selection. | Requires a text selection for visible effect. |
| `toggleUnderline` | none | Toggles underline formatting on the current selection. | Requires a text selection for visible effect. |
| `toggleBlockquote` | none | Wraps the current block in a blockquote, or lifts it back out. | Use when the cursor is inside a text block. |
| `toggleCodeBlock` | `{ language? }` (optional) | Converts the current block to a code block (with that language, or `defaultLanguage`), or back to paragraph. | Good for fenced-code style editing flows. |
| `wrapBulletList` | none | Wraps the current selection in a bullet list. | Creates list structure from the active block. |
| `wrapOrderedList` | none | Wraps the current selection in an ordered list. | Creates numbered list structure from the active block. |
| `liftListItem` | none | Moves the current list item one level out. | Most useful when the cursor is already inside a list item. |
| `sinkListItem` | none | Moves the current list item one level deeper. | Most useful when the cursor is already inside a list item. |
| `setLink` | `{ href: string; title?: string \| null }` | Links the selection, or with an empty selection changes the whole link around the cursor. | Returns `false` for an unsafe `href` or a cursor outside a link. |
| `insertLink` | `{ href: string; title?: string \| null; text?: string }` | Replaces the selection with linked text (default: the `href`). | Returns `false` for an unsafe `href`. |
| `unsetLink` | none | Removes the link mark from the current selection range. | Works on the selected text range. |
| `insertHorizontalRule` | none | Inserts a horizontal rule at the current selection. | Useful for section breaks. |
| `insertHardBreak` | none | Inserts a hard line break. | Useful inside paragraphs or list items. |
| `undo` | none | Reverts the last history step. | Powered by the history plugin. |
| `redo` | none | Reapplies the last undone history step. | Powered by the history plugin. |

## Basic Example

```ts
import { LexionEditor } from "@lexion-rte/core";
import { starterKitExtension, starterKitCommandNames } from "@lexion-rte/starter-kit";

const editor = new LexionEditor({ extensions: [starterKitExtension] });

editor.execute(starterKitCommandNames.toggleHeading, 2);
editor.execute(starterKitCommandNames.toggleBold);
editor.execute(starterKitCommandNames.toggleStrike);
editor.execute(starterKitCommandNames.toggleCodeBlock);
editor.execute(starterKitCommandNames.setLink, {
  href: "https://example.com",
  title: "Example"
});
```

## Creating an Editor With Initial Content

```ts
import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import { starterKitExtension } from "@lexion-rte/starter-kit";

const initialDocument: JSONDocument = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [{ type: "text", text: "Hello from Lexion" }]
    }
  ]
};

const editor = new LexionEditor({
  doc: initialDocument,
  extensions: [starterKitExtension]
});
```

## Using the Command API

`toggleHeading` expects a heading level number from `1` to `6`:

```ts
editor.execute(starterKitCommandNames.toggleHeading, 2);
```

`setLink` links the selection (or, with the cursor in a link, changes that link):

```ts
editor.execute(starterKitCommandNames.setLink, {
  href: "https://lexion.dev",
  title: "Lexion"
});
```

Inline formatting commands can be combined on the current selection:

```ts
editor.execute(starterKitCommandNames.toggleUnderline);
editor.execute(starterKitCommandNames.toggleStrike);
```

List commands operate on the current selection:

```ts
editor.execute(starterKitCommandNames.wrapBulletList);
editor.execute(starterKitCommandNames.sinkListItem);
editor.execute(starterKitCommandNames.liftListItem);
```

`sinkListItem` nests the current list item under its previous sibling, so it only succeeds when the cursor is in a non-first list item.

Inside lists, the starter-kit also wires keyboard behavior by default:

- `Enter` splits the current list item
- `Tab` indents into a nested list item
- `Shift-Tab` outdents the current list item

You can also insert structural content:

```ts
editor.execute(starterKitCommandNames.insertHorizontalRule);
editor.execute(starterKitCommandNames.insertHardBreak);
```

## Schema and Command Factories

Use the factories if you want direct access to the schema or command map of the default starter kit without creating an editor:

```ts
import { createStarterKitCommands, createStarterKitSchema } from "@lexion-rte/starter-kit";

const schema = createStarterKitSchema();
const commands = createStarterKitCommands();
```

In most app code, `StarterKit` is the simplest option. Passing `schema: starterKitSchema` together with `StarterKit` still works: specs that are already in the schema are not added twice.

## Special Characters

`SpecialCharacters` has its own entry, so editors without a picker do not load its tables:

```ts
import { SpecialCharacters } from "@lexion-rte/starter-kit/special-characters";

const editor = new LexionEditor({
  extensions: [StarterKit, SpecialCharacters.configure({ categories: ["medical", "mathematical"] })]
});

editor.storage.specialCharacters.search("plus minus"); // [{ character: "±", title: "Plus-minus sign" }]
editor.commands.insertSpecialCharacter("±");
```

Built-in categories: `medical`, `text`, `mathematical`, `currency`, `arrows`, `latin`. Add your own with `extraCategories`.

## Migration

If you previously used `@lexion-rte/extensions`, migrate community starter-kit imports like this:

```ts
import { starterKitExtension, starterKitCommandNames } from "@lexion-rte/starter-kit";
```

AI and collaboration are no longer shipped in this package.

## Related Docs

- root package and architecture overview: [README](../../README.md)
- extension API reference: [docs/EXTENSIONS_REFERENCE.md](../../docs/EXTENSIONS_REFERENCE.md)
- package surface reference: [docs/PACKAGE_APIS.md](../../docs/PACKAGE_APIS.md)
