---
"@lexion-rte/ui": minor
---

Table UI:

- `createInsertTableToolbarItem()`: an insert-table size grid (10 × 10 by default) driven by mouse or arrow keys, with a `withHeaderRow` option (default `true`).
- `createTablePropertiesToolbarItem()` / `createCellPropertiesToolbarItem()`: table and cell properties panels (border style, color and width, background, width, height, padding, alignment). They are prefilled from the selection, apply only changed fields in one step, validate values with the HTML writer's rules, and offer CKEditor 5's palette in its table color format (`ckeditorTableColorPalette`).
- `createTableContextToolbarItems()`: a CKEditor 5-style table toolbar (Column, Row and Merge menus, properties, caption toggle, delete), with `tableMenuShouldShow` for a `BubbleMenu`.
- New icons: `tableProperties`, `cellProperties`.
