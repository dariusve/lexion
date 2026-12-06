---
"@lexion-rte/starter-kit": minor
---

`PasteCleanup` cleans tables copied from desktop and web spreadsheets. Cell formatting from `<style>` classes is inlined, and a cell's text formatting moves into a span, so bold cells, colors, backgrounds and borders survive. Zero widths, `table-layout`, `mso-*` styles, number and formula attributes (`x:num`, `x:fmla`) and `data-sheets-*` attributes are dropped (option `spreadsheet`, default `true`). New options for app rules: `styles` (a `sanitizeStyle` allowlist applied to every pasted inline style) and `sanitize(root, { source, html })` (a DOM hook that runs before it). `HtmlKit` sets `styles` to `htmlKitPasteStyles`, exactly the styles it keeps. Also exports `detectPasteSource`, `readClassStyles` and `cleanSpreadsheetHTML`.
