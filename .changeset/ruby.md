---
"@lexion-rte/starter-kit": minor
---

`Ruby` extension: ruby annotations (`<ruby>漢<rt>かん</rt>字<rt>じ</rt></ruby>`) as an inline node holding base / annotation pairs, so per-character annotations round-trip. `setRuby(text)` annotates the selected text or replaces a selected ruby's annotation, and `unsetRuby()` turns a ruby back into text. `parentheses: true` writes `<rp>` fallbacks.
