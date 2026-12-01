---
"@lexion-rte/core": minor
"@lexion-rte/starter-kit": minor
---

Link autolink, paste-to-link, open on click, and Markdown mark syntax (#16).

- core: `markInputRule({ find, type, getAttributes? })`, the typing counterpart of `markPasteRule`.
- starter-kit: typing `**bold**` / `__bold__`, `*italic*` / `_italic_`, `` `code` `` and `~~strike~~` applies the mark (at a word start, never in code; `Backspace` right after restores the text). Pasted text with the same syntax is converted. Patterns are exported as `markdownMarkPatterns`.
- starter-kit `Link` options: `autolink` (link a URL when a space is typed after it), `linkOnPaste` (paste a URL over selected text to link it; URLs in pasted text become links), `openOnClick` (`true`, `false` or the default `"whenNotEditable"`), `defaultProtocol` for `www.` URLs. All use the `protocols` allowlist.
- starter-kit: `matchUrl`, `urlToHref` and `urlPattern` helpers.
