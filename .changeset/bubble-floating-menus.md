---
"@lexion-rte/ui": minor
---

`BubbleMenu` and `FloatingMenu` (#18).

- `BubbleMenu`: shows any element (e.g. a `LexionToolbar`) over a focused text selection, above it by default and flipping below when there is no room.
- `FloatingMenu`: shows an element next to an empty top-level line.
- Options: `element`, `shouldShow`, `placement`, `offset`. Focus moving into the menu keeps it open. Both work with `editor.use()` / `removeExtension()` for framework components; `.extend({ name })` allows several.
- Helpers `defaultBubbleMenuShouldShow`, `defaultFloatingMenuShouldShow`, `getRangeRect`. New dependencies: `prosemirror-state`, `prosemirror-view`.
