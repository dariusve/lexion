---
"@lexion-rte/starter-kit": minor
---

Text styles as rich text editors commonly write them. New behavior is off by default unless noted.

- `BackgroundColor` and `TextTransform`: `backgroundColor` (colors only) and `textTransform` (`uppercase`, `lowercase`, `capitalize`, `none`) on `textStyle`, with set/unset commands. Add `background-color` / `text-transform` to `TextStyle`'s `styleProperties` so those spans are read.
- `TextStyle` options:
  - `classes`: classes that also make a span a `textStyle`.
  - `fontTag`: reads legacy `<font color size face>`, writing it back as `<span style>`.
- `FontSize` option `namedSizes`: keeps the named `text-tiny`/`-small`/`-big`/`-huge` classes (exported as `namedFontSizes`).
- `Highlight` options:
  - `classes`: highlight classes to keep, stored as `className`, with their colors. `markerHighlightClasses` has the common markers and pens.
  - `classStyles`: also writes those colors inline. `setHighlight` and `toggleHighlight` accept `{ className }`.
- `Italic` option `tag: "i"` writes `<i>` instead of `<em>`. Both are read, and JSON is unchanged.
- Fix: a styled span nested in another styled span keeps the outer span's text styles (color, font, size…) it does not set itself, as the browser shows them. Before, they were lost.
