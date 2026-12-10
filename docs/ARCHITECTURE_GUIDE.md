# Architecture Guide

## Design Goals
- Framework-agnostic editor core.
- Extension-first feature delivery.
- Thin UI adapters with no business logic.
- Open-core package boundaries with premium features isolated from community packages.
- Strict TypeScript across the monorepo.

## Layer Responsibilities

## `@lexion-rte/core`
- Hosts editor lifecycle (`LexionEditor`).
- Manages editor state, command registration, and transaction dispatch. `can()` checks a command without dispatching.
- Validates incoming JSON documents (`parseJSONDocument`) and applies an init transaction (`LEXION_INIT_META`, never in history) after every internal state rebuild so plugins can normalize the document.
- Adding or removing an extension reconfigures the state (document, selection, history and plugin state are kept).
- Emits change events through `subscribe(listener)` after every state change (transactions, `setJSON()`, extension add/remove), with `docChanged` so consumers can ignore selection-only updates.
- Composes the schema at construction from the core schema and every extension's `nodes`, `marks` and `globalAttributes` (by `priority`), then fixes it: schema-contributing extensions go in the constructor, and `use()` rejects them.
- Loads extensions (including nested `extensions`) and turns their hooks into ProseMirror plugins: commands, keyboard shortcuts, input and paste rules, node views, editor plugins, storage and event hooks.
- Offers chainable command and query APIs: `commands`, `chain()`, `can()`, `isActive()`, `getAttributes()`, `on()` / `off()`.
- Can repair invalid documents instead of throwing (`invalidContent: "recover"`, `repairJSONDocument`).
- Aggregates status bar items as data (`getStatusBarItems()`), including the optional "Powered by lexion" branding item (`branding` option). Rendering helpers and the status bar stylesheet live in `@lexion-rte/web`.
- Provides only a minimal fallback schema (`doc`, `paragraph`, `text`, `hard_break`).

## `@lexion-rte/starter-kit`
- Contains community editing features, each a separate extension.
- `StarterKit` (alias `starterKitExtension`) bundles 23 of them, each configurable or removable with `StarterKit.configure()`:
  - nodes and marks contributed to the core schema (paragraph, headings, lists, blockquote, code block, image, horizontal rule, hard break; bold, italic, code, strike, underline, link)
  - commands typed through `LexionCommands`, keyboard shortcuts and Markdown input rules
  - safe URL handling: a link `href` allowlist (`isSafeLinkHref`) and image `src` checks (`isSafeImageSrc`)
  - history, list keymap, base keymap, gap cursor, drop cursor, trailing node and paste cleanup
- Opt-in extensions: `Placeholder`, text formatting, `CodeBlockHighlight`, tables, task lists, `Mention`, `SlashCommands`, `CharacterCount`, `Typography`, `Focus`.

## Commercial Feature Track
- Commercial features are implemented in private codebases against the public extension contracts.
- Premium implementation code must stay out of the public repository unless it is intentionally reclassified as community functionality.

## Adapters (`@lexion-rte/web`, `@lexion-rte/react`, `@lexion-rte/vue`, `@lexion-rte/vue2`, `@lexion-rte/angular`, `@lexion-rte/svelte`, `@lexion-rte/solid`, `@lexion-rte/astro`, `@lexion-rte/next`, `@lexion-rte/nuxt`)
- Render/editor view mounting and lifecycle only.
- Built on one shared implementation, `LexionViewController` in `@lexion-rte/web`: it creates the ProseMirror `EditorView`, subscribes to the editor, syncs controlled values, emits `onChange` only when the document changes, and applies read-only state, ARIA attributes (`role="textbox"`, `ariaLabel` / `ariaLabelledBy`) and stylesheet injection.
- `react` and `vue` render the status bar with their own templates on top of the controller, and offer framework node views (`ReactNodeViewRenderer`, `VueNodeViewRenderer`); `vue2`, `angular`, `svelte`, `solid` and `astro` wrap `LexionWebEditor`; `next` re-exports the React view and `nuxt` wraps the Vue view client-side.
- Render editor chrome such as the status bar from core-provided state.
- Without an `editor` option, they create a minimal core editor (`doc`, `paragraph`, `text`, `hard_break`) so `@lexion-rte/web` does not pull in `@lexion-rte/starter-kit`. Pass your own `LexionEditor` with `StarterKit` or other extensions for rich-text editing.

## `@lexion-rte/image-tools`
- Turns image bytes into safe base64 `data:` URLs (type sniffing, size limits, optional downscaling) and extracts pictures from RTF; an `upload` function for `Image` when documents must carry their images.
- No dependencies; no DOM needed except for downscaling.

## `@lexion-rte/wproofreader`
- WebSpellChecker's WProofreader as an extension: a plugin view per mounted view starts and destroys the instance, and keeps it disabled while the view is read-only. No adapter-specific code.
- Bring your own WebSpellChecker license.

## `@lexion-rte/tools`
- Converts editor content to and from HTML, plain text, Markdown (`@lexion-rte/tools/markdown`) and camelCase JSON.
- Works with a `LexionEditor`, or with JSON and a schema or extension list (`generateHTML`, `generateJSON`, `serializeMarkdown`).
- Runs on servers without a browser DOM or jsdom (`@lexion-rte/tools/server`).

## `@lexion-rte/ui`
- Framework-agnostic DOM UI: `LexionToolbar`, `BubbleMenu` / `FloatingMenu`, `createSuggestionMenu` and `DragHandle`.
- The toolbar runs editor commands through `editor.execute()` and derives enabled/pressed state from `editor.can()` and core `isActive`.
- Accessible by default: `role="toolbar"`, one Tab stop with arrow-key navigation, keyboard-operable dropdown menus, `aria-pressed` for toggle items.
- Because views subscribe to the editor, a toolbar command updates every mounted view.

## Data Flow
1. App initializes an editor (internally or externally).
2. Extensions define schema + commands + PM plugins.
3. Adapter binds ProseMirror `EditorView` to editor state and subscribes to the editor.
4. Transactions (from the view, `execute()`, a toolbar, or `setJSON()`) update state via core, and core notifies subscribers.
5. Each subscribed view updates itself; adapters emit `onChange` only when the document changed.
6. App reads/writes JSON via core and uses tools for HTML, text and Markdown conversion.

## Non-Negotiables
- No feature business logic in adapters.
- No framework runtime dependencies in core.
- Community feature additions go to `@lexion-rte/starter-kit` or another public package.
- Paid capabilities go to commercial packages or services outside this repository.
