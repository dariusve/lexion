# @lexion-rte/nuxt

## 0.4.1

### Patch Changes

- df15b4b: Add missing documentation and fix outdated docs and wiki references:

  - Add inline JSDoc comments for public APIs in `@lexion-rte/angular`, `@lexion-rte/astro`, `@lexion-rte/next`, `@lexion-rte/nuxt`, `@lexion-rte/solid`, and `@lexion-rte/svelte`.
  - Add missing `README.md` files for `apps/api`, `apps/docs`, and `apps/playground`.
  - Update `docs/PACKAGE_APIS.md`, `docs/LEXION_OVERVIEW.md`, and `docs/LICENSING_MODEL.md` to cover all 16 community packages.
  - Register `docs/START_FROM_HTML.md` in the docs site navigation (`apps/docs/src/content.ts`) and update `scripts/prepare-wiki.mjs` so the generated GitHub Wiki Home page lists `Start from HTML` and all framework adapters.

## 0.4.0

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
  - @lexion-rte/vue@0.4.0

## 0.3.2

### Patch Changes

- Updated dependencies [28b5984]
  - @lexion-rte/core@0.6.0
  - @lexion-rte/vue@0.3.2

## 0.3.1

### Patch Changes

- Updated dependencies [70bbcd2]
- Updated dependencies [e0b92c6]
- Updated dependencies [81e3c49]
- Updated dependencies [db26cdf]
  - @lexion-rte/core@0.5.0
  - @lexion-rte/vue@0.3.1

## 0.3.0

### Minor Changes

