---
"@lexion-rte/ui": patch
"@lexion-rte/starter-kit": patch
---

`ImageResize`: dragging a corner handle now resizes the image as the pointer moves, and the figure stays selected afterwards.

- The drag preview is a decoration. Before, it wrote the figure's `style` directly, which ProseMirror read back as an edit: the preview was reverted and the figure's node selection was lost.
- The width is a percentage of the container's content box (without its padding), so the saved width matches the width on screen. Before, each release shrank the image slightly.
- A click on a handle without dragging changes nothing, and the click that ends a drag no longer selects the text under it.
- The handles also show when the figure's image is selected (the first click on an image), or the cursor is in the figure outside the caption.

`setImageFigureAttribute`, `setImageStyle` and `setImageAttributes` keep a selected image figure (or its image) selected. With `Image.configure({ figure: true, upload })`, pasted, dropped and `uploadImage` files are inserted as image figures, so they can be captioned and resized.
