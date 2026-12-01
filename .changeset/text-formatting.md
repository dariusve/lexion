---
"@lexion-rte/starter-kit": minor
---

Text formatting extensions (#11): `TextStyle`, `Color`, `FontFamily`, `FontSize`, `Highlight` (optional `multicolor`, `==text==` syntax), `TextAlign` and `Subscript` / `Superscript`, with typed commands (`setColor`, `setFontSize`, `setTextAlign`, `toggleHighlight`, `toggleSubscript`…). Style values are validated with the new `isSafeCssValue` in commands, JSON, parsing and rendering. None are part of `StarterKit`.
