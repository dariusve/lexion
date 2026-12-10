# Lexion Docs (`@lexion-rte/docs`)

Vite-powered documentation site for Lexion, rendering Markdown guides from `docs/` alongside interactive live examples from `src/examples/`.

## Run

From the repository root:

```bash
pnpm install
pnpm dev:docs
```

Or directly:

```bash
pnpm --filter @lexion-rte/docs dev
```

## Build & Preview

```bash
pnpm --filter @lexion-rte/docs build
pnpm --filter @lexion-rte/docs preview
```

## Adding Pages or Examples

- **Documentation pages**: add a Markdown file in `docs/` and register it in `src/content.ts`.
- **Live examples**: add a module exporting `mount(host)` in `src/examples/` (see `src/examples/demo.ts`) and list it in `src/examples/index.ts`. `tests/apps/docs.examples.test.ts` verifies that every registered example mounts cleanly.
