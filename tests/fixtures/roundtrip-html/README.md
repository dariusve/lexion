# Round-trip HTML fixtures

HTML saved by an existing rich text editor, used by `tests/tools/html.roundtrip.test.ts` to check that Lexion reads and writes the same content back (compared with `@lexion-rte/tools/compare`).

- **Synthetic content only.** Every document is invented for these tests; none comes from a real report or person.
- **How they are made:** each input document is loaded into that editor and saved again in headless Chromium; the saved HTML is the fixture, unchanged except that random `data-list-item-id` values are numbered (`e000…001`, `e000…002`…) so regenerating gives a clean diff. The generator and its configuration are kept outside this repository; only the output is committed.
- **What the HTML covers:** headings, marks, links, lists with list properties, block indent, block quotes, horizontal lines, tables with properties, captions and column widths, block and inline images with captions, sizes and styles, font family, size and colors, highlights, alignment, special characters, and extra attributes, classes and styles kept on known elements. Headings are `<h2>`–`<h4>`; table cells with a single paragraph are written without `<p>`.

## Files

One small file per feature (`table-styles.html`, `image-block.html`, `list-properties.html`…) plus `kitchen-sink-*.html` documents that mix features the way reports do. Images are a 1×1 PNG as a base64 `data:` URL.

## Adding or changing a fixture

1. Add or edit the input document in the generator and run it; commit only the generated `.html` here.
2. If Lexion does not round-trip it yet, add it to `knownGaps` in the test with what is missing. Known gaps run as expected failures: when a change makes one pass, the test fails until its entry is removed.
