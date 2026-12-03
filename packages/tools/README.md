![Lexion Logo](../../assets/images/logo.png)

This package is part of the Lexion framework-agnostic rich text editor.

Lexion is a framework-agnostic, headless rich text editor platform built on ProseMirror, designed to provide a shared core, reusable extensions, and framework-specific adapters.

# @lexion-rte/tools

Conversion utilities for Lexion editor documents.

## Overview

`@lexion-rte/tools` provides:

- `toText(editor)`
- `fromText(editor, text)`
- `toHTML(editor, context?)`
- `fromHTML(editor, html, context?)`
- `renderHTML(node)` / `generateHTML(json, extensions)` (no DOM needed), and `generateJSON(html, extensions)` / `setHTML(editor, html)` from `@lexion-rte/tools/server` (see [Server / Node Example](#server--node-example))
- `toMarkdown(editor)` / `fromMarkdown(editor, markdown)` from `@lexion-rte/tools/markdown` (see [Markdown](#markdown))
- `setCamelCaseJSON(editor, json)` / `getCamelCaseJSON(editor)` and `fromCamelCaseJSON` / `toCamelCaseJSON` (see [camelCase JSON](#camelcase-json))
- `compareHTML(expected, actual, options?)` / `normalizeHTML(html)` from `@lexion-rte/tools/compare`: HTML equivalence for round-trip tests (see [Comparing HTML](#comparing-html))

## Install

```bash
pnpm add @lexion-rte/tools @lexion-rte/core
```

Typical pairing:

```bash
pnpm add @lexion-rte/tools @lexion-rte/core @lexion-rte/starter-kit
```

## Browser Example

```ts
import { LexionEditor } from "@lexion-rte/core";
import { starterKitExtension } from "@lexion-rte/starter-kit";
import { fromText, toHTML, toText } from "@lexion-rte/tools";

const editor = new LexionEditor({ extensions: [starterKitExtension] });

fromText(editor, "Line one\n\nLine two");
console.log(toText(editor));
console.log(toHTML(editor));
```

## Server / Node Example

No browser DOM (and no jsdom) is needed on the server:

```ts
import { LexionEditor } from "@lexion-rte/core";
import { StarterKit } from "@lexion-rte/starter-kit";
import { generateHTML, toHTML } from "@lexion-rte/tools";
import { generateJSON, setHTML } from "@lexion-rte/tools/server";

// Without an editor:
const json = generateJSON("<p><strong>Hello</strong> world</p>", [StarterKit]);
const html = generateHTML(json, [StarterKit]); // "<p><strong>Hello</strong> world</p>"

// With an editor:
const editor = new LexionEditor({ extensions: [StarterKit] });
setHTML(editor, "<h1>Title</h1>");
toHTML(editor); // "<h1>Title</h1>"
```

- **JSON → HTML** (`@lexion-rte/tools`): `renderHTML(node | fragment)` renders from the schema's `toDOM` specs into a string, with the same output as ProseMirror's `DOMSerializer` (text and attributes escaped). `generateHTML(json, extensions | schema)` wraps it. `toHTML(editor)` uses it automatically when there is no `document`, so it works in Node, workers and edge runtimes.
- **HTML → JSON** (`@lexion-rte/tools/server`): `generateJSON(html, extensions | schema)`, `parseHTML(schema, html)` and `setHTML(editor, html)` parse with ProseMirror's `DOMParser` on a [linkedom](https://github.com/WebReflection/linkedom) document: no layout, no script execution, no network. The schema decides what is kept (with the starter kit: no `<script>`, no `javascript:` links). `createServerDocument()` returns such a document to pass as `{ document }` to `fromHTML` / `toHTML`. It is a separate entry point so browser bundles do not include linkedom.
- A `toDOM` that returns real DOM nodes (instead of an array spec) is rendered from its `outerHTML` when available; one with a separate `contentDOM` cannot be rendered statically and throws.

## Markdown

`@lexion-rte/tools/markdown` converts between the editor document and Markdown: CommonMark plus GFM tables, task lists and `~~strike~~`. It is a separate entry point, so `toHTML` users do not load `markdown-it`.

```ts
import { fromMarkdown, toMarkdown } from "@lexion-rte/tools/markdown";

fromMarkdown(editor, "# Title\n\n- [x] done\n- [ ] todo");
toMarkdown(editor); // "# Title\n\n- [x] done\n- [ ] todo"
```

- `toMarkdown(editor, options?)` / `fromMarkdown(editor, markdown, options?)`; without an editor: `serializeMarkdown(node, options?)` / `parseMarkdown(schema, markdown, options?)`. They work in Node without a DOM.
- **Built in**: paragraphs, headings, blockquotes, lists, code blocks (with `language`, fenced with enough backticks), horizontal rules, hard breaks, images, links, `*em*`, `**strong**`, `` `code` ``, `~~strike~~`, tables (`Table` extensions; the first row is the header row), task lists (`TaskList` / `TaskItem`: `- [ ]` / `- [x]`), mentions (written as `@label`).
- **Lossy on purpose**: formatting Markdown cannot express (underline, highlight, colors, fonts, alignment, sub/superscript) is dropped and the text kept. Nodes without a spec keep their content.
- **Safe parsing**: raw HTML in Markdown stays text (`html: false`), and markdown-it refuses `javascript:`-style links. Markdown the schema cannot hold degrades (a heading without a `heading` node becomes a paragraph) instead of throwing.
- **Custom nodes and marks** join in with a `markdown` field in their spec (or `options.nodes` / `options.marks`, which win):

```ts
import type { MarkdownNodeSpec } from "@lexion-rte/tools/markdown";

const markdown: MarkdownNodeSpec = {
  serialize: (state, node) => state.wrapBlock(":: ", null, node, () => state.renderContent(node)),
  parse: { callout: { block: "callout" } }, // markdown-it token → prosemirror-markdown ParseSpec
  setup: (markdownIt) => markdownIt.use(calloutPlugin) // produce the `callout_open/close` tokens
};
Node.create({ name: "callout", spec: () => ({ group: "block", content: "paragraph+", markdown, toDOM: … }) });
```

- Options: `nodes`, `marks`, `tightLists` (default `true`), `chunkSize` (large documents are serialized 200 top-level blocks at a time so the time stays linear; the output is the same).

## camelCase JSON

Many ProseMirror-based editors store JSON with the same shape as Lexion's but camelCase type names (`bulletList` / `bullet_list`, `codeBlock` / `code_block`, `bold` / `strong`, `italic` / `em`, `orderedList.start` / `ordered_list.order`…).

```ts
import {
  fromCamelCaseJSON,
  getCamelCaseJSON,
  setCamelCaseJSON,
  toCamelCaseJSON
} from "@lexion-rte/tools";

setCamelCaseJSON(editor, storedJSON); // load a stored camelCase document
getCamelCaseJSON(editor); // the document as camelCase JSON

const json = fromCamelCaseJSON(storedJSON, { schema }); // without an editor
toCamelCaseJSON(json);
```

- With `schema` (`setCamelCaseJSON` passes the editor's), names the schema already has are kept and attributes Lexion does not declare (image `width`, link `target`…) are dropped.
- Unknown types pass through. Options `nodes`, `marks` and `attributes` (keyed by the Lexion type) add renames; `toCamelCaseJSON` applies them in reverse. The defaults are exported as `camelCaseNodeNames`, `camelCaseMarkNames`, `camelCaseAttributeNames`.
- No DOM needed. See the [migration guide](../../docs/MIGRATING.md) for the full mapping and API differences.
- Before 0.3 these were `fromTiptapJSON`, `toTiptapJSON`, `setTiptapJSON`, `getTiptapJSON`, `tiptapNodeNames`, `tiptapMarkNames`, `tiptapAttributeNames` and `TiptapJSONOptions`. The old names still work and will be removed before 1.0.

## Output hints in node specs

A node spec can carry `lexionHTML` hints (type `LexionHTMLHints`) that change only the HTML written by `toHTML`, `renderHTML` and `generateHTML`, never the document or the editor's DOM. The starter kit's table options use them.

- `unwrapSingleParagraph`: when the node holds exactly one `paragraph` that renders without attributes, its content is written directly (`<td>text</td>`).
- `paragraphFollowers`: with `unwrapSingleParagraph`, node types that may follow that paragraph and are written after its content (`<li>text<ul>…</ul></li>`).
- `headerRowsInThead`: for a table whose content hole is inside a section (`["table", ["tbody", 0]]`), leading rows made only of header cells (`tableRole: "header_cell"`) go in a `<thead>`; `<tbody>` is left out when every row is a header row.

## Comparing HTML

`@lexion-rte/tools/compare` checks that HTML survives a round trip (for example HTML from another editor → Lexion → HTML). Two strings are equivalent when they have the same elements, text and attributes; it ignores:

- attribute order, class order and duplicate classes;
- style declaration order and spelling: `border: 1px solid red` equals its twelve longhands, `0px` equals `0`, and hex, `rgb()` and `hsl()` colors are compared as `rgb()`, the way browsers serialize them (`#ff0000` equals `rgb(255, 0, 0)` and `hsl(0, 100%, 50%)`; named colors are compared as written);
- whitespace that does not render (runs of spaces, whitespace at block edges), comments, empty `class`/`style`, and `reversed` versus `reversed="reversed"`.

```ts
import { generateHTML } from "@lexion-rte/tools";
import { compareHTML, formatHTMLDifferences } from "@lexion-rte/tools/compare";
import { generateJSON } from "@lexion-rte/tools/server";

const output = generateHTML(generateJSON(input, extensions), extensions);
const result = compareHTML(input, output, { ignoreAttributes: ["data-list-item-id"] });
if (!result.equal) {
  console.log(formatHTMLDifferences(result));
  // /figure[1]/table[1]/tbody[1]/tr[1]/td[1]: style border-top-color: expected "red", got absent
}
```

- Options: `ignoreAttributes` (names or patterns), `whitespace` (`"collapse"`, the default, or `"preserve"`), `mergeNestedSpans` (treat `<span style=a><span style=b>` as one span, for editors that write one span per font feature), `maxDifferences` (default 50).
- Each difference has a `kind` (`tag`, `attribute`, `class`, `style`, `text`, `missing`, `extra`), an XPath-like `path`, the attribute or property `name`, `expected` / `actual` values and a `message`.
- `normalizeHTML(html, options?)` returns the canonical form (sorted attributes, expanded and sorted styles); equivalent strings normalize to the same text, so it is the thing to diff or snapshot. `expandStyle(style)` does the style part alone.
- Expanded shorthands: `margin`, `padding`, `border`, `border-top|right|bottom|left`, `border-width|style|color` and a color-only `background`. Others (`font`, `list-style`…) are compared as written.
- Parsing always uses linkedom, so browsers and servers give the same result; it does not apply every HTML5 parser fix-up, except that rows directly in a `<table>` get an implied `<tbody>`.

## Notes

- `fromText` creates paragraph blocks separated by blank lines.
- Single newlines inside a paragraph map to `hard_break` when supported by schema.
- Conversions depend on the active editor schema.
- `fromHTML` parses into an inert document (`document.implementation.createHTMLDocument()`), so `<script>` and inline handlers like `<img onerror>` never run, even in the browser. With the starter kit, links with an unsafe `href` are dropped (their text is kept).
- `fromHTML` throws `Invalid document: ...` if the parsed content does not fit the schema.
