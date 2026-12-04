---
"@lexion-rte/starter-kit": minor
---

Add `HtmlKit`: `StarterKit` plus the text, block, list, table and image options that stored HTML usually needs (image figures, dimensions and base64 images; colors, font family and size in any unit, highlight, alignment, sub/superscript; indent and line height; list styles; table styles, `<thead>`, column widths and figures), with `trailingNode` off. Each part takes options merged over `htmlKitDefaults`, or `false`.

Fix: `<ol start="abc">` was read as `order: NaN` and written back as `start="NaN"`. A `start` that is not an integer is now read as 1.
