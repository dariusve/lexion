---
"@lexion-rte/tools": minor
---

New `@lexion-rte/tools/compare` entry for round-trip tests: `compareHTML(expected, actual, options?)` reports whether two HTML strings are equivalent, and where they differ, ignoring attribute, class and style declaration order, whitespace that does not render and comments. Style shorthands (`margin`, `padding`, `border`, `border-top`…, `border-width|style|color`, a color-only `background`) are expanded to longhands and values normalized, so `border: 1px solid red` equals its longhands. Also `normalizeHTML` (one canonical spelling, for diffs and snapshots), `expandStyle` and `formatHTMLDifferences`. Options: `ignoreAttributes`, `whitespace`, `mergeNestedSpans`, `maxDifferences`. Parsing uses linkedom, so browsers and servers give the same result.
