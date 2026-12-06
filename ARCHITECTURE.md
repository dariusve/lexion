# Architecture

Lexion is a pnpm monorepo: a headless editor core, feature extensions, and thin framework adapters on top of ProseMirror.

```
                 @lexion-rte/core          state, schema composition, commands, extensions, events
                        ▲
        ┌───────────────┼──────────────────┐
 @lexion-rte/starter-kit  @lexion-rte/tools   @lexion-rte/ui
   (features)         (HTML/text/Markdown/   (toolbar, menus,
                       camelCase JSON I/O)    drag handle)
                        ▲
                 @lexion-rte/web           LexionViewController + vanilla LexionWebEditor
                        ▲
   react ─ next   vue ─ nuxt   vue2   angular   svelte   solid   astro

 Optional: @lexion-rte/image-tools (base64 images, RTF pictures)
           @lexion-rte/wproofreader (WProofreader spell checking)
```

## Core Editor (`packages/core`)

- `LexionEditor` owns the ProseMirror `EditorState`, schema, command registry and extensions.
- Framework-independent API: `getJSON` / `setJSON`, `dispatchTransaction`, `execute` / `commands` / `chain()` / `can()`, `isActive` / `getAttributes`, `on` / `off`, `storage`, `use` / `removeExtension`, `getStatusBarItems`, `destroy`.
- `subscribe(listener)` emits after every state change (`transaction`, `setJSON`, `extensions`) with `docChanged`. Views and other consumers stay in sync through it instead of patching state by hand.
- The schema is composed at construction (`composeSchema`): the core schema (`doc`, `paragraph`, `text`, `hard_break`) plus the `nodes`, `marks` and `globalAttributes` every extension contributes, in priority order. It is then fixed, so `use()` rejects schema-contributing extensions.
- Turns extension hooks (`keyboardShortcuts`, `inputRules`, `pasteRules`, `nodeViews`, `editorPlugins`) into ProseMirror plugins, so node views reach every adapter without adapter code.
- Validates documents against the schema, and can repair invalid content (`invalidContent: "recover"`).
- Collects status bar items as data, including the optional branding item. Rendering lives in `@lexion-rte/web`.

## Extensions (`packages/starter-kit`)

- Features are `LexionExtension`s, usually written with the `Extension.create` / `Node.create` / `Mark.create` factories: nodes and marks, commands, shortcuts, input and paste rules, node views, storage, plugins and lifecycle hooks.
- `StarterKit` bundles 23 small extensions (nodes, marks, history, keymaps, cursors, trailing node, paste cleanup). Opt-in extensions sit beside it in the same package: placeholder, text formatting, code highlighting, tables, task lists, mentions, slash commands, character count, typography and focus.
- **Core rule:** feature behavior lives in extensions, never in adapters.

## Tools and UI (`packages/tools`, `packages/ui`)

- `@lexion-rte/tools`: document conversion. HTML and text (`toHTML`, `fromHTML`, `toText`, `fromText`), DOM-free HTML for servers (`generateHTML`, and `generateJSON` / `setHTML` in `@lexion-rte/tools/server`), Markdown (`@lexion-rte/tools/markdown`) and camelCase JSON.
- `@lexion-rte/ui`: framework-agnostic DOM UI that drives the editor through its commands: `LexionToolbar`, `BubbleMenu` / `FloatingMenu`, the suggestion menu and `DragHandle`. Because views subscribe to the editor, toolbar commands update every mounted view.

## Framework Adapters

- `@lexion-rte/web` contains `LexionViewController`, the single implementation of view wiring that every adapter shares: `EditorView` creation, editor subscription, controlled-value sync (reference check, then `Node.eq()`), `onChange` only on document changes, read-only state, ARIA attributes, status bar updates and stylesheet injection. `LexionWebEditor` adds a DOM status bar on top.
- `react` and `vue` render the status bar with their own templates on top of the controller, and render node views with framework components (`ReactNodeViewRenderer`, `VueNodeViewRenderer`, built on `LexionFrameworkNodeView` from `web`). `next` re-exports the React view; `nuxt` wraps the Vue view client-side only.
- `vue2`, `angular`, `svelte`, `solid` and `astro` wrap `LexionWebEditor` in each framework's lifecycle idiom.
- Adapters stay thin: lifecycle wiring and event bridging only, no editor rules or feature logic.

## Apps (`apps/*`)

- `apps/api`: Fastify service around the core and tools (`/health`, `/documents/from-text`, `/documents/to-text`, `/documents/from-html`, `/documents/to-html`, `/commands/execute`).
- `apps/docs`: Vite documentation site with one live example per extension; the Playwright tests in `e2e/` run against its build and against the builds of the Vue 3 and Vue 2 samples (`apps/vue-sample`, `apps/vue2-sample`).
- `apps/playground`: combined React / Vue / web toolbar examples.
- `apps/*-sample`: one minimal sample per adapter. They are built in CI as smoke tests.

## Planned (not in this repository yet)

- Collaboration (Yjs-based sync, awareness, persistence) and AI features are planned as premium extension packages that integrate through `LexionExtension` and core APIs, not adapter-specific code.
