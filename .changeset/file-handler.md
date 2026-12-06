---
"@lexion-rte/starter-kit": minor
---

`FileHandler` extension: passes pasted and dropped files to `onPaste(editor, files, html)` and `onDrop(editor, files, pos)`, filtered by `allowedMimeTypes` (`type/*` wildcards). When the clipboard also has HTML, the HTML is pasted unless `pasteWithHTML` is set. Returning `false` leaves the event to the editor. With `Image`'s `upload`, images are still uploaded by `Image`. Also exports `isAllowedMimeType(file, allowed)`.
