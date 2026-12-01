# Extensions Reference

This document is the canonical API reference for the Lexion extension packages.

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
| `ImageOptions`, `ImageAttributes` | `type` | `Image` options (`inline`, `allowBase64`, `upload`, `allowedMimeTypes`, `onUploadError`, `HTMLAttributes`) and `setImage` attributes. |
| `cleanPastedHTML`, `defaultPasteCleanupOptions`, `PasteCleanupOptions` | `function` / `const` / `type` | Word / Google Docs paste cleanup used by `PasteCleanup`. |
| `CharacterCount`, `Typography`, `Focus` | `LexionExtensionDefinition` | Character/word counts with an optional limit and status bar item (`editor.storage.characterCount`); typographic input rules; a class on the nodes holding the selection. Not in `StarterKit`. |
| `CharacterCountOptions`, `CharacterCountStorage`, `CharacterCountMode`, `TypographyOptions`, `FocusOptions` | `type` | Options and storage of those extensions. |
| `CodeBlockHighlight` | `LexionExtensionDefinition` | Syntax highlighting of code blocks through decorations, with any `CodeHighlighter` (`(code, language) => CodeToken[] \| null`). Not in `StarterKit`. |
| `createLowlightHighlighter`, `codeBlockNodeSpec`, `createCodeBlockNodeSpec`, `normalizeCodeLanguage` | `function` / `const` | lowlight adapter (`autoDetect` option); code block spec with `language`; language-name check. |
| `CodeBlockOptions`, `CodeBlockHighlightOptions`, `CodeHighlighter`, `CodeToken`, `LowlightLike` | `type` | `CodeBlock` options (`languageClassPrefix`, `defaultLanguage`, `enableTabIndentation`, `tabSize`, `exitOnTripleEnter`, `exitOnArrowDown`, `HTMLAttributes`) and highlighting types. |
| `Table`, `TableRow`, `TableHeader`, `TableCell` | `LexionExtensionDefinition` | Table nodes (`table`, `table_row`, `table_header`, `table_cell`) on `prosemirror-tables`, with column resizing and cell selection. Not in `StarterKit`. |
| `createTable`, `tableNodeSpecs`, `CellSelection` | `function` / `const` / `class` | Build a table node; the table node specs; the cell selection class. |
| `TableOptions`, `InsertTableOptions` | `type` | `Table` options (`resizable`, `handleWidth`, `cellMinWidth`, `lastColumnResizable`, `allowTableNodeSelection`, `HTMLAttributes`) and `insertTable` arguments (`rows`, `cols`, `withHeaderRow`). |
| `HeadingAttributes` | `type` | Heading command attribute type (`level: 1..6`). |
| `LinkAttributes` | `type` | Link command attribute type (`href`, `title?`). |

## Starter Kit

### `starterKitExtension`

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
| `toggleItalic` | `"toggleItalic"` | none | Toggles `em` mark in selection. |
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
| `setLink` | `"setLink"` | `LinkAttributes` | Applies link mark to non-empty selection. Returns `false` for an unsafe `href` (see `isSafeLinkHref`). |
| `unsetLink` | `"unsetLink"` | none | Removes the link around the cursor (empty selection) or the links in the selection. Returns `false` when there is none. |
| `insertHorizontalRule` | `"insertHorizontalRule"` | none | Inserts `horizontal_rule` node at selection. |
| `insertHardBreak` | `"insertHardBreak"` | none | Inserts `hard_break` node at selection. |
| — (`Image`) | `"setImage"` | `ImageAttributes` | Inserts an image at the selection. Returns `false` for an unsafe `src` (see `isSafeImageSrc`). |
| — (`Image`) | `"uploadImage"` | `File \| File[]` | Uploads the files through the `upload` option with a placeholder at the selection, inserting each image when its upload resolves. `false` without `upload`, a mounted view or an allowed file. |
| — (`Table`) | `"insertTable"` | `InsertTableOptions?` | Inserts a table (default 3×3 with a header row) with the cursor in its first cell. `false` inside a table. |
| — (`Table`) | `"addRowBefore"`, `"addRowAfter"`, `"deleteRow"`, `"addColumnBefore"`, `"addColumnAfter"`, `"deleteColumn"`, `"deleteTable"` | none | Row, column and table editing at the selection. |
| — (`Table`) | `"mergeCells"`, `"splitCell"`, `"mergeOrSplit"`, `"toggleHeaderRow"`, `"toggleHeaderColumn"`, `"toggleHeaderCell"` | none | Merge a cell selection, split a merged cell, toggle header cells. |
| — (`Table`) | `"setCellAttribute"` | `name: string, value: unknown` | Sets an attribute on the selected cells. |
| — (`Table`) | `"goToNextCell"`, `"goToPreviousCell"`, `"fixTables"` | none | Cell navigation; repairs malformed tables. |
| `undo` | `"undo"` | none | Executes history undo. |
| `redo` | `"redo"` | none | Executes history redo. |

### Starter-Kit Types

| Type | Shape |
| --- | --- |
| `HeadingAttributes` | `{ level: 1 \| 2 \| 3 \| 4 \| 5 \| 6 }` |
| `LinkAttributes` | `{ href: string; title?: string \| null }` |
| `ImageAttributes` | `{ src: string; alt?: string \| null; title?: string \| null }` |

### Starter-Kit Example

```ts
import { LexionEditor } from "@lexion-rte/core";
import {
  starterKitCommandNames,
  starterKitExtension
} from "@lexion-rte/starter-kit";

const editor = new LexionEditor({
  extensions: [starterKitExtension]
});

editor.execute(starterKitCommandNames.setParagraph);
editor.execute(starterKitCommandNames.toggleHeading, 3);
editor.execute(starterKitCommandNames.toggleBold);
editor.execute(starterKitCommandNames.toggleStrike);
editor.execute(starterKitCommandNames.toggleCodeBlock);
editor.execute(starterKitCommandNames.wrapBulletList);
editor.execute(starterKitCommandNames.insertHorizontalRule);
editor.execute(starterKitCommandNames.undo);
```

## Commercial Extensions

Commercial extension implementations are intentionally not documented in this public repository.

The public extension API surface ends with the community starter kit. Commercial features are built privately against the same extension contracts.

### Svelte (`.svelte`)
```svelte
<script lang="ts">
  import type { JSONDocument } from "@lexion-rte/core";
  import { lexion } from "@lexion-rte/svelte";

  let value: JSONDocument | undefined = undefined;
</script>

<div use:lexion={{ value, onChange: (nextValue) => (value = nextValue) }}></div>
```
