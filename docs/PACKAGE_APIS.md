# Package APIs

The public surface of every community package. For extension details see [Extensions Reference](EXTENSIONS_REFERENCE.md), for writing extensions see [Extension Development](EXTENSION_DEVELOPMENT.md), and for concrete payloads see [Data Examples](DATA_EXAMPLES.md). Each package README has longer examples.

| Package | What it is |
| --- | --- |
| [`@lexion-rte/core`](#lexion-rtecore) | Headless editor: state, schema composition, commands, extensions, events |
| [`@lexion-rte/starter-kit`](#lexion-rtestarter-kit) | Community editing features as extensions |
| [`@lexion-rte/tools`](#lexion-rtetools) | HTML, text, Markdown and camelCase JSON conversion, in the browser and on servers |
| [`@lexion-rte/ui`](#lexion-rteui) | Toolbar, bubble/floating menus, suggestion menu, drag handle |
| [`@lexion-rte/image-tools`](#lexion-rteimage-tools) | Safe base64 images: type sniffing, size limits, downscaling, RTF picture extraction |
| [`@lexion-rte/wproofreader`](#lexion-rtewproofreader) | Spelling and grammar checking with WebSpellChecker's WProofreader |
| [`@lexion-rte/web`](#lexion-rteweb) | Plain DOM editor and the view controller every adapter is built on |
| [`react`](#lexion-rtereact), [`vue`](#lexion-rtevue), [`vue2`](#lexion-rtevue2), [`angular`](#lexion-rteangular), [`svelte`](#lexion-rtesvelte), [`solid`](#lexion-rtesolid), [`astro`](#lexion-rteastro), [`next`](#lexion-rtenext), [`nuxt`](#lexion-rtenuxt) | Framework adapters |

## `@lexion-rte/core`

### Main Class
- `LexionEditor`

### Document Helpers
- `parseJSONDocument(schema, json)`: parses and validates (`Node.check()`) a JSON document; throws `Invalid document: <reason>`. Used by the constructor, `setJSON()` and `LexionViewController`.
- `repairJSONDocument(schema, json)` → `{ doc, problems }`: turns any input into a valid document (unwraps unknown nodes, drops unknown marks/attributes, wraps stray text, fills required content) and lists each change; never throws. `isValidJSONDocument(schema, json)`.
- Editor options `invalidContent: "throw" | "recover"` (default `"throw"`) and `onContentError(event)`; event `contentError` (`{ editor, error, content, problems, recovered }`).
- `LEXION_INIT_META` (`"lexion:init"`): meta key of the transaction core applies after every internal state rebuild (construction, `setJSON()`, extension add/remove). Plugins can react to it in `appendTransaction` to normalize the document. It is tagged `addToHistory: false`.

### Safe Inline CSS
Pure string functions (no DOM or CSSOM), so browsers and servers give the same result. Use them in every extension that reads or writes a `style` attribute.

- `isSafeCssValue(value)`: one short value (at most `MAX_CSS_VALUE_LENGTH`, 100 characters) that cannot add declarations or rules. Rejects `;`, braces, `<>`, escapes, comments, `@`, `!important`, control characters, unbalanced quotes or brackets, `url()`, `expression()`, `var()`, `env()`, `attr()`, `image()`, `image-set()`, `cross-fade()`, `element()`, `paint()`, and `javascript:` / `vbscript:` / `data:`, also when split by whitespace or in any case.
- `parseStyle(style)` → `[property, value][]`: splits a `style` attribute, ignoring `;` inside quotes or brackets; lower-cases properties; drops custom properties (`--x`).
- `sanitizeStyle(style, allowlist)` → `{ property: value }`: keeps only allowlisted properties whose value is safe and matches the property's rule. A later declaration wins; an unsafe later one drops the property.
- `serializeStyle(declarations)`: writes `{ property: value }` back as `"a: b; c: d"`, skipping `null` and unsafe values.
- `isSafeCssDeclaration(property, value, allowlist)`, `splitCssTokens(value)`.
- `CssAllowlist` = `Record<property, CssValueRule>`; a rule is `true` (any safe value), a `RegExp`, a keyword list or a predicate. Ready-made rules in `cssValueRules`: `color`, `colors`, `length`, `lengthOrAuto`, `lengths`, `border`, `borderStyle`, `borderStyles`, `borderWidth`, `borderWidths`, `lineHeight`, `keywords(...)`.

```ts
import { cssValueRules, sanitizeStyle, serializeStyle, type CssAllowlist } from "@lexion-rte/core";

const cellStyles: CssAllowlist = {
  "background-color": cssValueRules.color,
  border: cssValueRules.border,
  padding: cssValueRules.lengths,
  "vertical-align": cssValueRules.keywords("top", "middle", "bottom")
};
sanitizeStyle("border: 1px solid #000; position: fixed; background-color: url(x)", cellStyles);
// → { border: "1px solid #000" }
serializeStyle({ border: "1px solid #000", padding: null }); // → "border: 1px solid #000"
```

### Status Bar Data
Core is headless: it only collects status bar items. Rendering helpers live in `@lexion-rte/web`.
- `getStatusBarItems()` on the editor, `LexionStatusBarItem` type
- `resolveBrandingStatusItem(branding)`: the branding item for a `branding` option value, or `null` when hidden.
- `lexionBrandingStatusItem`, `LEXION_BRANDING_CLASS_NAME`
- Status bar rendering helpers (`lexionStatusBarStyles`, `lexionStatusBarAppearance`, `splitStatusBarItems`, `getStatusBarGroupClassName`, `getStatusBarItemClassName`) live exclusively in `@lexion-rte/web`.

### `LexionEditorOptions`
- `schema?: Schema`: base schema; extension `nodes` / `marks` are added to it (default: the core schema)
- `doc?: JSONDocument`
- `extensions?: LexionExtension[]`
- `commands?: CommandMap`
- `plugins?: LexionPlugin[]` (deprecated alias of `extensions`)
- `branding?: boolean | { text?, align?, className?, style? }` (`false` hides the "Powered by lexion" status bar item)
- `invalidContent?: "throw" | "recover"` (default `"throw"`) and `onContentError?(event)`: see Document Helpers above
- `html?: LexionHTMLConverter`: `{ parse(html, schema, options?), serialize(doc, schema) }`, used by `getHTML()` and `setContent(html)`. `@lexion-rte/web` (and every framework adapter) sets a browser converter (`createHTMLConverter()` from `@lexion-rte/tools`) when it mounts an editor without one; on a server pass `serverHTMLConverter` from `@lexion-rte/tools/server`

### Instance API
- `schema`
- `state`
- `doc`
- `getJSON()`
- `setJSON(document)` / `setDocument(docNode)`
- `getStatusBarItems()`
- `getHTML()`: the document as HTML, written by the HTML converter. Throws when the editor has none.
- `setContent(content, options?)`: a string is parsed as HTML by the converter (`options.onContentLoss` with `@lexion-rte/tools`' converters), an object is set as JSON. Same update events as `setJSON()`; the undo history starts over.
- `htmlConverter`, `setHTMLConverter(converter | null)`
- `dispatchTransaction(transaction)`
- `execute(commandName, ...args)`
- `can(commandName, ...args)`: whether the command could run now; runs the handler without `dispatch`, so nothing changes. `false` for unknown commands.
- `can()`: dry-run versions of the commands: `can().toggleBold()`, `can().chain().toggleHeading(2).toggleBold().run()`. Nothing is dispatched.
- `commands`: `editor.commands.toggleBold()` runs a command (same as `execute`), typed from `LexionCommands`.
- `chain()`: `editor.chain().setParagraph().toggleBold().run()`. Each step runs on the state the previous one produced; the steps are dispatched as **one** transaction (one update event, one undo step). `run()` returns `true` when every step succeeded; successful steps are applied even when another fails. `command(name, ...args)` adds a command that is not declared in `LexionCommands`. A chain runs once.
- `isActive(name, attrs?)`: whether the node or mark type is active in the selection (`isActive("strong")`, `isActive("heading", { level: 2 })`, `isActive("link", { href })`).
- `getAttributes(name)`: attributes of that node or mark at the selection, `{}` when absent (`getAttributes("link").href`).
- `on(event, handler)` → unsubscribe function, `off(event, handler)`. Events: `create` (deferred one microtask after construction), `contentError` (invalid `doc` / `setJSON()` content), `pasteError` (a `beforePaste` hook failed), `transaction`, `selectionUpdate`, `update` (document changed; `transaction` is `null` for `setJSON()`), `focus` / `blur` (`{ editor, view, event }`), `destroy`. Extensions get the same through `onUpdate`, `onSelectionUpdate`, `onTransaction`, `onFocus`, `onBlur`.
- `view`: the most recently mounted ProseMirror view, or `null`. Core tracks views through an internal plugin, so every adapter reports them.
- `isFocused`: whether a mounted view has focus.
- `deleteRange` command (built in): `editor.commands.deleteRange({ from, to })`, mostly for chains such as `editor.chain().deleteRange(range).toggleHeading(1).run()`.
- `insertContent` command (built in): `insertContent(content, { format?: "html" | "text", asPaste?: boolean })`. HTML is parsed in an inert document; `asPaste: true` uses `view.pasteHTML` / `view.pasteText` so the paste pipeline runs (needs a mounted, editable view).
- `beforePaste?(event)` editor option and extension hook: `{ editor, view, clipboard: { types, data, files }, html, text, signal }` → nothing, `false` (cancel) or `{ html?, text? }`, sync or async. Extension hooks run by priority, then the option; the paste lands at the selection the user pasted at, mapped through later changes. Event `pasteError` (`{ editor, error }`) when a hook throws. Types `LexionBeforePasteEvent`, `LexionBeforePasteHook`, `LexionBeforePasteResult`, `LexionClipboardSnapshot`, `LexionClipboardFile`, `LexionPasteErrorEvent`, `InsertContentOptions`.
- `focus` command (built in): `editor.commands.focus()`, `focus("start" | "end" | "all" | position)`, `editor.chain().focus("end").toggleBold().run()`. `false` when no view is mounted.
- `storage`: per-extension storage by extension key (`editor.storage.characterCount`), typed through the `LexionStorage` interface. `Definition.storageOf(editor)` returns one extension's storage typed.
- `registerCommand(name, handler)`
- `unregisterCommand(name)`
- `use(extension)`: adds an extension (and its nested `extensions`) after construction. Throws for extensions that set `schema`, `nodes`, `marks` or `globalAttributes`, because the schema is fixed at construction: pass those to the constructor. Keeps the document, selection, undo history and other plugins' state; rolls the whole group back if one fails.
- `removeExtension(key)` (also keeps state)
- `removePlugin(key)` (deprecated alias of `removeExtension`)
- `subscribe(listener)` → unsubscribe function
- `isDestroyed`
- `destroy()`

### Extension Authoring
- `Extension.create`, `Node.create`, `Mark.create`: factories that return a `LexionExtensionDefinition` with `configure(options)`, `extend(config)` and `storageOf(editor)`. See [Extension Development](EXTENSION_DEVELOPMENT.md#authoring-with-node-mark-and-extension).
- Rules: `InputRule`, `textblockTypeInputRule`, `wrappingInputRule`, `undoInputRule` (re-exported from `prosemirror-inputrules`), `markInputRule`, `PasteRule`, `markPasteRule`, `createPasteRulesPlugin`.
- Schema: `composeSchema(extensions, explicitSchema?)`, `coreSchema` / `createCoreSchema()`, `sortExtensionsByPriority`, `flattenExtensions`, `DEFAULT_EXTENSION_PRIORITY`, `mergeDOMOutputAttributes`.

### State Helpers
State-level versions for use without an editor (toolbars, plugins): `isActive(state, name, attrs?)`, `getAttributes(state, name)`, `isMarkActive(state, markType, attrs?)`, `isBlockActive(state, nodeType, attrs?)`, `getSelectedTextblocks(state)`, `findMarkRange($pos, markType)`. The starter kit re-exports the last four for compatibility.

After `destroy()`, every member except `schema`, `isDestroyed` and `destroy()` throws.

### Example: Initialize + Execute Commands
```ts
import { LexionEditor } from "@lexion-rte/core";
import { starterKitCommandNames, starterKitExtension } from "@lexion-rte/starter-kit";

const editor = new LexionEditor({
  extensions: [starterKitExtension]
});

editor.execute(starterKitCommandNames.toggleBold);
editor.commands.toggleItalic();
editor.chain().toggleHeading(2).toggleBold().run();

if (editor.isActive("heading", { level: 2 })) {
  // ...
}
```

### Example: JSON Read/Write
```ts
import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import { starterKitExtension } from "@lexion-rte/starter-kit";

const editor = new LexionEditor({ extensions: [starterKitExtension] });

const nextDoc: JSONDocument = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [{ type: "text", text: "Hello from JSON" }]
    }
  ]
};

editor.setJSON(nextDoc);
const persisted = editor.getJSON();
console.log(persisted);
```

### Example: Subscribe to Changes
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

### Example: Register Custom Command
```ts
import { LexionEditor } from "@lexion-rte/core";
import { starterKitExtension } from "@lexion-rte/starter-kit";

const editor = new LexionEditor({ extensions: [starterKitExtension] });

editor.registerCommand("insertTimestamp", ({ state, dispatch }) => {
  // `dispatch` is undefined when the command is only checked with `editor.can()`.
  if (dispatch) {
    const { from, to } = state.selection;
    dispatch(state.tr.insertText(new Date().toISOString(), from, to));
  }
  return true;
});

editor.can("insertTimestamp"); // true, changes nothing
editor.execute("insertTimestamp");
editor.unregisterCommand("insertTimestamp");
```

## `@lexion-rte/starter-kit`

### Exports
- `StarterKit` / `starterKitExtension`: the bundle; `StarterKit.configure({ heading: { levels: [1, 2] }, strike: false })` configures or disables parts
- Bundle parts, also usable on their own: `History`, `ListKeymap`, `Paragraph`, `Blockquote`, `HorizontalRule`, `Heading`, `CodeBlock`, `Image`, `OrderedList`, `BulletList`, `ListItem`, `Link`, `Italic`, `Bold`, `Code`, `Strike`, `Underline`, `HardBreak`, `BaseKeymap`, `Gapcursor`, `Dropcursor`, `TrailingNode`, `PasteCleanup`
- Word paste: `Image` takes Word desktop images from the clipboard's `text/rtf` (`wordImages`, `maxWordImageBytes`; uploaded with `upload`, or `data:` URLs with `allowBase64`); `replaceWordImages(html, rtf, options)` and `hasLocalImages(html)` on their own. `PasteCleanup` moves Word's block `font-size` onto the text, cleans spreadsheet tables (`spreadsheet`), and takes a style allowlist (`styles`; `HtmlKit` sets `htmlKitPasteStyles`) and a `sanitize(root, { source, html })` hook. With HTML on the clipboard, `Image` no longer uploads the pasted files.
- `@lexion-rte/starter-kit/special-characters`: `SpecialCharacters` (categories, search, `insertSpecialCharacter`) and its data, in a separate entry.
- `HtmlKit`: `StarterKit` plus the HTML options stored content usually needs (image figures, dimensions and base64; text, block and list styles; `TableKit` styles, column widths and figures), each part configurable or `false`
- Opt-in extensions (not in the bundle): `Placeholder`, `TextStyle`, `Color`, `FontFamily`, `FontSize`, `Highlight`, `TextAlign`, `BackgroundColor`, `TextTransform`, `BlockStyles` (`margin-left` indent, `line-height`, class allowlist), `ListStyles` (`list-style-type`, `reversed`), `HtmlSupport` (allow/disallow rules for extra attributes, classes and styles; `htmlSpan`, `html_div`), `Subscript`, `Superscript`, `CodeBlockHighlight`, `Table`, `TableRow`, `TableHeader`, `TableCell`, `TableKit` (the four table nodes with shared `styles` / `scope` / `headerRowsInThead` / `bareCellParagraphs` / `columnWidths` options, and `figure` for `TableFigure` / `TableCaption`), `TableFigure`, `TableCaption`, `ImageFigure`, `ImageFigureImage`, `ImageCaption` (or `Image.configure({ figure: true })`; `dimensions: true` keeps image sizes), `TaskList`, `TaskItem`, `Mention`, `SlashCommands`, `CharacterCount`, `Typography`, `Focus`, `BlurredSelection` (keeps the selection highlighted while the editor is blurred), `FindReplace` (`find(query, { caseSensitive, wholeWord, regex })`, `findNext`, `findPrevious`, `replace(text)`, `replaceAll(text)`, `clearFind`; `getFindState(state)`, `findMatches(doc, query, options?)`), `UniqueId` (`types`, `attributeName`, `generateId`; ids kept unique through split and paste, `data-id` in HTML; `findNodeById(doc, id)`), `FileHandler` (`onPaste` / `onDrop` for pasted and dropped files, `allowedMimeTypes`, `pasteWithHTML`; `isAllowedMimeType(file, allowed)`), `InvisibleCharacters` (`toggleInvisibleCharacters` / `showInvisibleCharacters` / `hideInvisibleCharacters`, `areInvisibleCharactersVisible(state)`, `invisibleCharacterClassNames`), `CommentMark` (comment ids on text ranges; `setComment`, `unsetComment`, `setActiveComment`; `findComments(doc)`, `getCommentIdsAt(state)`), `Ruby` (`<ruby>`/`<rt>` as base / annotation pairs; `setRuby(text)`, `unsetRuby()`), `Video` and `Audio` from `@lexion-rte/starter-kit/media` (video host allowlist with privacy-enhanced embed URLs, `getVideoEmbedUrl(src, options?)`; `setVideo`, `setAudio`), `Mathematics` from `@lexion-rte/starter-kit/mathematics` (`inline_math` / `block_math` with a `latex` attribute, renderer passed by the app; `insertInlineMath`, `insertBlockMath`, `updateMath`), `Emoji` (`:name` suggestions inserting the character, `:shortcode:` replacement; list or lazy loader in `emojis`, data in `@lexion-rte/starter-kit/emoji`; `searchEmojis(list, query, limit?)`), `Details` (`details` / `details_summary` / `details_content` nodes, `open` attribute; `setDetails`, `unsetDetails`, `toggleDetails`), `TableOfContents` (`editor.storage.tableOfContents.headings`, `onUpdate`, `scrollToHeading(idOrIndex)`; `getTableOfContents(doc, options?, cursor?)`)
- Suggestions: `createSuggestionPlugin(options)`, `findSuggestionMatch`
- `starterKitSchema`
- `createStarterKitSchema()`
- `createStarterKitCommands()`
- `starterKitCommandNames`
- `isSafeLinkHref(href, allowedProtocols?)`, `defaultAllowedLinkProtocols`, `linkMarkSpec`, `createLinkMarkSpec(protocols?)`
- `matchUrl(text)`, `urlToHref(url, defaultProtocol?)`, `urlPattern`, `markdownMarkPatterns`
- `isMarkActive`, `isBlockActive`, `findMarkRange` (re-exported from core)

The full list, with options and commands, is in the [Extensions Reference](EXTENSIONS_REFERENCE.md).

### Command Behavior
- `toggleHeading(level)`: sets the selected textblocks to that heading level, or back to paragraphs when they all already are that level. `toggleCodeBlock` works the same way.
- `setImageStyle(placement)`: `"inline"`, an `ImageStyle` or `null` (centered block) for the selected image; converts between inline images and image figures (splitting the paragraph around an inline image; a caption is dropped when going inline). `getImagePlacement(state)` and `getSelectedImage(state)` read the selection.
- `setImageAttributes({ alt?, title? })`: sets the selected image's `alt` / `title` (`null` removes one).
- `setTableAttributes(attributes)` / `setCellAttributes(attributes)`: set several table or cell style attributes (`backgroundColor`, `borderStyle`, `borderColor`, `borderWidth`, `width`, `height`; cells also `padding`, `textAlign`, `verticalAlign`) in one step, on the table at the selection or on every selected cell. `null` removes one. Needs `styles: true`; unknown names or invalid values make it return `false` without changing anything.
- `setLink({ href, title? })`: links the selection, or with an empty selection changes the whole link around the cursor; needs a safe `href` (see below). Returns `false` with a cursor outside a link.
- `insertLink({ href, title?, text? })`: replaces the selection with `text` (default: the `href`) linked to `href`, keeping the formatting at the cursor. Returns `false` for an unsafe `href` or where links are not allowed (code blocks).
- `unsetLink()`: with an empty selection, removes the whole link around the cursor; with a selection, removes links inside it. Returns `false` when there is no link to remove.
- Every command supports `editor.can()` (it never dispatches when `dispatch` is undefined).

### Link Safety
Links only accept `http:`, `https:`, `mailto:` and `tel:` URLs, plus relative URLs and `#fragment` links. The check ignores case, whitespace and control characters (`" JaVaScRiPt:..."` is rejected).
- `setLink` returns `false` for an unsafe `href`.
- Parsed HTML (`fromHTML`, paste) drops links with an unsafe `href` and keeps their text.
- Rendering (`toHTML`, the view) never writes an unsafe `href`, even for documents loaded with `setJSON()`.
- Use `isSafeLinkHref(href, ["https:", "ftp:"])` to validate input against your own allowlist before calling `setLink`.

### Typed Commands
The starter kit registers its commands in the `LexionCommands` interface from `@lexion-rte/core`, so `execute()` and `can()` check arguments: `editor.execute("toggleHeading", "2")` is a type error. Commands that are not declared (or names typed as `string`) accept any arguments. Declare your own with declaration merging:

```ts
declare module "@lexion-rte/core" {
  interface LexionCommands {
    insertMention: [userId: string];
  }
}
```

### Trailing Paragraph
The starter kit keeps an empty paragraph at the end of the document so the cursor can always move below a final heading, list or code block. It is added right after construction, `setJSON()` and extension changes (via `LEXION_INIT_META`) and after edits, and it is never an undo step.

### Command Names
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
- `insertLink`
- `insertHorizontalRule`
- `insertHardBreak`
- `undo`
- `redo`

### Keyboard Shortcuts and Input Rules
`starterKitExtension` binds shortcuts (`Mod-z` undo, `Mod-b` bold, `Mod-Alt-1` heading 1, `Shift-Mod-8` bullet list, ...) and Markdown input rules (`# `, `> `, `- `, `1. `, ```` ``` ````, `---`). The full tables are in the [starter-kit README](../packages/starter-kit/README.md#keyboard-shortcuts).

### Example: Use Starter Kit Commands
```ts
import { LexionEditor } from "@lexion-rte/core";
import { starterKitCommandNames, starterKitExtension } from "@lexion-rte/starter-kit";

const editor = new LexionEditor({ extensions: [starterKitExtension] });

editor.execute(starterKitCommandNames.toggleHeading, 2);
editor.execute(starterKitCommandNames.toggleBold);
editor.execute(starterKitCommandNames.toggleUnderline);
editor.execute(starterKitCommandNames.toggleCodeBlock);
editor.execute(starterKitCommandNames.setLink, {
  href: "https://lexion.dev",
  title: "Lexion"
});
editor.execute(starterKitCommandNames.insertHorizontalRule);
```

## Commercial Features

Commercial feature package APIs are intentionally not documented in this public repository.

The public repo documents only the community package surface. Commercial capabilities are implemented and distributed from private codebases.

## `@lexion-rte/web`

### Exports
- `createLexionWebEditor(options)`
- `LexionWebEditor`
- `injectLexionWebEditorStyles(options?)`
- `lexionWebEditorStyles`
- `EDITOR_REQUIRED_STYLE_ATTRIBUTE` (`PROSEMIRROR_REQUIRED_STYLE_ATTRIBUTE` is a deprecated alias)
- `LexionViewController` (shared view wiring that every adapter uses; use it to build your own adapter)
- `LexionFrameworkNodeView`: framework-agnostic base for node views rendered by a UI framework (used by the React and Vue renderers)
- `DEFAULT_EDITOR_ARIA_LABEL` (`"Rich text editor"`, used when neither `ariaLabel` nor `ariaLabelledBy` is set)

### `LexionWebEditor` Options
- `element: HTMLElement`
- `editor?: LexionEditor` (not destroyed by the adapter)
- `value?` / `defaultValue?: JSONDocument`
- `readOnly?: boolean`
- `ariaLabel?` / `ariaLabelledBy?: string` (the editable area has `role="textbox"` and `aria-multiline="true"`; default label `"Rich text editor"`)
- `injectStyles?: boolean` (default `true`), `styleInjectionOptions?`
- `onChange?(value, editor)`: called only when the document changes; values applied through `value` / `setValue()` / `update()` are not echoed back
- `onReady?(editor)`

### Example: Uncontrolled Editor
```ts
import { createLexionWebEditor } from "@lexion-rte/web";

const webEditor = createLexionWebEditor({
  element: document.getElementById("editor")!,
  onChange: (value) => {
    console.log("changed", value);
  }
});
```

### Example: Controlled Update + Commands
The view subscribes to the editor, so commands run through `execute()` (or directly on a shared `LexionEditor`) update it and fire `onChange`.

```ts
import { LexionEditor } from "@lexion-rte/core";
import { StarterKit, starterKitCommandNames } from "@lexion-rte/starter-kit";
import { createLexionWebEditor } from "@lexion-rte/web";

const editor = new LexionEditor({ extensions: [StarterKit] });
const webEditor = createLexionWebEditor({
  element: document.getElementById("editor")!,
  editor,
  value: initialDoc
});

webEditor.update({ value: externalDoc, readOnly: false });
webEditor.execute(starterKitCommandNames.toggleItalic);
```

### Styling Notes
- The web adapter auto-injects base ProseMirror styles (including `white-space: pre-wrap`) by default.
- Disable this with `injectStyles: false` if your app already includes custom ProseMirror CSS.
- The status bar is styled through CSS classes (`.lexion-editor-status-bar`, `.lexion-editor-status-item`, ...) and `--lexion-status-bar-font-size`, `--lexion-status-bar-color`, `--lexion-status-bar-background`, `--lexion-status-bar-border-color`, `--lexion-status-bar-padding`.

### Status Bar Helpers
- `lexionStatusBarStyles`: status bar stylesheet (zero-specificity `:where()` selectors, themeable with `--lexion-status-bar-*` custom properties). Included in `lexionWebEditorStyles`, so the web, React and Vue adapters inject it.
- `splitStatusBarItems(items)`: groups items into `start` / `end` for rendering (by `align`, default `start`).
- `getStatusBarGroupClassName(align)` / `getStatusBarItemClassName(item)`: class names used by the adapters.
- `lexionStatusBarAppearance`: the status bar class names.

### Example: Custom Adapter with `LexionViewController`
```ts
import { LexionViewController, splitStatusBarItems } from "@lexion-rte/web";

const controller = new LexionViewController({
  element,
  defaultValue,
  ariaLabel: "Message body",
  onChange: (value) => save(value),
  onStatusBarChange: (items) => render(splitStatusBarItems(items))
});

controller.setValue(nextValue); // validated like setJSON(): throws "Invalid document: ..."
controller.can("toggleBold");
controller.setReadOnly(true);
controller.destroy(); // destroys the editor only if the controller created it
```

## `@lexion-rte/ui`

### Exports
- `createLexionToolbar(options)`
- `LexionToolbar`
- `createStarterKitToolbarItems(options?)`
- `createTableToolbarItems(options?)`
- `starterKitToolbarActiveChecks`
- `BubbleMenu`, `FloatingMenu` (extensions that show an element over a selection or next to an empty line), `defaultBubbleMenuShouldShow`, `defaultFloatingMenuShouldShow`, `getRangeRect`
- `createSuggestionMenu(options)`, `lexionSuggestionMenuStyles`, `lexionSuggestionMenuClassName`: popup renderer for `Mention`, `SlashCommands` and `createSuggestionPlugin`
- `createEmojiMenu(options?)`: `createSuggestionMenu` for `Emoji` (emoji and main shortcode per item)
- `DragHandle`, `blockAtCoords`, `injectLexionDragHandleStyles`, `lexionDragHandleStyles`, `lexionDragHandleClassName`
- `createToolbarSeparatorItem(id, state?)`
- **Subpath exports** (smaller bundles when importing individual UI primitives): `@lexion-rte/ui/toolbar`, `@lexion-rte/ui/drag-handle`, `@lexion-rte/ui/floating-menus`, `@lexion-rte/ui/suggestion-menu`, `@lexion-rte/ui/table-of-contents`, `@lexion-rte/ui/svg-icons`
- `lexionToolbarIcons`
- `LexionPopover`, `createPopover(options)`, `lexionPopoverStyles`, `lexionPopoverClassName`: accessible popover (`role="dialog"`) anchored to an element
- From `@lexion-rte/ui/svg-icons`: `lexionToolbarSvgIcons` (inline SVG paths for every built-in icon, for the `svgIcons` option)
- `injectLexionToolbarStyles(options?)`: the toolbar and popover styles; each picker adds its own styles the first time it is used in that document
- `lexionToolbarBaseStyles` (what `injectLexionToolbarStyles` adds), `lexionToolbarStyles` (every style, pickers included, for apps that ship the CSS themselves)
- `lexionToolbarAppearance`

### Toolbar Options
- `element: HTMLElement`
- `editor?: LexionToolbarEditor`
- `items?: LexionToolbarItemInput[]`
- `className?: string`
- `ariaLabel?: string` (default `"Editor toolbar"`)
- `onItemExecute?(event)`
- `autoUpdate?: boolean` (default `true`): update items from the editor after every change (see below).
- `activeChecks?: Record<commandName, (state, args) => boolean>`: extra or replacement pressed-state checks, merged over `starterKitToolbarActiveChecks`.
- `readOnly?: boolean` (default `false`): render every item disabled except those with `enabledWhenReadOnly`; change it with `toolbar.setReadOnly()`.
- `pressedBadge?: boolean | string` (default `false`): visible "ON" badge (or the given text) on pressed buttons.
- `svgIcons?: Record<iconClass, svgPath>`: inline SVG instead of the icon font for the classes it covers.

### Item Options
- `popover?: (context) => { element, label?, initialFocus?, className?, align?, onClose? }`: open an accessible popover anchored to the button instead of running a command; `context.close()` closes it. `toolbar.openItemPopover(id)`, `toolbar.closePopover()`, `toolbar.openPopoverId`.
- `enabledWhenReadOnly?: boolean`: stays usable while the toolbar is read-only.
- `shortcut?: string` (`"Mod-k"`): triggers the item while focus is in the editor; exposed as `aria-keyshortcuts`. Helpers: `matchesShortcut`, `toAriaKeyShortcut`, `formatShortcut`.

### Popover Items
- `createLinkToolbarItem(options?)`: "Link" button (`Mod-k`) with a popover to add (`setLink` / `insertLink`), edit, open or remove (`unsetLink`) the link at the selection. Options: `id`, `state`, `withLabel`, `shortcut`, `labels`, `defaultProtocol`, `protocols`, `markName`. The starter-kit preset uses it unless `linkAttributes` is passed.
- `createImageUrlToolbarItem(options?)`: image-from-URL popover (URL and text alternative) running `command` (default `"setImage"`) with `{ src, alt }`; only `http:`, `https:` and relative URLs.
- `normalizeLinkHref(value, { defaultProtocol?, protocols? })`: typed text to a safe `href` or `null`.
- `createColorToolbarItem({ type?, colors?, columns?, customColor?, labels?, ... })`: font color (or `type: "backgroundColor"`) popover with a palette (`lexionColorPalette`), "Remove color" and a hex field; arrow keys move between swatches.
- `createFindReplaceToolbarItem(options?)`: "Find and replace" button (`Mod-f`) with a popover that searches as you type, steps through matches and replaces them. Needs `FindReplace`. Options: `id`, `state`, `withLabel`, `shortcut`, `replace`, `labels`.
- `createFontSizeToolbarItem({ sizes?, labels?, ... })`: "Default" plus `defaultFontSizes` (9–21 px) or `ptFontSizes` (8–24 pt); the current size is checked and shown on the trigger, also when it is not one of `sizes`.
- `createBlockFormatToolbarItem({ formats?, labels?, ... })`: Paragraph / Heading 1–3 (`defaultBlockFormats`); choosing the current heading keeps it.
- `isActive?: (state, args) => boolean` on items and dropdown options: their own pressed / checked check.
- `createInsertTableToolbarItem({ rows?, cols?, withHeaderRow?, labels?, ... })`: insert-table size grid popover (10 × 10 by default).
- `createTablePropertiesToolbarItem(options?)` / `createCellPropertiesToolbarItem(options?)`: table and cell properties panels (border, background, size, padding, alignment); only changed fields are applied, through `setTableAttributes` / `setCellAttributes` and `setTableFigureAttribute`.
- `createTableContextToolbarItems(options?)`: table toolbar (Column, Row, Merge, properties, caption, delete); `tableMenuShouldShow` for a `BubbleMenu`.
- `createImageToolbarItems(options?)`: image toolbar (in line, wrap left, wrap right, break text, caption, alternative text, size presets); `imageMenuShouldShow` for a `BubbleMenu`.
- `ImageResize` (extension, `minWidth`): mouse/touch corner handles on a selected block image (the figure or its image); previews with a decoration and sets a percentage of the container's content width on release, keeping the figure selected. The figure must be a block box for the preview to show.
- `createTableOfContents({ element, editor, labels?, onSelect?, injectStyles? })`: heading sidebar for `TableOfContents` (`<nav>` of buttons, active heading marked, click scrolls to it); `destroy()`, `refresh()`.
- `createInvisibleCharactersToolbarItem({ id?, state?, withLabel?, label? })`: toggle button for `InvisibleCharacters`, pressed while the marks are visible.
- `createSpecialCharactersToolbarItem({ categories?, columns?, labels?, ... })`: special characters popover (search, category select, keyboard grid) over `editor.storage.specialCharacters`; inserts with `insertSpecialCharacter`.
- `createListPropertiesToolbarItem({ bulletStyles?, orderedStyles?, labels?, ... })`: list style, start number and reversed order panel (`setListStyleType`, `setListStart`, `toggleListReversed`).
- `createEditingToolbarItems({ items?, indent?, labels?, ... })`: indent, outdent, block quote, horizontal line, strikethrough, subscript and superscript buttons; `indent: "list"` uses `sinkListItem` / `liftListItem`.
- `lexionTableColorPalette`, `tableBorderStyles`, `defaultTablePropertiesLabels`, `defaultInsertTableLabels`.
- `lexionPopoverFormStyles`, `lexionFormClassNames`, `defaultLinkPopoverLabels`, `defaultImageUrlPopoverLabels`.
- Default labels for translation: `defaultTextColorLabels`, `defaultBackgroundColorLabels`, `defaultImageToolbarLabels`, `defaultEditingToolbarLabels`, `defaultListPropertiesLabels`, `defaultSpecialCharactersLabels` (pass `labels` with any subset).
- Class names and styles of the pickers, for custom styling: `lexionColorPickerClassNames` / `lexionColorPickerStyles`, `lexionTableGridClassNames` / `lexionTableGridStyles`, `lexionImageResizeClassNames` / `lexionImageResizeStyles`, `lexionSpecialCharactersClassNames` / `lexionEditingItemStyles`.
- `showActiveLabel?: boolean` (dropdowns): the trigger shows the checked option's label.
- `activeLabel?: (state) => string | null` (dropdowns with `showActiveLabel`): the trigger label when no option is checked.
- `active?: boolean` on dropdown options: rendered as `menuitemradio` with `aria-checked`; computed automatically for commands with an active check.

### Automatic Item State
When the editor exposes `state`, `can()` and `subscribe()` (a `LexionEditor`, or an adapter exposing one as `editor`, like `LexionWebEditor`), the toolbar updates itself after every editor change:
- An `enabled` item whose command cannot run (`editor.can()` is `false`) renders disabled, e.g. Undo with no history. Items you set to `disabled` or `hidden` stay that way, so `setItemState()` keeps working.
- Items with a known toggle command get `active` (`aria-pressed`), computed with `isActive` from `@lexion-rte/core`.
- `getItems()` returns the configured values; the automatic state only affects rendering. `setItemActive()` shows until the next editor update. Call `toolbar.refresh()` to recompute on demand, or pass `autoUpdate: false` to manage states yourself.

### Toolbar Item States
- `enabled`
- `disabled`
- `hidden`

Toggle items can also carry `active?: boolean`, which renders `aria-pressed` and the `lexion-toolbar-ui__button--active` class. With a `LexionEditor` it is set automatically (see above); otherwise update it with `toolbar.setItemActive(id, active)` or `toolbar.setItemsActive({ bold: true, italic: false })`.

### Accessibility
- `role="toolbar"` with an `aria-label`; a single Tab stop with `ArrowLeft` / `ArrowRight` / `Home` / `End` navigation.
- Dropdowns open with `ArrowDown` / `Enter` / `Space` (first item) or `ArrowUp` (last item); triggers reference the menu with `aria-controls`; items have `role="menuitem"`, or `menuitemradio` with `aria-checked` when options have a checked state; `Escape` closes the menu and returns focus to the trigger.
- Popovers are `role="dialog"` with an accessible name; focus moves in on open, Tab stays inside, `Escape` returns focus to the button.

### Toolbar Editor Contract
- Required: `execute(command, ...args): boolean`
- Optional: `focus(): void` (used automatically before command execution to keep editor selection behavior consistent)
- Optional, for automatic state: `state`, `can(command, ...args)`, `subscribe(listener)`, `isDestroyed` — or an `editor` property that has them

### Toolbar Item Shapes
- command button item: `id`, `iconClass`, optional `label/title`, `command`, `args`
- dropdown group item: `id`, `iconClass`, optional `label/title`, `items[]`
- dropdown option item: `id`, `iconClass`, `label`, optional `command`, `args`, and `state`
- separator item: `id`, `separator: true`, optional `state`

### Example: Toolbar + Core Command Integration
```ts
import { LexionEditor } from "@lexion-rte/core";
import { starterKitExtension } from "@lexion-rte/starter-kit";
import {
  createStarterKitToolbarItems,
  createToolbarSeparatorItem,
  createLexionToolbar,
  lexionToolbarIcons,
  injectLexionToolbarStyles
} from "@lexion-rte/ui";

injectLexionToolbarStyles();

const editor = new LexionEditor({ extensions: [starterKitExtension] });
const toolbar = createLexionToolbar({
  element: document.getElementById("toolbar")!,
  editor,
  items: [
    ...createStarterKitToolbarItems({ withLabels: false }).slice(0, 5),
    createToolbarSeparatorItem("sep-main"),
    { id: "undo", iconClass: lexionToolbarIcons.undo, title: "Undo", command: "undo" },
    ...createStarterKitToolbarItems({ withLabels: false }).slice(5, 9)
  ]
});

toolbar.disableItem("undo");
toolbar.hideItem("link");
```

### Example: Grouped Dropdown Toolbar
```ts
import { createLexionToolbar, lexionToolbarIcons } from "@lexion-rte/ui";

const toolbar = createLexionToolbar({
  element: document.getElementById("toolbar")!,
  editor,
  items: [
    {
      id: "inline-format",
      iconClass: lexionToolbarIcons.textFormat,
      title: "Inline format",
      items: [
        { id: "bold", iconClass: lexionToolbarIcons.bold, label: "Bold", command: "toggleBold" },
        { id: "italic", iconClass: lexionToolbarIcons.italic, label: "Italic", command: "toggleItalic" },
        { id: "underline", iconClass: lexionToolbarIcons.underline, label: "Underline", command: "toggleUnderline" }
      ]
    }
  ],
  onItemExecute: (event) => {
    // event.groupId is set when the executed item came from a dropdown group
    console.log(event.groupId, event.item.id, event.executed);
  }
});
```

## `@lexion-rte/react`

### Exports
- `LexionEditorView`
- `ReactNodeViewRenderer(Component, options?)`, `NodeViewWrapper`, `NodeViewContent`: render a node with a React component (see the [React README](../packages/react/README.md#node-views-with-react-components))

### Props
`editor?`, `value?`, `defaultValue?`, `onChange?`, `onReady?`, `readOnly?`, `ariaLabel?`, `ariaLabelledBy?`, `injectStyles?` (default `true`), `className?`, `style?`.

- `onChange` fires only when the document changes, including changes from a shared `editor` (e.g. a toolbar). Controlled `value` updates are not echoed back.
- Works under `<StrictMode>`. No internal editor is created when `editor` is passed, and a passed editor is never destroyed by the view.

### Styling Notes
- The React view enforces required ProseMirror `white-space` styling on the editor root to prevent CSS console warnings.
- It injects the editor and status bar stylesheet once per document; opt out with `injectStyles={false}`.

### Example: Uncontrolled
```tsx
import { LexionEditorView } from "@lexion-rte/react";

export const EditorScreen = () => <LexionEditorView defaultValue={doc} />;
```

### Example: Controlled
```tsx
import { useState } from "react";
import type { JSONDocument } from "@lexion-rte/core";
import { LexionEditorView } from "@lexion-rte/react";

export const ControlledEditor = ({ initial }: { initial: JSONDocument }) => {
  const [value, setValue] = useState<JSONDocument>(initial);

  return (
    <LexionEditorView
      value={value}
      onChange={(nextValue) => setValue(nextValue)}
    />
  );
};
```

## `@lexion-rte/vue`

### Exports
- `LexionEditorView`
- `VueNodeViewRenderer(Component, options?)`, `NodeViewWrapper`, `NodeViewContent`: render a node with a Vue component (see the [Vue README](../packages/vue/README.md#node-views-with-vue-components))

### Props
`editor?`, `modelValue?` (`v-model`), `defaultValue?`, `readOnly?`, `ariaLabel?`, `ariaLabelledBy?`, `injectStyles?` (default `true`), `className?`, `style?`. Events: `update:modelValue` and `change` (only when the document changes), `ready`.

### Styling Notes
- The Vue view enforces required ProseMirror `white-space` styling on the editor root to prevent CSS console warnings.
- It injects the editor and status bar stylesheet once per document; opt out with `:inject-styles="false"`.

### Example: Uncontrolled
```vue
<template>
  <LexionEditorView :default-value="doc" />
</template>

<script setup lang="ts">
import { LexionEditorView } from "@lexion-rte/vue";
</script>
```

### Example: Controlled (`v-model`)
```vue
<template>
  <LexionEditorView v-model="value" />
</template>

<script setup lang="ts">
import { ref } from "vue";
import type { JSONDocument } from "@lexion-rte/core";
import { LexionEditorView } from "@lexion-rte/vue";

const value = ref<JSONDocument>(doc);
</script>
```

## `@lexion-rte/vue2`

### Exports
- `LexionEditorComponent`: Vue 2.6 / 2.7 component with `v-model` (HTML string by default, `format="json"` for JSON). Props `extensions`, `readOnly`, `toolbar` (`true`, items or toolbar options), `ariaLabel`, `ariaLabelledBy`, `injectStyles`; events `input`, `ready(editor)`, `focus`, `blur`, `content-loss(report)`; exposes `editor` once mounted. No update loop when the parent writes back the emitted value.
- `LexionVue2Plugin`: `Vue.use(LexionVue2Plugin)` registers `<lexion-editor>`
- `LexionVue2Adapter`
- `createLexionVue2Adapter(options?)`

### Example: Component
```html
<lexion-editor v-model="html" :extensions="[HtmlKit]" toolbar aria-label="Report" />
```

### Example: Vue 2 Options API
```ts
import Vue from "vue";
import type { JSONDocument } from "@lexion-rte/core";
import { createLexionVue2Adapter, type LexionVue2Adapter } from "@lexion-rte/vue2";

export default Vue.extend({
  template: `<div ref="editorHost"></div>`,
  props: {
    value: {
      type: Object as () => JSONDocument | undefined,
      default: undefined
    }
  },
  data() {
    return {
      adapter: null as LexionVue2Adapter | null
    };
  },
  mounted() {
    const host = this.$refs.editorHost as HTMLElement | undefined;
    if (!host) {
      throw new Error("Missing editor host ref");
    }

    this.adapter = createLexionVue2Adapter({
      onChange: (nextValue) => {
        this.$emit("input", nextValue);
      }
    });
    this.adapter.mount(host);
  },
  beforeDestroy() {
    this.adapter?.destroy();
  },
  watch: {
    value(nextValue: JSONDocument | undefined) {
      if (nextValue && this.adapter) {
        this.adapter.update({ value: nextValue });
      }
    }
  }
});
```

## `@lexion-rte/angular`

### Exports
- `LexionAngularAdapter`
- `createLexionAngularAdapter(options?)`

### Example: Component Lifecycle Binding
```ts
import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild } from "@angular/core";
import { createLexionAngularAdapter } from "@lexion-rte/angular";

@Component({
  selector: "app-editor",
  template: `<div #editorHost></div>`
})
export class EditorComponent implements AfterViewInit, OnDestroy {
  @ViewChild("editorHost", { static: true })
  private editorHost!: ElementRef<HTMLElement>;

  private readonly adapter = createLexionAngularAdapter({
    onChange: (value) => {
      console.log("changed", value);
    }
  });

  ngAfterViewInit(): void {
    this.adapter.attach(this.editorHost.nativeElement);
  }

  ngOnDestroy(): void {
    this.adapter.destroy();
  }
}
```

## `@lexion-rte/svelte`

### Exports
- `lexion` (Svelte action)

### Example: Action Usage
```svelte
<script lang="ts">
  import type { JSONDocument } from "@lexion-rte/core";
  import { lexion } from "@lexion-rte/svelte";

  let value: JSONDocument | undefined = undefined;
</script>

<div
  use:lexion={{
    value,
    onChange: (nextValue: JSONDocument) => {
      value = nextValue;
    }
  }}
></div>
```

## `@lexion-rte/solid`

### Exports
- `LexionSolidAdapter`
- `createLexionSolidAdapter(options?)`

### Example: Solid Lifecycle Integration
```tsx
import { createSignal, onCleanup, onMount } from "solid-js";
import { render } from "solid-js/web";
import type { JSONDocument } from "@lexion-rte/core";
import { createLexionSolidAdapter } from "@lexion-rte/solid";

const EditorScreen = () => {
  const [value, setValue] = createSignal<JSONDocument | undefined>(undefined);
  const adapter = createLexionSolidAdapter({
    onChange: (nextValue) => setValue(nextValue)
  });

  let host!: HTMLDivElement;

  onMount(() => {
    adapter.mount(host);
  });

  onCleanup(() => {
    adapter.destroy();
  });

  return (
    <main>
      <div ref={(element) => {
        host = element;
      }} />
      <pre>{JSON.stringify(value(), null, 2)}</pre>
    </main>
  );
};

render(() => <EditorScreen />, document.getElementById("app")!);
```

## `@lexion-rte/astro`

### Exports
- `LexionAstroAdapter`
- `mountLexionAstroEditor(options)`

### Example: Client Mount Script
```astro
---
const editorId = "lexion-editor";
---

<div id={editorId}></div>
<script>
  import { mountLexionAstroEditor } from "@lexion-rte/astro";

  const element = document.getElementById("lexion-editor");
  if (element) {
    const adapter = mountLexionAstroEditor({ element });
    window.addEventListener("beforeunload", () => adapter.destroy(), { once: true });
  }
</script>
```

## `@lexion-rte/next`

### Exports
- `LexionNextEditorView` (same props as the React `LexionEditorView`)
- `ReactNodeViewRenderer`, `NodeViewWrapper`, `NodeViewContent` (re-exported from `@lexion-rte/react`)

### Example: App Router Client Component
```tsx
"use client";

import { LexionNextEditorView } from "@lexion-rte/next";

export default function EditorPage() {
  return <LexionNextEditorView defaultValue={doc} />;
}
```

## `@lexion-rte/nuxt`

### Exports
- `LexionNuxtEditorView` (same props and events as the Vue `LexionEditorView`)
- `VueNodeViewRenderer`, `NodeViewWrapper`, `NodeViewContent` (re-exported from `@lexion-rte/vue`)

### Example: Nuxt `ClientOnly` + `v-model`
```vue
<template>
  <ClientOnly>
    <LexionNuxtEditorView v-model="value" />
  </ClientOnly>
</template>

<script setup lang="ts">
import { ref } from "vue";
import type { JSONDocument } from "@lexion-rte/core";
import { LexionNuxtEditorView } from "@lexion-rte/nuxt";

const value = ref<JSONDocument>(doc);
</script>
```

## `@lexion-rte/image-tools`

### Exports
- `sniffImageType(bytes)`, `checkImageBytes(bytes, options?)`, `imageTypes`, type `ImageType`
- `toDataURL(input, options?)`, `dataURLToBytes(url, options?)`, `dataURLToBlob(url, options?)`, `DEFAULT_MAX_IMAGE_BYTES` (5 MB), types `ImageInput`, `ToDataURLOptions`
- `bytesToBase64(bytes)`, `base64ToBytes(text)`, `blobToBytes(blob)`
- `downscaleImage(blob, options?)` (browser and Electron), type `DownscaleOptions`
- `createBase64Uploader(options?)`: an `upload` function for `Image` that stores images as base64, type `Base64UploaderOptions`
- `extractRtfImages(rtf, options?)`, types `RtfImage`, `ExtractRtfImagesOptions`
- `ImageToolsError` (`code`: `empty`, `too-large`, `unsupported-type`, `type-mismatch`, `invalid-data`, `unavailable`), type `ImageToolsErrorCode`

### Notes
- Types come from the bytes (magic numbers), never from names or declared MIME types; SVG is never accepted. A declared image type that differs from the bytes is rejected.
- Every URL it makes passes `isSafeImageSrc(src, { allowBase64: true })`, which the editor still applies. See the [package README](../packages/image-tools/README.md).

## `@lexion-rte/wproofreader`

### Exports
- `WProofreader`: the extension (`WProofreader.configure({ serviceId, lang, autocorrect, … })`), type `WProofreaderOptions`, `WProofreaderServiceOptions`
- Commands `toggleWProofreader(enabled?)`, `openWProofreaderDialog()`, `openWProofreaderSettings()`
- `getWProofreader(view)`, `isWProofreaderEnabled(state)`, `wproofreaderPluginKey`, types `WProofreaderInstance`, `WProofreaderPluginState`
- `loadWebSpellChecker(options?)`, `WPROOFREADER_BUNDLE_URL`, types `LoadWebSpellCheckerOptions`, `WebSpellCheckerGlobal`
- `createWProofreaderToolbarItems(options?)`, `defaultWProofreaderToolbarLabels`, types `WProofreaderToolbarItem`, `WProofreaderToolbarItemName`, `WProofreaderToolbarItemsOptions`, `WProofreaderToolbarLabels`

### Notes
- One instance per mounted view, started in the browser once the bundle loads and destroyed with the view; disabled while the view is read-only (`disableWhenReadOnly`).
- Needs your own WebSpellChecker license. See the [package README](../packages/wproofreader/README.md) and [WProofreader with Lexion](WPROOFREADER.md).

## `@lexion-rte/tools`

### Exports
- `toHTML(editor, context?)`
- `toText(editor)`
- `fromHTML(editor, html, options?)`: `options` is `{ document?, onContentLoss? }`; `onContentLoss(report)` runs after parsing when the schema dropped text, images, tables, styles or elements (`ContentLossReport`, also from `findContentLoss(source, doc, document)`)
- `fromText(editor, text)`
- `renderHTML(node | fragment)`, `generateHTML(json, extensions | schema)`: HTML without a DOM (`toHTML` falls back to it when there is no `document`)
- From `@lexion-rte/tools/server`: `generateJSON(html, extensions | schema, options?)`, `parseHTML(schema, html, options?)`, `setHTML(editor, html, options?)` (`options.onContentLoss`), `checkHTML(html, extensions | schema)` (the loss report without an editor), `createServerDocument()` (linkedom-based, no jsdom)
- camelCase JSON (ProseMirror JSON with camelCase type names, as several editors store it): `fromCamelCaseJSON(json, options?)`, `toCamelCaseJSON(json, options?)`, `setCamelCaseJSON(editor, json, options?)`, `getCamelCaseJSON(editor, options?)`, type `CamelCaseJSONOptions`, and the name maps `camelCaseNodeNames`, `camelCaseMarkNames`, `camelCaseAttributeNames` (see [Migrating to Lexion](MIGRATING.md)). The names from before 0.3 are deprecated aliases.
- From `@lexion-rte/tools/compare`: `compareHTML(expected, actual, options?)`, `normalizeHTML(html, options?)`, `expandStyle(style)`, `formatHTMLDifferences(result)`, types `CompareHTMLOptions`, `HTMLComparison`, `HTMLDifference`, `HTMLDifferenceKind`: HTML equivalence for round-trip tests, ignoring attribute, class and style order and expanding style shorthands (see the [tools README](../packages/tools/README.md#comparing-html))
- From `@lexion-rte/tools/diff`: `diffDocuments(a, b)`, types `DocumentDiff`, `DocumentChange`, `DocumentChangeType`: changes between two documents of the same schema (`insert`, `delete`, `replace`, `format`, `block`) with ranges in both documents and their text (see the [tools README](../packages/tools/README.md#comparing-documents))
- From `@lexion-rte/tools/markdown`: `toMarkdown(editor, options?)`, `fromMarkdown(editor, markdown, options?)`, `serializeMarkdown(node, options?)`, `parseMarkdown(schema, markdown, options?)`, types `MarkdownOptions`, `MarkdownNodeSpec`, `MarkdownMarkSpec` (see the [tools README](../packages/tools/README.md#markdown))

### Notes
- `toHTML` works everywhere (DOM-free fallback). `fromHTML` needs a `Document`: in the browser the global one, on servers `{ document: createServerDocument() }` or `setHTML` from `@lexion-rte/tools/server`.
- `fromHTML` parses into an inert document (`document.implementation.createHTMLDocument()`), so scripts and inline handlers such as `<img onerror>` never run during parsing. The schema decides what is kept: with the starter kit, `<script>` is dropped and links with an unsafe `href` (`javascript:`, `data:`, ...) lose the link but keep their text.

### Example: Convert Current Document
```ts
import { LexionEditor } from "@lexion-rte/core";
import { starterKitExtension } from "@lexion-rte/starter-kit";
import { fromHTML, fromText, toHTML, toText } from "@lexion-rte/tools";

const editor = new LexionEditor({ extensions: [starterKitExtension] });

fromText(editor, "Hello Lexion\n\nSecond paragraph");
console.log(toText(editor));

fromHTML(editor, "<p><strong>Rich</strong> text</p>");
console.log(toHTML(editor));
```
