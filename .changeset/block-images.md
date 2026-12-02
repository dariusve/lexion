---
"@lexion-rte/starter-kit": minor
---

Block images and image sizes, off by default:

- `Image` option `figure`: `<figure class="image">` becomes an `image_figure` node holding its image (`image_figure_image`) and an optional editable `<figcaption>` (`image_caption`), with the resized figure `width` (written with `image_resized`) and an `imageStyle` (`side`, `alignLeft`, `alignRight`, `alignCenter`, `blockLeft`, `blockRight`, as CKEditor 5's `image-style-*` classes; other classes are dropped). Images outside a figure stay inline images. New commands `insertImageFigure(attributes)`, `toggleImageCaption()` and `setImageFigureAttribute(name, value)`. Also exported as `ImageFigure`, `ImageFigureImage` and `ImageCaption`.
- `Image` option `dimensions`: keeps `<img>` `width` / `height` attributes, CSS `aspect-ratio`, and a resized CSS `width` / `height` (written with `image_resized`). Values are validated when read and when written.
- `src` keeps the `isSafeImageSrc` check (base64 only with `allowBase64`) everywhere.
