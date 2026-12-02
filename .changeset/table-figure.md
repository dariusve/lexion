---
"@lexion-rte/starter-kit": minor
---

Table figures, captions and column widths, off by default:

- `TableFigure` and `TableCaption` (or `TableKit.configure({ figure: true })`): `<figure class="table">` becomes a `table_figure` node with the table, an optional editable `<figcaption>` (`table_caption`), and `width`, `height` and `alignment` (`left`, `right`, `center`, `blockLeft`, `blockRight`, written as CKEditor 5's `table-style-align-*` / `table-style-block-align-*` classes; legacy `float` is read too). Tables without a figure stay without one. With figures in the schema, `insertTable` inserts tables in a figure and `deleteTable` removes the figure. New commands `toggleTableCaption()` and `setTableFigureAttribute(name, value)`.
- `columnWidths` option (`TableKit`, `Table`): `<colgroup>` widths are kept as the table's `columnWidths` attribute and written back with the `ck-table-resized` class (`resizedTableClass`); the editing view applies them.
