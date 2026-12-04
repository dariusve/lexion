---
"@lexion-rte/ui": minor
---

Font size dropdown: `ptFontSizes` (8, 9, 10, 11, 12, 14, 16, 18, 24 pt) to pass as `sizes`, and the trigger now shows the current size even when it is not one of the options (for example `13.5pt` from stored content).

Dropdown items take `activeLabel(state)`: with `showActiveLabel`, the label shown on the trigger when no option is checked.
