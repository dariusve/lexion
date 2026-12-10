# @lexion-rte/wproofreader

## 0.1.2

### Patch Changes

- 4d8eb40: Performance, bundle-size, and debloat optimizations across the monorepo:

  - **Breaking (`@lexion-rte/core`):** Removed deprecated status-bar rendering helpers and stylesheet (`packages/core/src/status-bar.ts`); import them from `@lexion-rte/web`. Added `editor.setDocument(docNode)`.
  - **Breaking (`@lexion-rte/web` and framework adapters):** Decoupled `@lexion-rte/web` from `@lexion-rte/starter-kit`. Omitting `editor` now creates a minimal core editor (`doc`, `paragraph`, `text`, `hard_break`); pass `new LexionEditor({ extensions: [StarterKit] })` for rich-text features.
  - **Breaking (`@lexion-rte/tools`):** Moved `linkedom`, `markdown-it`, and `prosemirror-markdown` to optional `peerDependencies` so browser-only installs stay lean.
  - **Tree-shaking & subpath exports:** Added `"sideEffects": false` to all pure packages, clean `dist/` builds, and subpath exports for `@lexion-rte/starter-kit` (`/table`, `/find-replace`, `/code-highlight`, `/html-support`, `/text-formatting`) and `@lexion-rte/ui` (`/toolbar`, `/drag-handle`, `/floating-menus`, `/suggestion-menu`, `/table-of-contents`). Compacted inline CSS and rounded SVG icon coordinates (`-22%` gzip on `@lexion-rte/ui/svg-icons`).
  - **Runtime performance:** Cached sorted extension hooks and command proxies in `LexionEditor`; short-circuited selection state helpers; added in-place DOM patching to `LexionToolbar` and status-bar diffing to `LexionWebEditor`; optimized `Placeholder`, `CharacterCount`, `TableOfContents`, `CodeBlockHighlight`, `FindReplace`, `Focus`, `DragHandle`, `FloatingMenu`, and `renderHTML`.

- Updated dependencies [4d8eb40]
  - @lexion-rte/core@0.7.0

## 0.1.1

### Patch Changes

- Updated dependencies [28b5984]
  - @lexion-rte/core@0.6.0

## 0.1.0

### Minor Changes

- 50ee830: New package `@lexion-rte/wproofreader`: WebSpellChecker's WProofreader (spelling and grammar checking) as one extension, `WProofreader.configure({ serviceId, lang })`. It loads the bundle once per page in the browser only, starts an instance on every mounted view and destroys it with the view (so every adapter works, including when a framework re-creates the view), and disables WProofreader while the view is read-only. Commands `toggleWProofreader`, `openWProofreaderDialog` and `openWProofreaderSettings`; `createWProofreaderToolbarItems()` for the `@lexion-rte/ui` toolbar; `getWProofreader(view)`, `isWProofreaderEnabled(state)` and `loadWebSpellChecker()`. Options for self-hosted servers, CSP nonces and custom loading. Bring your own WebSpellChecker license. `@lexion-rte/ui` adds the `spellCheck` and `proofread` icons.

### Patch Changes

- Updated dependencies [70bbcd2]
- Updated dependencies [e0b92c6]
- Updated dependencies [81e3c49]
- Updated dependencies [db26cdf]
  - @lexion-rte/core@0.5.0
