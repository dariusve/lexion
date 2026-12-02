import { describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, composeSchema, type LexionExtension } from "@lexion-rte/core";
import {
  BlockStyles,
  StarterKit,
  TextAlign,
  blockIndentOf,
  lineHeightOf,
  type BlockStylesOptions
} from "@lexion-rte/starter-kit";
import { fromHTML, generateHTML, toHTML } from "@lexion-rte/tools";
import { compareHTML, formatHTMLDifferences } from "@lexion-rte/tools/compare";
import { generateJSON } from "@lexion-rte/tools/server";

const kit = (options: Partial<BlockStylesOptions> = {}): LexionExtension[] => [
  StarterKit.configure({ trailingNode: false }),
  TextAlign,
  BlockStyles.configure(options)
];

const roundTrip = (html: string, extensions = kit()): string =>
  generateHTML(generateJSON(html, extensions), extensions);

const expectEquivalent = (actual: string, expected: string): void => {
  const result = compareHTML(expected, actual);
  expect(result.equal, `${formatHTMLDifferences(result)}\n${actual}`).toBe(true);
};

interface Tree {
  readonly type: string;
  readonly attrs?: Record<string, unknown>;
  readonly content?: readonly Tree[];
}
const parse = (html: string, extensions = kit()): Tree =>
  generateJSON(html, extensions) as unknown as Tree;

describe("BlockStyles parsing and output", () => {
  test("round-trip indent and line-height on paragraphs, headings, blockquotes and list items", () => {
    for (const html of [
      `<p style="margin-left:40px;">Once.</p>`,
      `<p style="margin-left:80px;line-height:1.5;">Twice.</p>`,
      `<h3 style="margin-left:40px;text-align:center;">Heading</h3>`,
      `<blockquote style="margin-left:2em;"><p>Quote</p></blockquote>`,
      `<ul><li style="line-height:150%;"><p>Item</p></li></ul>`,
      `<p style="line-height:normal;">Normal.</p>`
    ]) {
      expectEquivalent(roundTrip(html), html);
    }
  });

  test("the attributes are in the JSON", () => {
    expect(
      parse(`<p style="margin-left: 40px; line-height: 24px">x</p>`).content?.[0]?.attrs
    ).toMatchObject({ indent: "40px", lineHeight: "24px" });
  });

  test("drops invalid and unsafe values", () => {
    for (const style of [
      "margin-left:-40px",
      "margin-left:auto",
      "margin-left:url(x)",
      "margin-left:expression(alert(1))",
      "line-height:-2",
      "line-height:var(--x)"
    ]) {
      const html = roundTrip(`<p style="${style}">x</p>`);
      expect(html, style).not.toMatch(/margin-left|line-height|url|expression|var/);
    }
    // Other properties are not kept.
    expect(roundTrip(`<p style="line-height:1;color:red">x</p>`)).toBe(
      `<p style="line-height: 1">x</p>`
    );
    expect(blockIndentOf("  12pt ")).toBe("12pt");
    expect(blockIndentOf(40)).toBeNull();
    expect(lineHeightOf("1.15")).toBe("1.15");
    expect(lineHeightOf("calc(1px)")).toBeNull();
  });

  test("invalid stored values are not written", () => {
    const extensions = kit();
    expect(
      generateHTML(
        {
          type: "doc",
          content: [
            {
              type: "paragraph",
              attrs: { indent: "1px;color:red", lineHeight: "</p>" },
              content: [{ type: "text", text: "x" }]
            }
          ]
        },
        extensions
      )
    ).toBe("<p>x</p>");
  });

  test("other node types are left alone", () => {
    expect(roundTrip(`<pre style="margin-left:40px"><code>x</code></pre>`)).not.toContain(
      "margin-left"
    );
  });

  test("indent and lineHeight can be turned off", () => {
    const extensions = kit({ indent: false, lineHeight: false });
    expect(roundTrip(`<p style="margin-left:40px;line-height:2">x</p>`, extensions)).toBe(
      "<p>x</p>"
    );
    expect(composeSchema(extensions).nodes["paragraph"]?.spec.attrs?.["indent"]).toBeUndefined();
  });

  test("classes are kept only when allowlisted", () => {
    expect(roundTrip(`<p class="lead">x</p>`)).toBe("<p>x</p>");
    const extensions = kit({ classes: ["lead", "note", "bad name"] });
    expect(roundTrip(`<p class="evil note lead bad name">x</p>`, extensions)).toBe(
      `<p class="lead note">x</p>`
    );
  });

  test("without the extension nothing changes", () => {
    expect(roundTrip(`<p style="margin-left:40px">x</p>`, [StarterKit])).toBe("<p>x</p>");
  });
});

describe("BlockStyles commands", () => {
  const editorWith = (html: string, extensions = kit({ classes: ["lead"] })): LexionEditor => {
    const editor = new LexionEditor({ extensions });
    fromHTML(editor, html);
    return editor;
  };
  const selectAll = (editor: LexionEditor): void => {
    const { doc } = editor.state;
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(doc, 1, doc.content.size - 1))
    );
  };

  test("setBlockIndent sets, validates and clears", () => {
    const editor = editorWith("<p>a</p><h2>b</h2>");
    selectAll(editor);
    expect(editor.execute("setBlockIndent", "40px")).toBe(true);
    expect(toHTML(editor)).toBe(
      `<p style="margin-left: 40px;">a</p><h2 style="margin-left: 40px;">b</h2>`
    );
    expect(editor.execute("setBlockIndent", "1px;color:red")).toBe(false);
    expect(editor.execute("setBlockIndent", null)).toBe(true);
    expect(toHTML(editor)).toBe("<p>a</p><h2>b</h2>");
  });

  test("setLineHeight on the block around the cursor", () => {
    const editor = editorWith("<p>a</p><p>b</p>");
    expect(editor.execute("setLineHeight", "2")).toBe(true);
    expect(toHTML(editor)).toBe(`<p style="line-height: 2;">a</p><p>b</p>`);
    expect(editor.execute("setLineHeight", "url(x)")).toBe(false);
  });

  test("falls back to the closest allowed ancestor", () => {
    const editor = editorWith("<blockquote><pre><code>x</code></pre></blockquote>");
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 2))
    );
    expect(editor.execute("setBlockIndent", "40px")).toBe(true);
    expect(toHTML(editor)).toContain(`<blockquote style="margin-left: 40px;">`);
  });

  test("toggleBlockClass adds and removes allowlisted classes only", () => {
    const editor = editorWith("<p>a</p><p>b</p>");
    selectAll(editor);
    expect(editor.execute("toggleBlockClass", "evil")).toBe(false);
    expect(editor.execute("toggleBlockClass", "lead")).toBe(true);
    expect(toHTML(editor)).toBe(`<p class="lead">a</p><p class="lead">b</p>`);
    expect(editor.execute("toggleBlockClass", "lead")).toBe(true);
    expect(toHTML(editor)).toBe("<p>a</p><p>b</p>");
  });
});
