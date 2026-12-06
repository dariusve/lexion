# Start from HTML

This guide is for apps that already store HTML, for example a Vue 2 app that saves reports as HTML strings and renders them on a server. You can use Lexion on that HTML without learning its JSON document model first. The examples use Vue 2. Other frameworks call the same editor methods (`getHTML()`, `setContent()`).

## 1. Install

```bash
pnpm add @lexion-rte/vue2 @lexion-rte/starter-kit @lexion-rte/tools vue@^2.7.0
```

`@lexion-rte/vue2` brings in the core, the web view and the toolbar. Vue 2.6 works too.

## 2. One configuration for editor and server

Lexion keeps only the HTML its extensions understand. `HtmlKit` turns on what HTML saved by a typical rich-text editor carries: font sizes (in `px` or `pt`), colors and background colors, alignment, indents and line height, list styles, styled tables with captions and column widths, and images in `<figure>` with sizes and `data:` URLs.

Put the configuration in one module and import it everywhere: in the editor, in the server code that renders or checks HTML, and in tests.

```ts
// editor-config.ts
import { HtmlKit } from "@lexion-rte/starter-kit";

export const extensions = [
  HtmlKit.configure({
    // Only defaults: every part takes options, or `false` to leave it out.
    fontFamily: false
  })
];
```

A document saved with one configuration may not open with another. An attribute that the other configuration does not know is dropped, or rejected when the document is JSON. Change the shared module, not a copy.

## 3. The Vue 2 component

```ts
import Vue from "vue";
import { LexionVue2Plugin } from "@lexion-rte/vue2";

Vue.use(LexionVue2Plugin); // registers <lexion-editor>
```

```ts
import { createFontSizeToolbarItem, createStarterKitToolbarItems, ptFontSizes } from "@lexion-rte/ui";
import { extensions } from "./editor-config";

export default {
  data: () => ({
    html: "<p>Loaded from the database</p>",
    extensions,
    toolbar: {
      items: [...createStarterKitToolbarItems(), createFontSizeToolbarItem({ sizes: ptFontSizes })]
    }
  })
};
```

```html
<lexion-editor
  v-model="html"
  :extensions="extensions"
  :toolbar="toolbar"
  aria-label="Report"
  @content-loss="warnAboutLoss"
/>
```

- `v-model` is an HTML string. `input` fires only when the user changes the document. HTML you set is not sent back, and writing back the value you just received does nothing, so there is no update loop.
- `toolbar` is `true` for the default buttons, an array of items, or toolbar options. `ptFontSizes` lists sizes in points (8 to 24 pt), and the font size button also shows sizes that are not in its list.
- `read-only`, `aria-label`, `@ready`, `@focus` and `@blur` work as you would expect. `@ready` receives the `LexionEditor`, which `this.$refs.editor.editor` also returns once mounted.

The editor itself has `editor.getHTML()` and `editor.setContent(html)`. In the browser they work as soon as the editor is mounted.

## 4. Find out what would be lost

Parsing HTML never throws. Markup that the schema does not know is dropped without an error. Without a table extension, for example, a table becomes paragraphs, and without `FontSize` a `pt` size disappears. Ask for a report before anything is saved:

- **In the component:** `@content-loss="report => …"` fires when HTML from `value` lost content.
- **On an editor:** `editor.setContent(html, { onContentLoss })`.
- **In bulk, on a server:** `checkHTML(html, extensions)` returns the report without an editor. Run it over your stored documents before you switch or change the configuration.

```ts
const warnAboutLoss = (report: ContentLossReport) => {
  if (report.text.count > 0) {
    alert(`Some text could not be opened: "${report.text.example}"`);
  } else {
    console.warn("Formatting dropped", report);
  }
};
```

The report has a count and a first example for `text`, `images`, `tables`, `styles` and `elements`. It does not list markup that is dropped on purpose for safety, such as `<script>`, `<style>` and event handlers.

## 5. The same HTML on the server

`@lexion-rte/tools/server` parses and writes HTML without a browser. Use the same `extensions`:

```ts
import { LexionEditor } from "@lexion-rte/core";
import { generateHTML } from "@lexion-rte/tools";
import { checkHTML, generateJSON, serverHTMLConverter } from "@lexion-rte/tools/server";
import { extensions } from "./editor-config";

// Clean up incoming HTML exactly like the editor would.
const clean = generateHTML(generateJSON(storedHtml, extensions), extensions);

// Or with an editor instance (commands, transforms):
const editor = new LexionEditor({ extensions, html: serverHTMLConverter });
editor.setContent(storedHtml);
const html = editor.getHTML();

// Check stored documents before changing the configuration.
const report = checkHTML(storedHtml, extensions);
```

The server writes the same elements and attributes as the browser's `editor.getHTML()`. Inline styles can differ in spelling: the browser rewrites them, so `color: #c00000` becomes `color: rgb(192, 0, 0);`. Both render the same. To compare HTML from both sides, for example in tests, use `compareHTML` from `@lexion-rte/tools/compare`, which ignores these differences.

## 6. Notes for saved documents

- **No trailing paragraph.** `StarterKit` keeps an empty paragraph at the end of the document so the cursor can move below a final table or image. In saved HTML that is an extra `<p></p>`, so `HtmlKit` turns it off (`trailingNode: false`).
- **JSON content from older versions.** If you also store JSON, `new LexionEditor({ invalidContent: "recover", onContentError })` repairs documents that do not fit the schema instead of throwing, and reports what it changed. Use `onContentError` to warn before the repaired document is saved.
- **Pasted content** goes through the same schema, so whatever the configuration drops from stored HTML is also dropped from paste. `HtmlKit` also limits pasted inline styles to `htmlKitPasteStyles`, exactly what it keeps. Tables copied from spreadsheets keep their bold cells, colors, backgrounds and borders. For your own rules, use `HtmlKit.configure({ starterKit: { pasteCleanup: { sanitize, styles } } })`.

## Sample

`apps/vue2-sample` runs this setup (`pnpm dev:vue2-sample`): `HtmlKit`, a toolbar with `pt` sizes, `v-model` HTML shown live, a loss warning, and buttons that change the value from the parent.
