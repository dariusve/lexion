---
"@lexion-rte/core": patch
"@lexion-rte/web": minor
"@lexion-rte/react": patch
"@lexion-rte/vue": patch
---

Headless core: the status bar rendering helpers move to `@lexion-rte/web`.

- `lexionStatusBarStyles`, `lexionStatusBarAppearance` (class names only), `splitStatusBarItems`, `getStatusBarGroupClassName`, `getStatusBarItemClassName` and the `LexionStatusBarAppearance` / `LexionStatusBarGroups` types are now exported from `@lexion-rte/web`. React and Vue import them from there.
- **Deprecated** in `@lexion-rte/core`: the same exports. They keep working (core keeps copies because it cannot depend on `web`) for at least one minor version.
- Core keeps the data-only API: `getStatusBarItems()`, `LexionStatusBarItem`, the `branding` option, `resolveBrandingStatusItem`, `lexionBrandingStatusItem` and `LEXION_BRANDING_CLASS_NAME`. Branding stays on by default.