- f927e19: Framework node views (#9).

  - `@lexion-rte/react`: `ReactNodeViewRenderer(Component, options?)` for a node extension's `addNodeView`, with `NodeViewWrapper` and `NodeViewContent`. Inside `LexionEditorView`, components render through portals in the app's React tree (context providers work); elsewhere they get their own root.
  - `@lexion-rte/vue`: `VueNodeViewRenderer(Component, options?)`, `NodeViewWrapper`, `NodeViewContent`. Inside `LexionEditorView`, components render with the app's context.
  - Components receive `node`, `selected`, `updateAttributes`, `deleteNode`, `getPos`, `editor`, `view` and decorations. Options: `as`, `className`, `contentAs`, `stopEvent`, `ignoreMutation`.
  - `@lexion-rte/web`: `LexionFrameworkNodeView`, the framework-agnostic base (DOM, selection, mutations, events, attribute updates) for building renderers for other frameworks.
  - `@lexion-rte/next` and `@lexion-rte/nuxt` re-export the React and Vue renderers.
  - `@lexion-rte/react` and `@lexion-rte/vue` now depend on `prosemirror-model` and `prosemirror-view` (types).

### Patch Changes

- Updated dependencies [1931628]
- Updated dependencies [adb6826]
- Updated dependencies [2c2d7cf]
- Updated dependencies [f927e19]
- Updated dependencies [42b4e09]
- Updated dependencies [e20819f]
- Updated dependencies [238fd47]
- Updated dependencies [d736241]
- Updated dependencies [c615236]
- Updated dependencies [1b0791f]
  - @lexion-rte/core@0.4.0
  - @lexion-rte/vue@0.3.0

## 0.2.1

### Patch Changes

- 52e08ff: Relicense the community packages from GPL-3.0-or-later to MIT, so they can be used in proprietary applications. Each package now ships its own `LICENSE` file. Earlier releases keep their GPL license. Premium packages and services remain available under separate commercial terms.
- 350bf23: Internal dependencies are published as compatible ranges (`workspace:^` → `^x.y.z`) instead of exact versions, so e.g. `@lexion-rte/vue2` no longer pins an older `@lexion-rte/web` than the latest compatible release.
- Updated dependencies [4ecf830]
- Updated dependencies [52e08ff]
- Updated dependencies [584ab35]
- Updated dependencies [350bf23]
  - @lexion-rte/core@0.3.0
  - @lexion-rte/vue@0.2.1

## 0.2.0

### Minor Changes

- 785eb57: Shared view controller, accessibility, and themeable status bar.

  - **New `LexionViewController`** in `@lexion-rte/web`: the single implementation of view wiring that every adapter now uses (editor subscription, controlled-value sync, change emission, read-only state, ARIA attributes, stylesheet injection). `@lexion-rte/react` and `@lexion-rte/vue` now depend on `@lexion-rte/web`.
  - **Accessibility:** the editable area has `role="textbox"`, `aria-multiline` and `aria-readonly`. Every adapter accepts `ariaLabel` / `ariaLabelledBy`.
  - **Status bar:** it is now styled with CSS classes from an injected stylesheet (`lexionStatusBarStyles`, zero-specificity `:where()` selectors, `--lexion-status-bar-*` custom properties) instead of inline styles, so it can be themed. The font size went from 7.5px to 11px, and `text-wrap-mode` was replaced with `white-space: nowrap`. React and Vue now inject the stylesheet too; opt out with `injectStyles: false`.
  - **Branding:** the new `LexionEditorOptions.branding` option hides (`false`) or customizes (`{ text, align, className, style }`) the "Powered by lexion" status bar item.
  - New core helpers: `splitStatusBarItems`, `getStatusBarGroupClassName`, `getStatusBarItemClassName`, `resolveBrandingStatusItem`. `lexionStatusBarAppearance.style` / `groupStyles` are deprecated.

### Patch Changes

- Updated dependencies [785eb57]
- Updated dependencies [785eb57]
- Updated dependencies [785eb57]
  - @lexion-rte/core@0.2.0
  - @lexion-rte/vue@0.2.0

## 0.1.8

### Patch Changes

- Updated dependencies
  - @lexion-rte/vue@0.1.8

## 0.1.7

### Patch Changes

- @lexion-rte/vue@0.1.7

## 0.1.6

### Patch Changes

- @lexion-rte/vue@0.1.6

## 0.1.5

### Patch Changes

- 1d74f2e: Introduce the open-core package split for Lexion.

  Community editing features now ship in `@lexion-rte/starter-kit`, while commercial-only capabilities move behind private package boundaries. Public documentation and package metadata now describe the dual-license/open-core model consistently.

  Migration note:

  - replace imports from `@lexion-rte/extensions` with `@lexion-rte/starter-kit` for starter-kit commands and extensions
  - use the new package/docs structure for community versus commercial features going forward

- Updated dependencies [1d74f2e]
  - @lexion-rte/core@0.1.5
  - @lexion-rte/vue@0.1.5

## 0.1.4

### Patch Changes

- Add a shared Lexion framework overview and logo at the top of each package README.
- Updated dependencies
  - @lexion-rte/core@0.1.4
  - @lexion-rte/vue@0.1.4

## 0.1.3

### Patch Changes

- Release `0.1.3` with framework-native adapter samples and documentation alignment.

  - Add runnable sample apps for each adapter package in `apps/*-sample`.
  - Ensure adapter and extension docs use real framework code style (React JSX, Vue SFC, Vue 2 Options API, Angular component lifecycle, Svelte action/component usage, Solid JSX).
  - Update guides and task tracking to reflect the full adapter sample matrix and framework-accurate examples.

- Updated dependencies
  - @lexion-rte/core@0.1.3
  - @lexion-rte/vue@0.1.3

## 0.1.2

### Patch Changes

- Refresh package metadata links and expand package-level README documentation.
- Updated dependencies
  - @lexion-rte/core@0.1.2
  - @lexion-rte/vue@0.1.2

## 0.1.1

### Patch Changes

- Update package metadata and documentation for the `@lexion-rte` package set.

  - Align repository/homepage/bugs metadata with the current GitHub repository owner.
  - Add package-level README files with package purpose and usage examples.

- Updated dependencies
  - @lexion-rte/core@0.1.1
  - @lexion-rte/vue@0.1.1
