---
"@lexion-rte/starter-kit": minor
---

Word paste:

- Word desktop images: `Image` gets a `beforePaste` hook that takes the pictures from the clipboard's `text/rtf` and gives them to Word's `<img src="file:///…">` tags, in order. They are uploaded with `upload`, or become `data:` URLs with `allowBase64`. New options `wordImages` (default `true`) and `maxWordImageBytes` (5 MB). `replaceWordImages(html, rtf, options)` and `hasLocalImages(html)` are exported. Starter-kit now depends on `@lexion-rte/image-tools`.
- A Word paragraph's or heading's `font-size` moves into a span around its text, so it becomes a `textStyle` font size.
- Fix: with `upload` set, a paste with HTML no longer uploads the clipboard's files. Word and Excel add a picture of the copied content, which used to replace the pasted text.
