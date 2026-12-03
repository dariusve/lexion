---
"@lexion-rte/starter-kit": minor
---

Image commands for the image toolbar, registered by `Image`:

- `setImageStyle(placement)`: `"inline"`, an `ImageStyle` or `null` (centered block). It converts an inline image into an image figure (splitting its paragraph) and back (dropping the caption), and keeps the image selected.
- `setImageAttributes({ alt?, title? })` sets the selected image's text alternative or title.
- `getImagePlacement(state)` and `getSelectedImage(state)` read the selected image for menus.
