# Lexion

![Lexion Logo](assets/images/logo.png)

Lexion is a framework-agnostic, headless rich text editor platform built on ProseMirror.

## Developer Docs
- [Getting Started](docs/GETTING_STARTED.md)
- [Lexion Overview](docs/LEXION_OVERVIEW.md)
- [Architecture Guide](docs/ARCHITECTURE_GUIDE.md)
- [Licensing Model](docs/LICENSING_MODEL.md)
- [Package APIs](docs/PACKAGE_APIS.md)
- [Data Examples](docs/DATA_EXAMPLES.md)
- [Extension Development](docs/EXTENSION_DEVELOPMENT.md)
- [Extensions Reference](docs/EXTENSIONS_REFERENCE.md)
- [Adapter Examples](docs/ADAPTER_EXAMPLES.md)
- [Backend Services](docs/BACKEND_SERVICES.md)
- [Migrating From Tiptap](docs/MIGRATING_FROM_TIPTAP.md)

## Quick Start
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

Community packages:
- `@lexion-rte/core`
- `@lexion-rte/starter-kit`
- `@lexion-rte/tools`
- `@lexion-rte/ui`
- public adapter packages

Commercial features:
- private commercial packages kept outside this public repository
- hosted commercial services
- future premium offerings distributed separately
