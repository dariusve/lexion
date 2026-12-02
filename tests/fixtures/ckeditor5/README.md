# CKEditor 5 fixtures

HTML written by CKEditor 5, used by `tests/tools/ckeditor5.roundtrip.test.ts` to check that Lexion reads and writes the same content back (compared with `@lexion-rte/tools/compare`).

- **Version:** CKEditor 5 v48.5.3 (`ckeditor5@48.5.3`), classic editor, `licenseKey: "GPL"`.
- **Synthetic content only.** Every document is invented for these tests; none comes from a real report or person.
- **How they are made:** each input document is loaded with `editor.setData()` and saved with `editor.getData()` in headless Chromium; the saved HTML is the fixture, unchanged except that random `data-list-item-id` values are numbered (`e000…001`, `e000…002`…) so regenerating gives a clean diff. The generator is kept outside this repository because CKEditor 5 is licensed under GPL-2.0-or-later (or a commercial license); only its output is committed.

## Configuration

Plugins: Essentials, Paragraph, Heading, Bold, Italic, Underline, Strikethrough, Subscript, Superscript, Link, List, ListProperties, Indent, IndentBlock, BlockQuote, HorizontalLine, Table, TableToolbar, TableProperties, TableCellProperties, TableCaption, TableColumnResize, Image, ImageCaption, ImageResize, ImageStyle, ImageToolbar, Font, Highlight, Alignment, PasteFromOffice, GeneralHtmlSupport, SpecialCharacters, RemoveFormat.

```js
{
  licenseKey: "GPL",
  list: { properties: { styles: true, startIndex: true, reversed: true } },
  image: { resizeUnit: "%" },
  htmlSupport: {
    allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
    disallow: [{ attributes: [{ key: /^on/i, value: true }] }]
  }
}
```

Everything else uses the defaults (headings: Heading 1–3 as `<h2>`–`<h4>`; table cells with a single paragraph are written without `<p>`).

## Files

One small file per feature (`table-styles.html`, `image-block.html`, `list-properties.html`…) plus `kitchen-sink-*.html` documents that mix features the way reports do. Images are a 1×1 PNG as a base64 `data:` URL.

## Adding or changing a fixture

1. Add or edit the input document in the generator and run it; commit only the generated `.html` here.
2. If Lexion does not round-trip it yet, add it to `knownGaps` in the test with what is missing. Known gaps run as expected failures: when a change makes one pass, the test fails until its entry is removed.
