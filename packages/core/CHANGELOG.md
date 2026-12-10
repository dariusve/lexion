# @lexion-rte/core

## 0.7.0

### Minor Changes

- 4d8eb40: Performance, bundle-size, and debloat optimizations across the monorepo:

  - **Breaking (`@lexion-rte/core`):** Removed deprecated status-bar rendering helpers and stylesheet (`packages/core/src/status-bar.ts`); import them from `@lexion-rte/web`. Added `editor.setDocument(docNode)`.
  - **Breaking (`@lexion-rte/web` and framework adapters):** Decoupled `@lexion-rte/web` from `@lexion-rte/starter-kit`. Omitting `editor` now creates a minimal core editor (`doc`, `paragraph`, `text`, `hard_break`); pass `new LexionEditor({ extensions: [StarterKit] })` for rich-text features.
  - **Breaking (`@lexion-rte/tools`):** Moved `linkedom`, `markdown-it`, and `prosemirror-markdown` to optional `peerDependencies` so browser-only installs stay lean.
  - **Tree-shaking & subpath exports:** Added `"sideEffects": false` to all pure packages, clean `dist/` builds, and subpath exports for `@lexion-rte/starter-kit` (`/table`, `/find-replace`, `/code-highlight`, `/html-support`, `/text-formatting`) and `@lexion-rte/ui` (`/toolbar`, `/drag-handle`, `/floating-menus`, `/suggestion-menu`, `/table-of-contents`). Compacted inline CSS and rounded SVG icon coordinates (`-22%` gzip on `@lexion-rte/ui/svg-icons`).
  - **Runtime performance:** Cached sorted extension hooks and command proxies in `LexionEditor`; short-circuited selection state helpers; added in-place DOM patching to `LexionToolbar` and status-bar diffing to `LexionWebEditor`; optimized `Placeholder`, `CharacterCount`, `TableOfContents`, `CodeBlockHighlight`, `FindReplace`, `Focus`, `DragHandle`, `FloatingMenu`, and `renderHTML`.

## 0.6.0

### Minor Changes

- 28b5984: `editor.getHTML()` and `editor.setContent(html, options?)` on `LexionEditor`, with the editor's own schema and extensions. The core takes a pluggable converter (`html` option, `setHTMLConverter()`); without one both methods throw a clear error. `@lexion-rte/web` (and so every framework adapter) sets a browser converter on the editors it mounts, and `@lexion-rte/tools/server` exports `serverHTMLConverter` for servers. `createHTMLConverter()` from `@lexion-rte/tools` writes the same HTML as `toHTML`, and both converters honor `onContentLoss`. `setContent()` with an object sets JSON.

## 0.5.0

### Minor Changes

- 70bbcd2: Safe inline CSS in core: `isSafeCssValue`, `parseStyle`, `sanitizeStyle(style, allowlist)`, `serializeStyle`, `isSafeCssDeclaration`, `splitCssTokens` and ready-made value rules (`cssValueRules.color`, `length`, `lengths`, `border`, `borderStyle`, `borderWidth`, `colors`, `lineHeight`, `keywords(...)`) for per-property allowlists. Pure string functions, so browsers and servers (linkedom) give the same result.

  `isSafeCssValue` now lives in `@lexion-rte/core`; `@lexion-rte/starter-kit` re-exports it, so existing imports keep working. It is stricter: besides `;`, braces, escapes, `url()`, `expression()`, `javascript:` and `@import`, it now rejects `var()`, `env()`, `attr()`, `image()`, `image-set()`, `cross-fade()`, `element()`, `paint()`, `data:`/`vbscript:` schemes, comments, `!important`, control characters, unbalanced quotes or brackets, and keywords split by whitespace (`java script:`, `u r l(`). Values that were rejected before are still rejected.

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

- 81e3c49: Paste pipeline:

  - New built-in command `insertContent(content, { format?, asPaste? })`. HTML is parsed in an inert document and limited to the schema. `asPaste: true` goes through `view.pasteHTML` / `view.pasteText`, so `transformPastedHTML`, `handlePaste`, paste rules and the `"paste"` `uiEvent` all apply.
  - New `beforePaste` editor option and extension hook, sync or async. It gets a snapshot of every clipboard type (including `text/rtf` and files), the HTML and text about to be pasted, and an `AbortSignal`. It can replace the content or cancel the paste. The paste lands at the selection the user pasted at, mapped through any changes made while the hooks ran.
  - New `pasteError` event when a `beforePaste` hook throws.

