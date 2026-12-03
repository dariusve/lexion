---
"@lexion-rte/ui": minor
---

Text style controls:

- `createColorToolbarItem()`: font color and (with `type: "backgroundColor"`) font background color popovers with CKEditor 5's palette (`ckeditorColorPalette`, written as CKEditor writes it), "Remove color" and a hex field. The current color is pressed, and arrow keys move between swatches.
- `createFontSizeToolbarItem()`: a dropdown with "Default" and CKEditor 5's 9–21 px sizes; the size at the selection is checked and shown on the trigger.
- `createBlockFormatToolbarItem()`: Paragraph / Heading 1–3, showing the current format; choosing the current heading keeps it.
- Items and dropdown options accept `isActive(state, args)`, their own pressed / checked check.
- Popovers skip `tabindex="-1"` elements when keeping Tab inside, so a grid with one Tab stop no longer lets focus escape.
