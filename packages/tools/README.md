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
- `toMarkdown(editor)` / `fromMarkdown(editor, markdown)` from `@lexion-rte/tools/markdown` (see [Markdown](#markdown))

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

`toHTML` and `fromHTML` require a DOM `Document` when not running in the browser.

```ts
import { JSDOM } from "jsdom";
import { LexionEditor } from "@lexion-rte/core";
import { starterKitExtension } from "@lexion-rte/starter-kit";
import { fromHTML, toHTML } from "@lexion-rte/tools";

const dom = new JSDOM("<!doctype html><html><body></body></html>");
const editor = new LexionEditor({ extensions: [starterKitExtension] });

fromHTML(editor, "<p><strong>Hello</strong> world</p>", { document: dom.window.document });
const html = toHTML(editor, { document: dom.window.document });
console.log(html);
```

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

- Options: `nodes`, `marks`, `tightLists` (default `true`).

## Notes

- `fromText` creates paragraph blocks separated by blank lines.
- Single newlines inside a paragraph map to `hard_break` when supported by schema.
- Conversions depend on the active editor schema.
- `fromHTML` parses into an inert document (`document.implementation.createHTMLDocument()`), so `<script>` and inline handlers like `<img onerror>` never run, even in the browser. With the starter kit, links with an unsafe `href` are dropped (their text is kept).
- `fromHTML` throws `Invalid document: ...` if the parsed content does not fit the schema.
