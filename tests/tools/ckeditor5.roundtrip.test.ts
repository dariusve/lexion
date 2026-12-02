import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";

import { LexionEditor } from "@lexion-rte/core";
import {
  Color,
  FontFamily,
  FontSize,
  Highlight,
  StarterKit,
  Subscript,
  Superscript,
  TableKit,
  TextAlign,
  TextStyle
} from "@lexion-rte/starter-kit";
import { fromHTML, generateHTML, toHTML } from "@lexion-rte/tools";
import {
  compareHTML,
  formatHTMLDifferences,
  type CompareHTMLOptions
} from "@lexion-rte/tools/compare";
import { createServerDocument, generateJSON } from "@lexion-rte/tools/server";

// Round trip of CKEditor 5 output (see tests/fixtures/ckeditor5/README.md): parse each
// fixture with Lexion, write it back, and compare with the original. Fixtures listed in
// `knownGaps` are expected to fail until the feature lands; when one starts passing, the
// test fails and asks for its entry to be removed.

const fixturesDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../fixtures/ckeditor5"
);

const extensions = [
  // `trailingNode` adds an empty paragraph after a final heading or table while editing;
  // CKEditor does not, so it is off here to compare content only.
  StarterKit.configure({ image: { allowBase64: true }, trailingNode: false }),
  Subscript,
  Superscript,
  TextStyle,
  Color,
  FontFamily,
  FontSize,
  Highlight,
  TextAlign,
  TableKit.configure({
    styles: true,
    scope: true,
    headerRowsInThead: true,
    bareCellParagraphs: true
  })
];

const compareOptions: CompareHTMLOptions = {
  // CKEditor's list item ids are random and carry no content.
  ignoreAttributes: ["data-list-item-id"],
  // CKEditor nests one span per font feature; Lexion writes one `textStyle` span.
  mergeNestedSpans: true
};

/** Fixture → what Lexion does not round-trip yet. */
const knownGaps: Readonly<Record<string, string>> = {
  "basic-text.html": "italic is written as <em>, CKEditor writes <i>",
  "font-styles.html":
    "background color, text-big/-small classes, and outer styles of nested spans are lost",
  "highlight.html": "marker-*/pen-* highlight classes are lost",
  "html-support.html":
    "extra classes, attributes, styles and <div> are lost (General HTML Support)",
  "image-block.html": "block images: <figure class=image>, <figcaption>, figure width",
  "image-inline.html": "width/height on <img> are lost",
  "image-styles.html": "image style classes and block figures",
  "indent-block.html": "margin-left block indent is lost",
  "kitchen-sink-ct.html":
    "<figure class=table>, block images, highlight, block indent, <i>, bare <li> text",
  "kitchen-sink-us.html":
    "<figure class=table>, <colgroup>, list-style-type, bare <li> text, nested spans",
  "list-properties.html": "list-style-type, start/reversed, bare <li> text",
  "lists.html": "list items are written as <li><p>…</p></li>, CKEditor writes <li>…</li>",
  "table-basic.html": "<figure class=table> wrapper",
  "table-caption.html": "<figure class=table> wrapper, table captions",
  "table-column-widths.html": "<figure class=table> wrapper and width, <colgroup> column widths",
  "table-merged-cells.html": "<figure class=table> wrapper",
  "table-no-header.html": "<figure class=table> wrapper",
  "table-styles.html": "<figure class=table> wrapper, width, height and alignment classes"
};

/**
 * Tables only (each `<table>` element, without the `<figure>` around it), so table and cell
 * features are checked before the figure wrapper exists. Fixture → what is still missing.
 */
const knownTableGaps: Readonly<Record<string, string>> = {
  "kitchen-sink-us.html": "<colgroup> column widths",
  "table-column-widths.html": "<colgroup> column widths"
};

const tablesOf = (html: string): string => {
  const document = createServerDocument();
  document.body.innerHTML = html;
  return Array.from(document.querySelectorAll("table"))
    .map((table) => table.outerHTML)
    .join("");
};

const fixtures = readdirSync(fixturesDir)
  .filter((file) => file.endsWith(".html"))
  .sort();

const tableFixtures = fixtures.filter((fixture) =>
  readFileSync(path.join(fixturesDir, fixture), "utf8").includes("<table")
);

const viaServer = (html: string): string =>
  generateHTML(generateJSON(html, extensions), extensions);

const viaEditor = (html: string): string => {
  const editor = new LexionEditor({ extensions });
  try {
    fromHTML(editor, html);
    return toHTML(editor);
  } finally {
    editor.destroy();
  }
};

const expectRoundTrip = (
  fixture: string,
  convert: (html: string) => string,
  select: (html: string) => string = (html) => html
): void => {
  const html = readFileSync(path.join(fixturesDir, fixture), "utf8");
  const result = compareHTML(select(html), select(convert(html)), compareOptions);
  expect(result.equal, formatHTMLDifferences(result)).toBe(true);
};

describe("CKEditor 5 round trip", () => {
  test("has fixtures, and every known gap names one", () => {
    expect(fixtures.length).toBeGreaterThan(0);
    expect(Object.keys(knownGaps).filter((name) => !fixtures.includes(name))).toEqual([]);
    expect(Object.keys(knownTableGaps).filter((name) => !tableFixtures.includes(name))).toEqual([]);
  });

  for (const [name, convert] of [
    ["server (generateJSON → generateHTML)", viaServer],
    ["editor (fromHTML → toHTML)", viaEditor]
  ] as const) {
    describe(name, () => {
      for (const fixture of fixtures) {
        const gap = knownGaps[fixture];
        if (gap) {
          test.fails(`${fixture} (known gap: ${gap})`, () => expectRoundTrip(fixture, convert));
        } else {
          test(fixture, () => expectRoundTrip(fixture, convert));
        }
      }
      for (const fixture of tableFixtures) {
        const gap = knownTableGaps[fixture];
        const title = `${fixture}, tables only`;
        if (gap) {
          test.fails(`${title} (known gap: ${gap})`, () =>
            expectRoundTrip(fixture, convert, tablesOf)
          );
        } else {
          test(title, () => expectRoundTrip(fixture, convert, tablesOf));
        }
      }
    });
  }
});
