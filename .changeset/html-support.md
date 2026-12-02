---
"@lexion-rte/core": minor
"@lexion-rte/starter-kit": minor
---

`HtmlSupport` (opt-in, not in `StarterKit`) keeps extra attributes, classes and styles on known elements, like CKEditor 5's General HTML Support. They are stored as `htmlAttributes` (`{ attributes, classes, styles }`).

- Nothing is kept until `allow` rules say so, and `disallow` always wins. A rule has `name`, `attributes`, `classes` and `styles`, each `true` or a list of names / patterns.
- Some things are always dropped: event handlers, URL-loading attributes (`href`, `src`…) and attributes that change editing.
- Styles must pass `isSafeCssValue` and `styleAllowlist` (default `defaultHtmlStyleAllowlist`). Values are checked again when written.
- What the node or another extension writes is not stored twice and always wins, so clearing it later does not bring back a stale copy.
- `span` (default `true`): an `htmlSpan` mark for `<span>` with extra HTML. It leaves text styles to `TextStyle` and the other mark extensions.
- `div` (default `false`): keeps `<div>` as an `html_div` block.

Core:

- Global attributes take `keepExisting` (render without replacing existing values) and `prune(value, rendered)`, which drops what the type renders anyway after parsing.
- `mergeDOMOutputAttributes` no longer repeats a class or a style property; a style property set twice takes the new value. It takes `{ keepExisting }`.
