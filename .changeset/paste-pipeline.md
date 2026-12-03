---
"@lexion-rte/core": minor
---

Paste pipeline:

- New built-in command `insertContent(content, { format?, asPaste? })`. HTML is parsed in an inert document and limited to the schema. `asPaste: true` goes through `view.pasteHTML` / `view.pasteText`, so `transformPastedHTML`, `handlePaste`, paste rules and the `"paste"` `uiEvent` all apply.
- New `beforePaste` editor option and extension hook, sync or async. It gets a snapshot of every clipboard type (including `text/rtf` and files), the HTML and text about to be pasted, and an `AbortSignal`. It can replace the content or cancel the paste. The paste lands at the selection the user pasted at, mapped through any changes made while the hooks ran.
- New `pasteError` event when a `beforePaste` hook throws.
