import { describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, type LexionExtension } from "@lexion-rte/core";
import {
  BlockStyles,
  ListStyles,
  StarterKit,
  type ListStylesOptions
} from "@lexion-rte/starter-kit";
import { fromHTML, generateHTML, renderHTML, toHTML } from "@lexion-rte/tools";
import { compareHTML, formatHTMLDifferences } from "@lexion-rte/tools/compare";
import { createServerDocument, generateJSON } from "@lexion-rte/tools/server";

const kit = (options: Partial<ListStylesOptions> = {}): LexionExtension[] => [
  StarterKit.configure({ trailingNode: false, listItem: { bareParagraphs: true } }),
  ListStyles.configure(options)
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

describe("bare list item paragraphs", () => {
  test("off by default: items keep their <p>", () => {
    expect(roundTrip("<ul><li>a</li></ul>", [StarterKit])).toBe("<ul><li><p>a</p></li></ul>");
  });

  test("one paragraph, optionally followed by nested lists, is written bare", () => {
    for (const html of [
      "<ul><li>a</li><li>b</li></ul>",
      "<ul><li>a<ul><li>nested</li></ul></li></ul>",
      "<ol><li>a<ol><li>x</li></ol><ul><li>y</li></ul></li></ol>",
      "<ul><li></li></ul>"
    ]) {
      expect(roundTrip(html)).toBe(html);
    }
  });

  test("items with other content keep their paragraphs", () => {
    for (const html of [
      "<ul><li><p>a</p><p>b</p></li></ul>",
      "<ul><li><p>a</p><blockquote><p>q</p></blockquote></li></ul>"
    ]) {
      expect(roundTrip(html)).toBe(html);
    }
  });

  test("the document still holds paragraphs, and every writer agrees", () => {
    const extensions = kit();
    const html = "<ul><li>a<ul><li>b</li></ul></li></ul>";
    expect(parse(html).content?.[0]?.content?.[0]?.content?.[0]?.type).toBe("paragraph");
    const editor = new LexionEditor({ extensions });
    fromHTML(editor, html);
    expect(toHTML(editor)).toBe(html);
    expect(toHTML(editor, { document: createServerDocument() })).toBe(html);
    expect(renderHTML(editor.state.doc)).toBe(html);
    // The editing view keeps the paragraph.
    expect(editor.state.doc.firstChild?.firstChild?.firstChild?.type.name).toBe("paragraph");
    editor.destroy();
  });

  test("paragraphs with attributes are not unwrapped", () => {
    const extensions = [...kit(), BlockStyles.configure({ types: ["paragraph"] })];
    const html = `<ul><li><p style="margin-left: 40px">a</p></li></ul>`;
    expect(roundTrip(html, extensions)).toBe(html);
  });
});

describe("ListStyles", () => {
  test("round-trip list-style-type, start and reversed", () => {
    for (const html of [
      `<ol style="list-style-type:lower-latin;" start="3"><li>a</li></ol>`,
      `<ol reversed="reversed"><li>a</li><li>b</li></ol>`,
      `<ul style="list-style-type:square;"><li>a</li></ul>`,
      `<ol style="list-style-type:upper-roman;" reversed="reversed" start="5"><li>a</li></ol>`
    ]) {
      expectEquivalent(roundTrip(html), html);
    }
  });

  test("the attributes are in the JSON", () => {
    expect(
      parse(`<ol style="list-style-type: Decimal-Leading-Zero" reversed start="2"><li>a</li></ol>`)
        .content?.[0]?.attrs
    ).toMatchObject({ listStyleType: "decimal-leading-zero", reversed: true, order: 2 });
  });

  test("reads legacy type attributes", () => {
    expect(parse(`<ol type="a"><li>a</li></ol>`).content?.[0]?.attrs?.["listStyleType"]).toBe(
      "lower-latin"
    );
    expect(parse(`<ol type="I"><li>a</li></ol>`).content?.[0]?.attrs?.["listStyleType"]).toBe(
      "upper-roman"
    );
    expect(parse(`<ul type="circle"><li>a</li></ul>`).content?.[0]?.attrs?.["listStyleType"]).toBe(
      "circle"
    );
  });

  test("drops styles that are not allowed for the list type", () => {
    for (const html of [
      `<ul style="list-style-type:decimal"><li>a</li></ul>`,
      `<ol style="list-style-type:square"><li>a</li></ol>`,
      `<ol style="list-style-type:url(x)"><li>a</li></ol>`,
      `<ol style="list-style-type:'\\2022'"><li>a</li></ol>`,
      `<ul type="1"><li>a</li></ul>`
    ]) {
      expect(roundTrip(html), html).not.toContain("list-style-type");
    }
  });

  test("allowed styles are configurable", () => {
    const extensions = kit({ orderedStyleTypes: ["lower-greek"] });
    expect(roundTrip(`<ol style="list-style-type:lower-greek"><li>a</li></ol>`, extensions)).toBe(
      `<ol style="list-style-type: lower-greek"><li>a</li></ol>`
    );
    expect(roundTrip(`<ol style="list-style-type:lower-latin"><li>a</li></ol>`, extensions)).toBe(
      `<ol><li>a</li></ol>`
    );
  });

  test("invalid stored values are not written", () => {
    const extensions = kit();
    expect(
      generateHTML(
        {
          type: "doc",
          content: [
            {
              type: "bullet_list",
              attrs: { listStyleType: "disc;color:red" },
              content: [
                {
                  type: "list_item",
                  content: [{ type: "paragraph", content: [{ type: "text", text: "a" }] }]
                }
              ]
            }
          ]
        },
        extensions
      )
    ).toBe("<ul><li>a</li></ul>");
  });

  test("can be turned off", () => {
    const extensions = kit({ styleType: false, reversed: false });
    expect(
      roundTrip(`<ol style="list-style-type:lower-latin" reversed><li>a</li></ol>`, extensions)
    ).toBe("<ol><li>a</li></ol>");
  });
});

describe("ListStyles commands", () => {
  const editorWith = (html: string): LexionEditor => {
    const editor = new LexionEditor({ extensions: kit() });
    fromHTML(editor, html);
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.atStart(editor.state.doc))
    );
    return editor;
  };

  test("setListStyleType validates per list type and clears", () => {
    const editor = editorWith("<ol><li>a</li></ol>");
    expect(editor.execute("setListStyleType", "square")).toBe(false);
    expect(editor.execute("setListStyleType", "upper-latin")).toBe(true);
    expect(toHTML(editor)).toBe(`<ol style="list-style-type: upper-latin;"><li>a</li></ol>`);
    expect(editor.execute("setListStyleType", null)).toBe(true);
    expect(toHTML(editor)).toBe("<ol><li>a</li></ol>");
  });

  test("applies to the innermost list", () => {
    const editor = new LexionEditor({ extensions: kit() });
    fromHTML(editor, "<ul><li>a<ol><li>b</li></ol></li></ul>");
    const pos = editor.state.doc.textContent.indexOf("b");
    let target = 0;
    editor.state.doc.descendants((node, at) => {
      if (node.isText && node.text === "b") {
        target = at;
      }
    });
    expect(pos).toBeGreaterThan(-1);
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, target))
    );
    expect(editor.execute("setListStyleType", "lower-roman")).toBe(true);
    expect(toHTML(editor)).toBe(
      `<ul><li>a<ol style="list-style-type: lower-roman;"><li>b</li></ol></li></ul>`
    );
  });

  test("toggleListReversed and setListStart work on ordered lists only", () => {
    const bullets = editorWith("<ul><li>a</li></ul>");
    expect(bullets.execute("toggleListReversed")).toBe(false);
    expect(bullets.execute("setListStart", 3)).toBe(false);

    const editor = editorWith("<ol><li>a</li></ol>");
    expect(editor.execute("toggleListReversed")).toBe(true);
    expect(editor.execute("setListStart", 4)).toBe(true);
    expect(editor.execute("setListStart", -1)).toBe(false);
    expect(editor.execute("setListStart", 1.5)).toBe(false);
    expect(toHTML(editor)).toBe(`<ol start="4" reversed="reversed"><li>a</li></ol>`);
    expect(editor.execute("toggleListReversed")).toBe(true);
    expect(toHTML(editor)).toBe(`<ol start="4"><li>a</li></ol>`);
  });

  test("no list, no command", () => {
    const editor = editorWith("<p>a</p>");
    expect(editor.execute("setListStyleType", "disc")).toBe(false);
  });
});
