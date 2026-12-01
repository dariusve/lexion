# Contributing

By submitting a contribution to Lexion, you agree that it is licensed under the [MIT License](./LICENSE.md), the license of the community packages in this repository, and that it may also be used in Lexion's commercial offerings described in [LICENSE-COMMERCIAL.md](./LICENSE-COMMERCIAL.md).

If you do not want your contribution used this way, do not submit it.

## Development Setup

- Node.js 22 (see `.nvmrc`; `>=20` is supported). With nvm: `nvm use`.
- pnpm 9.15 (pinned in `packageManager`). With Corepack: `corepack enable`.

```sh
pnpm install
pnpm build:packages   # needed before the React, Vue, Next and Nuxt samples, not before tests
pnpm test             # Vitest resolves @lexion-rte/* to package sources, no build needed
```

Run a sample app with `pnpm dev:<name>-sample` (for example `pnpm dev:react-sample`).

## Checks

Before opening a pull request, run what CI runs:

| Command | What it does |
| --- | --- |
| `pnpm format:check` | Prettier (`pnpm format` to fix) |
| `pnpm lint` | ESLint in every package and app |
| `pnpm typecheck` | Type-checks tests, browser tests and package sources together, without a build |
| `pnpm build` | Builds all packages and sample apps |
| `pnpm test:coverage` | Tests with coverage thresholds (core and starter-kit have their own) |

`pnpm run ci` runs all of them in order. CI also runs:

| Command | What it does |
| --- | --- |
| `pnpm size` | Minified/gzip/brotli size of every package entry point (after `pnpm build:packages`). Fails when an entry's own gzip size exceeds its budget in `size-limits.json`; raise a budget on purpose with `node scripts/size-report.mjs --update` and explain why in the PR. |
| `pnpm test:e2e` | Playwright tests against the built docs site (`e2e/`): editing on desktop Chromium, Firefox and WebKit, touch on Pixel 7 / iPhone 14 emulation, IME composition (Chromium, through the DevTools protocol) and axe WCAG 2.1 A/AA checks of every live example. Needs `pnpm build:packages` and, once, `pnpm exec playwright install`. |
| `pnpm bench` | Large-document benchmark (`tests/bench/`, ~9,000 blocks; `LEXION_BENCH_SECTIONS` changes the size). Reported in the CI job summary, not enforced. |

Compiled output belongs in `dist/` only. A test fails if `.js` or `.d.ts` files appear under `packages/*/src`, because they would shadow the TypeScript sources.

## Releases

Versions and changelogs are managed with [Changesets](https://github.com/changesets/changesets). **Never edit `version` fields or `CHANGELOG.md` by hand.**

1. In your pull request, run `pnpm changeset`, pick the affected packages and the bump type, and describe the change for users. Commit the generated `.changeset/*.md` file.
2. When the pull request merges into `main`, the Release workflow runs the same checks as CI, then opens or updates a "Version Packages" pull request. That pull request runs `pnpm version-packages`, which bumps versions and writes changelogs.
3. Merging the "Version Packages" pull request publishes the bumped packages to npm (`pnpm release`).
