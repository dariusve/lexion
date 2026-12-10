# @lexion-rte/ui

## 0.7.0

### Minor Changes

- 4d8eb40: Performance, bundle-size, and debloat optimizations across the monorepo:

  - **Breaking (`@lexion-rte/core`):** Removed deprecated status-bar rendering helpers and stylesheet (`packages/core/src/status-bar.ts`); import them from `@lexion-rte/web`. Added `editor.setDocument(docNode)`.
  - **Breaking (`@lexion-rte/web` and framework adapters):** Decoupled `@lexion-rte/web` from `@lexion-rte/starter-kit`. Omitting `editor` now creates a minimal core editor (`doc`, `paragraph`, `text`, `hard_break`); pass `new LexionEditor({ extensions: [StarterKit] })` for rich-text features.
  - **Breaking (`@lexion-rte/tools`):** Moved `linkedom`, `markdown-it`, and `prosemirror-markdown` to optional `peerDependencies` so browser-only installs stay lean.
  - **Tree-shaking & subpath exports:** Added `"sideEffects": false` to all pure packages, clean `dist/` builds, and subpath exports for `@lexion-rte/starter-kit` (`/table`, `/find-replace`, `/code-highlight`, `/html-support`, `/text-formatting`) and `@lexion-rte/ui` (`/toolbar`, `/drag-handle`, `/floating-menus`, `/suggestion-menu`, `/table-of-contents`). Compacted inline CSS and rounded SVG icon coordinates (`-22%` gzip on `@lexion-rte/ui/svg-icons`).
  - **Runtime performance:** Cached sorted extension hooks and command proxies in `LexionEditor`; short-circuited selection state helpers; added in-place DOM patching to `LexionToolbar` and status-bar diffing to `LexionWebEditor`; optimized `Placeholder`, `CharacterCount`, `TableOfContents`, `CodeBlockHighlight`, `FindReplace`, `Focus`, `DragHandle`, `FloatingMenu`, and `renderHTML`.

### Patch Changes

- Updated dependencies [4d8eb40]
  - @lexion-rte/core@0.7.0
  - @lexion-rte/starter-kit@0.8.0

## 0.6.1

### Patch Changes

- c84ec01: `ImageResize`: dragging a corner handle now resizes the image as the pointer moves, and the figure stays selected afterwards.

  - The drag preview is a decoration. Before, it wrote the figure's `style` directly, which ProseMirror read back as an edit: the preview was reverted and the figure's node selection was lost.
  - The width is a percentage of the container's content box (without its padding), so the saved width matches the width on screen. Before, each release shrank the image slightly.
  - A click on a handle without dragging changes nothing, and the click that ends a drag no longer selects the text under it.
  - The handles also show when the figure's image is selected (the first click on an image), or the cursor is in the figure outside the caption.

  `setImageFigureAttribute`, `setImageStyle` and `setImageAttributes` keep a selected image figure (or its image) selected. With `Image.configure({ figure: true, upload })`, pasted, dropped and `uploadImage` files are inserted as image figures, so they can be captioned and resized.

- Updated dependencies [c84ec01]
  - @lexion-rte/starter-kit@0.7.1

## 0.6.0

### Minor Changes

- 10cac49: `Emoji` extension: `:name` emoji suggestions that insert the character itself (no node), and typed `:shortcode:` replacement. The emoji list can be loaded on first use: `@lexion-rte/starter-kit/emoji` is a new entry with nearly 400 common emoji and their shortcodes. `searchEmojis(list, query)` ranks matches. `createEmojiMenu()` in `@lexion-rte/ui` is the suggestion menu set up for emoji.
- 9e22847: Find and replace. The starter-kit `FindReplace` extension adds `find(query, { caseSensitive, wholeWord, regex })`, `findNext`, `findPrevious`, `replace`, `replaceAll` and `clearFind`, highlights matches, and exposes `getFindState(state)` and `findMatches(doc, query)`. `@lexion-rte/ui` adds `createFindReplaceToolbarItem()`, a search box opened with `Mod-f`, and `@lexion-rte/web` styles the match highlights.
- 0a237f9: Font size dropdown: `ptFontSizes` (8, 9, 10, 11, 12, 14, 16, 18, 24 pt) to pass as `sizes`, and the trigger now shows the current size even when it is not one of the options (for example `13.5pt` from stored content).

  Dropdown items take `activeLabel(state)`: with `showActiveLabel`, the label shown on the trigger when no option is checked.

