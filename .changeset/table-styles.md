---
"@lexion-rte/starter-kit": minor
"@lexion-rte/tools": minor
---

Table styles and HTML options, all off by default (without them the schema and output are unchanged). `TableKit` adds `Table`, `TableRow`, `TableHeader` and `TableCell` with one set of options; the same options can be set on each node.

- `styles`: tables keep `backgroundColor`, `borderColor`, `borderStyle`, `borderWidth`, `width` and `height`; cells also `padding`, `textAlign` and `verticalAlign`. Borders and padding are one value or a value per side. Read from the `style` attribute text (the same in browsers and on servers), written back as inline styles (`border` shorthand when all sides match). Every value passes `isSafeCssValue` and a per-property rule when read and when written. The editing view shows table styles.
- `scope`: keeps `scope` on cells.
- `headerRowsInThead`: header rows are written in `<thead>`.
- `bareCellParagraphs`: a cell with one plain paragraph is written as `<td>text</td>`.
- New exports: `TableKit`, `createTableNodeSpecs(options)`, `readTableStyles`, `writeTableStyles` and their types.

`@lexion-rte/tools`: `toHTML`, `renderHTML` and `generateHTML` follow `lexionHTML` output hints in node specs (`unwrapSingleParagraph`, `headerRowsInThead`; type `LexionHTMLHints`). `compareHTML` now compares hex, `rgb()` and `hsl()` colors as `rgb()`, the way browsers serialize them, since `toHTML` in a browser writes styles through the CSSOM.
