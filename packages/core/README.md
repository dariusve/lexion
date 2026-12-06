![Lexion Logo](../../assets/images/logo.png)

This package is part of the Lexion framework-agnostic rich text editor.

Lexion is a framework-agnostic, headless rich text editor platform built on ProseMirror, designed to provide a shared core, reusable extensions, and framework-specific adapters.

# @lexion-rte/core

Headless editor runtime for the Lexion platform.

## Overview

`@lexion-rte/core` provides:

- editor state and schema composition from extensions
- commands: `execute`, typed `editor.commands`, `chain()`, `can()`
- selection queries (`isActive`, `getAttributes`) and events (`on`, `subscribe`)
- the extension contract and factories (`Extension.create`, `Node.create`, `Mark.create`)
- input rules, paste rules, node views and per-extension storage
- JSON document input/output, validation and repair
- a paste pipeline: `insertContent` and async `beforePaste` hooks (see [Paste](#paste))
- safe inline CSS helpers for extensions that read or write `style` (see [Safe Inline CSS](#safe-inline-css))
- status bar item aggregation for adapter UIs

This package does not render UI by itself. Pair it with `@lexion-rte/starter-kit` and optionally an adapter package.

## Install

```bash
pnpm add @lexion-rte/core
```

Typical pairing:

```bash
pnpm add @lexion-rte/core @lexion-rte/starter-kit
```

## Quick Start

```ts
import { LexionEditor } from "@lexion-rte/core";
import { starterKitExtension, starterKitCommandNames } from "@lexion-rte/starter-kit";

const editor = new LexionEditor({
  extensions: [starterKitExtension]
});

editor.execute(starterKitCommandNames.toggleBold);
editor.commands.toggleItalic();
editor.chain().toggleHeading(2).toggleBold().run(); // one transaction, one undo step
editor.isActive("heading", { level: 2 }); // true
console.log(editor.getJSON());
```

## Editor Options

`LexionEditor` accepts:

- `schema?: Schema`
- `doc?: JSONDocument`
- `extensions?: LexionExtension[]`
- `plugins?: LexionPlugin[]` (deprecated alias of `extensions`)
- `branding?: boolean | { text?, align?, className?, style? }` (`false` hides the "Powered by lexion" status bar item)
- `commands?: CommandMap`
- `invalidContent?: "throw" | "recover"` (default `"throw"`) and `onContentError?(event)`: see [Invalid Content](#invalid-content)
- `beforePaste?(event)`: see [Paste](#paste)
- `html?: LexionHTMLConverter`: see [HTML](#html)

## Core API

Main instance members:

- `schema`
- `state`
- `doc`
- `getJSON()`
- `getStatusBarItems()`
- `setJSON(document)`
- `getHTML()`, `setContent(htmlOrJSON, options?)`, `htmlConverter`, `setHTMLConverter(converter)`: see [HTML](#html)
- `dispatchTransaction(transaction)`
- `execute(command, ...args)`
- `commands`: typed command methods (`editor.commands.toggleBold()`)
- `chain()`: `editor.chain().focus().toggleBold().run()`; every step runs on the state the previous one produced and the chain is dispatched as one transaction
- `can(command, ...args)`: whether the command could run now, without changing anything (`false` for unknown commands); `can()` without arguments returns dry-run commands (`can().toggleBold()`, `can().chain()…run()`)
- `isActive(name, attrs?)`, `getAttributes(name)`: node and mark state at the selection
- `on(event, handler)` / `off(event, handler)`: `create`, `transaction`, `selectionUpdate`, `update`, `focus`, `blur`, `contentError`, `pasteError`, `destroy`
- `storage`: per-extension storage (`editor.storage.characterCount`)
- `view` (the most recently mounted ProseMirror view, or `null`), `isFocused`
- built-in commands `focus(position?)`, `deleteRange({ from, to })` and `insertContent(content, { format?, asPaste? })` (see [Paste](#paste))
- `registerCommand(name, handler)`
- `unregisterCommand(name)`
- `use(extension)`: throws for extensions that set `schema`, `nodes`, `marks` or `globalAttributes`; pass those to the constructor
- `removeExtension(key)`
- `removePlugin(key)` (deprecated alias of `removeExtension`)
- `subscribe(listener)` → unsubscribe function
- `isDestroyed`
- `destroy()`

`use()` and `removeExtension()` reconfigure the state: the document, selection, undo history and the state of the other plugins are kept. `doc`, `setJSON()` and the controller's `setValue()` validate documents and throw `Invalid document: <reason>` for content the schema does not allow (`parseJSONDocument(schema, json)` does the same check). After every internal state rebuild core applies one transaction tagged `LEXION_INIT_META` (and `addToHistory: false`), so plugins can normalize the document right away.

State-level helpers for code without an editor (toolbars, plugins): `isActive(state, name, attrs?)`, `getAttributes(state, name)`, `isMarkActive`, `isBlockActive`, `getSelectedTextblocks`, `findMarkRange`.

After `destroy()`, every member except `schema`, `isDestroyed` and `destroy()` throws.

## Subscribing to Changes
`subscribe` is called after every state change: dispatched transactions (including `execute()`), `setJSON()`, and extension add/remove. Adapters use it to keep their views in sync, so commands run on a shared editor (e.g. from a toolbar) update every mounted view.

```ts
const unsubscribe = editor.subscribe(({ source, docChanged, transaction, state, previousState }) => {
  // source: "transaction" | "setJSON" | "extensions"
  if (docChanged) {
    save(editor.getJSON());
  }
});

unsubscribe(); // listeners are also cleared on destroy()
```

## Commands

A command handler receives `{ editor, schema, state, dispatch? }`. `dispatch` is `undefined` when the command runs through `editor.can()`: return whether it could run, without changing anything.

**Breaking (0.x minor):** `EditorCommandContext.dispatch` is now optional. Handlers written in TypeScript must call `dispatch?.(tr)` or check `if (dispatch)`.

Commands can be typed by augmenting `LexionCommands`; the starter kit does this for its commands, so `editor.execute("toggleHeading", "2")` is a type error. Undeclared names keep accepting any arguments.

```ts
declare module "@lexion-rte/core" {
  interface LexionCommands {
    insertTimestamp: [];
  }
}
```

## Status Bar and Branding

Core collects status bar items from extensions as data (`getStatusBarItems()`). Rendering helpers and the stylesheet (`lexionStatusBarStyles`) live in `@lexion-rte/web`; core still re-exports deprecated copies for at least one minor version.

```ts
// Hide the "Powered by lexion" item
new LexionEditor({ extensions: [starterKitExtension], branding: false });

// Or customize it
new LexionEditor({
  extensions: [starterKitExtension],
  branding: { text: "Edited with Acme", align: "end", className: "acme-badge" }
});
```

`resolveBrandingStatusItem(branding)` returns the branding item for a `branding` value. For custom renderers, import `splitStatusBarItems`, `getStatusBarGroupClassName`, `getStatusBarItemClassName` and `lexionStatusBarAppearance` from `@lexion-rte/web` (the core exports are deprecated).

## Custom Command Example

```ts
import { LexionEditor } from "@lexion-rte/core";
import { starterKitExtension } from "@lexion-rte/starter-kit";

const editor = new LexionEditor({ extensions: [starterKitExtension] });

editor.registerCommand("insertTimestamp", ({ state, dispatch }) => {
  if (dispatch) {
    const { from, to } = state.selection;
    dispatch(state.tr.insertText(new Date().toISOString(), from, to));
  }
  return true;
});

editor.can("insertTimestamp"); // true
editor.execute("insertTimestamp");
```

## Writing Extensions

```ts
import { LexionEditor, Node } from "@lexion-rte/core";
import { StarterKit } from "@lexion-rte/starter-kit";

export const Callout = Node.create<{ tone: string }>({
  name: "callout",
  addOptions: () => ({ tone: "info" }),
  spec: ({ options }) => ({
    group: "block",
    content: "paragraph+",
    attrs: { tone: { default: options.tone } },
    parseDOM: [{ tag: "aside" }],
    toDOM: (node) => ["aside", { "data-tone": node.attrs.tone }, 0]
  }),
  addKeyboardShortcuts: ({ editor }) => ({ "Mod-Shift-c": () => editor.execute("insertCallout") }),
  addCommands: ({ name, schema }) => ({
    insertCallout: ({ state, dispatch }) => {
      const node = schema.nodes[name]!.createAndFill();
      if (!node) return false;
      dispatch?.(state.tr.replaceSelectionWith(node));
      return true;
    }
  })
});

new LexionEditor({ extensions: [StarterKit, Callout.configure({ tone: "warning" })] });
```

Extensions contribute `nodes` / `marks` to the schema, which core composes once at construction (`composeSchema`). The full contract (priorities, global attributes, input and paste rules, node views, storage, `extend()`) is in [Extension Development](../../docs/EXTENSION_DEVELOPMENT.md).

## Extension Lifecycle Example

```ts
import type { LexionExtension } from "@lexion-rte/core";

const auditExtension: LexionExtension = {
  key: "audit",
  onCreate: ({ editor }) => {
    console.log("created", editor.getJSON());
  },
  onDestroy: () => {
    console.log("destroyed");
  }
};
```

## Status Bar Example

```ts
import type { LexionExtension } from "@lexion-rte/core";

const metricsExtension: LexionExtension = {
  key: "metrics",
  statusBarItems: ({ doc }) => [
    {
      key: "characters",
      text: `${doc.textContent.length} chars`
    }
  ]
};
```

## Invalid Content

By default `doc` and `setJSON()` throw `Invalid document: …` for content the schema does not allow (and `setJSON()` keeps the previous document). Content from a database, an older schema or another editor can be recovered instead:

```ts
const editor = new LexionEditor({
  extensions: [StarterKit],
  doc: storedJSON,
  invalidContent: "recover",
  onContentError: ({ error, problems, recovered }) => {
    console.warn(error.message, problems); // [{ path: "content[2]", message: 'unknown node "callout" unwrapped' }]
  }
});
editor.on("contentError", (event) => showRepairedNotice(event));
```

- With `"recover"`, `repairJSONDocument` makes the content valid instead of throwing:
  - unknown nodes are unwrapped (or dropped when empty), unknown marks and attributes dropped;
  - invalid attribute values reset to their defaults; a node missing a required attribute is unwrapped;
  - text outside a textblock is wrapped (consecutive inline content into one paragraph), blocks where they are not allowed unwrapped, and required content (e.g. a list item) filled in.
- `onContentError` is called synchronously, also during construction (before `editor.state` exists); the `contentError` event fires for `setJSON()`, and for the `doc` option right after `create`. Both carry `{ editor, error, content, problems, recovered }`.
- Without an editor: `repairJSONDocument(schema, json)` → `{ doc, problems }` (never throws, any input) and `isValidJSONDocument(schema, json)`.

## HTML

`editor.getHTML()` returns the document as HTML and `editor.setContent(html)` replaces it, both with the editor's own schema and extensions. The core has no DOM, so it uses a pluggable HTML converter (`{ parse(html, schema, options?), serialize(doc, schema) }`):

- In the browser, `@lexion-rte/web` and every framework adapter set one when they mount an editor that has none, so `getHTML()` and `setContent(html)` just work there.
- On a server, pass `serverHTMLConverter` from `@lexion-rte/tools/server`:

```ts
import { LexionEditor } from "@lexion-rte/core";
import { StarterKit } from "@lexion-rte/starter-kit";
import { serverHTMLConverter } from "@lexion-rte/tools/server";

const editor = new LexionEditor({ extensions: [StarterKit], html: serverHTMLConverter });
editor.setContent("<h1>Title</h1><p>Body</p>", {
  onContentLoss: (report) => console.warn("Dropped on import", report)
});
editor.getHTML(); // "<h1>Title</h1><p>Body</p>"
```

Without a converter both methods throw. `setContent()` with an object sets JSON, like `setJSON()`. Either way it emits the same `update` (source `"setJSON"`), and the undo history starts over. `onContentLoss` is the option `@lexion-rte/tools`' converters add (see its Content Loss section); custom converters receive whatever options are passed.

## Paste

`insertContent` inserts HTML, or text with `format: "text"`, at the selection:

```ts
editor.commands.insertContent("<p>Findings: <strong>normal</strong></p>");

// As if the user pasted it: transformPastedHTML, handlePaste, paste rules and Word cleanup run.
editor.commands.insertContent(templateHTML, { asPaste: true });
```

- Without `asPaste`, the HTML is parsed in an inert document (scripts do not run, images do not load) and only what the schema allows is kept.
- `asPaste: true` goes through `view.pasteHTML` / `view.pasteText`, so it needs a mounted, editable view (`can()` says whether there is one). It does not run `beforePaste`.

`beforePaste` (an editor option, or a hook on extensions) runs before clipboard HTML or text is pasted, and may be async:

```ts
const editor = new LexionEditor({
  extensions: [StarterKit],
  beforePaste: async ({ clipboard, html, signal }) => {
    if (!clipboard.data["text/rtf"]) return; // paste unchanged
    const fixed = await embedImagesFromRTF(html, clipboard.data["text/rtf"], { signal });
    return { html: fixed }; // or false to cancel the paste
  }
});
editor.on("pasteError", ({ error }) => console.error(error));
```

- `clipboard` is a snapshot of every clipboard type (`types`, `data` by type including `text/rtf`, and `files`), because the browser's `clipboardData` cannot be read once the paste event ends.
- Hooks run in extension priority order, then the option. Each sees the `html` and `text` the previous one returned. Return nothing to keep them, `{ html?, text? }` to replace them (`null` removes one), or `false` to cancel.
- Hooks that return synchronously do not delay the paste, and when none of them changes anything ProseMirror pastes as usual. The paste waits only once a hook returns a promise.
- The paste lands where the selection was when the user pasted, mapped through any changes made while the hooks ran.
- `signal` aborts when the paste can no longer happen (`setJSON()` or `destroy()`), and the paste is dropped.
- A hook that throws or rejects is skipped and reported with the `pasteError` event.
- A paste with Shift held pastes plain text, and the hooks get `html: null`.
- Pastes with only files (no HTML or text) are left to upload handlers. Without hooks, pastes are not touched.

## Safe Inline CSS

Pure string functions (no DOM or CSSOM), so browsers and servers give the same result. Use them in every extension that reads or writes a `style` attribute:

```ts
import { cssValueRules, sanitizeStyle, serializeStyle, type CssAllowlist } from "@lexion-rte/core";

const cellStyles: CssAllowlist = {
  "background-color": cssValueRules.color,
  border: cssValueRules.border,
  "vertical-align": cssValueRules.keywords("top", "middle", "bottom")
};
sanitizeStyle("border: 1px solid #000; position: fixed", cellStyles); // → { border: "1px solid #000" }
serializeStyle({ border: "1px solid #000", padding: null }); // → "border: 1px solid #000"
```

`isSafeCssValue(value)` rejects values that could add declarations or load resources (`;`, braces, escapes, comments, `url()`, `var()`, `expression()`…). Also `parseStyle`, `isSafeCssDeclaration`, `splitCssTokens` and `mergeDOMOutputAttributes`. See [Package APIs](../../docs/PACKAGE_APIS.md) for the full list of value rules.

## Error Behavior

- Executing an unknown command throws `Unknown command: <name>`.
- Using an editor after `destroy()` throws an error.
- Registering duplicate command names throws.

## Related Packages

- `@lexion-rte/starter-kit` for community editing features
- private commercial packages for non-public features
- `@lexion-rte/tools` for HTML, text, Markdown and camelCase JSON conversion
- `@lexion-rte/ui` for the toolbar and menus
- adapter packages (`web`, `react`, `vue`, etc.) for UI integration
