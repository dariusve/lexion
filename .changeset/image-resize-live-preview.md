---
"@lexion-rte/ui": patch
---

`ImageResize` shows the image resizing while a handle is dragged again. Its styles are now added when the handles first show, so they also reach documents where `injectLexionToolbarStyles()` runs after the editor mounts. Before, the handles were unstyled and the preview width never applied. The drag now starts from the image's width, and a resized figure's image fills the figure, so an image narrower than its column changes size from the first pixel. The handles are also placed again when the image finishes loading.
