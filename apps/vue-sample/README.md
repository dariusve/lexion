# Vue Sample (Local Workspace)

Runnable sample for the `@lexion-rte/vue` adapter. It uses the workspace packages directly (`@lexion-rte/core`, `@lexion-rte/starter-kit`, `@lexion-rte/vue`, and `@lexion-rte/web` through the adapter).

No publishing to the npm registry is required for Lexion packages.

## Run

From repository root:

```bash
pnpm install
pnpm dev:vue-sample
```

Or directly:

```bash
pnpm --filter @lexion-rte/vue-sample dev
```

## Save & reload check

The "Save & reload" panel checks that nested content survives persistence. It does three things:

1. **Load nested lists** puts nested HTML into the editor, such as `<ul><li>Parent<ul><li>Child</li></ul></li></ul>`.
2. **Save JSON** stores `editor.getJSON()` as a string, plus the HTML at that moment.
3. **Recreate editor from saved JSON** destroys the editor and builds a new one from the saved string alone. It then compares the new editor's JSON and HTML with the saved ones.

The page shows whether both still match. `e2e/vue3.spec.ts` runs the same check in real browsers.

