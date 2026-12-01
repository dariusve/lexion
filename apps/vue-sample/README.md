# Vue Sample (Local Workspace)

Runnable sample for the `@lexion-rte/vue` adapter. It uses the workspace packages directly (`@lexion-rte/core`, `@lexion-rte/starter-kit`, `@lexion-rte/vue`, and `@lexion-rte/web` through the adapter).

No publishing to the npm registry is required for Lexion packages.

## Run

From repository root:

```bash
pnpm install
pnpm build:packages   # this sample loads @lexion-rte/web from its build
pnpm dev:vue-sample
```

Or directly:

```bash
pnpm --filter @lexion-rte/vue-sample dev
```
