---
"@lexion-rte/ui": minor
---

Toolbar primitives for the editing UI:

- `readOnly` option and `toolbar.setReadOnly()`: every item renders disabled (the toolbar gets `aria-disabled`), open popovers close, and items with `enabledWhenReadOnly` stay usable. Configured item states are kept.
- Popovers: an item with `popover` opens an accessible `role="dialog"` anchored to its button (focus moved in, Tab kept inside, `Escape` returns focus, closes on an outside click). `LexionPopover` / `createPopover()` is the same primitive for use outside the toolbar.
- Dropdowns: `aria-controls` on the trigger, `Enter` / `Space` open on the first item and `ArrowUp` on the last, options with `active` render as `menuitemradio` with `aria-checked` (computed from the editor for known commands), and `showActiveLabel` shows the checked option on the trigger.
- `pressedBadge` option: a visible "ON" (or custom text) on pressed buttons, in addition to `aria-pressed`.
- Icons: new `lexionToolbarIcons` keys for the upcoming items (colors, font size, alignment, sub/superscript, special characters, image, caption, list properties…), the dropdown caret is an icon, and `@lexion-rte/ui/svg-icons` exports `lexionToolbarSvgIcons` for the new `svgIcons` option, which draws inline SVG instead of loading the Remix Icon font.