- 4a6cbe8: `InvisibleCharacters` extension: shows spaces, non-breaking spaces, hard breaks and paragraph ends as marks drawn by CSS (`--lexion-invisible-characters-color` in the web stylesheet), never part of the document or its HTML. Commands `toggleInvisibleCharacters`, `showInvisibleCharacters` and `hideInvisibleCharacters`; `areInvisibleCharactersVisible(state)`. `createInvisibleCharactersToolbarItem()` in `@lexion-rte/ui` is the toggle button.
- 9299809: `TableOfContents` extension: the document's headings in `editor.storage.tableOfContents.headings` (level, text, position, index, `UniqueId` id when present, and whether the cursor is in the section), `onUpdate` when the list changes, and a `scrollToHeading(idOrIndex)` command. `getTableOfContents(doc)` builds the list from any document. `createTableOfContents()` in `@lexion-rte/ui` renders it as a sidebar.

### Patch Changes

- 5648007: The default drag handle styles now hide the handle when it is hidden. Before, `display: flex` overrode the `hidden` attribute, so the handle stayed visible in read-only editors, after edits, and when the pointer left the editor.
- Updated dependencies [c356ad4]
- Updated dependencies [7fd925b]
- Updated dependencies [8be4dbf]
- Updated dependencies [1f1f984]
- Updated dependencies [28b5984]
- Updated dependencies [10cac49]
- Updated dependencies [92be512]
- Updated dependencies [9e22847]
- Updated dependencies [96c652b]
- Updated dependencies [4a6cbe8]
- Updated dependencies [aff5bb5]
- Updated dependencies [14313ad]
- Updated dependencies [0f33f89]
- Updated dependencies [f290b45]
- Updated dependencies [9299809]
- Updated dependencies [3575ffa]
  - @lexion-rte/starter-kit@0.7.0
  - @lexion-rte/core@0.6.0

## 0.5.0

### Minor Changes

- f60422f: Text style controls:

  - `createColorToolbarItem()`: font color and (with `type: "backgroundColor"`) font background color popovers with a default palette (`lexionColorPalette`, in the common `hsl(0,75%,60%)` format), "Remove color" and a hex field. The current color is pressed, and arrow keys move between swatches.
  - `createFontSizeToolbarItem()`: a dropdown with "Default" and 9–21 px sizes; the size at the selection is checked and shown on the trigger.
  - `createBlockFormatToolbarItem()`: Paragraph / Heading 1–3, showing the current format; choosing the current heading keeps it.
  - Items and dropdown options accept `isActive(state, args)`, their own pressed / checked check.
  - Popovers skip `tabindex="-1"` elements when keeping Tab inside, so a grid with one Tab stop no longer lets focus escape.

- aa4a128: Special characters picker, list properties and editing buttons:

  - `createSpecialCharactersToolbarItem()`: search, category select and a keyboard grid over the `SpecialCharacters` extension's categories (or your own `categories`). Each character is named by its title and the number of matches is announced.
  - `createListPropertiesToolbarItem()`: list style, start number and reversed order for the list around the cursor, through the `ListStyles` commands. Only changed values are applied, as one undo step.
  - `createEditingToolbarItems()`: Decrease indent, Increase indent, Block quote, Horizontal line, Strikethrough, Subscript and Superscript, with pressed states. `indent: "list"` works without `BlockStyles`.
  - `lexionFormClassNames.checkbox` for checkbox rows in popover forms.

- 122e9eb: Image toolbar:

  - `createImageToolbarItems()`: In line / Wrap text left / Wrap text right / Break text (with the current placement pressed), caption toggle, an alternative text popover (empty means `alt=""`), and size presets (Original, 25%, 50%, 75%) as the keyboard path for resizing. `imageMenuShouldShow` is for a `BubbleMenu`.
  - `ImageResize`: mouse and touch corner handles on a selected block image. The document changes once, on release, with a percentage width.
  - New icons: `imageInline`, `imageWrapLeft`, `imageWrapRight`, `imageBreakText`, `altText`, `imageSize`.

