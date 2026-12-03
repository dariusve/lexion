---
"@lexion-rte/ui": minor
---

Image toolbar:

- `createImageToolbarItems()`: In line / Wrap text left / Wrap text right / Break text (with the current placement pressed), caption toggle, an alternative text popover (empty means `alt=""`), and size presets (Original, 25%, 50%, 75%) as the keyboard path for resizing. `imageMenuShouldShow` is for a `BubbleMenu`.
- `ImageResize`: mouse and touch corner handles on a selected block image. The document changes once, on release, with a percentage width as CKEditor 5 writes it.
- New icons: `imageInline`, `imageWrapLeft`, `imageWrapRight`, `imageBreakText`, `altText`, `imageSize`.
