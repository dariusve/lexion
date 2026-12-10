# @lexion-rte/image-tools

## 0.1.1

### Patch Changes

- 4d8eb40: Performance, bundle-size, and debloat optimizations across the monorepo:

  - **Breaking (`@lexion-rte/core`):** Removed deprecated status-bar rendering helpers and stylesheet (`packages/core/src/status-bar.ts`); import them from `@lexion-rte/web`. Added `editor.setDocument(docNode)`.
  - **Breaking (`@lexion-rte/web` and framework adapters):** Decoupled `@lexion-rte/web` from `@lexion-rte/starter-kit`. Omitting `editor` now creates a minimal core editor (`doc`, `paragraph`, `text`, `hard_break`); pass `new LexionEditor({ extensions: [StarterKit] })` for rich-text features.
  - **Breaking (`@lexion-rte/tools`):** Moved `linkedom`, `markdown-it`, and `prosemirror-markdown` to optional `peerDependencies` so browser-only installs stay lean.
  - **Tree-shaking & subpath exports:** Added `"sideEffects": false` to all pure packages, clean `dist/` builds, and subpath exports for `@lexion-rte/starter-kit` (`/table`, `/find-replace`, `/code-highlight`, `/html-support`, `/text-formatting`) and `@lexion-rte/ui` (`/toolbar`, `/drag-handle`, `/floating-menus`, `/suggestion-menu`, `/table-of-contents`). Compacted inline CSS and rounded SVG icon coordinates (`-22%` gzip on `@lexion-rte/ui/svg-icons`).
  - **Runtime performance:** Cached sorted extension hooks and command proxies in `LexionEditor`; short-circuited selection state helpers; added in-place DOM patching to `LexionToolbar` and status-bar diffing to `LexionWebEditor`; optimized `Placeholder`, `CharacterCount`, `TableOfContents`, `CodeBlockHighlight`, `FindReplace`, `Focus`, `DragHandle`, `FloatingMenu`, and `renderHTML`.

## 0.1.0

### Minor Changes

- 700e9d2: New package `@lexion-rte/image-tools`: safe base64 images for Lexion, with no dependencies (browsers, Electron, Node 18+). `sniffImageType` (magic bytes; never SVG), `toDataURL` / `dataURLToBytes` / `dataURLToBlob` with size limits (`maxBytes`, default 5 MB), allowed types and a check that the declared type matches the bytes, chunked `bytesToBase64`, `downscaleImage` (canvas resize and re-encode, browser and Electron), `createBase64Uploader` (an `upload` function for `Image` with `allowBase64`), and `extractRtfImages` (PNG/JPEG pictures from Word's RTF, skipping `\nonshppict` duplicates and WMF/EMF). Errors are `ImageToolsError` with a stable `code`.
