# @lexion-rte/ui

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