- e0518d5: Link and image-from-URL popovers:

  - `createLinkToolbarItem()`: a "Link" button (`Mod-k`) whose popover adds, edits, opens (new tab, `noopener`) or removes the link at the selection. Typed addresses get `https://` or `mailto:` (`normalizeLinkHref`), and links outside the allowed protocols are refused with an announced error. Labels can be translated.
  - `createImageUrlToolbarItem()`: asks for an image URL and a text alternative; only `http:`, `https:` and relative URLs are accepted. Runs `setImage` by default (`command: "insertImageFigure"` for block images).
  - Items accept a `shortcut` (`"Mod-k"`) that triggers them while focus is in the editor, shown in the tooltip and as `aria-keyshortcuts`.
  - `createStarterKitToolbarItems()` now has one `link` item with the popover instead of `set-link` / `unset-link` with a placeholder `href`. Pass `linkAttributes` to keep the old buttons.

- bf30e31: Table UI:

  - `createInsertTableToolbarItem()`: an insert-table size grid (10 × 10 by default) driven by mouse or arrow keys, with a `withHeaderRow` option (default `true`).
  - `createTablePropertiesToolbarItem()` / `createCellPropertiesToolbarItem()`: table and cell properties panels (border style, color and width, background, width, height, padding, alignment). They are prefilled from the selection, apply only changed fields in one step, validate values with the HTML writer's rules, and offer the default palette in the table color format (`lexionTableColorPalette`).
  - `createTableContextToolbarItems()`: a table toolbar (Column, Row and Merge menus, properties, caption toggle, delete), with `tableMenuShouldShow` for a `BubbleMenu`.
  - New icons: `tableProperties`, `cellProperties`.

- 88aa9d6: Smaller bundles for apps that do not use every picker. The package declares `"sideEffects": false`, so bundlers drop unused modules. `injectLexionToolbarStyles()` now adds only the toolbar and popover styles (new export `lexionToolbarBaseStyles`); the color, table, special characters, list properties and image resize pickers add their own styles the first time they are used, in documents where `injectLexionToolbarStyles()` ran. `lexionToolbarStyles` still holds every style, for apps that ship the CSS themselves. A toolbar with the starter-kit items is about 2 kB smaller gzipped.
- d4040f0: Toolbar primitives for the editing UI:

  - `readOnly` option and `toolbar.setReadOnly()`: every item renders disabled (the toolbar gets `aria-disabled`), open popovers close, and items with `enabledWhenReadOnly` stay usable. Configured item states are kept.
  - Popovers: an item with `popover` opens an accessible `role="dialog"` anchored to its button (focus moved in, Tab kept inside, `Escape` returns focus, closes on an outside click). `LexionPopover` / `createPopover()` is the same primitive for use outside the toolbar.
  - Dropdowns: `aria-controls` on the trigger, `Enter` / `Space` open on the first item and `ArrowUp` on the last, options with `active` render as `menuitemradio` with `aria-checked` (computed from the editor for known commands), and `showActiveLabel` shows the checked option on the trigger.
  - `pressedBadge` option: a visible "ON" (or custom text) on pressed buttons, in addition to `aria-pressed`.
  - Icons: new `lexionToolbarIcons` keys for the upcoming items (colors, font size, alignment, sub/superscript, special characters, image, caption, list properties…), the dropdown caret is an icon, and `@lexion-rte/ui/svg-icons` exports `lexionToolbarSvgIcons` for the new `svgIcons` option, which draws inline SVG instead of loading the Remix Icon font.

- 50ee830: New package `@lexion-rte/wproofreader`: WebSpellChecker's WProofreader (spelling and grammar checking) as one extension, `WProofreader.configure({ serviceId, lang })`. It loads the bundle once per page in the browser only, starts an instance on every mounted view and destroys it with the view (so every adapter works, including when a framework re-creates the view), and disables WProofreader while the view is read-only. Commands `toggleWProofreader`, `openWProofreaderDialog` and `openWProofreaderSettings`; `createWProofreaderToolbarItems()` for the `@lexion-rte/ui` toolbar; `getWProofreader(view)`, `isWProofreaderEnabled(state)` and `loadWebSpellChecker()`. Options for self-hosted servers, CSP nonces and custom loading. Bring your own WebSpellChecker license. `@lexion-rte/ui` adds the `spellCheck` and `proofread` icons.

### Patch Changes

