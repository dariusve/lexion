import { describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, type LexionExtension } from "@lexion-rte/core";
import {
  BackgroundColor,
  Color,
  FontFamily,
  FontSize,
  Highlight,
  StarterKit,
  TextStyle,
  TextTransform,
  ckeditorHighlightClasses,
  namedFontSizes,
  type HighlightOptions
} from "@lexion-rte/starter-kit";
import { fromHTML, generateHTML, toHTML } from "@lexion-rte/tools";
import { compareHTML, formatHTMLDifferences } from "@lexion-rte/tools/compare";
import { generateJSON } from "@lexion-rte/tools/server";

const textKit = (highlight: Partial<HighlightOptions> = {}): LexionExtension[] => [
  StarterKit.configure({ trailingNode: false }),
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
  Highlight.configure({ classes: ckeditorHighlightClasses, ...highlight })
];

const roundTrip = (html: string, extensions = textKit()): string =>
  generateHTML(generateJSON(html, extensions), extensions);

const expectEquivalent = (actual: string, expected: string, mergeNestedSpans = false): void => {
  const result = compareHTML(expected, actual, { mergeNestedSpans });
  expect(result.equal, `${formatHTMLDifferences(result)}\n${actual}`).toBe(true);
};

interface Tree {
  readonly type: string;
  readonly text?: string;
  readonly attrs?: Record<string, unknown>;
  readonly marks?: readonly { type: string; attrs?: Record<string, unknown> }[];
  readonly content?: readonly Tree[];
}
const textNodes = (html: string, extensions = textKit()): Tree[] => {
  const found: Tree[] = [];
  const walk = (node: Tree): void => {
    if (node.type === "text") {
      found.push(node);
    }
    node.content?.forEach(walk);
  };
  walk(generateJSON(html, extensions) as unknown as Tree);
  return found;
};

describe("italic tag", () => {
  test("writes <em> by default and <i> when configured; reads both", () => {
    expect(roundTrip("<p><i>a</i> <em>b</em></p>", [StarterKit])).toBe(
      "<p><em>a</em> <em>b</em></p>"
    );
    const extensions = [StarterKit.configure({ italic: { tag: "i" } })];
    expect(roundTrip("<p><i>a</i> <em>b</em></p>", extensions)).toBe("<p><i>a</i> <i>b</i></p>");
    expect(generateJSON("<p><i>a</i></p>", extensions)).toEqual(
      generateJSON("<p><em>a</em></p>", [StarterKit])
    );
  });
});

describe("background color and text-transform", () => {
  test("round-trip", () => {
    for (const html of [
      `<p><span style="background-color:#ffff00;">yellow</span></p>`,
      `<p><span style="background-color:hsl(60,75%,60%);color:#0000ff;">both</span></p>`,
      `<p><span style="text-transform:uppercase;">upper</span></p>`
    ]) {
      expectEquivalent(roundTrip(html), html);
    }
  });

  test("only colors and keywords are kept", () => {
    expect(
      roundTrip(
        `<p><span style="background-color:url(x);text-transform:rotate(1deg);color:red">x</span></p>`
      )
    ).toBe(`<p><span style="color: red">x</span></p>`);
  });

  test("commands validate their values", () => {
    const editor = new LexionEditor({ extensions: textKit() });
    fromHTML(editor, "<p>abc</p>");
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 1, 4))
    );
    expect(editor.execute("setBackgroundColor", "url(x)")).toBe(false);
    expect(editor.execute("setBackgroundColor", "#ff0")).toBe(true);
    expect(editor.execute("setTextTransform", "uppercase")).toBe(true);
    // The browser DOM writes colors as rgb().
    expectEquivalent(
      toHTML(editor),
      `<p><span style="background-color: #ff0; text-transform: uppercase;">abc</span></p>`
    );
    expect(editor.execute("unsetBackgroundColor")).toBe(true);
    expect(editor.execute("unsetTextTransform")).toBe(true);
    expect(toHTML(editor)).toBe("<p>abc</p>");
  });
});

