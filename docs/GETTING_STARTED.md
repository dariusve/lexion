# Getting Started

This page has two parts: [using Lexion in an app](#use-lexion-in-your-app) and [working on this repository](#work-on-this-repository).

## Use Lexion in Your App

Your app stores HTML? Read [Start from HTML](START_FROM_HTML.md) first: one preset for stored HTML, `v-model` with an HTML string (Vue 2), and a report of what parsing would drop.

Install the core, the starter kit and the adapter for your framework (here React):

```bash
pnpm add @lexion-rte/core @lexion-rte/starter-kit @lexion-rte/react
```

The quickest start is an adapter on its own: without an `editor` prop it creates a minimal core editor (`doc`, `paragraph`, `text`, `hard_break`).

```tsx
import { useState } from "react";
import type { JSONDocument } from "@lexion-rte/core";
import { LexionEditorView } from "@lexion-rte/react";

const emptyDoc: JSONDocument = { type: "doc", content: [{ type: "paragraph" }] };

export const Editor = () => {
  const [value, setValue] = useState(emptyDoc);
  return <LexionEditorView value={value} onChange={setValue} ariaLabel="Post body" />;
};
```

For rich-text editing (`StarterKit`, `Placeholder`, tables…), running commands from your own buttons, or sharing one editor between a toolbar and a view, create the `LexionEditor` yourself and pass it to the adapter:

```tsx
import { useEffect, useState } from "react";
import { LexionEditor } from "@lexion-rte/core";
import { Placeholder, StarterKit } from "@lexion-rte/starter-kit";
import { LexionEditorView } from "@lexion-rte/react";

export const Editor = () => {
  const [editor, setEditor] = useState<LexionEditor | null>(null);

  useEffect(() => {
    const created = new LexionEditor({
      extensions: [StarterKit, Placeholder.configure({ placeholder: "Write something…" })]
    });
    setEditor(created);
    return () => created.destroy(); // safe under <StrictMode>
  }, []);

  if (!editor) return null;
  return (
    <>
      <button onClick={() => editor.chain().focus().toggleBold().run()}>Bold</button>
      <LexionEditorView editor={editor} onChange={(json) => save(json)} />
    </>
  );
};
```

Documents are JSON (`editor.getJSON()` / `setJSON()`); use `@lexion-rte/tools` for HTML, text and Markdown. Next steps:

- [Adapter Examples](ADAPTER_EXAMPLES.md): the same setup in Vue, Angular, Svelte, Solid, Astro, Next, Nuxt and plain DOM
- [Extensions Reference](EXTENSIONS_REFERENCE.md): every built-in extension and command
- [Package APIs](PACKAGE_APIS.md): the editor API, the toolbar and conversion tools
- [Migrating to Lexion](MIGRATING.md), if you are moving documents or extensions from another ProseMirror-based editor

## Work on This Repository

### Prerequisites
- Node.js 22 (pinned in `.nvmrc`; `>=20` is supported). With nvm: `nvm use`.
- pnpm 9.15 (pinned in `packageManager`). With Corepack: `corepack enable`.

### Install
```bash
pnpm install
```

### Verify Workspace
```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm build
pnpm test
```

These root commands verify the full public workspace in this repository. `pnpm run ci` runs the same checks CI runs, in order, with coverage thresholds (`pnpm test:coverage`).

Tests, `pnpm typecheck` and the sample apps resolve `@lexion-rte/*` imports to package sources, so they do not need a prior build, and changes to `packages/*/src` show up in a running sample right away.

### Run Local Adapter Samples (No Registry Publish Needed)
```bash
pnpm dev:web-sample
pnpm dev:react-sample
pnpm dev:vue-sample
pnpm dev:vue2-sample
pnpm dev:angular-sample
pnpm dev:svelte-sample
pnpm dev:solid-sample
pnpm dev:astro-sample
pnpm dev:next-sample
pnpm dev:nuxt-sample
```

These start workspace sample apps for each adapter package using their respective framework runtimes/tooling.
The command names are unified at the repo root, while each sample runs its native toolchain under the hood (for example `next dev`, `nuxt dev`, `astro dev`, `vite`, etc.).

### Run Docs and Servers
```bash
pnpm dev:docs
pnpm dev:api
```

`pnpm dev:docs` serves the documentation site with live examples. `pnpm dev:api` builds and starts the API on port 3001 (`PORT` / `HOST` change it).

### Repository Layout
- `packages/core`: headless editor runtime and extension host.
- `packages/starter-kit`: community editing features (`StarterKit` and opt-in extensions).
- `packages/web`: vanilla JS adapter and `LexionViewController`, the view wiring all adapters share.
- `packages/react`: React adapter.
- `packages/vue`: Vue adapter.
- `packages/vue2`: Vue 2 adapter.
- `packages/angular`: Angular adapter utilities.
- `packages/svelte`: Svelte action adapter.
- `packages/solid`: Solid lifecycle adapter.
- `packages/astro`: Astro client-mount adapter.
- `packages/next`: Next.js adapter.
- `packages/nuxt`: Nuxt adapter.
- `packages/tools`: format conversion (HTML, text, Markdown, camelCase JSON), including DOM-free server helpers.
- `packages/ui`: framework-agnostic, accessible toolbar with editing pickers and panels, bubble/floating menus, suggestion menu and drag handle.
- `packages/image-tools`: safe base64 images, downscaling and RTF picture extraction (used for Word paste).
- `packages/wproofreader`: WebSpellChecker's WProofreader as an extension.
- `tests/`: Vitest suites for core, starter-kit, every adapter, the API and repo hygiene; `tests/bench/` holds the large-document benchmark.
- `e2e/`: Playwright browser, touch, IME and accessibility tests against the built docs site and the Vue 3 and Vue 2 samples.
- `apps/playground`: combined React / Vue / web toolbar examples.
- `apps/web-sample`: runnable vanilla web adapter sample.
- `apps/react-sample`: runnable React adapter sample.
- `apps/vue-sample`: runnable Vue 3 adapter sample, with a save and reload check for nested content.
- `apps/vue2-sample`: runnable Vue 2 adapter sample.
- `apps/angular-sample`: runnable Angular framework adapter sample.
- `apps/svelte-sample`: runnable Svelte action adapter sample.
- `apps/solid-sample`: runnable Solid framework adapter sample.
- `apps/astro-sample`: runnable Astro framework adapter sample.
- `apps/next-sample`: runnable Next.js framework adapter sample.
- `apps/nuxt-sample`: runnable Nuxt framework adapter sample.
- `apps/api`: Fastify API service.
- `apps/docs`: runnable documentation site with **live examples** (one page per extension: an editable demo, its source and the live JSON / HTML / Markdown output). Run it with `pnpm dev:docs`; each example is a small module in `apps/docs/src/examples/`, and the page shows that file's source. Add one by writing a module that exports `mount(host)` (see `demo.ts`) and listing it in `examples/index.ts`; `tests/apps/docs.examples.test.ts` mounts every example.

### Contribution Workflow
1. Implement or modify community behavior in `packages/starter-kit`.
2. Keep `packages/core` generic and extension-driven.
3. Keep adapters UI-only.
4. Run `pnpm run ci` before opening a pull request.
5. Add a changeset (`pnpm changeset`) for any change to a published package. Never edit `version` fields or `CHANGELOG.md` by hand; see [CONTRIBUTING.md](../CONTRIBUTING.md#releases).
6. Keep compiled output in `dist/`. A test fails if `.js` or `.d.ts` files appear under `packages/*/src`.
7. Keep non-public commercial code out of this repository.
