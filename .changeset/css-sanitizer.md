---
"@lexion-rte/core": minor
"@lexion-rte/starter-kit": patch
---

Safe inline CSS in core: `isSafeCssValue`, `parseStyle`, `sanitizeStyle(style, allowlist)`, `serializeStyle`, `isSafeCssDeclaration`, `splitCssTokens` and ready-made value rules (`cssValueRules.color`, `length`, `lengths`, `border`, `borderStyle`, `borderWidth`, `colors`, `lineHeight`, `keywords(...)`) for per-property allowlists. Pure string functions, so browsers and servers (linkedom) give the same result.

`isSafeCssValue` now lives in `@lexion-rte/core`; `@lexion-rte/starter-kit` re-exports it, so existing imports keep working. It is stricter: besides `;`, braces, escapes, `url()`, `expression()`, `javascript:` and `@import`, it now rejects `var()`, `env()`, `attr()`, `image()`, `image-set()`, `cross-fade()`, `element()`, `paint()`, `data:`/`vbscript:` schemes, comments, `!important`, control characters, unbalanced quotes or brackets, and keywords split by whitespace (`java script:`, `u r l(`). Values that were rejected before are still rejected.
