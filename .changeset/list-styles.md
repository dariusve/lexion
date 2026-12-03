---
"@lexion-rte/starter-kit": minor
"@lexion-rte/tools": minor
---

List properties and bare list items, as rich text editors commonly write them, off by default:

- `ListStyles` (opt-in, not in `StarterKit`):
  - Keeps `list-style-type` on `<ul>` / `<ol>` as `listStyleType`. Legacy `type` attributes are read too. Only the common styles are kept by default; the lists are configurable.
  - Keeps `reversed` on `<ol>`. The start number stays the `order` attribute.
  - Commands: `setListStyleType(value | null)`, `toggleListReversed()`, `setListStart(n)`.
- `ListItem` option `bareParagraphs` (`StarterKit.configure({ listItem: { bareParagraphs: true } })`): an item holding one plain paragraph, optionally followed by nested lists, is written as `<li>text</li>` / `<li>text<ul>…</ul></li>`. This changes HTML output only.
- Tools: new `lexionHTML` hint `paragraphFollowers`, the node types allowed after a paragraph that `unwrapSingleParagraph` unwraps. All HTML writers honor it.
