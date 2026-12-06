# Lexion

![Lexion Logo](assets/images/logo.png)

Lexion is a framework-agnostic, headless rich text editor platform built on ProseMirror.

- **One editor core, any framework.** Adapters for plain DOM, React, Vue 3, Vue 2, Angular, Svelte, Solid, Astro, Next.js and Nuxt share a single view implementation.
- **Everything is an extension.** `StarterKit` gives a complete editor (headings, lists, links, images, code blocks, history, Markdown shortcuts, paste cleanup with Word and Google Docs support); tables, task lists, mentions, slash commands, placeholders, text formatting and code highlighting are opt-in.
- **Rich documents.** Opt-in support for the HTML rich documents carry: styled tables with figures, captions and column widths, block images with captions, sizes and placement, block indent, line height, list styles, named font sizes, highlight classes and extra HTML attributes, all validated so stored content cannot inject CSS or scripts.
- **Editing UI.** Accessible toolbar pickers and panels: colors, font size, links, insert table, table and cell properties, image toolbar and resize, special characters, list properties.
- **Familiar extension API.** `Node.create` / `Mark.create` / `Extension.create`, `editor.chain()`, `editor.can()`, `isActive()`, events, and [camelCase JSON interop](docs/MIGRATING.md) for documents from other ProseMirror-based editors.
- **JSON in, JSON out.** Convert to HTML, text and Markdown in the browser or on a server without jsdom.

## Usage

```bash
pnpm add @lexion-rte/core @lexion-rte/starter-kit @lexion-rte/react
```

```tsx
import { useEffect, useState } from "react";
import { LexionEditor } from "@lexion-rte/core";
import { StarterKit, Table } from "@lexion-rte/starter-kit";
import { LexionEditorView } from "@lexion-rte/react";

export const Editor = () => {
  const [editor, setEditor] = useState<LexionEditor | null>(null);

  useEffect(() => {
    const created = new LexionEditor({ extensions: [StarterKit, Table] });
    setEditor(created);
    return () => created.destroy();
  }, []);

  if (!editor) return null;
  return (
    <>
      <button onClick={() => editor.chain().focus().toggleBold().run()}>Bold</button>
      <LexionEditorView editor={editor} onChange={(json) => console.log(json)} />
    </>
  );
};
```

Other frameworks follow the same pattern; see [Getting Started](docs/GETTING_STARTED.md) and [Adapter Examples](docs/ADAPTER_EXAMPLES.md).

## Developer Docs
- [Getting Started](docs/GETTING_STARTED.md)
- [Start from HTML](docs/START_FROM_HTML.md) (apps that store HTML; Vue 2 first)
- [Lexion Overview](docs/LEXION_OVERVIEW.md)
- [Architecture Guide](docs/ARCHITECTURE_GUIDE.md)
- [Licensing Model](docs/LICENSING_MODEL.md)
- [Package APIs](docs/PACKAGE_APIS.md)
- [Data Examples](docs/DATA_EXAMPLES.md)
- [Extension Development](docs/EXTENSION_DEVELOPMENT.md)
- [Extensions Reference](docs/EXTENSIONS_REFERENCE.md)
- [Adapter Examples](docs/ADAPTER_EXAMPLES.md)
- [Backend Services](docs/BACKEND_SERVICES.md)
- [Migrating to Lexion](docs/MIGRATING.md)
- [WProofreader](docs/WPROOFREADER.md)

## Working on This Repository
Requires Node.js 22 (see `.nvmrc`; `>=20` is supported) and pnpm 9.15 (`corepack enable`).

1. Install dependencies:
   - `pnpm install`
2. Build all packages/apps:
   - `pnpm build`
3. Run lints:
   - `pnpm lint`
4. Run tests (no build needed; Vitest resolves `@lexion-rte/*` to package sources):
   - `pnpm test`
5. Run adapter sample apps:
   - `pnpm dev:web-sample`
   - `pnpm dev:react-sample`
   - `pnpm dev:vue-sample`
   - `pnpm dev:vue2-sample`
   - `pnpm dev:angular-sample`
   - `pnpm dev:svelte-sample`
   - `pnpm dev:solid-sample`
   - `pnpm dev:astro-sample`
   - `pnpm dev:next-sample`
   - `pnpm dev:nuxt-sample`

