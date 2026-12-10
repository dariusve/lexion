# Licensing Model

Lexion uses an open-core model: the community packages are MIT-licensed, and premium packages and services are sold under separate commercial terms.

## Community Track

The following packages form the community distribution and are available under the MIT License:

- `@lexion-rte/core`
- `@lexion-rte/starter-kit`
- `@lexion-rte/tools`
- `@lexion-rte/ui`
- `@lexion-rte/image-tools`
- `@lexion-rte/wproofreader` (the integration package is MIT; WebSpellChecker's WProofreader service requires your own license)
- framework adapters: `@lexion-rte/web`, `@lexion-rte/react`, `@lexion-rte/vue`, `@lexion-rte/vue2`, `@lexion-rte/angular`, `@lexion-rte/svelte`, `@lexion-rte/solid`, `@lexion-rte/astro`, `@lexion-rte/next`, and `@lexion-rte/nuxt`

## Commercial Track

The MIT license already allows use of the community packages in proprietary and commercial products, so no commercial agreement is needed for that.

Premium capabilities ship from private codebases and commercial services under separate written terms. Those terms also cover hosted services, support, and any enterprise add-ons sold separately.

Releases published before the switch to MIT were licensed GPL-3.0-or-later and keep that license.

## Default Workspace Behavior

The root workspace commands are optimized for the community track:

- `pnpm build` validates the public packages and sample apps
- `pnpm lint` validates the public packages and sample apps

Premium implementation code is kept out of the public workspace and is not published from this repository.

## Repository Rules

- Community features should land in the open packages.
- Premium features should land in private commercial packages or commercial services.
- Adapter packages should stay thin and should not embed plan logic.
- Server-side commercial services should enforce entitlements; the client should only load allowed premium packages.

## Practical Packaging Guidance

- Put baseline editor behavior in `@lexion-rte/starter-kit`.
- Put proprietary or paid feature bundles in private packages.
- Keep shared contracts in `@lexion-rte/core` only when they are neutral and reusable across both community and commercial tracks.

## Source of Truth

The MIT license text lives in [LICENSE](../LICENSE.md); each published package also ships a copy. Commercial availability is described in [LICENSE-COMMERCIAL.md](../LICENSE-COMMERCIAL.md).