describe("nested spans", () => {
  test("an inner span keeps the outer span's styles", () => {
    const html = `<p><span style="background-color:#ffff00;color:#0000ff;"><span style="font-size:14pt;">combined</span></span></p>`;
    expect(textNodes(html)[0]?.marks?.[0]?.attrs).toMatchObject({
      backgroundColor: "#ffff00",
      color: "#0000ff",
      fontSize: "14pt"
    });
    expectEquivalent(roundTrip(html), html, true);
  });

  test("inner values win, and inheritance passes through inline elements only", () => {
    const [outer, inner] = textNodes(
      `<p><span style="color:red">a <strong><span style="font-size:10px;color:blue">b</span></strong></span></p>`
    );
    expect(outer?.marks?.find((mark) => mark.type === "textStyle")?.attrs).toMatchObject({
      color: "red",
      fontSize: null
    });
    expect(inner?.marks?.find((mark) => mark.type === "textStyle")?.attrs).toMatchObject({
      color: "blue",
      fontSize: "10px"
    });
    // A styled block around the span is not a source of text styles.
    const [cell] = textNodes(
      `<blockquote style="color:red"><p><span style="font-size:10px">x</span></p></blockquote>`
    );
    expect(cell?.marks?.[0]?.attrs).toMatchObject({ color: null, fontSize: "10px" });
  });
});

describe("<font> and named sizes", () => {
  test("<font color size face> becomes a styled span", () => {
    expect(roundTrip(`<p><font color="#ff0000" size="5" face="Georgia">x</font></p>`)).toBe(
      `<p><span style="color: #ff0000; font-family: Georgia; font-size: 24px">x</span></p>`
    );
    expect(roundTrip(`<p><font size="+2" color="javascript:x">x</font></p>`)).not.toContain(
      "font-size"
    );
  });

  test("<font> is ignored without fontTag", () => {
    expect(
      roundTrip(`<p><font color="red">x</font></p>`, [
        StarterKit,
        TextStyle,
        Color,
        FontSize,
        FontFamily
      ])
    ).toBe("<p>x</p>");
  });

  test("CKEditor named sizes round-trip as classes", () => {
    for (const name of namedFontSizes) {
      const html = `<p><span class="${name}">x</span></p>`;
      expect(roundTrip(html)).toBe(html);
    }
    expect(textNodes(`<p><span class="text-big">x</span></p>`)[0]?.marks?.[0]?.attrs).toMatchObject(
      { fontSize: "text-big" }
    );
  });

  test("named sizes are not kept without namedSizes", () => {
    const extensions = [
      StarterKit,
      TextStyle.configure({ classes: [...namedFontSizes] }),
      FontSize
    ];
    expect(
      generateHTML(
        {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [
                {
                  type: "text",
                  text: "x",
                  marks: [{ type: "textStyle", attrs: { fontSize: "text-big" } }]
                }
              ]
            }
          ]
        },
        extensions
      )
    ).toBe("<p><span>x</span></p>");
  });
});

describe("highlight classes", () => {
  test("CKEditor markers and pens round-trip; other classes are dropped", () => {
    for (const name of Object.keys(ckeditorHighlightClasses)) {
      const html = `<p><mark class="${name}">x</mark></p>`;
      expect(roundTrip(html)).toBe(html);
    }
    expect(roundTrip(`<p><mark class="evil">x</mark></p>`)).toBe("<p><mark>x</mark></p>");
  });

  test("classStyles also writes the colors inline", () => {
    const extensions = textKit({ classStyles: true });
    expect(roundTrip(`<p><mark class="marker-yellow">x</mark></p>`, extensions)).toBe(
      `<p><mark class="marker-yellow" style="background-color: #fdfd77">x</mark></p>`
    );
    expect(roundTrip(`<p><mark class="pen-red">x</mark></p>`, extensions)).toBe(
      `<p><mark class="pen-red" style="background-color: transparent; color: #e71313">x</mark></p>`
    );
  });

  test("unsafe class colors are not written", () => {
    const extensions = textKit({
      classes: { odd: { backgroundColor: "url(x)", color: "red;x:y" } },
      classStyles: true
    });
    expect(roundTrip(`<p><mark class="odd">x</mark></p>`, extensions)).toBe(
      `<p><mark class="odd">x</mark></p>`
    );
  });

  test("works with multicolor", () => {
    const extensions = textKit({ multicolor: true });
    expect(roundTrip(`<p><mark class="marker-green">a</mark></p>`, extensions)).toBe(
      `<p><mark class="marker-green">a</mark></p>`
    );
    expect(roundTrip(`<p><mark data-color="#ff0">a</mark></p>`, extensions)).toContain(
      `data-color="#ff0"`
    );
  });

  test("setHighlight takes a known className only", () => {
    const editor = new LexionEditor({ extensions: textKit() });
    fromHTML(editor, "<p>abc</p>");
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 1, 4))
    );
    expect(editor.execute("setHighlight", { className: "marker-blue" })).toBe(true);
    expect(toHTML(editor)).toBe(`<p><mark class="marker-blue">abc</mark></p>`);
    expect(editor.execute("setHighlight", { className: "evil" })).toBe(true);
    expect(toHTML(editor)).toBe(`<p><mark>abc</mark></p>`);
  });
});
