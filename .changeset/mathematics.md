---
"@lexion-rte/starter-kit": minor
"@lexion-rte/web": patch
---

`Mathematics` in the new `@lexion-rte/starter-kit/mathematics` entry: inline and block formulas stored as LaTeX (`inline_math`, `block_math`). The app passes the renderer (for example KaTeX); Lexion depends on no math library and shows the source without one. Formulas are edited in place (double-click or Enter), with `insertInlineMath`, `insertBlockMath` and `updateMath` commands and `$…$` / `$$ ` input rules. The web stylesheet styles formulas and render errors.
