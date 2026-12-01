---
"@lexion-rte/starter-kit": minor
"@lexion-rte/web": minor
---

Images (#13): the starter-kit `Image` node gains `setImage({ src, alt, title })` and `uploadImage(file)`, safe `src` validation (`isSafeImageSrc`; unsafe sources are dropped on parse and never rendered), `inline` / `allowBase64` options, and paste/drop of image files through an `upload(file) => Promise<url>` option with an upload placeholder, `allowedMimeTypes` and `onUploadError`. The document JSON is unchanged. The default web stylesheet styles images and the upload placeholder.
