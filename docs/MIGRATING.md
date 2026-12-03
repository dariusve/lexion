# Migrating to Lexion

Lexion is built on ProseMirror and uses the extension model most ProseMirror-based editors share: extensions made with `Node.create` / `Mark.create` / `Extension.create`, `configure` / `extend`, `editor.commands`, `editor.chain()`, `editor.can()`, `isActive`, `getAttributes`, and events. This guide covers moving existing documents and code to Lexion.

## 1. Convert Stored Documents

Many ProseMirror-based editors store JSON with the same shape as Lexion JSON (`{ type, attrs, content, marks, text }`) but camelCase type names (`bulletList`, `codeBlock`, `bold`…). `@lexion-rte/tools` converts between this camelCase JSON and Lexion JSON:

```ts
import { LexionEditor } from "@lexion-rte/core";
import { StarterKit } from "@lexion-rte/starter-kit";
import { getCamelCaseJSON, setCamelCaseJSON } from "@lexion-rte/tools";

const editor = new LexionEditor({ extensions: [StarterKit] });
setCamelCaseJSON(editor, storedJSON); // camelCase JSON in
getCamelCaseJSON(editor); // camelCase JSON out, e.g. while other services still expect it
```

Without an editor (for a one-off database migration, on the server):

```ts
import { fromCamelCaseJSON, toCamelCaseJSON } from "@lexion-rte/tools";

const lexionJSON = fromCamelCaseJSON(storedJSON, { schema: editor.schema });
const camelCaseAgain = toCamelCaseJSON(lexionJSON);
```

What changes:

| camelCase JSON | Lexion |
| --- | --- |
| `bulletList`, `orderedList`, `listItem` | `bullet_list`, `ordered_list`, `list_item` |
| `orderedList` attr `start` | `ordered_list` attr `order` |
| `codeBlock`, `hardBreak`, `horizontalRule` | `code_block`, `hard_break`, `horizontal_rule` |
| `taskList`, `taskItem` | `task_list`, `task_item` |
| `tableRow`, `tableHeader`, `tableCell` | `table_row`, `table_header`, `table_cell` |
| mark `bold`, `italic` | mark `strong`, `em` |

Unchanged: `doc`, `paragraph`, `text`, `heading` (`level`), `blockquote`, `image`, `table` (cells keep `colspan` / `rowspan` / `colwidth`), `mention` (`id`, `label`), marks `code`, `strike`, `underline`, `link`, `highlight`, `textStyle` (`color`, `fontFamily`, `fontSize`), `subscript`, `superscript`, and the `textAlign` attribute.

Notes:

- With `schema` (always the case for `setCamelCaseJSON`), attributes the Lexion type does not declare are dropped: an image's `width` / `height`, a link's `target` / `rel` / `class`, an ordered list's `type`. Lexion links render `href` and `title` only.
- With `schema`, a name the schema already has is kept, so your own node called `codeBlock` still loads as `codeBlock`.
- Types without a mapping (your custom nodes) pass through unchanged. Rename them with `nodes`, `marks` and `attributes` (keyed by the Lexion type name); `toCamelCaseJSON` applies the same options in reverse:

```ts
const options = { nodes: { callOut: "callout" }, attributes: { callout: { tone: "variant" } } };
setCamelCaseJSON(editor, json, options);
getCamelCaseJSON(editor, options);
```

- The input is never modified. For a bulk migration, convert, then check each result with `isValidJSONDocument(schema, json)` (or let the editor repair it with `invalidContent: "recover"`).
- HTML needs no conversion: `fromHTML` / `generateJSON` parse stored HTML with the matching extensions installed.
- The functions were called `fromTiptapJSON`, `toTiptapJSON`, `setTiptapJSON` and `getTiptapJSON` before 0.3; the old names still work and will be removed before 1.0.

## 2. Install and Create the Editor

