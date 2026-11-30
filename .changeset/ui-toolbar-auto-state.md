---
"@lexion-rte/ui": minor
---

The toolbar updates enabled and pressed states from the editor.

- **Behavior change:** with an editor that exposes `state`, `can()` and `subscribe()` (a `LexionEditor`, or an adapter exposing one as `editor`, like `LexionWebEditor`), the toolbar subscribes and, after every change, renders `enabled` items whose command cannot run as disabled (e.g. Undo with no history) and sets `active` / `aria-pressed` for known toggle commands (marks via `isMarkActive`, block types via `isBlockActive`). Opt out with `autoUpdate: false`.
- Manual states keep working: items set to `disabled` / `hidden` stay that way, `getItems()` returns the configured values, and `setItemActive()` shows until the next editor update.
- New options `autoUpdate` and `activeChecks`, new `toolbar.refresh()`, and new exports `starterKitToolbarActiveChecks`, `LexionToolbarActiveCheck`, `LexionToolbarStateSource`.