- Updated dependencies [88782a8]
- Updated dependencies [db9d7eb]
- Updated dependencies [70bbcd2]
- Updated dependencies [e0b92c6]
- Updated dependencies [122e9eb]
- Updated dependencies [37a7ad1]
- Updated dependencies [cd3e208]
- Updated dependencies [e0518d5]
- Updated dependencies [14d417c]
- Updated dependencies [81e3c49]
- Updated dependencies [db26cdf]
- Updated dependencies [494f8eb]
- Updated dependencies [bf30e31]
- Updated dependencies [b9074ee]
- Updated dependencies [a92ab46]
- Updated dependencies [c5d4d0a]
- Updated dependencies [db26cdf]
  - @lexion-rte/starter-kit@0.6.0
  - @lexion-rte/core@0.5.0

## 0.4.0

### Minor Changes

- 6697a45: `BubbleMenu` and `FloatingMenu` (#18).

  - `BubbleMenu`: shows any element (e.g. a `LexionToolbar`) over a focused text selection, above it by default and flipping below when there is no room.
  - `FloatingMenu`: shows an element next to an empty top-level line.
  - Options: `element`, `shouldShow`, `placement`, `offset`. Focus moving into the menu keeps it open. Both work with `editor.use()` / `removeExtension()` for framework components; `.extend({ name })` allows several.
  - Helpers `defaultBubbleMenuShouldShow`, `defaultFloatingMenuShouldShow`, `getRangeRect`. New dependencies: `prosemirror-state`, `prosemirror-view`.

- 1b0791f: Suggestions, mentions and slash commands (#17).

  - starter-kit: `createSuggestionPlugin` (trigger character, query, decoration, async items with stale-result dropping, Escape to dismiss, renderer hooks `onStart` / `onUpdate` / `onExit` / `onKeyDown`, `allowSpaces`, `allowedPrefixes`, `startOfLine`, `allow`) and `findSuggestionMatch`.
  - starter-kit: `Mention` node (`id`, `label`; `@label` text; parses `span[data-mention]`) and `SlashCommands` extension with `defaultSlashCommandItems` (Text, Headings 1–3, lists, Quote, Code block, Divider) and `filterSlashCommandItems`. Neither is part of `StarterKit`.
  - ui: `createSuggestionMenu`, a framework-agnostic popup renderer (keyboard navigation, click, `listbox` semantics, CSS variables).
  - core: built-in `deleteRange({ from, to })` command.
  - starter-kit is now compiled with the DOM lib.

- 850f6c5: Tables (#14): `Table`, `TableRow`, `TableHeader` and `TableCell` on `prosemirror-tables` with `insertTable`, row/column add and delete, merge/split, header toggles, `setCellAttribute`, cell navigation (`Tab` adds a row at the end), deleting a fully selected table, cell selection (`CellSelection`) and column resizing. The web stylesheet styles tables; `@lexion-rte/ui` adds `createTableToolbarItems()`.
- 05049e9: Utility extensions (#19): `CharacterCount` (character and word counts in `editor.storage.characterCount`, optional `limit`, status bar item), `Typography` (dashes, ellipsis, smart quotes, arrows, ©/®/™, fractions, ±, ≠, ≤, ≥, «», ×; each configurable) and `Focus` (`has-focus` class on the nodes holding the selection) in starter-kit; `DragHandle` in ui (drag a top-level block by a handle beside it, `onNodeChange`, default styles).

### Patch Changes

- 1931628: Chainable commands, `isActive()` and `getAttributes()` (#7).

  - `editor.chain().toggleHeading(2).toggleBold().run()`: each step runs on the state the previous one produced and the chain is dispatched as one transaction (one update event, one undo step). `command(name, ...args)` adds any registered command.
  - `editor.commands.toggleBold()`: typed command methods from `LexionCommands`.
  - `editor.can()` without arguments: dry-run commands and chains (`can().toggleBold()`, `can().chain()…run()`). `can(name, ...args)` is unchanged.
  - `editor.isActive(name, attrs?)` and `editor.getAttributes(name)` for nodes and marks, plus state-level `isActive`, `getAttributes`, `isMarkActive`, `isBlockActive`, `getSelectedTextblocks` and `findMarkRange` exports. `isMarkActive` now accepts attributes and `isBlockActive` counts a node selection.
  - starter-kit: `isMarkActive`, `isBlockActive`, `findMarkRange` are now re-exported from core.
  - ui: the toolbar's automatic active state uses core `isActive`.

- Updated dependencies [1931628]
- Updated dependencies [24192ad]
- Updated dependencies [adb6826]
- Updated dependencies [2c2d7cf]
- Updated dependencies [3150fbb]
- Updated dependencies [42b4e09]
- Updated dependencies [e20819f]
- Updated dependencies [238fd47]
- Updated dependencies [a6d3557]
- Updated dependencies [d736241]
- Updated dependencies [c615236]
- Updated dependencies [1b0791f]
- Updated dependencies [850f6c5]
- Updated dependencies [e6aa389]
- Updated dependencies [d664c12]
- Updated dependencies [05049e9]
  - @lexion-rte/core@0.4.0
  - @lexion-rte/starter-kit@0.5.0

## 0.3.0

### Minor Changes

- 4ecf830: The toolbar updates enabled and pressed states from the editor.

  - **Behavior change:** with an editor that exposes `state`, `can()` and `subscribe()` (a `LexionEditor`, or an adapter exposing one as `editor`, like `LexionWebEditor`), the toolbar subscribes and, after every change, renders `enabled` items whose command cannot run as disabled (e.g. Undo with no history) and sets `active` / `aria-pressed` for known toggle commands (marks via `isMarkActive`, block types via `isBlockActive`). Opt out with `autoUpdate: false`.
  - Manual states keep working: items set to `disabled` / `hidden` stay that way, `getItems()` returns the configured values, and `setItemActive()` shows until the next editor update.
  - New options `autoUpdate` and `activeChecks`, new `toolbar.refresh()`, and new exports `starterKitToolbarActiveChecks`, `LexionToolbarActiveCheck`, `LexionToolbarStateSource`.

### Patch Changes

- 52e08ff: Relicense the community packages from GPL-3.0-or-later to MIT, so they can be used in proprietary applications. Each package now ships its own `LICENSE` file. Earlier releases keep their GPL license. Premium packages and services remain available under separate commercial terms.
- 350bf23: Internal dependencies are published as compatible ranges (`workspace:^` → `^x.y.z`) instead of exact versions, so e.g. `@lexion-rte/vue2` no longer pins an older `@lexion-rte/web` than the latest compatible release.
- Updated dependencies [4ecf830]
- Updated dependencies [52e08ff]
- Updated dependencies [4ecf830]
- Updated dependencies [4ecf830]
- Updated dependencies [584ab35]
- Updated dependencies [350bf23]
  - @lexion-rte/core@0.3.0
  - @lexion-rte/starter-kit@0.4.0

## 0.2.0

### Minor Changes

- 785eb57: Toolbar accessibility and module split.

  - `role="toolbar"` with an `aria-label` (new `ariaLabel` option), one Tab stop, and `ArrowLeft` / `ArrowRight` / `Home` / `End` navigation.
  - Dropdown menus are keyboard operable: `ArrowDown` opens and focuses the first item, items have `role="menuitem"`, and `Escape` returns focus to the trigger.
  - New `active` item field, plus `setItemActive()` / `setItemsActive()`. Toggle buttons expose `aria-pressed` and a `--active` class.
  - Visible `:focus-visible` outline.
  - Internal: `src/index.ts` was split into modules. The public exports are unchanged.

### Patch Changes

- Updated dependencies [785eb57]
- Updated dependencies [785eb57]
- Updated dependencies [785eb57]
- Updated dependencies [785eb57]
  - @lexion-rte/core@0.2.0
  - @lexion-rte/starter-kit@0.3.0

## 0.1.1

### Patch Changes

- Preserve editor selection while using toolbar buttons by preventing pointer/mouse focus-steal behavior on toolbar interactions.
- Improve command execution reliability for adapter integrations by calling optional `editor.focus()` before executing toolbar commands when available.

## 0.1.0

### Minor Changes

- Introduce a new toolbar UI package for Lexion with:
  - icon-based toolbar rendering for DOM integrations
  - command execution wiring through `editor.execute(...)`
  - item management APIs (`setItems`, `addItem`, `updateItem`, `removeItem`)
  - toolbar icon states: `enabled`, `disabled`, and `hidden`
  - optional Remix Icon compatibility via icon class names
