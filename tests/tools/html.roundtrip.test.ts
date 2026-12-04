import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";

import { LexionEditor } from "@lexion-rte/core";
import {
  BackgroundColor,
  BlockStyles,
  Color,
  FontFamily,
  FontSize,
  Highlight,
  HtmlSupport,
  ListStyles,
  StarterKit,
  Subscript,
  Superscript,
  TableKit,
  TextAlign,
  TextStyle,
  TextTransform,
  markerHighlightClasses,
  namedFontSizes
} from "@lexion-rte/starter-kit";
import { fromHTML, generateHTML, toHTML } from "@lexion-rte/tools";
import {
  compareHTML,
  formatHTMLDifferences,
  type CompareHTMLOptions
} from "@lexion-rte/tools/compare";
import { checkHTML, createServerDocument, generateJSON } from "@lexion-rte/tools/server";

// Round trip of HTML saved by an existing editor (see tests/fixtures/roundtrip-html/README.md): parse each
// fixture with Lexion, write it back, and compare with the original. Fixtures listed in
// `knownGaps` are expected to fail until the feature lands; when one starts passing, the
// test fails and asks for its entry to be removed.

const fixturesDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../fixtures/roundtrip-html"
);

const extensions = [
  // `trailingNode` adds an empty paragraph after a final heading or table while editing;
  // the fixtures do not have it, so it is off here to compare content only.
  StarterKit.configure({
    image: { allowBase64: true, dimensions: true, figure: true },
    italic: { tag: "i" },
    listItem: { bareParagraphs: true },
    trailingNode: false
  }),
  Subscript,
  Superscript,
  TextStyle.configure({
    styleProperties: ["color", "font-family", "font-size", "background-color", "text-transform"],
    classes: [...namedFontSizes],
    fontTag: true
  }),
  Color,
  BackgroundColor,
  FontFamily,
  FontSize.configure({ namedSizes: true }),
  TextTransform,
  Highlight.configure({ classes: markerHighlightClasses }),
  TextAlign,
  BlockStyles,
  ListStyles,
  // As the editor that saved the fixtures: allow everything, except event handlers (always
  // dropped here anyway).
  HtmlSupport.configure({
    allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
    disallow: [{ attributes: [/^on/i] }],
    div: true
  }),
  TableKit.configure({
    styles: true,
    scope: true,
    headerRowsInThead: true,
    bareCellParagraphs: true,
    columnWidths: true,
    figure: true
  })
];

const compareOptions: CompareHTMLOptions = {
  // The fixtures' list item ids are random and carry no content.
  ignoreAttributes: ["data-list-item-id"],
  // The fixtures nest one span per font feature; Lexion writes one `textStyle` span.
  mergeNestedSpans: true
};

/** Fixture → what Lexion does not round-trip yet. */
const knownGaps: Readonly<Record<string, string>> = {};

/**
 * Tables only (each `<table>` element, without the `<figure>` around it), so table and cell
 * features are checked before the figure wrapper exists. Fixture → what is still missing.
 */
const knownTableGaps: Readonly<Record<string, string>> = {};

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

describe("HTML round trip", () => {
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

  // The loss report must stay quiet when nothing is lost, or apps learn to ignore it.
  describe("content loss report", () => {
    for (const fixture of fixtures) {
      test(`${fixture} reports no loss`, () => {
        const report = checkHTML(readFileSync(path.join(fixturesDir, fixture), "utf8"), extensions);
        expect(report.lost, JSON.stringify(report)).toBe(false);
      });
    }
  });
});
