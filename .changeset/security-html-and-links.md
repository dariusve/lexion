---
"@lexion-rte/tools": patch
"@lexion-rte/starter-kit": minor
---

Security: inert HTML parsing and a link URL allowlist.

**`@lexion-rte/tools`**

- `fromHTML` now parses into an inert document (`document.implementation.createHTMLDocument()`) instead of setting `innerHTML` on an element of the live document. In browsers the old code ran `<img src=x onerror=...>` handlers even on a detached element. `toHTML` also serializes through an inert document.

**`@lexion-rte/starter-kit`**

- New `isSafeLinkHref(href, allowedProtocols?)` (plus `defaultAllowedLinkProtocols` and `linkMarkSpec`). Allowed by default: `http:`, `https:`, `mailto:`, `tel:`, relative URLs and `#fragment` links. The protocol check ignores case, whitespace and control characters.
- **Behavior change:** the `link` mark uses the allowlist. Parsed/pasted links with an unsafe `href` (`javascript:`, `data:`, `vbscript:`, ...) are dropped and their text is kept, and `toDOM` never writes an unsafe `href` (the `<a>` is rendered without it), including for documents loaded with `setJSON()`.
- **Behavior change:** `setLink` returns `false` and does not dispatch for an unsafe `href`.