### Patch Changes

- db26cdf: `beforePaste` hooks that return synchronously no longer delay the paste. When no hook changes the content, ProseMirror pastes as usual; the paste waits only once a hook returns a promise. Partial clipboard objects (synthetic events) are tolerated.

## 0.4.0

### Minor Changes

- 1931628: Chainable commands, `isActive()` and `getAttributes()` (#7).

  - `editor.chain().toggleHeading(2).toggleBold().run()`: each step runs on the state the previous one produced and the chain is dispatched as one transaction (one update event, one undo step). `command(name, ...args)` adds any registered command.
  - `editor.commands.toggleBold()`: typed command methods from `LexionCommands`.
  - `editor.can()` without arguments: dry-run commands and chains (`can().toggleBold()`, `can().chain()…run()`). `can(name, ...args)` is unchanged.
  - `editor.isActive(name, attrs?)` and `editor.getAttributes(name)` for nodes and marks, plus state-level `isActive`, `getAttributes`, `isMarkActive`, `isBlockActive`, `getSelectedTextblocks` and `findMarkRange` exports. `isMarkActive` now accepts attributes and `isBlockActive` counts a node selection.
  - starter-kit: `isMarkActive`, `isBlockActive`, `findMarkRange` are now re-exported from core.
  - ui: the toolbar's automatic active state uses core `isActive`.

- adb6826: Tiptap-style extension authoring (#5).

  - New `Extension.create`, `Node.create` and `Mark.create` factories with `addOptions`, `addStorage`, `addGlobalAttributes`, `addCommands`, `addEditorPlugins`, `addStatusBarItems`, `onCreate`, `onDestroy` and (nodes/marks) `spec` hooks. They return a `LexionExtensionDefinition`, a regular `LexionExtension`.
  - `definition.configure(options)` returns a copy with options deep-merged; `definition.extend(config)` returns a new definition whose hooks can call the original through `parent` and inherit the ones they do not define.
  - New `LexionExtension.storage` factory and `editor.storage` (typed through the `LexionStorage` interface). Storage is created per editor, follows `use()` / `removeExtension()`, and `definition.storageOf(editor)` returns it typed.
  - New `LexionExtension.globalAttributes`: add attributes (default, `parseDOM`, `renderDOM`) to node and mark types defined by other extensions, such as `textAlign` on paragraphs and headings. `editor.use()` rejects extensions that set it.

- 2c2d7cf: Extension hooks and editor events (#8).

  - core: new `LexionExtension` hooks `keyboardShortcuts`, `inputRules`, `pasteRules`, `nodeViews`, `onUpdate`, `onSelectionUpdate`, `onTransaction`, `onFocus`, `onBlur`, and the matching factory hooks (`addKeyboardShortcuts`, `addInputRules`, `addPasteRules`, `addNodeView`, `on*`). Node views reach every adapter's view through plugin props, with no adapter changes.
  - core: `PasteRule`, `markPasteRule` and `createPasteRulesPlugin`; `InputRule`, `textblockTypeInputRule`, `wrappingInputRule`, `undoInputRule` are re-exported.
  - core: `editor.on(event, handler)` / `off()` with `create`, `transaction`, `selectionUpdate`, `update`, `focus`, `blur`, `destroy`; `editor.view`, `editor.isFocused`, and a built-in `focus(position?)` command (works in chains).
  - core: an internal plugin is now always first in `editor.state.plugins`; extension storage is created before the extension's plugins, so plugin hooks can read it. New dependencies: `prosemirror-inputrules`, `prosemirror-keymap`, `prosemirror-view`.
  - starter-kit: extensions use the new hooks instead of building keymap and input rule plugins; `BaseKeymap` binds `Backspace` to undo the last input rule first. Within `History`, the key bindings plugin now precedes the history plugin. `prosemirror-keymap` is no longer a dependency.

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

- d736241: Compose the editor schema from multiple extensions (#4).

  - New `LexionExtension.nodes` / `marks`: node and mark specs an extension adds to the editor schema. Any number of extensions can contribute; core appends them to the base schema (the `schema` option, the single full-`schema` extension, or the core schema). Defining an existing node or mark name throws instead of silently replacing it.
  - New `LexionExtension.priority` (default `100`, `DEFAULT_EXTENSION_PRIORITY`): higher priorities add their specs first and run their editor plugins first. Equal priorities keep registration order, so existing setups are unchanged.
  - New exports `composeSchema(extensions, explicitSchema?)` and `sortExtensionsByPriority(extensions)`.
  - `editor.use()` now also rejects extensions that set `nodes` or `marks` (the schema is fixed at construction).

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

## 0.3.0

### Minor Changes

- 4ecf830: `can()`, typed commands, document validation, and state that survives extension changes.

  - **Breaking (types):** `EditorCommandContext.dispatch` is now optional. It is `undefined` when a command runs through the new `editor.can()`. Command handlers must call `dispatch?.(tr)` (or check `if (dispatch)`) and return whether they could run. ProseMirror commands (`toggleMark`, `setBlockType`, ...) already handle this.
  - New `editor.can(command, ...args)`: runs the handler without `dispatch`, so it never changes state. Returns `false` for unknown commands instead of throwing. Also added to the `LexionEditor` interface.
  - New `LexionCommands` interface and `LexionCommandArgs` type. Extensions declare `name → argument tuple` with declaration merging and `execute()` / `can()` are type-checked against it; names that are not declared (or typed as `string`) keep accepting any arguments.
  - **Behavior change:** documents are validated. The `doc` option and `setJSON()` throw `Invalid document: <reason>` for JSON the schema does not allow (before, `Node.fromJSON` accepted e.g. text directly in `doc`). A rejected `setJSON()` leaves the state and listeners untouched. New `parseJSONDocument(schema, json)` exposes the same check.
  - **Behavior change:** `use()` and `removeExtension()` reconfigure the state instead of recreating it, so undo history, selection, stored marks and the state of the other plugins are kept. Each extension's plugins are created once and reused. If an extension's `onCreate` throws in `use()`, its `onDestroy` is called before rolling back.
  - New `LEXION_INIT_META` (`"lexion:init"`): after construction, `setJSON()` and extension changes, core applies one transaction with this meta (and `addToHistory: false`) so plugins can normalize the document immediately. `setJSON` / `extensions` update events report `docChanged` against the normalized document.

### Patch Changes

- 52e08ff: Relicense the community packages from GPL-3.0-or-later to MIT, so they can be used in proprietary applications. Each package now ships its own `LICENSE` file. Earlier releases keep their GPL license. Premium packages and services remain available under separate commercial terms.
- 584ab35: Headless core: the status bar rendering helpers move to `@lexion-rte/web`.

  - `lexionStatusBarStyles`, `lexionStatusBarAppearance` (class names only), `splitStatusBarItems`, `getStatusBarGroupClassName`, `getStatusBarItemClassName` and the `LexionStatusBarAppearance` / `LexionStatusBarGroups` types are now exported from `@lexion-rte/web`. React and Vue import them from there.
  - **Deprecated** in `@lexion-rte/core`: the same exports. They keep working (core keeps copies because it cannot depend on `web`) for at least one minor version.
  - Core keeps the data-only API: `getStatusBarItems()`, `LexionStatusBarItem`, the `branding` option, `resolveBrandingStatusItem`, `lexionBrandingStatusItem` and `LEXION_BRANDING_CLASS_NAME`. Branding stays on by default.

- 350bf23: Internal dependencies are published as compatible ranges (`workspace:^` → `^x.y.z`) instead of exact versions, so e.g. `@lexion-rte/vue2` no longer pins an older `@lexion-rte/web` than the latest compatible release.

## 0.2.0

### Minor Changes

- 785eb57: Add editor change events and make adapters react to them.

  **`@lexion-rte/core`**

  - New `editor.subscribe(listener)` returns an unsubscribe function. Listeners receive `{ editor, source, transaction, previousState, state, docChanged }` after dispatched transactions (including `execute()`), `setJSON()`, and extension add/remove. Listeners are cleared on `destroy()`.
  - New `editor.removeExtension(key)` and `editor.isDestroyed`.
  - **Deprecated:** `removePlugin(key)` (use `removeExtension`), the `plugins` option (use `extensions`) and the `LexionPlugin` type (use `LexionExtension`). They keep working.
  - **Behavior change:** `use(extension)` now throws when the extension provides a `schema`. Before, the schema was silently ignored. Pass schema-providing extensions to the constructor.
  - **Behavior change:** `state`, `doc` and `getJSON()` now throw on a destroyed editor, like the other members.

  **Adapters (`web`, `react`, `vue`, and everything built on `web`)**

  - Views now update when the shared editor changes from outside the view, e.g. `editor.execute()` from a toolbar or another view.
  - `onChange` / `update:modelValue` fire only when the document changes, not on selection-only changes or commands that did nothing. Values applied through the controlled `value` / `modelValue` are not echoed back.
  - Controlled values are compared by reference and `Node.eq()` instead of `JSON.stringify` on every transaction.
  - React: the internal editor is created and destroyed in the same effect, so `<LexionEditorView>` works under `<StrictMode>`. No internal editor is created when `editor` is passed.

- 785eb57: Rename ProseMirror-branded public names to neutral ones.

  - `LexionExtension.prosemirrorPlugins` → `editorPlugins`. The old field still works but is deprecated; `editorPlugins` wins when both are set.
  - `PROSEMIRROR_REQUIRED_STYLE_ATTRIBUTE` → `EDITOR_REQUIRED_STYLE_ATTRIBUTE`. The old export remains as a deprecated alias.

- 785eb57: Shared view controller, accessibility, and themeable status bar.

  - **New `LexionViewController`** in `@lexion-rte/web`: the single implementation of view wiring that every adapter now uses (editor subscription, controlled-value sync, change emission, read-only state, ARIA attributes, stylesheet injection). `@lexion-rte/react` and `@lexion-rte/vue` now depend on `@lexion-rte/web`.
  - **Accessibility:** the editable area has `role="textbox"`, `aria-multiline` and `aria-readonly`. Every adapter accepts `ariaLabel` / `ariaLabelledBy`.
  - **Status bar:** it is now styled with CSS classes from an injected stylesheet (`lexionStatusBarStyles`, zero-specificity `:where()` selectors, `--lexion-status-bar-*` custom properties) instead of inline styles, so it can be themed. The font size went from 7.5px to 11px, and `text-wrap-mode` was replaced with `white-space: nowrap`. React and Vue now inject the stylesheet too; opt out with `injectStyles: false`.
  - **Branding:** the new `LexionEditorOptions.branding` option hides (`false`) or customizes (`{ text, align, className, style }`) the "Powered by lexion" status bar item.
  - New core helpers: `splitStatusBarItems`, `getStatusBarGroupClassName`, `getStatusBarItemClassName`, `resolveBrandingStatusItem`. `lexionStatusBarAppearance.style` / `groupStyles` are deprecated.

## 0.1.5

### Patch Changes

- 1d74f2e: Introduce the open-core package split for Lexion.

  Community editing features now ship in `@lexion-rte/starter-kit`, while commercial-only capabilities move behind private package boundaries. Public documentation and package metadata now describe the dual-license/open-core model consistently.

  Migration note:

  - replace imports from `@lexion-rte/extensions` with `@lexion-rte/starter-kit` for starter-kit commands and extensions
  - use the new package/docs structure for community versus commercial features going forward

## 0.1.4

### Patch Changes

- Add a shared Lexion framework overview and logo at the top of each package README.

## 0.1.3

### Patch Changes

- Release `0.1.3` with framework-native adapter samples and documentation alignment.

  - Add runnable sample apps for each adapter package in `apps/*-sample`.
  - Ensure adapter and extension docs use real framework code style (React JSX, Vue SFC, Vue 2 Options API, Angular component lifecycle, Svelte action/component usage, Solid JSX).
  - Update guides and task tracking to reflect the full adapter sample matrix and framework-accurate examples.

## 0.1.2

### Patch Changes

- Refresh package metadata links and expand package-level README documentation.

## 0.1.1

### Patch Changes

- Update package metadata and documentation for the `@lexion-rte` package set.

  - Align repository/homepage/bugs metadata with the current GitHub repository owner.
  - Add package-level README files with package purpose and usage examples.
