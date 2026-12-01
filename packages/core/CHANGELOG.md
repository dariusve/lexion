# @lexion-rte/core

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
