# @lexion-rte/ui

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
