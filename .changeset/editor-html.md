---
"@lexion-rte/core": minor
"@lexion-rte/tools": minor
"@lexion-rte/web": minor
---

`editor.getHTML()` and `editor.setContent(html, options?)` on `LexionEditor`, with the editor's own schema and extensions. The core takes a pluggable converter (`html` option, `setHTMLConverter()`); without one both methods throw a clear error. `@lexion-rte/web` (and so every framework adapter) sets a browser converter on the editors it mounts, and `@lexion-rte/tools/server` exports `serverHTMLConverter` for servers. `createHTMLConverter()` from `@lexion-rte/tools` writes the same HTML as `toHTML`, and both converters honor `onContentLoss`. `setContent()` with an object sets JSON.