| What you need | Lexion |
| --- | --- |
| The editor core and ProseMirror | `@lexion-rte/core` (ProseMirror is a dependency, not a peer to install) |
| Nodes, marks and common extensions | `@lexion-rte/starter-kit` (one package; opt-in extensions such as `Table`, `TaskList`, `Placeholder`, `Mention` are named exports) |
| A framework binding | `@lexion-rte/react`, `@lexion-rte/vue`, `@lexion-rte/vue2`, `@lexion-rte/angular`, `@lexion-rte/svelte`, `@lexion-rte/solid`, `@lexion-rte/astro`, `@lexion-rte/next`, `@lexion-rte/nuxt`, or `@lexion-rte/web` for plain DOM |
| HTML in and out, also on servers | `@lexion-rte/tools` (`generateHTML`) and `@lexion-rte/tools/server` (`generateJSON`) |
| Bubble and floating menus | `BubbleMenu`, `FloatingMenu` in `@lexion-rte/ui` |

```ts
// Lexion: the editor is headless; a view or adapter renders it
const editor = new LexionEditor({ extensions: [StarterKit], doc: json });
```

- Content is JSON: pass `doc` and use `getJSON()` / `setJSON()`. For HTML, use `fromHTML(editor, html)` / `toHTML(editor)` from `@lexion-rte/tools`; for Markdown, `@lexion-rte/tools/markdown`.
- Rendering is the adapter's job: `<LexionEditorView editor={editor} />` in React, `createLexionWebEditor` for plain DOM, and so on (see [Adapter Examples](ADAPTER_EXAMPLES.md)). `readOnly` is an adapter prop.
- `editor.on("update" | "selectionUpdate" | "transaction" | "focus" | "blur" | "create" | "destroy" | "contentError", handler)`; handlers get one payload object (`{ editor, transaction }`).

## 3. Commands

Most commands use the usual names (`toggleBold`, `toggleItalic`, `toggleStrike`, `toggleCode`, `toggleUnderline`, `toggleBlockquote`, `toggleCodeBlock`, `setParagraph`, `setLink`, `unsetLink`, `undo`, `redo`, `focus`, the table, highlight, color, font and text-align commands). Where Lexion differs:

| Elsewhere often | Lexion |
| --- | --- |
| `toggleHeading({ level: 2 })` | `toggleHeading(2)` |
| `toggleBulletList()` / `toggleOrderedList()` | `wrapBulletList()` / `wrapOrderedList()`; `liftListItem()` to unwrap |
| `setHorizontalRule()` | `insertHorizontalRule()` |
| `setHardBreak()` | `insertHardBreak()` |
| `setLink({ href, target })` | `setLink({ href, title? })` |
| `isActive("bold")`, `isActive("bulletList")` | `isActive("strong")`, `isActive("bullet_list")`: Lexion type names |

`editor.chain().focus().toggleBold().run()` and `editor.can().toggleBold()` work as usual. A chain is dispatched as one transaction.

## 4. Custom Extensions

The factories and hook names are the common ones, with these differences:

- **Context argument, not `this`.** Hooks receive `{ name, options, storage, editor, schema, parent }`: write `addCommands: ({ name }) => …` instead of `addCommands() { this.name … }`.
- **Schema via `spec`.** Instead of `parseHTML` / `renderHTML` / `addAttributes`, return a ProseMirror `NodeSpec` / `MarkSpec` from `spec: ({ options }) => ({ attrs, parseDOM, toDOM, … })`. Attributes for other types still use `addGlobalAttributes`.
- **Commands are ProseMirror-style.** A handler receives `{ editor, schema, state, dispatch }`, returns `true` / `false`, and changes nothing when `dispatch` is `undefined` (a `can()` check). Arguments follow the context: `setThing: ({ state, dispatch }, value) => …`.
- **`addProseMirrorPlugins` → `addEditorPlugins`**. `addKeyboardShortcuts`, `addInputRules`, `addPasteRules`, `addNodeView`, `addStorage`, `addOptions`, `addExtensions`, `onCreate`, `onUpdate`, `onSelectionUpdate`, `onTransaction`, `onFocus`, `onBlur`, `onDestroy` keep their names.
- **React / Vue node views**: `ReactNodeViewRenderer` / `VueNodeViewRenderer` from the adapter packages.
- **Typed commands**: declare argument tuples in `LexionCommands` (module augmentation of `@lexion-rte/core`).

See [Extension Development](EXTENSION_DEVELOPMENT.md) for the full contract.

## 5. Not Included

- Real-time collaboration is not part of the open-source packages.
- Hosted or paid extensions of other editors have no drop-in equivalent here; check the [Extensions Reference](EXTENSIONS_REFERENCE.md).