## Monorepo Commands
- `pnpm build`: build all workspaces.
- `pnpm build:packages`: build `packages/*`.
- `pnpm build:apps`: build `apps/*`.
- `pnpm lint`: run lint across all workspaces.
- `pnpm format` / `pnpm format:check`: format with Prettier, or check formatting.
- `pnpm typecheck`: type-check tests and package sources together, without a build.
- `pnpm test`: run unit, adapter, and integration tests.
- `pnpm test:coverage`: run tests with coverage thresholds (as CI does).
- `pnpm test:e2e`: build the docs site and the Vue 3 and Vue 2 samples, then run the Playwright browser and accessibility tests.
- `pnpm size`: report package sizes against the budgets in `size-limits.json` (after `pnpm build:packages`).
- `pnpm bench`: run the large-document benchmark.
- `pnpm run ci`: run every CI check in order (format, lint, typecheck, build, test with coverage).
- `pnpm changeset`: describe a change for the next release (see [CONTRIBUTING.md](CONTRIBUTING.md#releases)).
- `pnpm dev:docs`: run docs site locally.
- `pnpm dev:api`: build and run API server.
- `pnpm dev:web-sample`: run vanilla web adapter sample.
- `pnpm dev:react-sample`: run React adapter sample.
- `pnpm dev:vue-sample`: run Vue 3 adapter sample.
- `pnpm dev:vue2-sample`: run Vue 2 adapter sample.
- `pnpm dev:angular-sample`: run Angular framework adapter sample.
- `pnpm dev:svelte-sample`: run Svelte action adapter sample.
- `pnpm dev:solid-sample`: run Solid framework adapter sample.
- `pnpm dev:astro-sample`: run Astro framework adapter sample.
- `pnpm dev:next-sample`: run Next.js framework adapter sample.
- `pnpm dev:nuxt-sample`: run Nuxt framework adapter sample.

Sample apps use native framework runtimes/tooling where applicable (for example Next.js, Nuxt, Astro, Angular, Svelte, Solid, Vue, and React).

## Contributing
See [CONTRIBUTING.md](CONTRIBUTING.md) for dev setup, the checks CI runs, and the Changesets release flow. For how the packages fit together, see [ARCHITECTURE.md](ARCHITECTURE.md).

## Core Rule
Feature behavior must be implemented as extensions (`@lexion-rte/starter-kit` or premium extension packages), not directly in adapters.

## License
Lexion uses an open-core model:

- community packages in this repository are available under the MIT License and can be used in proprietary products
- premium packages, hosted services, and support are available separately under commercial terms

See [LICENSE](LICENSE.md), [LICENSE-COMMERCIAL.md](LICENSE-COMMERCIAL.md), and [docs/LICENSING_MODEL.md](docs/LICENSING_MODEL.md).

## Package Tracks

Community packages (MIT):

| Package | Purpose |
| --- | --- |
| [`@lexion-rte/core`](packages/core/README.md) | Headless editor: state, schema composition, commands, extensions, events |
| [`@lexion-rte/starter-kit`](packages/starter-kit/README.md) | `StarterKit` and opt-in editing extensions |
| [`@lexion-rte/tools`](packages/tools/README.md) | HTML, text, Markdown and camelCase JSON conversion, browser and server |
| [`@lexion-rte/ui`](packages/ui/README.md) | Toolbar, bubble/floating menus, suggestion menu, drag handle |
| [`@lexion-rte/web`](packages/web/README.md) | Plain DOM editor and the shared view controller |
| [`@lexion-rte/image-tools`](packages/image-tools/README.md) | Safe base64 images: type sniffing, size limits, downscaling, RTF picture extraction |
| [`@lexion-rte/wproofreader`](packages/wproofreader/README.md) | Spelling and grammar checking with WebSpellChecker's WProofreader (your own license) |
| [`react`](packages/react/README.md), [`vue`](packages/vue/README.md), [`vue2`](packages/vue2/README.md), [`angular`](packages/angular/README.md), [`svelte`](packages/svelte/README.md), [`solid`](packages/solid/README.md), [`astro`](packages/astro/README.md), [`next`](packages/next/README.md), [`nuxt`](packages/nuxt/README.md) | Framework adapters (`@lexion-rte/<name>`) |

Commercial features:
- private commercial packages kept outside this public repository
- hosted commercial services
- future premium offerings distributed separately
